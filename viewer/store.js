/**
 * Reactive UI State Machine for UX Atlas v6.
 * Delegates all static graph/trace/search indexing to pure domain.js.
 * Manages explicit overlay states (none | flow | trace | heatmap), return stack, and URL hash sync.
 */

import { isMobile, copyText } from './ui.js';
import { buildDomainIndex, searchDomain, guessDefaultDiffPair, describeFrame } from './domain.js';

export class AtlasStore {
  constructor(data, { projects = [], activeProjectId = null } = {}) {
    this._listeners = new Set();
    this._toastTimer = null;
    this._initialized = false;
    this.projects = Array.isArray(projects) ? projects : [];
    this.activeProjectId = activeProjectId || data?.project_id || null;
    this.loadPayload(data);
  }

  setProjects(projects, activeProjectId) {
    this.projects = Array.isArray(projects) ? projects : [];
    if (activeProjectId !== undefined) this.activeProjectId = activeProjectId;
  }

  loadPayload(data, { resetSelection = false } = {}) {
    this.raw = data;
    this.domain = buildDomainIndex(data);
    if (data?.project_id) this.activeProjectId = data.project_id;

    if (!this._initialized || resetSelection) {
      if (!this._initialized) {
        this.mode = 'map';
        this.lens = 'guide';
        this.showHotspots = true;
        this.mapRailCollapsed = isMobile() || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('embed') === '1');
        this.studioRailHidden = false;
      }
      this.selectedSceneId = this.scenes[0]?.id || null;
      this.searchQuery = '';
      this.studioSearchQuery = '';
      this.mapZoom = 1;
      this.mapOverlay = { type: 'none', flowIdx: null, traceId: null };
      this.flowStepIdx = 0;
      this.slideIdx = 0;
      this.breadcrumbs = this.selectedSceneId ? [this.selectedSceneId] : [];
      this.traceIdx = 0;
      this.frameIdx = 0;
      this.journeysSubTab = 'replay'; // 'replay' | 'issues'
      this.issueFrictionFilter = 'all';
      this.issueScopeFilter = 'all';
      this.issueSceneFilter = 'all';
      this.showInspectorIssues = false;
      this.needsMapScroll = true;
      this.resolvedMode = false;
      this.onlyProblemFrames = false;
      this.returnTo = null;
      this.diffFilter = 'all';
      this.auditSubTab = 'diff';
      this.uxFilterQuery = '';
      this.probeIdx = 0;
      this.probeTierFilter = 'all';
      this.probeEngineFilter = 'all';
      this.visualDiffIdx = 0;
      this.visualBindingId = null;
      this.visualCompareMode = 'side-by-side';
      this.visualSliderPos = 50;
      this.visualCriteriaChecks = {};
      this.reviewLayerFilter = 'all';
      this.reviewDimFilter = 'all';
      this.reviewAgentFilter = 'all';
      this.reviewPersonaFilter = 'all';
      this.reviewSubTab = 'queue'; // 'queue' | 'targets' | 'prd'
      this.selectedFindingKey = null;
      this.showDismissedReviews = false;
      this._spaceLastMode = { explore: 'map', decide: 'reviews', evolve: 'audit' };
      this._onConflictReload = null;
      this._initialized = true;
    } else if (!this.byId.has(this.selectedSceneId)) {
      this.selectedSceneId = this.scenes[0]?.id || null;
      this.breadcrumbs = this.selectedSceneId ? [this.selectedSceneId] : [];
    }

    this.hoveredSceneId = null;
    this.selectedCompId = null;
    this.hoveredCompId = null;

    const pair = guessDefaultDiffPair(this.validTraces);
    if (!this.diffOldId || !this.validTraces.some((t) => t.run_id === this.diffOldId)) this.diffOldId = pair.oldId;
    if (!this.diffNewId || !this.validTraces.some((t) => t.run_id === this.diffNewId)) this.diffNewId = pair.newId;
    this.diffResult = null;
    this.diffLoading = false;
    this.diffError = null;

    this.lightbox = null;
    this.helpOpen = false;
    this.toastMsg = '';
  }

  subscribe(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  emit(scope = 'all') {
    for (const fn of this._listeners) fn(scope);
  }

  /* ===== Domain Delegation Getters ===== */

  get graph() { return this.domain.graph; }
  get scenes() { return this.domain.scenes; }
  get flows() { return this.domain.flows; }
  get val() { return this.domain.val; }
  get patterns() { return this.domain.patterns; }
  get byId() { return this.domain.byId; }
  get actionsByUxId() { return this.domain.actionsByUxId; }
  get allTraces() { return this.domain.allTraces; }
  get validTraces() { return this.domain.validTraces; }
  get edges() { return this.domain.edges; }
  get warningsByScene() { return this.domain.warningsByScene; }
  get clusters() { return this.domain.clusters; }
  get traceMetaMap() { return this.domain.traceMetaMap; }
  get globalFrictionByScene() { return this.domain.globalFrictionByScene; }
  get issues() { return this.domain.issues; }
  get issuesByScene() { return this.domain.issuesByScene; }
  get issuesByComponent() { return this.domain.issuesByComponent; }
  get sceneCoverageRows() { return this.domain.sceneCoverageRows; }
  get probes() { return this.domain.probes; }
  get visualDiffs() { return this.domain.visualDiffs; }
  get totalProbeHardDefects() { return this.domain.totalProbeHardDefects; }
  get totalProbeAdvisory() { return this.domain.totalProbeAdvisory; }
  get totalVisualComparable() { return this.domain.totalVisualComparable; }
  get reviewsAggregate() { return this.domain.reviewsAggregate; }
  get knowledge() { return this.domain.knowledge; }
  get prd() { return this.domain.prd; }
  get prdCheck() { return this.domain.prdCheck; }

  get space() {
    if (this.mode === 'reviews') return 'decide';
    if (['audit', 'probes', 'visual-diff', 'flywheel'].includes(this.mode)) return 'evolve';
    return 'explore';
  }

  get currentProbe() {
    const list = this.probes;
    if (!list.length) return null;
    if (this.probeIdx >= list.length) this.probeIdx = 0;
    return list[this.probeIdx];
  }

  get currentVisualDiff() {
    const list = this.visualDiffs;
    if (!list.length) return null;
    if (this.visualDiffIdx >= list.length) this.visualDiffIdx = 0;
    return list[this.visualDiffIdx];
  }

  /* ===== UI Derived Getters ===== */

  get activeFlowIdx() { return this.mapOverlay.type === 'flow' ? this.mapOverlay.flowIdx : null; }
  get activeFlow() { return this.activeFlowIdx !== null ? this.flows[this.activeFlowIdx] : null; }
  get overlayTraceId() { return this.mapOverlay.type === 'trace' ? this.mapOverlay.traceId : null; }
  get overlayTrace() { return this.overlayTraceId ? (this.allTraces.find((t) => t.run_id === this.overlayTraceId) || null) : null; }
  get heatmapActive() { return this.mapOverlay.type === 'heatmap'; }
  get currentScene() { return this.byId.get(this.selectedSceneId) || this.scenes[0] || null; }

  get visibleTraces() {
    if (this.lens === 'audit') return this.allTraces;
    const appUrl = this.graph.app_url;
    const filtered = this.validTraces.filter((t) => (!t.doc?.app_url || !appUrl || t.doc.app_url === appUrl));
    return filtered.length ? filtered : this.validTraces;
  }

  get currentTrace() {
    const list = this.visibleTraces;
    if (!list.length) return null;
    if (this.traceIdx >= list.length) this.traceIdx = 0;
    return list[this.traceIdx];
  }

  get currentFrames() { return this.currentTrace?.doc?.frames || []; }

  get replay() {
    const rows = this.currentFrames.map((fr, idx) => ({ fr, idx, desc: describeFrame(this.domain, fr, idx) }));
    const problems = rows.filter(row => row.desc.isProblem);
    const visible = this.onlyProblemFrames ? problems : rows;
    const position = Math.max(0, visible.findIndex(row => row.idx === this.frameIdx));
    return { visible, position, current: visible[position] ?? null, problemTotal: problems.length };
  }

  get currentFrame() {
    return this.replay.current?.fr ?? null;
  }

  stepFrame(direction) {
    const { visible, position } = this.replay;
    const neighbor = visible[position + direction];
    if (neighbor) this.selectFrame(neighbor.idx);
  }

  get isFlowDetached() {
    if (!this.activeFlow) return false;
    return this.activeFlow.steps[this.flowStepIdx] !== this.selectedSceneId;
  }

  get currentExample() {
    if (this.mode !== 'studio' || !this.activeFlow || this.isFlowDetached) return null;
    return this.activeFlow.examples?.[this.flowStepIdx] || null;
  }

  get searchResults() {
    return searchDomain(this.domain, this.searchQuery);
  }

  get matchedSceneIds() {
    return this.searchResults.matchedSceneIds;
  }

  /* ===== State Mutations ===== */

  toast(msg) {
    this.toastMsg = msg;
    this.emit('toast');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastMsg = '';
      this.emit('toast');
    }, 2200);
  }

  async copyDevContext(text, label = '已复制研发定位上下文') {
    const ok = await copyText(text);
    this.toast(ok ? label : '复制失败，请检查浏览器剪贴板权限');
  }

  setMode(mode) {
    if (mode === 'audit' && this.lens !== 'audit') this.lens = 'audit';
    if (mode !== 'journeys') this.returnTo = null;
    this.mode = mode;
    if (this._spaceLastMode) this._spaceLastMode[this.space] = mode;
    if (mode === 'map') this.needsMapScroll = true;
    if (mode === 'journeys' && this.currentFrame) this.selectedSceneId = this.currentFrame.scene_id;
    if (mode === 'audit' && !this.diffResult && !this.diffLoading && this.diffOldId && this.diffNewId) {
      this.loadDiff();
    }
    this.emit('all');
  }

  setSpace(space) {
    const fallback = { explore: 'map', decide: 'reviews', evolve: 'audit' };
    const nextMode = (this._spaceLastMode && this._spaceLastMode[space]) || fallback[space] || 'map';
    this.setMode(nextMode);
  }

  selectFinding(key) {
    this.selectedFindingKey = key;
    this.emit('all');
  }

  setLens(lens) {
    this.lens = lens;
    if (lens === 'guide' && this.mode === 'audit') this.mode = 'map';
    if (lens === 'audit') {
      if (this.mapOverlay.type === 'flow') this.mapOverlay = { type: 'none', flowIdx: null, traceId: null };
      if (!this.diffResult && !this.diffLoading && this.diffOldId && this.diffNewId) this.loadDiff();
    }
    this.emit('all');
  }

  selectScene(id, { pushCrumb = false, enterStudio = false, compId = null, scrollMap = false } = {}) {
    if (!this.byId.has(id)) return;
    if (this.selectedSceneId !== id) this.showInspectorIssues = false;
    this.selectedSceneId = id;
    this.selectedCompId = compId;
    this.hoveredCompId = null;
    if (scrollMap) this.needsMapScroll = true;
    if (pushCrumb) {
      if (this.breadcrumbs[this.breadcrumbs.length - 1] !== id) this.breadcrumbs.push(id);
    } else if (!this.breadcrumbs.includes(id)) {
      this.breadcrumbs = [id];
    } else {
      this.breadcrumbs = this.breadcrumbs.slice(0, this.breadcrumbs.indexOf(id) + 1);
    }
    if (enterStudio) this.mode = 'studio';
    this.emit('all');
  }

  toggleInspectorIssues() {
    this.showInspectorIssues = !this.showInspectorIssues;
    this.emit('all');
  }

  setJourneysSubTab(tab) {
    this.journeysSubTab = tab;
    this.emit('all');
  }

  setIssueFilter(kind, value) {
    if (kind === 'friction') this.issueFrictionFilter = value;
    else if (kind === 'scope') this.issueScopeFilter = value;
    else if (kind === 'scene') this.issueSceneFilter = value;
    this.emit('all');
  }

  setHoveredScene(id) {
    if (this.hoveredSceneId === id) return;
    this.hoveredSceneId = id;
    this.emit('map-edges');
  }

  toggleComp(cid) {
    this.selectedCompId = this.selectedCompId === cid ? null : cid;
    this.emit('all');
  }

  clearComp() {
    this.selectedCompId = null;
    this.emit('all');
  }

  setSearchQuery(q) {
    this.searchQuery = q;
    this.emit('map-search');
  }

  setStudioSearchQuery(q) {
    this.studioSearchQuery = q;
    this.emit('studio-rail');
  }

  setUxFilterQuery(q) {
    this.uxFilterQuery = q;
    this.emit('audit-ux');
  }

  setMapZoom(z) {
    this.mapZoom = z;
    this.emit('all');
  }

  toggleMapRail() {
    this.mapRailCollapsed = !this.mapRailCollapsed;
    this.emit('all');
  }

  toggleStudioRail() {
    this.studioRailHidden = !this.studioRailHidden;
    this.emit('all');
  }

  toggleHotspots() {
    this.showHotspots = !this.showHotspots;
    this.emit('all');
  }

  /* ===== Explicit Map Overlay State Machine ===== */

  startFlow(idx, jumpToStudio = true) {
    const fl = this.flows[idx];
    if (!fl) return;
    this.mapOverlay = { type: 'flow', flowIdx: idx, traceId: null };
    this.flowStepIdx = 0;
    this.slideIdx = 0;
    const firstId = fl.steps[0];
    this.selectedSceneId = firstId;
    this.selectedCompId = null;
    this.breadcrumbs = [firstId];
    if (jumpToStudio) this.mode = 'studio';
    this.emit('all');
  }

  seekFlowStep(stepIdx) {
    const fl = this.activeFlow;
    if (!fl || stepIdx < 0 || stepIdx >= fl.steps.length) return;
    this.flowStepIdx = stepIdx;
    this.slideIdx = 0;
    const sid = fl.steps[stepIdx];
    this.selectedSceneId = sid;
    this.selectedCompId = null;
    this.breadcrumbs = fl.steps.slice(0, stepIdx + 1);
    this.emit('all');
  }

  endFlow() {
    if (this.mapOverlay.type === 'flow') this.mapOverlay = { type: 'none', flowIdx: null, traceId: null };
    this.slideIdx = 0;
    this.emit('all');
  }

  highlightTraceOnMap(runId) {
    this.mapOverlay = { type: 'trace', flowIdx: null, traceId: runId };
    this.mode = 'map';
    this.needsMapScroll = true;
    const tr = this.overlayTrace;
    const firstScene = tr?.doc?.frames?.[0]?.scene_id;
    if (firstScene && this.byId.has(firstScene)) this.selectedSceneId = firstScene;
    this.emit('all');
  }

  toggleHeatmap() {
    this.mapOverlay = this.heatmapActive
      ? { type: 'none', flowIdx: null, traceId: null }
      : { type: 'heatmap', flowIdx: null, traceId: null };
    this.emit('all');
  }

  clearMapOverlay() {
    this.mapOverlay = { type: 'none', flowIdx: null, traceId: null };
    this.emit('all');
  }

  stepSlide(delta) {
    const ex = this.currentExample;
    if (!ex) return false;
    const next = this.slideIdx + delta;
    if (next < 0 || next >= ex.images.length) return false;
    this.slideIdx = next;
    this.emit('all');
    return true;
  }

  /* ===== Journeys & Audit ===== */

  selectTrace(idx) {
    this.traceIdx = idx;
    this.frameIdx = 0;
    this.onlyProblemFrames = false;
    this.journeysSubTab = 'replay';
    this.returnTo = null;
    this.emit('all');
  }

  selectFrame(idx) {
    if (!this.replay.visible.some(row => row.idx === idx)) return;
    this.frameIdx = idx;
    this.selectedSceneId = this.currentFrame?.scene_id || this.selectedSceneId;
    this.emit('all');
  }

  toggleProblemFramesOnly() {
    this.onlyProblemFrames = !this.onlyProblemFrames;
    const { current } = this.replay;
    this.frameIdx = current?.idx ?? 0;
    this.selectedSceneId = current?.fr.scene_id ?? null;
    this.emit('all');
  }

  setResolvedMode(flag) {
    this.resolvedMode = flag;
    this.emit('all');
  }

  setAuditSubTab(tab) {
    this.auditSubTab = tab;
    this.emit('all');
  }

  setDiffFilter(f) {
    this.diffFilter = f;
    this.emit('all');
  }

  /* ===== Probes & Visual Diff ===== */

  selectProbe(idx) {
    if (idx < 0 || idx >= this.probes.length) return;
    this.probeIdx = idx;
    this.probeTierFilter = 'all';
    this.probeEngineFilter = 'all';
    this.emit('all');
  }

  setProbeTierFilter(tier) {
    this.probeTierFilter = tier;
    this.emit('all');
  }

  setProbeEngineFilter(engine) {
    this.probeEngineFilter = engine;
    this.emit('all');
  }

  selectVisualDiff(idx) {
    if (idx < 0 || idx >= this.visualDiffs.length) return;
    this.visualDiffIdx = idx;
    this.visualBindingId = null;
    this.emit('all');
  }

  selectVisualBinding(bindingId) {
    this.visualBindingId = bindingId;
    this.emit('all');
  }

  setVisualCompareMode(mode) {
    this.visualCompareMode = mode === 'slider' ? 'slider' : 'side-by-side';
    this.emit('all');
  }

  toggleVisualCriterionCheck(key, checked) {
    this.visualCriteriaChecks[key] = Boolean(checked);
    this.emit('all');
  }

  setReviewSubTab(tab) {
    this.reviewSubTab = tab;
    this.emit('all');
  }

  setReviewFilter(kind, value) {
    if (kind === 'layer') this.reviewLayerFilter = value;
    else if (kind === 'dim') this.reviewDimFilter = value;
    else if (kind === 'agent') this.reviewAgentFilter = value;
    else if (kind === 'persona') this.reviewPersonaFilter = value;
    this.emit('all');
  }

  toggleShowDismissedReviews() {
    this.showDismissedReviews = !this.showDismissedReviews;
    this.emit('all');
  }

  async copyChangesetProposal() {
    try {
      const url = this.activeProjectId
        ? `/api/changeset?project=${encodeURIComponent(this.activeProjectId)}`
        : '/api/changeset';
      const resp = await fetch(url, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const ok = await copyText(JSON.stringify(data, null, 2));
      this.toast(ok ? `已复制 V6 ChangeSet 提案 (${(data.ops || []).length} ops)` : '复制失败，请检查剪贴板权限');
      return data;
    } catch (err) {
      this.toast(`ChangeSet 导出失败：${err?.message || '网络异常'}`);
      return null;
    }
  }

  async submitReviewDecision(payload) {
    try {
      const url = this.activeProjectId
        ? `/api/review/decision?project=${encodeURIComponent(this.activeProjectId)}`
        : '/api/review/decision';
      const currentRev = typeof this.reviewsAggregate?.decisions_rev === 'number'
        ? this.reviewsAggregate.decisions_rev
        : 0;
      const body = { expected_rev: currentRev, ...(payload || {}) };
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.status === 409) {
        this.toast(`裁决版本冲突 (expected rev ${data.expected_rev} ≠ current ${data.current_rev})，已刷新最新数据`);
        if (typeof this._onConflictReload === 'function') this._onConflictReload();
        return null;
      }
      if (!resp.ok) {
        throw new Error(data.error || `HTTP ${resp.status}`);
      }
      if (data.reviews_aggregate) {
        this.domain.reviewsAggregate = data.reviews_aggregate;
      }
      const actionMsg = {
        accept: '已采纳并进入优化队列',
        reject: '已驳回该评审项',
        resolve_conflict: '已标记视角分歧为已裁决',
        note: '已保存裁决说明',
      }[payload?.action] || '已保存人工裁决';
      this.toast(actionMsg);
      this.emit('all');
      return data;
    } catch (err) {
      this.toast(`裁决保存失败：${err?.message || '网络异常'}`);
      return null;
    }
  }

  jumpToDiffFrame(runId, frameId, { fromAudit = true, returnLabel = null, returnMode = null, returnSubTab = null } = {}) {
    let idx = this.visibleTraces.findIndex((t) => t.run_id === runId);
    if (idx < 0 && this.lens !== 'audit') {
      this.lens = 'audit';
      idx = this.visibleTraces.findIndex((t) => t.run_id === runId);
    }
    if (idx < 0) return;
    this.traceIdx = idx;
    this.onlyProblemFrames = false;
    this.journeysSubTab = 'replay';
    const frames = this.visibleTraces[idx]?.doc?.frames || [];
    const fIdx = frames.findIndex((fr) => fr.frame_id === frameId);
    this.frameIdx = fIdx >= 0 ? fIdx : 0;
    if (returnMode) {
      this.returnTo = { mode: returnMode, subTab: returnSubTab, label: returnLabel || '返回上一页' };
    } else {
      this.returnTo = fromAudit ? { mode: 'audit', subTab: null, label: '返回对照 Diff' } : null;
    }
    this.mode = 'journeys';
    if (frames[this.frameIdx]?.scene_id) this.selectedSceneId = frames[this.frameIdx].scene_id;
    this.emit('all');
  }

  goBackReturn() {
    if (!this.returnTo) return;
    const target = this.returnTo;
    this.returnTo = null;
    if (target.mode === 'journeys' && target.subTab) this.journeysSubTab = target.subTab;
    this.setMode(target.mode);
  }

  setDiffPair(oldId, newId) {
    this.diffOldId = oldId;
    this.diffNewId = newId;
    this.loadDiff();
  }

  async loadDiff() {
    if (!this.diffOldId || !this.diffNewId) return;
    const staticKey = `${this.diffOldId}__${this.diffNewId}`;
    if (this.raw?.static_diffs?.[staticKey]) {
      this.diffResult = this.raw.static_diffs[staticKey];
      this.diffError = null;
      this.diffLoading = false;
      this.emit('all');
      return;
    }
    this.diffLoading = true;
    this.diffError = null;
    this.emit('all');
    try {
      const q = new URLSearchParams({ old: this.diffOldId, new: this.diffNewId });
      if (this.activeProjectId) q.set('project', this.activeProjectId);
      const resp = await fetch(`/api/diff?${q}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      this.diffResult = await resp.json();
    } catch (err) {
      this.diffError = err.message;
    } finally {
      this.diffLoading = false;
      this.emit('all');
    }
  }

  /* ===== URL Hash Sync ===== */

  toHash() {
    const p = new URLSearchParams();
    if (this.projects.length > 1 && this.activeProjectId) p.set('project', this.activeProjectId);
    if (this.mode !== 'map') p.set('mode', this.mode);
    if (this.lens !== 'guide') p.set('lens', this.lens);
    if (this.selectedSceneId) p.set('scene', this.selectedSceneId);
    if (this.mapOverlay.type === 'flow') {
      p.set('flow', String(this.mapOverlay.flowIdx));
      p.set('step', String(this.flowStepIdx));
    } else if (this.mapOverlay.type === 'trace') {
      p.set('overlay', this.mapOverlay.traceId);
    } else if (this.mapOverlay.type === 'heatmap') {
      p.set('heat', '1');
    }
    if (this.mode === 'journeys' && this.journeysSubTab === 'issues') {
      p.set('tab', 'issues');
    } else if (this.mode === 'journeys' && this.currentTrace) {
      p.set('trace', this.currentTrace.run_id);
      p.set('frame', String(this.frameIdx));
    }
    if (this.mode === 'audit') {
      if (this.auditSubTab !== 'diff') p.set('tab', this.auditSubTab);
      if (this.diffOldId) p.set('old', this.diffOldId);
      if (this.diffNewId) p.set('new', this.diffNewId);
    }
    if (this.mode === 'probes' && this.currentProbe) {
      p.set('probe', this.currentProbe.run_id);
    }
    if (this.mode === 'visual-diff' && this.currentVisualDiff) {
      p.set('vdiff', this.currentVisualDiff.run_id);
      if (this.visualBindingId) p.set('binding', this.visualBindingId);
    }
    if (this.mode === 'reviews' && this.reviewSubTab !== 'queue') {
      p.set('tab', this.reviewSubTab);
    }
    const str = p.toString();
    return str ? `#${str}` : '';
  }

  applyHash(hashStr) {
    const raw = (hashStr || '').replace(/^#/, '');
    if (!raw) return;
    const p = new URLSearchParams(raw);
    const lens = p.get('lens');
    if (lens === 'guide' || lens === 'audit') this.lens = lens;
    const mode = p.get('mode');
    if (['map', 'studio', 'journeys', 'audit', 'probes', 'visual-diff', 'reviews', 'flywheel'].includes(mode)) {
      this.mode = mode;
      if (this._spaceLastMode) this._spaceLastMode[this.space] = mode;
      if (mode === 'audit') this.lens = 'audit';
    }
    const scene = p.get('scene');
    if (scene && this.byId.has(scene)) {
      this.selectedSceneId = scene;
      this.breadcrumbs = [scene];
      this.needsMapScroll = true;
    }
    const flow = p.get('flow');
    const overlay = p.get('overlay');
    if (flow !== null && this.flows[Number(flow)]) {
      this.mapOverlay = { type: 'flow', flowIdx: Number(flow), traceId: null };
      const st = Number(p.get('step') || 0);
      this.flowStepIdx = Math.max(0, Math.min(st, this.flows[Number(flow)].steps.length - 1));
    } else if (overlay && this.allTraces.some((t) => t.run_id === overlay)) {
      this.mapOverlay = { type: 'trace', flowIdx: null, traceId: overlay };
    } else if (p.get('heat') === '1') {
      this.mapOverlay = { type: 'heatmap', flowIdx: null, traceId: null };
    }
    const tab = p.get('tab');
    this.journeysSubTab = tab === 'issues' ? 'issues' : 'replay';
    if (tab === 'diff' || tab === 'health') this.auditSubTab = tab;
    if (tab === 'queue' || tab === 'targets' || tab === 'prd') this.reviewSubTab = tab;
    const traceId = p.get('trace');
    if (traceId) {
      const tIdx = this.visibleTraces.findIndex((t) => t.run_id === traceId);
      if (tIdx >= 0) {
        this.traceIdx = tIdx;
        this.frameIdx = Math.max(0, Math.min(Number(p.get('frame') || 0), (this.visibleTraces[tIdx].doc?.frames?.length || 1) - 1));
      }
    }
    const oldId = p.get('old');
    const newId = p.get('new');
    if (oldId && this.validTraces.some((t) => t.run_id === oldId)) this.diffOldId = oldId;
    if (newId && this.validTraces.some((t) => t.run_id === newId)) this.diffNewId = newId;
    const probeId = p.get('probe');
    if (probeId) {
      const pIdx = this.probes.findIndex((pr) => pr.run_id === probeId);
      if (pIdx >= 0) this.probeIdx = pIdx;
    }
    const vdiffId = p.get('vdiff');
    if (vdiffId) {
      const vIdx = this.visualDiffs.findIndex((vd) => vd.run_id === vdiffId);
      if (vIdx >= 0) this.visualDiffIdx = vIdx;
    }
    const bindingId = p.get('binding');
    if (bindingId) this.visualBindingId = bindingId;
    if (this.mode === 'audit' && this.diffOldId && this.diffNewId) this.loadDiff();
  }

  /* ===== Modals ===== */

  openLightbox(config) {
    this.lightbox = { actual: false, ...config };
    this.emit('lightbox');
  }

  toggleLightboxActual() {
    if (!this.lightbox) return;
    this.lightbox.actual = !this.lightbox.actual;
    this.emit('lightbox');
  }

  closeLightbox() {
    this.lightbox = null;
    this.emit('lightbox');
  }

  setHelpOpen(open) {
    this.helpOpen = open;
    this.emit('help');
  }
}
