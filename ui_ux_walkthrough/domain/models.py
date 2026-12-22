"""Typed domain models, evidence weighting, concurrency errors, and tactic calibration."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .constants import (  # noqa: F401
    EVIDENCE_TIER_THRESHOLDS,
    EVIDENCE_WEIGHTS,
    SEVERITY_RANK,
    VALID_JOURNEY_STAGES,
    VALID_PROFICIENCY_LEVELS,
)


class RevisionConflictError(Exception):
    """Raised when optimistic concurrency check (`expected_rev`) fails."""

    def __init__(self, expected_rev: int, current_rev: int, resource: str = "human-decisions") -> None:
        self.expected_rev = expected_rev
        self.current_rev = current_rev
        self.resource = resource
        super().__init__(
            f"Revision conflict on {resource}: expected rev {expected_rev}, current rev is {current_rev}."
        )


@dataclass(frozen=True)
class PersonaContext:
    persona_id: str
    journey_stage: str = "core_loop"
    proficiency: str = "first_time"
    goal: str = ""

    @classmethod
    def from_dict(cls, raw: dict[str, Any] | None) -> PersonaContext | None:
        if not isinstance(raw, dict):
            return None
        pid = str(raw.get("persona_id") or raw.get("id") or "").strip()
        if not pid:
            return None
        return cls(
            persona_id=pid,
            journey_stage=str(raw.get("journey_stage") or "core_loop").strip(),
            proficiency=str(raw.get("proficiency") or "first_time").strip(),
            goal=str(raw.get("goal") or "").strip(),
        )

    def to_dict(self) -> dict[str, str]:
        out = {
            "persona_id": self.persona_id,
            "journey_stage": self.journey_stage,
            "proficiency": self.proficiency,
        }
        if self.goal:
            out["goal"] = self.goal
        return out


@dataclass(frozen=True)
class EvidenceScore:
    score: int
    tier: str
    signals: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {"score": self.score, "tier": self.tier, "signals": list(self.signals)}


def compute_evidence_strength(evidence: dict[str, Any] | None) -> EvidenceScore:
    """Deterministic evidence strength score (0-100) distinguishing machine probes from visual impressions."""
    if not isinstance(evidence, dict):
        return EvidenceScore(score=0, tier="unverified", signals=[])

    score = 0
    signals: list[str] = []
    if evidence.get("probe_refs"):
        score += EVIDENCE_WEIGHTS["probe_refs"]
        signals.append("probe")
    if evidence.get("metrics"):
        score += EVIDENCE_WEIGHTS["metrics"]
        signals.append("metrics")
    if evidence.get("frame_refs"):
        score += EVIDENCE_WEIGHTS["frame_refs"]
        signals.append("frame")
    if evidence.get("screenshots"):
        score += EVIDENCE_WEIGHTS["screenshots"]
        signals.append("screenshot")

    score = min(100, score)
    tier = "unverified"
    for threshold, label in EVIDENCE_TIER_THRESHOLDS:
        if score >= threshold:
            tier = label
            break
    return EvidenceScore(score=score, tier=tier, signals=signals)


def build_conflict_challenge(conflict: dict[str, Any], target_bucket: dict[str, Any]) -> dict[str, Any]:
    """Build a structured rebuttal/verification prompt for high-signal multi-agent conflicts."""
    tkey = str(conflict.get("target_key") or "")
    reviewers = list(conflict.get("reviewers") or [])
    findings = [f for f in (target_bucket.get("findings") or []) if f.get("reverse_verdict") != "reject"]
    positive_notes = [
        str(a.get("note") or "")
        for a in (target_bucket.get("annotations") or [])
        if a.get("sentiment") == "positive" and a.get("note")
    ]
    negative_notes = [
        str(f.get("title") or "") for f in findings if f.get("title")
    ] + [
        str(a.get("note") or "")
        for a in (target_bucket.get("annotations") or [])
        if a.get("sentiment") in ("friction", "risk") and a.get("note")
    ]
    evidence_scores = [compute_evidence_strength(f.get("evidence")).score for f in findings]
    max_ev = max(evidence_scores) if evidence_scores else 0
    return {
        "target_key": tkey,
        "reviewers": reviewers,
        "max_evidence_score": max_ev,
        "positive_claims": positive_notes[:3],
        "negative_claims": negative_notes[:3],
        "challenge_question": (
            f"Reviewers ({', '.join(reviewers)}) disagree on {tkey}. "
            f"Re-inspect the shared frame/probe evidence and clarify whether this is a persona tension "
            f"or a verifiable defect."
        ),
    }


def compute_tactic_metrics(
    findings: list[dict[str, Any]],
    decisions: list[dict[str, Any]] | None = None,
    known_tactics: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Compute per-tactic signal-to-noise metrics from review findings and human adjudications."""
    dec_by_pair: dict[tuple[str, str], dict[str, Any]] = {}
    dec_by_fid: dict[str, dict[str, Any]] = {}
    for d in decisions or []:
        if not isinstance(d, dict):
            continue
        fid = str(d.get("finding_id") or "")
        rid = str(d.get("review_id") or "")
        if fid:
            if rid:
                dec_by_pair[(rid, fid)] = d
            dec_by_fid[fid] = d

    stats: dict[str, dict[str, Any]] = {}

    def _ensure(tid: str) -> dict[str, Any]:
        if tid not in stats:
            meta = (known_tactics or {}).get(tid) or {}
            stats[tid] = {
                "tactic_id": tid,
                "title": str(meta.get("title") or tid),
                "dimension": str(meta.get("dimension") or ""),
                "layer": str(meta.get("layer") or ""),
                "total_findings": 0,
                "reverse_rejected": 0,
                "human_accepted": 0,
                "human_rejected": 0,
                "pending_adjudication": 0,
                "adjudicated_total": 0,
                "acceptance_rate": None,
                "false_positive_rate": None,
                "avg_evidence_score": 0.0,
                "health": "uncalibrated",
                "_ev_sum": 0,
            }
        return stats[tid]

    for f in findings:
        if not isinstance(f, dict):
            continue
        tid = str(f.get("tactic_id") or "").strip()
        if not tid:
            continue
        row = _ensure(tid)
        row["total_findings"] += 1
        ev = compute_evidence_strength(f.get("evidence"))
        row["_ev_sum"] += ev.score

        rc_verdict = str((f.get("reverse_check") or {}).get("verdict") or f.get("reverse_verdict") or "keep")
        if rc_verdict == "reject":
            row["reverse_rejected"] += 1
            continue

        fid = str(f.get("finding_id") or f.get("id") or "")
        rid = str(f.get("review_id") or "")
        hdec = f.get("human_decision") or dec_by_pair.get((rid, fid)) or dec_by_fid.get(fid)
        action = str((hdec or {}).get("action") or "")
        if action == "accept":
            row["human_accepted"] += 1
        elif action == "reject":
            row["human_rejected"] += 1
        else:
            row["pending_adjudication"] += 1

    items: list[dict[str, Any]] = []
    noisy_count = 0
    healthy_count = 0
    for row in stats.values():
        total = row["total_findings"]
        ev_sum = row.pop("_ev_sum", 0)
        row["avg_evidence_score"] = round(ev_sum / total, 1) if total else 0.0
        adj = row["human_accepted"] + row["human_rejected"]
        row["adjudicated_total"] = adj
        if adj > 0:
            acc_rate = round((row["human_accepted"] / adj) * 100.0, 1)
            fp_rate = round((row["human_rejected"] / adj) * 100.0, 1)
            row["acceptance_rate"] = acc_rate
            row["false_positive_rate"] = fp_rate
            if fp_rate >= 50.0:
                row["health"] = "noisy"
                noisy_count += 1
            else:
                row["health"] = "healthy"
                healthy_count += 1
        elif row["reverse_rejected"] > 0 and row["reverse_rejected"] == total:
            row["health"] = "noisy"
            row["false_positive_rate"] = 100.0
            row["acceptance_rate"] = 0.0
            noisy_count += 1
        items.append(row)

    items.sort(key=lambda r: (0 if r["health"] == "noisy" else 1, -r["total_findings"], r["tactic_id"]))
    return {
        "summary": {
            "tracked_tactics": len(items),
            "healthy_count": healthy_count,
            "noisy_count": noisy_count,
            "uncalibrated_count": len(items) - healthy_count - noisy_count,
        },
        "tactics": items,
    }


def evaluate_review_quality(
    doc: dict[str, Any],
    *,
    assigned_dimensions: list[str] | None = None,
    assigned_facets: list[str] | None = None,
    min_score: int = 70,
) -> dict[str, Any]:
    """Deterministic post-dispatch quality audit for a subagent's *-review.yaml deliverable.

    Grades five dimensions (total 100 pts):
      - isolation (20): Clean-Room purity (no source path / code symbol leaks in text)
      - evidence  (25): Evidence strength of findings (screenshots/frames/probes/metrics)
      - depth     (20): Root-cause diagnosis, verification_criteria, and reverse_check rationale
      - coverage  (15): Alignment with assigned dimensions/facets and layer verdicts
      - maturity  (20): Commercial-grade maturity assessment & high-leverage elevations
    """
    from .prompt_guard import lint_delegation_prompt

    issues: list[dict[str, str]] = []
    ctx = doc.get("context") if isinstance(doc.get("context"), dict) else {}
    author = doc.get("author") if isinstance(doc.get("author"), dict) else {}
    findings = [f for f in (doc.get("findings") or []) if isinstance(f, dict)]
    annotations = [a for a in (doc.get("annotations") or []) if isinstance(a, dict)]
    elevations = [e for e in (doc.get("elevations") or []) if isinstance(e, dict)]
    verdicts = doc.get("layer_verdicts") if isinstance(doc.get("layer_verdicts"), dict) else {}
    maturity = doc.get("maturity") if isinstance(doc.get("maturity"), dict) else None

    # Human decision ledgers are not subagent review deliverables; auto-pass with info
    if str(author.get("role") or "") == "human" or str(doc.get("review_id") or "") == "human-decisions":
        return {
            "review_id": str(doc.get("review_id") or "human-decisions"),
            "agent_id": str(author.get("agent_id") or "human"),
            "role": str(author.get("role") or "human"),
            "score": 100,
            "grade": "excellent",
            "passed": True,
            "skipped_human_ledger": True,
            "subscores": {"isolation": 20, "evidence": 25, "depth": 20, "coverage": 15, "maturity": 20},
            "issues": [],
            "rework_prompt": "",
        }

    # 1. Isolation (20 pts): scan finding titles/diagnosis/notes for source path or code symbol leaks
    text_chunks: list[str] = []
    for f in findings:
        text_chunks.append(str(f.get("title") or ""))
        diag = f.get("diagnosis") if isinstance(f.get("diagnosis"), dict) else {}
        for k in ("user_mindset", "gap", "root_cause"):
            if diag.get(k):
                text_chunks.append(str(diag[k]))
    for a in annotations:
        if a.get("note"):
            text_chunks.append(str(a["note"]))
    joined_text = "\n".join(text_chunks)
    hygiene = lint_delegation_prompt(joined_text)
    leak_violations = [v for v in hygiene.violations if v.rule in ("source_path_leak", "code_symbol_leak")]
    isolation_score = max(0, 20 - 10 * len(leak_violations))
    for v in leak_violations[:3]:
        issues.append({
            "severity": "P0",
            "code": f"clean_room_{v.rule}",
            "message": f"Review text leaks implementation detail ({v.match!r}); violates Clean-Room user perspective.",
            "fix": "Rewrite in user-visible behavior and mental-model terms without source paths or code symbols.",
        })

    # 2. Evidence Rigor (25 pts)
    if findings:
        ev_scores = [compute_evidence_strength(f.get("evidence")).score for f in findings]
        avg_ev = sum(ev_scores) / len(ev_scores)
        evidence_score = int(round((avg_ev / 100.0) * 25))
        weak_p0_p1 = [
            str(f.get("id") or "?")
            for f in findings
            if f.get("severity") in ("P0", "P1")
            and compute_evidence_strength(f.get("evidence")).score < 50
        ]
        if weak_p0_p1:
            evidence_score = max(0, evidence_score - 8)
            issues.append({
                "severity": "P1",
                "code": "weak_p0_p1_evidence",
                "message": f"High-severity finding(s) {', '.join(weak_p0_p1)} lack verified evidence (score < 50).",
                "fix": "Attach frame_refs + screenshots or probe_refs + metrics for every P0/P1 finding.",
            })
    else:
        evidence_score = 18 if annotations else 5
        if not annotations:
            issues.append({
                "severity": "P1",
                "code": "empty_review_substance",
                "message": "Review contains neither findings nor annotations.",
                "fix": "Record observed user friction, positive anchors, or findings backed by real evidence.",
            })

    # 3. Diagnostic Depth & Anti-Patch (20 pts)
    depth_score = 20
    if findings:
        missing_diag = 0
        missing_verif = 0
        missing_rc_rat = 0
        for f in findings:
            diag = f.get("diagnosis") if isinstance(f.get("diagnosis"), dict) else {}
            if not (diag.get("root_cause") or diag.get("gap")):
                missing_diag += 1
            opt = f.get("optimization") if isinstance(f.get("optimization"), dict) else {}
            if not str(opt.get("verification_criteria") or "").strip():
                missing_verif += 1
            rc = f.get("reverse_check") if isinstance(f.get("reverse_check"), dict) else {}
            if not str(rc.get("rationale") or "").strip():
                missing_rc_rat += 1
        if missing_diag:
            depth_score -= min(8, missing_diag * 4)
            issues.append({
                "severity": "P1",
                "code": "missing_root_cause_diagnosis",
                "message": f"{missing_diag}/{len(findings)} finding(s) missing diagnosis.gap or diagnosis.root_cause.",
                "fix": "Explain user mindset, observed gap, and root cause instead of listing surface symptoms.",
            })
        if missing_verif:
            depth_score -= min(6, missing_verif * 3)
            issues.append({
                "severity": "P2",
                "code": "missing_verification_criteria",
                "message": f"{missing_verif}/{len(findings)} finding(s) missing optimization.verification_criteria.",
                "fix": "Add observable, testable verification_criteria for each optimization target_state.",
            })
        if missing_rc_rat:
            depth_score -= min(6, missing_rc_rat * 3)
            issues.append({
                "severity": "P2",
                "code": "missing_reverse_check_rationale",
                "message": f"{missing_rc_rat}/{len(findings)} finding(s) missing reverse_check.rationale.",
                "fix": "State why each finding is a real user barrier rather than personal preference or tension trade-off.",
            })
    depth_score = max(0, depth_score)

    # 4. Coverage & Persona Context (15 pts)
    coverage_score = 15
    if not verdicts:
        coverage_score -= 5
        issues.append({
            "severity": "P1",
            "code": "missing_layer_verdicts",
            "message": "Review omits layer_verdicts (L1_mental_value / L2_structure_flow / L3_interaction_craft).",
            "fix": "Provide explicit pass/warn/fail verdicts with summaries for assessed mental layers.",
        })
    if not (isinstance(ctx.get("persona"), dict) and ctx["persona"].get("persona_id")):
        coverage_score -= 4
        issues.append({
            "severity": "P2",
            "code": "missing_persona_context",
            "message": "Review omits context.persona (persona_id + journey_stage).",
            "fix": "Declare which user persona and journey_stage produced these observations.",
        })
    if assigned_dimensions:
        declared_dims = set(ctx.get("dimensions") or [])
        missing_dims = [d for d in assigned_dimensions if d not in declared_dims]
        if missing_dims:
            coverage_score -= 6
            issues.append({
                "severity": "P1",
                "code": "missed_assigned_dimensions",
                "message": f"Review did not cover assigned dimension(s): {', '.join(missing_dims)}.",
                "fix": "Inspect and record verdicts/findings for all assigned dimensions.",
            })
    if assigned_facets:
        declared_facets = set(ctx.get("facets") or [])
        missing_facets = [fc for fc in assigned_facets if fc not in declared_facets]
        if missing_facets:
            coverage_score -= 4
            issues.append({
                "severity": "P2",
                "code": "missed_assigned_facets",
                "message": f"Review did not declare assigned facet(s): {', '.join(missing_facets)}.",
                "fix": "Include all assigned facets in context.facets and evaluate against their commercial_vs_toy_bar.",
            })
    coverage_score = max(0, coverage_score)

    # 5. Product Maturity & High-Leverage Elevations (20 pts)
    maturity_score = 20
    if not maturity or not maturity.get("overall"):
        maturity_score -= 10
        issues.append({
            "severity": "P1",
            "code": "missing_maturity_assessment",
            "message": "Review omits maturity.overall (toy | functional | commercial).",
            "fix": "Explicitly grade product maturity against commercial-grade standards and list any toy_signals.",
        })
    if not elevations:
        if maturity and maturity.get("overall") == "commercial":
            maturity_score -= 3
        else:
            maturity_score -= 10
            issues.append({
                "severity": "P1",
                "code": "missing_product_elevations",
                "message": "Review provides no elevations[] (high-leverage encapsulation/media/motion/micro-widget upgrades).",
                "fix": "Add at least 1 concrete elevation proposal showing how to move from toy/functional to commercial-grade.",
            })
    maturity_score = max(0, maturity_score)

    total_score = isolation_score + evidence_score + depth_score + coverage_score + maturity_score
    has_p0 = any(it["severity"] == "P0" for it in issues)
    if has_p0 or total_score < min_score:
        grade = "rework"
        passed = False
    elif total_score >= 85:
        grade = "excellent"
        passed = True
    else:
        grade = "acceptable"
        passed = True

    rework_prompt = ""
    if not passed:
        bullet_fixes = "\n".join(f"- [{it['severity']}] {it['message']} -> {it['fix']}" for it in issues)
        rework_prompt = (
            f"Your review `{doc.get('review_id') or 'review'}` scored {total_score}/100 (grade=rework, threshold={min_score}).\n"
            "Please revise ONLY the review record based on user-visible evidence (maintain Clean-Room isolation):\n"
            f"{bullet_fixes}"
        )

    return {
        "review_id": str(doc.get("review_id") or "review"),
        "agent_id": str(author.get("agent_id") or "unknown"),
        "role": str(author.get("role") or "reviewer"),
        "score": total_score,
        "grade": grade,
        "passed": passed,
        "subscores": {
            "isolation": isolation_score,
            "evidence": evidence_score,
            "depth": depth_score,
            "coverage": coverage_score,
            "maturity": maturity_score,
        },
        "issues": issues,
        "rework_prompt": rework_prompt,
    }
