# UX Atlas v5 — 浅色系设计系统与交互架构设计文档

## 1. 目标与原则

- **浅色系、高可读、零硬编码**：以冷灰画布 + 纯白工作面 + 清晰 1px 描边建立层次，所有颜色收敛到 `tokens.css`，杜绝组件内散落 `#hex`/`rgba`。
- **模块化、数据驱动、少量文件**：零第三方依赖，保持原生 ES Module 架构（1 个 Token 表 + 1 个样式表 + 1 个 HTML + 6 个 JS 模块）。
- **跨模式闭环**：打通「地图 ↔ 实景/导览 ↔ 轨迹 ↔ Diff/体检」四模式状态联动，并同步到 URL Hash，支持刷新保留与链接分享。

---

## 2. 浅色系设计系统（`viewer/tokens.css`）

### 2.1 表面与层级（Surface Hierarchy）

| Token | 色值 | 用途 |
|---|---|---|
| `--bg-canvas` | `#f4f6f9` | 底层画布、地图点阵底、Audit 滚动背景 |
| `--bg-surface` | `#ffffff` | 顶栏、侧栏、检查器、卡片主体 |
| `--bg-subtle` | `#eef2f6` | 内嵌控件底（模式切换槽、输入框、次级行） |
| `--bg-hover` | `#e9eff6` | 通用悬停反馈 |
| `--bg-glass` | `rgba(255, 255, 255, 0.90)` | 地图悬浮面板与工具条 |
| `--stage-bg` | `#e6ecf3` | 实景/轨迹审图舞台底色（柔和隔离深色或浅色被测产品截图） |
| `--border` | `#e2e8f0` | 标准 1px 分隔线 |
| `--border-strong` | `#cbd5e1` | 强调边框、按钮描边 |

### 2.2 文本与语义色四元组（WCAG AA 对比度）

每个语义色统一定义 `--<tone>`（主色）、`--<tone>-text`（浅底深字）、`--<tone>-soft`（浅底填充）、`--<tone>-border`（描边）：
- **Accent（主交互/去路）**：`#0284c7` / `#0369a1` / `#e0f2fe` / `#7dd3fc`
- **OK（顺畅/通过/来路）**：`#059669` / `#047857` / `#d1fae5` / `#6ee7b7`
- **Warn（犹豫/导览聚光灯）**：`#d97706` / `#b45309` / `#fef3c7` / `#fcd34d`
- **Mismatch（预期落差）**：`#ea580c` / `#c2410c` / `#ffedd5` / `#fdba74`
- **Err（挫败/退化/断链）**：`#e11d48` / `#be123c` / `#ffe4e6` / `#fda4af`
- **Violet（继承链）**：`#7c3aed` / `#6d28d9` / `#ede9fe` / `#c4b5fd`

### 2.3 审图隔离与 SVG 联动

- **全屏 Lightbox**：保留独立暗幕 Token（`--lb-bg: rgba(15, 23, 42, 0.92)`），避免大面积高亮度白底干扰截图细节辨识。
- **地图 SVG 连线与箭头**：统一引用 `--edge-dim` / `--edge-out` / `--edge-in` / `--edge-err` / `--edge-flow` / `--edge-trace`，消除 JS 内硬编码颜色。

---

## 3. 逻辑缺陷修复与能力补齐方案

### 3.1 导览态与手动选场景解耦（防冲突 Bug 修复）
- **问题**：导览演练中点击其他场景，检查器切到新场景但主舞台仍停留在旧步骤截图。
- **方案**：
  - `store.currentExample` 强制校验 `activeFlow.steps[flowStepIdx] === selectedSceneId`。
  - 新增 `store.isFlowDetached` 派生状态；当用户在导览中手动浏览其他场景时，主舞台正常展示该场景基准图，顶部导览横幅提示「已离开第 N 步」并提供「回到导览当前步」一键恢复。

### 3.2 URL Hash 状态同步
- **方案**：在 `store.js` 增加 `toHash()` 与 `applyHash(hash)`，同步 `mode`、`lens`、`scene`、`flow`、`step`、`trace`、`frame`、`old`、`new`、`tab`。
- 状态变化时通过 `history.replaceState` 静默更新 `location.hash`；监听 `hashchange` 支持浏览器前进/后退与链接分享直达。

### 3.3 Mode 4 语义 Diff 可读化与闭环跳转
- **人类可读映射**：
  - 将 `scene_id::viewport::focus_scope` 拆解为「中文场景名」+ `viewport` 徽章 + `focus_scope` 标签。
  - 将 `pattern_id.rule_no__slug` 解析为模式标题（如 `弹窗栈管理 #2`）+ 语义标签，保留原始键名在 `title` Tooltip 中。
- **状态筛选**：增加 `全部` / `体验退化` / `体验改善` / `其他变更` 快捷筛选胶囊。
- **闭环跳转**：每张 Diff 卡片增加「看改版前帧」「看改版后帧」按钮，点击直接跳入 Mode 3 并定位到对应 `trace` 与 `frame_id`。

### 3.4 Mode 3 体验轨迹 ↔ Mode 1 产品地图联动
- Mode 3 顶部胶片条工具栏增加「在地图标出此轨迹」按钮，调用 `store.highlightTraceOnMap(runId)` 切至 Mode 1。
- Mode 1 地图高亮该轨迹经过的所有场景节点（标注出现序号与最高摩擦等级色点）与对应连线，顶部控制栏显示「清除轨迹叠加」徽章。

### 3.5 地图缩放、非遮挡图例与全局检索增强
- **非遮挡图例**：将 `.map-legend` 从 `position: absolute` 悬浮条改为 `.map-stage` 底部的 `flex-shrink: 0` 静态图例栏，彻底避免遮挡下方卡片。
- **地图缩放**：顶部控制栏提供 `75%` / `100%` / `125%` 缩放切换，同步缩放画布并在下一帧重绘 SVG 贝塞尔连线。
- **检索升级**：
  - Mode 1 搜索同时索引场景名、场景 ID、用户诉求、组件名、交互按钮标签（`affordances.label`）与快捷键（`shortcut`）。
  - Mode 2 左侧场景目录新增实时过滤输入框。

### 3.6 数据层校准
- 校准 `.pm/ux-scene-graph.yaml` 路线 2 末步 `meta.png` 的 `target` 坐标（右移对齐「复制 CLI」按钮）。

---

## 4. 验收清单

1. `viewer/styles.css` 与 `viewer/*.js` 零散落硬编码色值（仅 `tokens.css` 定义调色板）。
2. `node --check` 全部 JS 模块通过；11 项 Python `unittest` 全绿。
3. Playwright 真实 Chrome 双视口（`1440x900`、`390x844`）回归测试覆盖：浅色渲染、导览偏离恢复、URL Hash 刷新恢复、Diff 筛选与跨模式跳转、轨迹地图叠加、地图缩放与目录过滤，零 `pageerror` / HTTP `>= 400` / 横向溢出。
4. 逐张 `read` 实景截图完成浅色视觉与对比度人工复核。
