# StateFrame 与 JourneyTrace 规范（视觉状态帧与增量继承契约）

本规范在**静态产品本体（`SceneGraph`）**与**最终缺陷报告（`WalkthroughReport`）**之间建立核心中间层——**`StateFrame`（视觉状态帧）**与**`JourneyTrace`（体验有向链）**。

它的目标很直接：**让每一张截图从“死附件 PNG”变成可检索、可串联、可继承、可跨版本语义 Diff 的结构化认知节点，同时只记录真正发生变化的局部，拒绝重复冗余。**

---

## 一、核心设计思想：静态本体 + I/P/T 三类帧

借鉴视频编码的 **I-Frame / P-Frame 差分思想** 与 **Event Sourcing（快照 + 增量）**：

| 层级 | 载体 | 职责 | 避免什么 |
|---|---|---|---|
| **静态本体（Map）** | `.pm/ux-scene-graph.yaml` | 记录页面的**不变结构**（`Scene → Pattern → Component → Affordance`） | 帧里绝不重复抄写静态组件列表 |
| **基准帧（`keyframe` / I-Frame）** | `*-frames.yaml` | 首次进入某 `scene_id` 或切换大视口时的**运行时基线** | 为后续局部操作提供继承锚点 |
| **增量帧（`delta` / P-Frame）** | `*-frames.yaml` | 同场景下的局部交互变化（展开折叠、hover、筛选、报错、改版前后） | **只记 `focus_scope` 内的变化与关注点**，未提及部分自动继承自 `base_frame_id` + `SceneGraph` |
| **过渡航点（`waypoint` / T-Frame）** | `*-frames.yaml` | 顺畅无阻的中间步骤（`friction_delta: smooth`） | 仅 1 行保持体验链路不断裂，零写图成本 |

---

## 二、读图四步法（Visual Reading Protocol）

Reviewer 每次用 `read` 工具审视关键截图时，**读图完不能只留一句观后感**，必须按以下 4 步提取结构化认知并写入 `StateFrame`：

1. **锚定血缘（Anchor）**：这张图落在哪个 `scene_id`？从哪一帧（`from_frame_id`）点了哪个 `via_ux_id` 进来？如果是同场景局部变化，它基于哪一帧（`base_frame_id`）？
2. **视觉解构（Anatomy / Delta）**：
   - 基准帧：记录 `visual_focus`（3 秒第一落点）与各核心组件的运行时状态（`runtime_state`）。
   - 增量帧：只写 `focus_scope`（本次关心的局部区域）和 `visual_delta`（`added` / `changed` / `removed`）。
3. **情境心智推演（Cognition）**：记录用户此刻的心智（`mindset`）、带着上一帧记忆的预期（`expectation`）、预期与供给的落差（`friction_delta`）以及下一秒本能意图（`next_intent`）。增量帧仅覆盖发生变化的字段。
4. **本体比对与断言（Diff & Assertions）**：对照 `SceneGraph` 与模式不变量，记下 `violated_invariants`、`unregistered_elements`、`missing_affordances` 以及可跨版本对比的客观布尔断言（`assertions`）。

---

## 三、`StateFrame` 契约定义

推荐落盘路径：与走查报告同目录的 `.pm/experiments/<run>-frames.yaml`。

### 1. 公共字段
| 字段 | 必填 | 说明 |
|---|---|---|
| `frame_id` | 是 | 本次走查内唯一 ID，如 `F-01`、`F-02` |
| `frame_type` | 是 | `keyframe`（基准帧）｜`delta`（增量帧）｜`waypoint`（过渡航点） |
| `scene_id` | 是 | 对应的 `SceneGraph` 节点 ID（如 `run_detail`、`run_detail.meta_disclosure`） |
| `from_frame_id` | 否 | 流程上的前一帧 ID（入口首帧为 `null`），构成 `JourneyTrace` 有向链 |
| `transition_reversible` | 否 | 跨场景 I/P 帧实际返回丢失上下文时记 `false`，须有更早的 `from_frame_id`、`via_ux_id` 与截图。未验证则省略，不能从 `frustrated` 推断。 |
| `via_ux_id` | 否 | 从上一帧来到本帧触发的语义槽位（未在本体登记的用 `unregistered.<name>`） |
| `image_path` | 基准/增量必填 | 对应截图路径（`waypoint` 可省略） |
| `viewport` | 基准帧必填 | 视口尺寸，如 `1440x900`、`390x844`（增量帧未变则自动继承） |

### 2. `keyframe`（基准帧）专属字段
- `visual_focus`：首屏/初见 3 秒第一视觉落点与整体布局健康度。
- `runtime_state`：组件运行时状态字典（键为组件 ID，值为当前态，如 `{ meta_trigger: collapsed, active_tab: frames }`）。
- `situated_cognition`：`{ mindset, expectation, essence_need, friction_delta, next_intent }`。
- `ontology_diff`：`{ violated_invariants: [], unregistered_elements: [], missing_affordances: [] }`。
- `assertions`：客观可判定布尔事实字典，键名**必须采用受控前缀 `<pattern_id>.<rule_no>__<slug>`**（如 `inline_disclosure.1__human_readable: false`、`modal_stack.4__dirty_esc_guard: false`），确保不同 Agent、不同版本间 `--diff` 100% 可比。

### 3. `delta`（增量变化帧）专属字段
- **`base_frame_id`**（必填）：继承锚点帧 ID（指向同视口下更早的 I/P 帧；限同场景或从父场景进入其同层 inline_disclosure）。
- **`focus_scope`**（必填）：本次最关心的局部焦点，如 `run_detail.meta_disclosure`、`pack_modal.search_empty`。
- **`focus_bbox`**（可选）：局部焦点归一化矩形 `[x, y, w, h]`（`0.0 ~ 1.0`），供 UX Atlas 高亮框选。
- **`visual_delta`**：只记变化——`{ added: {}, changed: {}, removed: [] }`（键为组件/元素，值为新状态或现象）。
- **`cognition_delta`**：只记发生变化的认知字段（未写字段自动继承自 `base_frame_id`）。
- **`ontology_diff`** / **`assertions`**：仅记录本帧新增或翻转的违背项与断言（解析时自动与基线合并覆盖）。

`ontology_diff` 的三个列表按字段继承：省略保留，提供则替换，`[]` 清空。受控布尔断言为正向命题，`true` 满足、`false` 违背。同一场景、视口和焦点的重复帧按出现顺序匹配（第二次起加 `#2`、`#3` 等）；比较前检查操作顺序是否一致。

### 4. `friction_delta` 枚举与三级归因 `friction_target`
- `smooth`：直觉与供给一致，无阻滞
- `hesitation`：需要停顿猜测或寻找入口
- `mismatch`：心智模型冲突、信息不可读或结果不符预期
- `frustrated`：死胡同、丢失上下文、无法完成目标

当 `friction_delta != smooth` 时，推荐记录 **`friction_target`**，明确该阻滞归属于具体控件、局部组件还是页面整体：
- `scope: "control"`：定位到具体控件，须提供 `ux_id`（可选 `component_id`）。
- `scope: "component"`：定位到局部模块，须提供 `component_id`。
- `scope: "scene"`：定位到页面整体或跨模块冲突（可选 `related_components: [comp_a, comp_b]`）。

```yaml
friction_target:
  scope: component        # control | component | scene
  component_id: meta_disclosure
  # ux_id: run_detail.meta_disclosure.copy_cli   # scope=control 时必填
  # related_components: [node_quick_bar, zoom_hud] # scope=scene 跨模块冲突时可选
```

---

## 四、完整范例（1 个基准帧 + 1 个局部增量帧 + 1 个过渡航点）

```yaml
version: 1
schema: ui-journey-trace/v4
run_id: app-meta-check-20261219
app_url: "http://127.0.0.1:8080/"
ontology_ref: ".pm/ux-scene-graph.yaml"

frames:
  - frame_id: F-01
    frame_type: waypoint
    scene_id: grid_home
    from_frame_id: null
    via_ux_id: null
    friction_delta: smooth

  - frame_id: F-02
    frame_type: keyframe
    scene_id: run_detail
    from_frame_id: F-01
    via_ux_id: grid_home.run_card.open_detail
    image_path: ".pm/experiments/walkthrough-20261219-screens/06_detail_proto.png"
    viewport: "1440x900"
    visual_focus: "顶部标题与操作栏清晰，主区展示切分成品帧，底部元信息折叠收起"
    runtime_state:
      header: "single_row_clean"
      studio_bar: "tab=frames"
      meta_trigger: "collapsed"
    situated_cognition:
      mindset: "核查单组方案细节并准备复现参数"
      expectation: "看清切图效果后，顺手展开底部查看 Prompt 与生成参数"
      essence_need: "快速核对并复用生成配置"
      friction_delta: smooth
      next_intent: "点击底部元信息折叠栏展开"
    assertions:
      inline_disclosure.1__human_readable: true
      inline_disclosure.2__no_nested_scroll: true

  - frame_id: F-03
    frame_type: delta
    base_frame_id: F-02
    scene_id: run_detail.meta_disclosure
    from_frame_id: F-02
    via_ux_id: run_detail.meta_trigger.toggle
    image_path: ".pm/experiments/meta-expanded.png"
    focus_scope: "run_detail.meta_disclosure"
    visual_delta:
      changed:
        meta_trigger: "expanded"
      added:
        meta_mode_config: "定高小框内裸倒原始 JSON，右侧挂亮白原生滚动条且底部半行裁切"
        meta_policy: "定高小框内裸倒内部策略 JSON，挂第二条亮白原生滚动条"
        meta_cli: "纯文本 pre 块，缺少行内复制按钮"
    cognition_delta:
      expectation: "展开后一眼看清关键配置摘要，并一键复制 Prompt 或 CLI"
      friction_delta: mismatch
      next_intent: "找 Prompt 旁复制按钮（未找到）→ 向下滚动看完整 CLI（被内层白滚动条截胡）"
    ontology_diff:
      violated_invariants: ["inline_disclosure.1", "inline_disclosure.2", "inline_disclosure.3"]
      unregistered_elements: ["Context 背景纯文本块", "内部策略原始 JSON 框"]
      missing_affordances: ["run_detail.meta_disclosure.copy_prompt", "run_detail.meta_disclosure.copy_cli"]
    assertions:
      inline_disclosure.1__human_readable: false
      inline_disclosure.2__no_nested_scroll: false
      inline_disclosure.2__dark_scrollbar: false
      inline_disclosure.2__no_text_clipping: false
```

---

## 五、跨轮复测证据

同一任务复测应复用原 `focus_scope`、视口和断言键。先保留独立体验，再在诊断阶段核对命名与复测范围。继承用于还原界面，不等于本帧实际复核。`ux.py diff` 的 `compared_scopes` 只计两轮匹配的范围。`coverage.not_retested` 和 `first_observed` 记录单边范围，`partial_checks` 记录匹配但检查项不齐的帧对（`shared_count: 0` 表示无共同检查）。

`changes` 仅比较两帧显式记录的共同检查项。复核后确认没有缺失请写 `missing_affordances: []`，未查则省略。摩擦降低、受控断言转真、违例或缺失减少表示改善；相反表示退化；两方向并存为 `mixed`。未登记元素变化本身不定优劣。零变化不代表全面通过，先检查覆盖。

`review_candidates` 仅提示跨范围待核实线索：同视口同一受控断言在每轮各出现一次且值翻转，但落点不同。核对前置任务、触发动作、两侧截图和实际返回目标后再给结论，不能自动算作修复。重复断言不猜测配对。

## 六、工程化用法（校验、继承还原、自动派生与闭环合并）

```bash
# 1. 硬门禁：校验帧链路完整性、增量纪律与受控断言命名
python3 scripts/ux.py validate \
  .pm/experiments/<run>-frames.yaml --ontology .pm/ux-scene-graph.yaml

# 2. 自动派生报告骨架（摩擦分布 + SituatedMoments + OntologyDrift + SceneGraphDelta）
python3 scripts/ux.py summarize \
  .pm/experiments/<run>-frames.yaml --ontology .pm/ux-scene-graph.yaml

# 3. 按继承链（SceneGraph ⊕ Keyframe ⊕ Delta...）还原任意增量帧的完整有效状态
python3 scripts/ux.py validate \
  .pm/experiments/<run>-frames.yaml --ontology .pm/ux-scene-graph.yaml --resolve F-03

# 4. 改版前后跨版本语义 Diff（按 scene_id::viewport::focus_scope 隔离桌面与窄屏）
python3 scripts/ux.py diff \
  .pm/experiments/v1-frames.yaml .pm/experiments/v2-frames.yaml

# 5. 将已验证的帧链覆盖率与新节点回写合并至 .pm/ux-scene-graph.yaml
python3 scripts/ux.py merge \
  --ontology .pm/ux-scene-graph.yaml --frames .pm/experiments/<run>-frames.yaml --write
```
