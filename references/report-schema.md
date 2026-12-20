# 模型化契约与走查报告模板

> **单一事实源原则**：`*-frames.yaml` 是走查过程的唯一源数据。报告中的 **第 3 节（关键情境瞬间）、第 5.2 节（本体漂移清单）、第 8 节（SceneGraphDelta）** 应通过 `ux.py summarize <frames.yaml> --ontology <graph.yaml>` 自动派生，**禁止手工双份抄写**；Reviewer 把精力集中在 **Findings（根因 + 目标态）**、**NoiseCut**、**SystemicPatterns** 与 **Stage 4 反向重审**。

## 一、核心领域对象契约

- **`StateFrame`（视觉状态帧）**：伴随 `*-frames.yaml` 落盘的机读状态节点，支持 `keyframe`（I-Frame 基准帧）、`delta`（P-Frame 局部增量帧，仅记 `focus_scope` 变化并继承 `base_frame_id`）与 `waypoint`（T-Frame 1 行航点）。详见 `references/state-frame-spec.md`。
- **`SituatedMoment`（情境瞬间）**：`{ id, frame_ref, screen, essence_need, intuitive_action, actual_response, gap_type(smooth|hesitation|mental_mismatch|dead_end), screenshot }`
- **`FrictionRecord`（摩擦度量）**：`{ task_name, single_clicks, batch_x10_clicks, modal_or_page_switches, keyboard_flow(yes|partial|no), verdict(pass|warn|fail) }`
- **`Finding`（缺陷对象）**：`{ id, severity(P0|P1|P2|P3), lens(L1|L2|L3|L4), root_cause_layer(Style|Interaction|IA|DomainModel), ux_id, violated_pattern, frame_ref, moment_ref, friction_evidence, screenshot, root_cause_analysis, target_interaction, reverse_check_verdict }`
- **`NoiseCut`（噪音删减项）**：`{ location, element_or_copy, noise_type(filler_copy|bloated_card|orphan_control|raw_data_dump|native_ui_leak), cut_action, gain }`
- **`OntologyDrift`（本体漂移项）**：`{ scene_id, drift_type(undocumented_control|invariant_violation|missing_affordance|overload), detail, action }`
- **`SystemicPattern`（系统性模式）**：由 ≥2~3 条同源 `Finding` 归并出的架构/模型级重构建议。
- **`SceneGraphDelta`（图谱覆盖增量）**：机读 YAML 块 `{ audited_nodes, newly_discovered_nodes, preview_images, broken_transitions }`。用于复核，`ux.py merge` 读取原始帧链。

## 二、标准报告 Markdown 模板

建议落盘路径：`.pm/experiments/<project>-walkthrough-<YYYYMMDD>.md`（Tier 1 Leaf/Edge Track 可使用精简头部，用“聚焦场景诉求与边界”替代第 1 节完整 `GoalSystem`）。

```markdown
# UI/UX 情境探索走查报告：<项目/版本名或细分场景名>

- **走查分级与轨道**：Tier 1 (Leaf/Edge) / Tier 2 (Spine + Mapping) / Tier 3 (Product Critique)
- **入口与环境**：`<URL>` ｜ 数据体量：`<如 12 Runs / 138 产物>` ｜ 视口：`<如 1440×900, 390×844>`
- **核心结论（3 句以内）**：<直指最核心的心智错位、最高频摩擦与整体可用性判断>

## 1. 语境摘要（Tier 2/3 填 GoalSystem；Tier 1 填聚焦场景诉求与边界）
- **覆盖阶段 / 聚焦节点**：<阶段列表或 scene_id 列表>
- **核心张力 / 诉求**：<并行目标拉扯或该细分区域的本质诉求>
- **隐性底线**：<高频操作、未保存保护与视觉克制要求>

## 2. 摩擦记分卡（Friction Scorecard）

| 探索任务 | 单次点击 | ×10 批量成本 | 视角打断次数 | 键盘流 | 判定 |
|---|---:|---:|---:|---|---|
| 例：连续检视同组 10 张图 | 2 | 20 点击 + 10 开关窗 | 10 | 无 | FAIL |

## 3. 关键情境瞬间（Situated Moments）
> 只记录产生“犹豫 / 心智冲突 / 死胡同”的关键节点。

- **M-01 · <画面名>**
  - **本质诉求**：<此刻真正想干什么>
  - **第一直觉**：<下意识怎么操作>
  - **实际供给**：<界面实际发生了什么>（证据：`<screenshot_path>`）
  - **落差判定**：`mental_mismatch`

## 4. 缺陷清单（Findings，按严重度排序）

### F-01 [P0 | L1 | DomainModel] <一句话标题>
- **语义定位**：`ux_id`: `<scene.component.action>` ｜ **违背模式**：`<pattern_id #条款>`
- **关联帧与证据**：`frame_ref`: `<F-02 -> F-03>` ｜ `M-01` ｜ 截图：`<path>` ｜ 实测数据：`<如连看 10 图需 20 次点击>`
- **根因分析**：<直指样式/交互/IA/领域模型层缺陷>
- **目标态设计**：<具体到交互动作与入口，不写空泛建议>
- **反向重审结论**：<是否影响其他目标场景？如何两全？保留/降级>

## 5. 噪音删减与本体漂移（Noise Cuts & Ontology Drift）

### 5.1 噪音删减清单（NoiseCut）
| 位置 | 现存废话/低效容器/异质原生UI | 噪音类型 | 删改动作 | 收益 |
|---|---|---|---|---|
| <位置> | <具体元素或文案> | `filler_copy` / `bloated_card` / `orphan_control` / `raw_data_dump` / `native_ui_leak` | <删/收敛进 tooltip/改内联> | <释放视口/降噪> |

### 5.2 本体漂移清单（OntologyDrift）
| 场景 ID | 漂移类型 | 具体现象 | 建议动作 |
|---|---|---|---|
| `<scene_id>` | `undocumented_control` / `invariant_violation` / `missing_affordance` / `overload` | <描述> | <补登图谱 / 修复实现 / 裁剪> |

## 6. 系统性重构建议（Systemic Patterns）
- **SP-01**：<合并多条 Finding 后的顶层模型或架构调整建议>

## 7. 反向合理性重审与盲区自查（Reverse Sanity Check）
- **已剔除/降级的伪需求**：<列出审视后认为属于个人偏好或得不偿失的条目>
- **跨场景一致性核对**：<本轮改动建议与产品其他场景的交互/视觉是否统一>
- **未覆盖盲区披露**：<列出本轮未触发的目标切换、异常态或视口限制>

## 8. 场景图谱增量（SceneGraphDelta，机读 YAML 块）
```yaml
scene_graph_delta:
  audited_nodes: [<scene_id>]
  newly_discovered_nodes:
    - id: <new_scene_id>
      kind: inline_disclosure # primary_scene | modal_scene | inline_disclosure | edge_state
      parent_id: <parent_scene_id>
      status: unvisited
  preview_images: { <scene_id>: "<image_path>" }
  broken_transitions:
    - { from: <scene_a>, trigger: "<ux_id>", via_ux_id: "<ux_id>", to: <scene_b>, reversible: false }
```
```

## 三、下游研发 Backlog 映射契约

走查完成后，Orchestrator 可直接将通过反审的 `Finding` 写入 `.pm/backlog.md`：

| Finding 字段 | `.pm/backlog.md` 字段 |
|---|---|
| `id` + 标题 | `问题` |
| `moment_ref` + `friction_evidence` | `发现场景` |
| `severity` | `严重度` |
| `root_cause_layer` | `根因层级` |
| `root_cause_analysis` | `根因分析` |
| `target_interaction` | `去向 / 验收标准` |
