/**
 * Pure Domain Layer for UX Atlas v7.
 * Encapsulates ontology graph indexing, trace semantic summarization,
 * 3-level friction attribution (control / component / scene), global issue aggregation,
 * structured search, and developer context export.
 * Zero DOM or UI state dependencies.
 */

import { cleanText, FRICTION_LABEL, DIFF_STATUS_LABEL } from './ui.js';

export const FRICTION_RANK = { smooth: 0, hesitation: 1, mismatch: 2, frustrated: 3 };

export const SCOPE_LABEL = {
  control: '控件级',
  component: '组件级',
  scene: '页面整体',
};

export function frameFriction(fr) {
  return fr?.cognition_delta?.friction_delta
    || fr?.situated_cognition?.friction_delta
    || fr?.friction_delta
    || null;
}

export function isProblemFriction(fc) {
  return fc === 'mismatch' || fc === 'frustrated' || fc === 'hesitation';
}

export function formatFrameRange(frames) {
  if (!frames || !frames.length) return '';
  if (frames.length <= 2) return `#${frames.join(',')}`;
  return `${frames.length}帧·#${frames[0]}..${frames[frames.length - 1]}`;
}

function bboxOverlapArea(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== 4 || b.length !== 4) return 0;
  const x1 = Math.max(a[0], b[0]);
  const y1 = Math.max(a[1], b[1]);
  const x2 = Math.min(a[0] + a[2], b[0] + b[2]);
  const y2 = Math.min(a[1] + a[3], b[1] + b[3]);
  if (x2 <= x1 || y2 <= y1) return 0;
  return (x2 - x1) * (y2 - y1);
}

/**
 * Resolve 3-level friction attribution (control | component | scene).
 * Prefers explicit `fr.friction_target`; falls back to deterministic inference for legacy traces.
 */
export function resolveFrictionTarget(byId, actionsByUxId, fr) {
  const scene = byId.get(fr?.scene_id) || null;
  const comps = scene?.components || [];
  const compById = new Map(comps.map((c) => [c.id, c]));

  const ft = fr?.friction_target;
  if (ft && typeof ft === 'object' && ['control', 'component', 'scene'].includes(ft.scope)) {
    if (ft.scope === 'control') {
      const act = ft.ux_id ? actionsByUxId.get(ft.ux_id) : null;
      const compId = ft.component_id || act?.component_id || null;
      const comp = compId ? compById.get(compId) : null;
      return {
        scope: 'control',
        inferred: false,
        uxId: ft.ux_id || null,
        uxLabel: act ? cleanText(act.label) : (ft.ux_id || ''),
        componentId: compId,
        componentName: comp ? cleanText(comp.name) : (act ? cleanText(act.component_name) : ''),
        relatedComponentIds: [],
        relatedComponents: [],
        targetLabel: act ? cleanText(act.label) : (ft.ux_id || '指定控件'),
      };
    }
    if (ft.scope === 'component') {
      const comp = ft.component_id ? compById.get(ft.component_id) : null;
      return {
        scope: 'component',
        inferred: false,
        uxId: null,
        uxLabel: '',
        componentId: ft.component_id || null,
        componentName: comp ? cleanText(comp.name) : (ft.component_id || ''),
        relatedComponentIds: [],
        relatedComponents: [],
        targetLabel: comp ? cleanText(comp.name) : (ft.component_id || '指定组件'),
      };
    }
    const relIds = (ft.related_components || []).filter(Boolean);
    const rel = relIds.map((cid) => cleanText(compById.get(cid)?.name || cid));
    return {
      scope: 'scene',
      inferred: false,
      uxId: null,
      uxLabel: '',
      componentId: null,
      componentName: '',
      relatedComponentIds: relIds,
      relatedComponents: rel,
      targetLabel: rel.length ? `跨组件：${rel.join(' × ')}` : '页面整体',
    };
  }

  // Legacy trace auto-inference:
  // 1) via_ux_id belonging to the same scene -> control
  if (fr?.via_ux_id) {
    const act = actionsByUxId.get(fr.via_ux_id);
    if (act && act.scene_id === fr.scene_id) {
      return {
        scope: 'control',
        inferred: true,
        uxId: act.ux_id,
        uxLabel: cleanText(act.label),
        componentId: act.component_id,
        componentName: cleanText(act.component_name),
        relatedComponents: [],
        targetLabel: cleanText(act.label),
      };
    }
  }

  // 2) focus_bbox spatial overlap with scene component bbox -> component
  if (Array.isArray(fr?.focus_bbox) && comps.length) {
    let bestComp = null;
    let bestScore = 0;
    const fArea = Math.max(1e-6, fr.focus_bbox[2] * fr.focus_bbox[3]);
    for (const c of comps) {
      if (!Array.isArray(c.bbox)) continue;
      const ov = bboxOverlapArea(fr.focus_bbox, c.bbox);
      const score = ov / fArea;
      if (score > bestScore && score >= 0.25) {
        bestScore = score;
        bestComp = c;
      }
    }
    if (bestComp) {
      return {
        scope: 'component',
        inferred: true,
        uxId: null,
        uxLabel: '',
        componentId: bestComp.id,
        componentName: cleanText(bestComp.name),
        relatedComponents: [],
        targetLabel: cleanText(bestComp.name),
      };
    }
  }

  // 3) focus_scope / visual_delta keys matching a component id or name -> component
  const scopeTokens = [fr?.focus_scope || '', ...Object.keys(fr?.visual_delta?.changed || {}), ...Object.keys(fr?.visual_delta?.added || {})]
    .join(' ').toLowerCase();
  if (scopeTokens && comps.length) {
    const hit = comps.find((c) => {
      const cid = (c.id || '').toLowerCase();
      return cid.length >= 3 && scopeTokens.includes(cid);
    });
    if (hit) {
      return {
        scope: 'component',
        inferred: true,
        uxId: null,
        uxLabel: '',
        componentId: hit.id,
        componentName: cleanText(hit.name),
        relatedComponents: [],
        targetLabel: cleanText(hit.name),
      };
    }
  }

  // 4) Fallback -> scene overall
  return {
    scope: 'scene',
    inferred: true,
    uxId: null,
    uxLabel: '',
    componentId: null,
    componentName: '',
    relatedComponents: [],
    targetLabel: '页面整体',
  };
}

export function buildDomainIndex(data) {
  const graph = data.ontology || {};
  const scenes = graph.scenes || [];
  const val = data.ontology_validation || {
    errors: [],
    warnings_detail: [],
    coverage: {},
    next_leaf_targets: [],
  };
  const patterns = data.patterns || {};
  const byId = new Map(scenes.map((s) => [s.id, s]));

  const actionsByUxId = new Map();
  const allUxItems = [];
  for (const s of scenes) {
    for (const c of s.components || []) {
      for (const a of c.affordances || []) {
        const entry = { ...a, scene_id: s.id, scene_name: s.name, component_id: c.id, component_name: c.name };
        if (a.ux_id) actionsByUxId.set(a.ux_id, entry);
        allUxItems.push(entry);
      }
    }
  }

  const allTraces = (data.traces || []).filter((t) => (t.doc?.frames || []).length > 0);
  const validTraces = allTraces.filter((t) => !(t.validation?.errors || []).length);
  const edges = buildEdges(graph, scenes, byId);
  const warningsByScene = groupWarnings(val.warnings_detail || []);
  const clusters = computeClusters(scenes, byId);

  const traceMetaMap = new Map();
  const globalFrictionByScene = new Map();
  const issues = [];
  const issuesByScene = new Map();
  const issuesByComponent = new Map();

  for (const t of allTraces) {
    const meta = summarizeTrace(t, byId);
    traceMetaMap.set(t.run_id, meta);
  }

  const appUrl = graph.app_url;
  const productTraces = validTraces.filter((t) => !t.doc?.app_url || !appUrl || t.doc.app_url === appUrl);
  const aggSourceTraces = productTraces.length ? productTraces : validTraces;

  for (const t of aggSourceTraces) {
    const meta = traceMetaMap.get(t.run_id);
    const frames = t.doc?.frames || [];
    frames.forEach((fr, idx) => {
      const sid = fr.scene_id;
      if (!sid) return;
      if (!globalFrictionByScene.has(sid)) {
        globalFrictionByScene.set(sid, {
          totalFrames: 0,
          smooth: 0,
          hesitation: 0,
          mismatch: 0,
          frustrated: 0,
          problemCount: 0,
          maxFriction: 'smooth',
          traceIds: new Set(),
        });
      }
      const agg = globalFrictionByScene.get(sid);
      agg.totalFrames += 1;
      agg.traceIds.add(t.run_id);
      const fc = frameFriction(fr);
      if (fc && agg[fc] !== undefined) {
        agg[fc] += 1;
        if (fc === 'mismatch' || fc === 'frustrated') agg.problemCount += 1;
        if ((FRICTION_RANK[fc] || 0) > (FRICTION_RANK[agg.maxFriction] || 0)) agg.maxFriction = fc;
      }

      if (isProblemFriction(fc)) {
        const resolved = t.resolved?.[fr.frame_id] || null;
        const cog = fr.cognition_delta || fr.situated_cognition || {};
        const attr = resolveFrictionTarget(byId, actionsByUxId, fr);
        const issue = {
          id: `${t.run_id}::${fr.frame_id}`,
          traceId: t.run_id,
          traceTitle: meta?.displayTitle || t.run_id,
          frameId: fr.frame_id,
          frameIdx: idx,
          sceneId: sid,
          sceneName: cleanText(byId.get(sid)?.name || sid),
          friction: fc,
          ...attr,
          expectation: cleanText(cog.expectation || resolved?.situated_cognition?.expectation || ''),
          visualFocus: cleanText(fr.visual_focus || Object.values(fr.visual_delta?.changed || {})[0] || Object.values(fr.visual_delta?.added || {})[0] || ''),
          nextIntent: cleanText(cog.next_intent || ''),
          imagePath: fr.image_path || '',
          viewport: resolved?.viewport || fr.viewport || '',
          focusBbox: fr.focus_bbox || null,
          violatedInvariants: fr.ontology_diff?.violated_invariants || [],
        };
        issues.push(issue);
        if (!issuesByScene.has(sid)) issuesByScene.set(sid, []);
        issuesByScene.get(sid).push(issue);
        const touchedCompIds = new Set();
        if (attr.componentId) touchedCompIds.add(attr.componentId);
        for (const rcid of (attr.relatedComponentIds || [])) touchedCompIds.add(rcid);
        for (const cid of touchedCompIds) {
          const ck = `${sid}::${cid}`;
          if (!issuesByComponent.has(ck)) issuesByComponent.set(ck, []);
          issuesByComponent.get(ck).push(issue);
        }
      }
    });
  }

  const sortIssues = (arr) => arr.sort((a, b) => (FRICTION_RANK[b.friction] || 0) - (FRICTION_RANK[a.friction] || 0));
  sortIssues(issues);
  for (const arr of issuesByScene.values()) sortIssues(arr);
  for (const arr of issuesByComponent.values()) sortIssues(arr);

  const sceneCoverageRows = scenes.map((s) => {
    const uxCount = (s.components || []).reduce((acc, c) => acc + (c.affordances || []).length, 0);
    const warns = warningsByScene.get(s.id) || [];
    const heat = globalFrictionByScene.get(s.id) || null;
    return {
      scene: s,
      uxCount,
      warnCount: warns.length,
      traceCount: heat ? heat.traceIds.size : 0,
      frameCount: heat ? heat.totalFrames : 0,
      problemCount: heat ? heat.problemCount : 0,
      maxFriction: heat ? heat.maxFriction : 'smooth',
    };
  });

  const probes = Array.isArray(data.probes) ? data.probes : [];
  const visualDiffs = Array.isArray(data.visual_diffs) ? data.visual_diffs : [];
  const totalProbeHardDefects = probes.reduce((acc, p) => {
    const s = p?.report?.summary;
    return acc + (typeof s?.hard_defect_count === 'number' ? s.hard_defect_count : (p?.report?.hard_defects?.length || 0));
  }, 0);
  const totalProbeAdvisory = probes.reduce((acc, p) => {
    const s = p?.report?.summary;
    return acc + (typeof s?.advisory_count === 'number' ? s.advisory_count : (p?.report?.advisory?.length || 0));
  }, 0);
  const totalVisualComparable = visualDiffs.reduce((acc, v) => {
    const s = v?.report?.summary;
    return acc + (typeof s?.comparable === 'number' ? s.comparable : 0);
  }, 0);
  const reviewsAggregate = data.reviews_aggregate || {
    reviews: [],
    summary: { reviews_count: 0, unique_agents: [], annotations_count: 0, findings_count: 0, active_findings_count: 0, prd_feedback_count: 0, consensus_count: 0, conflict_count: 0 },
    layer_verdicts: {},
    matrix: {},
    targets: [],
    consensus: [],
    conflicts: [],
    findings: [],
    annotations: [],
    prd_feedback: [],
    optimization_queue: [],
  };
  const knowledge = data.knowledge || { layers: [], dimensions: [], modes: [], tactics: [] };
  const prd = data.prd || null;
  const prdCheck = data.prd_check || null;

  return {
    raw: data,
    graph,
    scenes,
    flows: graph.guide_flows || [],
    val,
    patterns,
    knowledge,
    prd,
    prdCheck,
    reviewsAggregate,
    byId,
    actionsByUxId,
    allUxItems,
    allTraces,
    validTraces,
    edges,
    warningsByScene,
    clusters,
    traceMetaMap,
    globalFrictionByScene,
    issues,
    issuesByScene,
    issuesByComponent,
    sceneCoverageRows,
    probes,
    visualDiffs,
    totalProbeHardDefects,
    totalProbeAdvisory,
    totalVisualComparable,
  };
}

function buildEdges(graph, scenes, byId) {
  const list = [];
  const seen = new Set();
  const add = (from, to, trigger, reversible = true, via = null) => {
    if (!from || !to || from === to || !byId.has(from) || !byId.has(to)) return;
    const key = `${from}->${to}::${trigger}`;
    if (seen.has(key)) return;
    seen.add(key);
    list.push({ from, to, trigger: trigger || '进入', reversible: reversible !== false, via });
  };
  for (const t of graph.transitions || []) add(t.from, t.to, t.trigger, t.reversible, t.via_ux_id);
  for (const s of scenes) {
    for (const c of s.components || []) {
      for (const a of c.affordances || []) {
        if (a.leads_to) add(s.id, a.leads_to, a.label, true, a.ux_id);
      }
    }
    if (s.parent_id && s.entry_trigger) add(s.parent_id, s.id, s.entry_trigger, true, null);
  }
  return list;
}

function groupWarnings(list) {
  const map = new Map();
  for (const w of list) {
    if (!w.scene_id) continue;
    if (!map.has(w.scene_id)) map.set(w.scene_id, []);
    map.get(w.scene_id).push(w);
  }
  return map;
}

function computeClusters(scenes, byId) {
  const roots = scenes.filter((s) => s.depth === 0 && !s.parent_id);
  if (!roots.length) return [{ id: 'all', title: '产品全部场景', scenes }];
  const rootFor = (s) => {
    let cur = s;
    const guard = new Set();
    while (cur && cur.parent_id && !guard.has(cur.id)) {
      guard.add(cur.id);
      const p = byId.get(cur.parent_id);
      if (!p) break;
      cur = p;
    }
    return roots.some((r) => r.id === cur?.id) ? cur.id : roots[0].id;
  };
  const buckets = new Map(roots.map((r) => [r.id, []]));
  for (const s of scenes) buckets.get(rootFor(s)).push(s);
  return roots
    .map((r) => ({ id: r.id, title: `${r.name} 生态`, scenes: buckets.get(r.id) || [] }))
    .filter((c) => c.scenes.length > 0);
}

const RUN_TOPIC_HINTS = [
  [/gif/i, 'GIF 动效与重合成'],
  [/canvas/i, '无限画布与衍生'],
  [/entit/i, '分组与精选集管理'],
  [/spine/i, '核心主链路'],
  [/leaf/i, '边缘与子面板'],
  [/meta/i, '元信息与参数复现'],
  [/pin/i, '卡片收藏与状态'],
  [/resynth/i, '服务端重处理'],
  [/final/i, '终态回归核验'],
  [/self-walkthrough/i, 'Atlas 自检'],
];

function summarizeTrace(trace, byId) {
  const frames = trace.doc?.frames || [];
  const fc = trace.validation?.summary?.friction_counts || {};
  const smooth = fc.smooth || 0;
  const hesitation = fc.hesitation || 0;
  const mismatch = fc.mismatch || 0;
  const frustrated = fc.frustrated || 0;
  const labeledTotal = smooth + hesitation + mismatch + frustrated;
  const problemCount = mismatch + frustrated;
  const isRecheck = /recheck/i.test(trace.run_id);

  let displayTitle = trace.doc?.title ? cleanText(trace.doc.title) : '';
  if (!displayTitle) {
    const hint = RUN_TOPIC_HINTS.find(([re]) => re.test(trace.run_id));
    if (hint) {
      displayTitle = `${hint[1]}${isRecheck ? ' · 复测' : '走查'}`;
    } else if (trace.doc?.goal) {
      const g = cleanText(trace.doc.goal);
      displayTitle = g.length > 20 ? `${g.slice(0, 19)}…` : g;
    } else {
      const uniqueNames = [];
      for (const fr of frames) {
        const n = byId.get(fr.scene_id)?.name;
        if (n && !uniqueNames.includes(n)) uniqueNames.push(cleanText(n));
        if (uniqueNames.length >= 2) break;
      }
      displayTitle = uniqueNames.length ? `${uniqueNames.join(' → ')}${isRecheck ? ' · 复测' : ''}` : trace.run_id;
    }
  }

  const visitedScenes = [];
  for (const fr of frames) {
    if (fr.scene_id && !visitedScenes.includes(fr.scene_id)) visitedScenes.push(fr.scene_id);
  }

  return {
    runId: trace.run_id,
    displayTitle,
    isRecheck,
    frameCount: frames.length,
    frictionCounts: { smooth, hesitation, mismatch, frustrated },
    labeledTotal,
    hasFrictionData: labeledTotal > 0,
    problemCount,
    hesitationCount: hesitation,
    visitedScenes,
  };
}

export function describeFrame(domain, fr, idx) {
  const sceneName = cleanText(domain.byId.get(fr.scene_id)?.name || fr.scene_id || `帧 ${idx + 1}`);
  const fc = frameFriction(fr) || 'smooth';
  const via = fr.via_ux_id ? domain.actionsByUxId.get(fr.via_ux_id) : null;
  let sublabel = '';
  if (via?.label) {
    sublabel = cleanText(via.label);
  } else if (fr.focus_scope && fr.focus_scope !== 'baseline' && fr.focus_scope !== fr.scene_id) {
    sublabel = cleanText(fr.focus_scope.replace(/^[^.]+\./, ''));
  } else if (fr.visual_focus) {
    const vf = cleanText(fr.visual_focus);
    sublabel = vf.length > 16 ? `${vf.slice(0, 15)}…` : vf;
  } else if (fr.frame_id) {
    sublabel = fr.frame_id;
  }
  return {
    sceneName,
    sublabel,
    friction: fc,
    isWaypoint: fr.frame_type === 'waypoint',
    isProblem: fc === 'mismatch' || fc === 'frustrated' || fc === 'hesitation',
  };
}

export function searchDomain(domain, rawQuery) {
  const q = (rawQuery || '').trim();
  const lower = q.toLowerCase();
  if (!lower) {
    return {
      query: '',
      totalHits: 0,
      shortcuts: [],
      affordances: [],
      scenes: [],
      flows: [],
      matchedSceneIds: new Set(domain.scenes.map((s) => s.id)),
    };
  }

  const isSingleAscii = /^[a-z0-9]$/i.test(q);
  const shortcuts = [];
  const affordances = [];
  const scenes = [];
  const flows = [];
  const matchedSceneIds = new Set();

  for (const item of domain.allUxItems) {
    const sc = (item.shortcut || '').trim();
    if (sc) {
      const scLower = sc.toLowerCase();
      const tokens = scLower.split(/[\s/,+]+/).filter(Boolean);
      if (scLower === lower || tokens.includes(lower)) {
        shortcuts.push(item);
        matchedSceneIds.add(item.scene_id);
        continue;
      }
    }
    if (!isSingleAscii) {
      if ((item.label || '').toLowerCase().includes(lower) || (item.component_name || '').toLowerCase().includes(lower)) {
        affordances.push(item);
        matchedSceneIds.add(item.scene_id);
      }
    }
  }

  for (const s of domain.scenes) {
    const nameHit = s.name.toLowerCase().includes(lower);
    const idHit = !isSingleAscii && s.id.toLowerCase().includes(lower);
    const needHit = !isSingleAscii && (s.hosts_needs || []).some((n) => (n.summary || '').toLowerCase().includes(lower));
    if (nameHit || idHit || needHit) {
      scenes.push(s);
      matchedSceneIds.add(s.id);
    }
  }

  if (!isSingleAscii) {
    domain.flows.forEach((fl, idx) => {
      if ((fl.title || '').toLowerCase().includes(lower) || (fl.goal || '').toLowerCase().includes(lower)) {
        flows.push({ flow: fl, index: idx });
        (fl.steps || []).forEach((sid) => matchedSceneIds.add(sid));
      }
    });
  }

  const totalHits = shortcuts.length + affordances.length + scenes.length + flows.length;
  return { query: q, totalHits, shortcuts, affordances, scenes, flows, matchedSceneIds };
}

export function guessDefaultDiffPair(validTraces) {
  const candidates = [];
  for (const t of validTraces) {
    if (!t.run_id.includes('recheck')) continue;
    const basePrefix = t.run_id.replace(/-recheck.*$/, '');
    const oldMatch = validTraces.find((x) => x.run_id !== t.run_id && x.run_id.startsWith(basePrefix));
    if (oldMatch) {
      const exactBonus = oldMatch.run_id === basePrefix ? 500 : 0;
      const fc = oldMatch.validation?.summary?.friction_counts || {};
      const score = exactBonus
        + ((fc.frustrated || 0) * 5 + (fc.mismatch || 0) * 3 + (fc.hesitation || 0)) * 10
        + (oldMatch.doc?.frames?.length || 0);
      candidates.push({ oldId: oldMatch.run_id, newId: t.run_id, score });
    }
  }
  if (candidates.length) {
    candidates.sort((a, b) => b.score - a.score);
    return { oldId: candidates[0].oldId, newId: candidates[0].newId };
  }
  const ids = validTraces.map((t) => t.run_id);
  return { oldId: ids[0] || '', newId: ids[1] || ids[0] || '' };
}

export function parseDiffScope(domain, rawScope) {
  const parts = String(rawScope || '').split('::');
  const sceneId = parts[0] || '';
  const viewport = parts[1] || '';
  const focus = parts[2] || '';
  const sceneName = cleanText(domain.byId.get(sceneId)?.name || sceneId);
  return { sceneId, sceneName, viewport, focus, raw: rawScope };
}

export function formatAssertionKey(domain, ak) {
  const [rulePart, slug] = String(ak || '').split('__');
  const [pid, rno] = (rulePart || '').split('.');
  const pat = domain.patterns[pid];
  if (pat) return `${cleanText(pat.title)}${rno ? ` #${rno}` : ''}${slug ? ` · ${slug}` : ''}`;
  return ak;
}

export function summarizeDiffChange(change) {
  const bits = [];
  if (change.friction?.before !== change.friction?.after) {
    const b = FRICTION_LABEL[change.friction?.before] || change.friction?.before || '未标';
    const a = FRICTION_LABEL[change.friction?.after] || change.friction?.after || '未标';
    bits.push(`摩擦由「${b}」变为「${a}」`);
  }
  const flips = Object.values(change.assertion_flips || {});
  const fixedFlips = flips.filter((f) => !f.before && f.after).length;
  const brokenFlips = flips.filter((f) => f.before && !f.after).length;
  if (fixedFlips) bits.push(`${fixedFlips} 项断言转为满足`);
  if (brokenFlips) bits.push(`${brokenFlips} 项断言退化为违背`);
  if ((change.resolved_invariants || []).length) bits.push(`修复 ${change.resolved_invariants.length} 项不变量违背`);
  if ((change.new_invariants || []).length) bits.push(`新增 ${change.new_invariants.length} 项不变量违背`);
  if (!bits.length) return DIFF_STATUS_LABEL[change.status] || '检测到状态变化';
  return bits.join('；');
}

export function groupUntestedScopes(domain, notRetestedObj, oldTrace) {
  const frameMap = new Map((oldTrace?.doc?.frames || []).map((f) => [f.frame_id, f]));
  const byScene = new Map();
  for (const [rawScope, fid] of Object.entries(notRetestedObj || {})) {
    const sc = parseDiffScope(domain, rawScope);
    const oldF = frameMap.get(fid) || null;
    const fc = frameFriction(oldF) || 'smooth';
    const violated = (oldF?.ontology_diff?.violated_invariants || []).length > 0;
    const highRisk = fc === 'mismatch' || fc === 'frustrated' || violated;
    if (!byScene.has(sc.sceneId)) {
      byScene.set(sc.sceneId, {
        sceneId: sc.sceneId,
        sceneName: sc.sceneName,
        highRiskCount: 0,
        items: [],
      });
    }
    const g = byScene.get(sc.sceneId);
    if (highRisk) g.highRiskCount += 1;
    g.items.push({ rawScope, frameId: fid, viewport: sc.viewport, focus: sc.focus, friction: fc, highRisk });
  }
  return Array.from(byScene.values()).sort((a, b) => b.highRiskCount - a.highRiskCount || b.items.length - a.items.length);
}

export function buildDevContext({ title, sceneId, scope, targetLabel = '', uxIds = [], assertions = [], warnings = [], imagePath = '', traceId = '', frameId = '' }) {
  const lines = [`## UX Atlas 定位上下文：${cleanText(title || sceneId || '未命名')}`];
  if (sceneId) lines.push(`- scene_id: \`${sceneId}\``);
  if (targetLabel) lines.push(`- friction_target: ${targetLabel}`);
  if (scope) lines.push(`- scope: \`${scope}\``);
  if (traceId) lines.push(`- trace: \`${traceId}\`${frameId ? ` (frame: \`${frameId}\`)` : ''}`);
  if (uxIds.length) lines.push(`- ux_ids: ${uxIds.map((u) => `\`${u}\``).join(', ')}`);
  if (assertions.length) lines.push(`- assertions: ${assertions.join('; ')}`);
  if (warnings.length) lines.push(`- warnings: ${warnings.join('; ')}`);
  if (imagePath) lines.push(`- screenshot: \`${imagePath}\``);
  return lines.join('\n');
}
