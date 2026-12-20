# 交互语义本体与场景图谱规范（Interaction Ontology Spec）

本规范定义了一套**基于视觉语义命名的四层产品交互模型**，将“用户需求（PRD）— 视觉界面（UI）— 交互审查（Walkthrough）”统一到同一份可机读、可静态校验、可持续演进的单一可信契约（推荐落盘路径：`.pm/ux-scene-graph.yaml`）。

---

## 一、理论基石

本模型融合五套成熟方法论，而非自造概念：
- **OOUX（面向对象用户体验）+ JTBD**：每个页面/场景必须显式声明承载哪些用户诉求（`hosts_needs`），用聚合关系提前暴露页面过载。
- **交互设计模式库（Pattern Language）**：高频交互范式沉淀为 `Pattern`，每个模式自带**设计规则**与**走查不变量**（见 `references/pattern-invariants-catalog.md`）。
- **可供性理论（Norman Affordance & Signifier）**：所有可交互元素按**视觉与领域语义**命名（`ux_id`），彻底解耦脆弱的 CSS/DOM 选择器。
- **层次状态图（Statecharts）**：显式建模场景深度（`depth`）与跃迁边可逆性（`reversible`），从结构上消灭“返回丢上下文”与“三层弹窗套娃”。
- **双轨覆盖与漂移检测**：设计前做聚合负载校验；上线后做 Spine + Leaf/Edge 双轨走查与模型漂移对比。

---

## 二、四层聚合领域模型

```text
UserNeed（用户诉求 / 任务心智）
  └── hosted_by ──▶ Scene（场景聚合根：页面 / 弹窗 / 同层折叠态 / 边界态）
                       ├── patterns[]（声明采用的交互模式 → 自动继承 UX 不变量）
                       └── Component（视觉语义组件：人眼可框选的功能区块）
                              └── Affordance（可交互语义槽位：带稳定 ux_id、收纳层级与跃迁目标）
```

### 1. `Scene`（场景聚合根）
| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 全局唯一蛇形标识，同层子态用点号挂载父级，如 `run_detail`、`run_detail.meta_disclosure` |
| `name` | 是 | 人类可读场景名 |
| `kind` | 是 | `primary_scene`（主工作区）｜`modal_scene`（独立弹窗/抽屉）｜`inline_disclosure`（同层展开态）｜`edge_state`（空态/错态/加载态/窄屏态） |
| `parent_id` | 是 | 父场景 ID，顶层主工作区为 `null` |
| `entry_trigger` | 否 | 进入该场景的交互触发描述 |
| `depth` | 是 | 交互层级深度（顶层工作区 `0`，同层展开态/边界态 `+0`，独立弹窗/抽屉 `+1`；红线 `<= 2`） |
| `hosts_needs` | 是 | 该场景承载的用户诉求列表（`{ id, role(primary|secondary|debug), summary }`）。**聚合负载红线**：同一场景承载 `> 3` 个互斥诉求或混入 `debug` 裸数据时触发警告 |
| `patterns` | 否 | 声明采用的交互模式 ID 列表（必须存在于 `pattern-invariants-catalog.md`） |
| `preview_image` | 否 | 该场景基准实景截图路径，用于 UX Atlas 视觉解剖默认展示 |
| `components` | 否 | 该场景内的视觉语义组件列表 |
| `status` | 是 | `unvisited`（未走查）｜`audited`（已走查）｜`stale`（代码已变更，待回归） |
| `last_audited` | 否 | 最近走查日期、报告与关联缺陷 ID |

### 2. `Component`（视觉语义组件）
| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 场景内唯一标识，完整路径为 `<scene_id>.<component_id>` |
| `name` | 是 | 视觉区块名（如“精灵卡片”“元信息折叠区”） |
| `role` | 是 | `content_hero`（主体作品）｜`navigation`（导航）｜`toolbar`（工具栏）｜`inspector`（检查/属性面板）｜`composer`（创作输入）｜`feedback`（状态反馈） |
| `prominence` | 是 | 视觉权重：`primary`（主视口核心）｜`secondary`（辅助）｜`tertiary`（收敛/折叠） |
| `bbox` | 否 | 归一化视觉热区 `[x, y, w, h]`（范围 `0.0 ~ 1.0`），供 UX Atlas 叠加交互热区 |
| `affordances` | 是 | 组件内按**语义等价类**归并的可交互元素列表 |

### 3. `Affordance`（可交互语义槽位）
| 字段 | 必填 | 说明 |
|---|---|---|
| `ux_id` | 是 | 全局唯一语义 ID，格式固定为 `<scene_id>.<component_id>.<action_name>`（可选在前端挂载 `data-ux-id` 实现视觉-代码 1:1 对齐） |
| `label` | 是 | 面向用户的语义描述（如“卡片图片区(等价类)”“复制 CLI 命令”） |
| `action_type` | 是 | `navigate`（切场景）｜`disclose`（同层展开）｜`mutate`（改数据/重处理）｜`filter_view`（筛选/缩放/切换视图）｜`copy_export`（复制/下载） |
| `disclosure` | 是 | 交互收纳层级：`always_visible`（常驻外露）｜`hover_reveal`（悬停显露）｜`popover_menu`（二级浮层/菜单）｜`inline_disclosure`（折叠面板）｜`shortcut_only`（纯快捷键） |
| `shortcut` | 否 | 键盘快捷键，如 `←/→`、`Esc`、`D`、`Space` |
| `leads_to` | 否 | 触发后进入的目标 `scene_id` |

### 4. `TransitionEdge`（场景跃迁边）
- `from` → `trigger`（或 `via_ux_id`）→ `to`
- `reversible`：`true`（可无损返回原序号/滚动位/筛选态）｜`false`（丢失上下文或强制退回首页，静态校验直接标红）

### 5. `GuideFlow`（可选导览路径 `guide_flows`）
- 可选 `examples` 与 `steps` 一一对应。每项包含同一任务的实拍 `images` 非空路径数组；多图时左右键只切图。`target` 为当前截图归一化操作框，点击推进一步，末步定位放大。可选 `advance_key`、`back_key` 使用 KeyboardEvent.key。演示图不继承场景预览图的框，也不能充当真实复制或变更成功的证据。
- `[{ id, title, goal, steps: [scene_id, ...] }]`：面向人类与 UX Atlas 导览模式的典型任务路径，`steps` 内所有 `scene_id` 必须存在于 `scenes` 中。
- 可选 `instructions: [string, ...]` 与步骤按位置一一对应，写明当前场景的操作、按键和结果。允许重复经过同一场景。只在走查后整理导览，不用于预先指定探索步骤。组件 `bbox` 只标注 `preview_image` 中确实可见的区域，以整张原图为坐标系。

---

## 三、边界判定与防失控护栏

### 1. 同层子态（`inline_disclosure`）vs 新场景（`modal_scene`）
| 变化特征 | 归类 | `depth` | 约束 |
|---|---|---|---|
| 不离开当前主工作区，局部显隐或切换子区（`<details>`、Tab、Popover、下拉菜单、行内编辑） | `inline_disclosure` | `+0` | 必须作为独立节点登记并维护 `status`，禁止被主流程静默跳过 |
| 接管主焦点、覆盖视口或切换顶层工作区（看图器、详情弹窗、子画布、网格↔画布） | `modal_scene` / `primary_scene` | `+1` / `0` | 必须建 `TransitionEdge` 并核验 `reversible` |
| 空数据、超长文本、错误响应、加载中、窄屏断点（`390×844`） | `edge_state` | `+0` | 挂载父场景下，作为 Leaf/Edge Track 必查边界 |

### 2. 三条防过度工程底线
1. **等价类去重（3 样本法则）**：同构列表（12 张卡、78 张图）只建 1 个 `Component` 与 1 组 `Affordance` 等价类；走查时抽检“标准态 + 极端长文本/比例态 + 边界态（如计数 0）”。
2. **命名只锚定领域与视觉语义**：严禁在 `ux_id` 中写 CSS 类名、DOM 层级或源码函数名（如禁止 `details_pre_btn`，应写 `run_detail.meta_panel.copy_cli`）。
3. **双向活契约**：
   - **设计前**：先写 `Scene` 的 `hosts_needs`、`patterns` 与 `components`，运行 `scripts/ux.py lint` 做静态架构体检（查聚合过载、深度超标、不可逆边）。
   - **走查时**：对照模型做**漂移检测（Drift Audit）**——既查“声明的模式不变量是否被违背”，也查“界面上是否长出了未登记的噪音控件”。
