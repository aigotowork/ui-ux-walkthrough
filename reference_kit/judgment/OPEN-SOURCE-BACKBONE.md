# 开源底座借力协议（Open-Source Critique & Craft Backbone）

> 原则：绝不重复造劣质轮子。将设计批判、认知负荷审计、视觉工艺底线与微文案纪律直接锚定到开源社区经大规模验证的高分 Skill；将我们自有的工程投入集中在真正不可替代的差异化壁垒上。

## 一、四层分工：借力什么 vs 自研什么

| 层级 | 唯一权威来源 | 修订版本 / 许可 | 核心调用路径与机制 |
|---|---|---|---|
| **1. 双隔离设计批判与认知负荷审计** | **`pbakaus/impeccable`**（本地 `.sketches/impeccable/`） | Local checkout / **Apache-2.0** | `skill/reference/critique.md` + `critique-rubric.md`：强制双隔离 Sub-agent（Assessment A 设计总监 ∩ Assessment B 确定性探针），先 A 后 B 防锚定；内置 8 项认知负荷清单、工作记忆 `≤ 4` 法则（Cowan）、Nielsen 10 项（0–4 分 + 提分路径）与 Persona 走查。 |
| **2. 前端工艺底线与减法降噪** | **`pbakaus/impeccable`** + **`wondelai/skills@refactoring-ui`** | Local / **Apache-2.0** + `a060189f9381` / **MIT** | `impeccable` 的 `craft-floor.md`（反模式禁令）、`distill.md`（做减法）、`quieter.md`（工具降噪）；`refactoring-ui` 的灰阶优先与 8 项 10/10 视觉层级速查。 |
| **3. 界面与首屏微文案** | **`leonxlnx/taste-skill@taste-copywriting`** | `bada7b70eb0c` / **MIT** | 3 秒首屏读懂、按钮 2–4 词自解释、每节只给一个新事实/决策、去营销套话。 |
| **4. 独有差异化壁垒（自研保留）** | **`ui-ux-walkthrough`** + **本目录 1:1 解剖采集引擎** | 自有 | ① 第一人称洁净室任务走查、StateFrame 证据与跨轮 Diff；② `scripts/capture_dissection.mjs`（连续长图 + 1:1 像素坐标 `bbox` 骨架 + 真实动画编排沙盒）+ `Subject` 6 切面参考库 + 人机分歧校准 `calibrate`。 |

## 二、标准批判执行契约（替代自编松散评审）

对任何自研工具或官网执行盲审时，主控 Agent **必须**按以下双隔离协议派发，禁止把刚改过的开发清单泄题给评审官：

1. **Assessment A（独立设计总监）**：
   - 必读：`.sketches/impeccable/skill/reference/critique-rubric.md` + `craft-floor.md`。
   - 禁用：`ux.py probe`、`impeccable detect` 与本次改版 diff。
   - 必交：Design Specificity 判定、8 项认知负荷清单（含 `≤ 4` 违例）、Nielsen 10 项（0–4 + 提分路径）、双 Persona 走查、逐条 `F1..Fn`（P0–P3 + `distill/quieter` 解法）与 Top 3 结构减法。
2. **Assessment B（确定性探针与浏览器实证）**：
   - 运行：`ux.py probe <url> --json`、`impeccable detect --json`（如可用）与全空间双视口 Playwright 测量（控制台/网络报错、溢出、`<12px` 字号、`<44px` 移动触控、叠层 bbox 碰撞面积、构建哈希/工程黑话泄漏）。
3. **综合与减法整改**：
   - 合龙 A/B 报告，优先按 `distill.md` + `quieter.md` 砍掉冗余容器与信息叠加，再执行复验。
