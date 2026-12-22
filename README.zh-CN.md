<p align="center">
  <img src="assets/logo.svg" alt="ui-ux-walkthrough — 以用户之眼发现，以状态帧为证，从根因重构体验。" width="760" />
</p>

<p align="center">
  <strong>以用户之眼发现，以状态帧为证，从根因重构体验。</strong><br />
  <em>See like a user. Prove with state frames. Fix at the root.</em>
</p>

<p align="center">
  <a href="https://ui-ux-walkthrough.aigotowork.work">官方网站</a> ·
  <a href="README.md">English</a> ·
  <a href="ARCHITECTURE.md">架构设计</a> ·
  <a href="docs/research/THESIS.md">核心命题与 A/B 实证</a> ·
  <a href="SKILL.md">Agent Skill</a> ·
  <a href="CHANGELOG.md">更新日志</a> ·
  <a href="LICENSE">许可协议</a>
</p>

---

`ui-ux-walkthrough` 是一套工程化的 **UI/UX 走查方法论、CLI 工具链、AI Agent Skill 与交互式 UX Atlas 可视化工作台**。

传统 UI 评审常落入两个极端：要么是缺少证据的主观观后感与“死截图”，要么是脆弱的点击脚本（脚本全绿、用户依然卡死）。`ui-ux-walkthrough` 用**单一事实源（Single Source of Truth）**贯通全链路：

1. **静态交互语义本体（`.pm/ux-scene-graph.yaml`）**：用 `UserNeed → Scene → Pattern → Component → Affordance` 与 `TransitionEdge` 建模产品结构，上线前用 `ux.py lint` 拦截页面过载、热区拥挤与死胡同跳转。
2. **差分视觉状态帧（`*-frames.yaml`）**：借鉴视频编码 I/P/T 帧思想，将每次截图沉淀为可继承、可检索的认知节点，配备正向布尔断言与**三级摩擦归因（`control` / `component` / `scene`）**。
3. **分阶段 Clean-Room 走查（Phase-Gated）**：将“第一人称纯净体验（Stage 1）”“命中模式诊断（Stage 2~3）”与“反向合理性重审（Stage 4）”严格隔离，杜绝源码污染与吹毛求疵的伪需求。
4. **多审查面心智评审与可生长经验库（`knowledge/`、`*-review.yaml`）**：将平台内核与场景经验库彻底解耦（4 套 `surface_mode`、6 大正交维度、6 大审查面 Facet、8 类 `page_role`、26 条可召回策略），支持单 Agent 综合或多 Agent 并发调度（`ux.py knowledge plan`）、防泄题派发门禁（`ux.py guard-prompt`）、子 Agent 交付质检（`ux.py review audit`）、商业成熟度定级（`toy`/`functional`/`commercial`）与高杠杆跃迁提案（`elevations[]`），并与上游 `ProductProject V6 / ProductPRD` 双向对齐。
5. **3 空间交互式 UX Atlas（`ux.py atlas`）**：零构建人机决策工作台，按任务收口为 **01 产品与旅程 / 02 评审与决策（内联证据抽屉 + `expected_rev` 乐观并发裁决）/ 03 演进与经验库（语义对照、机器探针、视觉基准与策略信噪比飞轮）**，并面向协作 Agent 提供 `context / submit / verify` 三大意图原语与上游 V6 `ProductProject` ChangeSet 导出。
6. **统一品位引擎、Design Kit 编译器与模块化解剖器（`ui_ux_walkthrough.{taste,kit}`、`dissector/`、`ux-walkthrough taste|kit|dissect`）**：基于 **Pydantic v2**（单一模型驱动校验与实时 JSON Schema）、**Typer** CLI 与跨平台 **filelock** 构建，严格隔离只读内置种子与运行期可变状态；通过 `surface_mode` 桥接 `context`、严格品类隔离的黄金切片池、账本新陈代谢引擎（Top-6 预算）与 `<3000 tokens` 可执行施工图纸，系统性打破大模型“均值回归”平庸感。

## 快速开始

### 1. 安装 CLI

```bash
git clone https://github.com/aigotowork/ui-ux-walkthrough.git
cd ui-ux-walkthrough
python3 -m pip install -e .
```

或免安装直接运行（需 Python 3.10+ 与 `PyYAML>=6,<7`）：

```bash
python3 -m pip install 'PyYAML>=6,<7'
python3 scripts/ux.py --help
```

### 2. 运行内置最小样例

```bash
# 1. 静态本体体检
python3 scripts/ux.py lint examples/minimal/.pm/ux-scene-graph.yaml

# 2. 校验状态帧链与三级归因
python3 scripts/ux.py validate examples/minimal/.pm/experiments/onboarding-frames.yaml \
  --ontology examples/minimal/.pm/ux-scene-graph.yaml

# 3. 自动派生 Markdown 报告骨架
python3 scripts/ux.py summarize examples/minimal/.pm/experiments/onboarding-frames.yaml \
  --ontology examples/minimal/.pm/ux-scene-graph.yaml

# 4. 启动交互式 UX Atlas
python3 scripts/ux.py atlas --project-dir examples/minimal --port 8790
```

浏览器访问 `http://127.0.0.1:8790` 即可体验产品地图、热区工作台、问题清单与语义 Diff。

另开终端运行 `curl -fsS http://127.0.0.1:8790/api/atlas | python3 -m json.tool`，在 `traces` 中查找 `onboarding-demo`。这是查看器内部的只读接口，自动化请使用 CLI。三张演示截图的复现方法见[示例说明](examples/minimal/README.md)。

### 3. 作为 AI Agent Skill 接入

仓库根目录自带 `SKILL.md`，可直接通过软链接接入 OpenCode / Claude Code 等支持 Skill 的 Agent 环境：

```bash
ln -s "$(pwd)" ~/.config/opencode/skills/ui-ux-walkthrough
```

## 核心子命令

| 子命令 | 说明 |
|---|---|
| `ux.py lint` | 校验本体结构、过载告警、`bbox`/`guide_flows` 与覆盖率 |
| `ux.py brief` | 编译 JIT 分阶段 Clean-Room 走查任务书（`--phase explore` / `diagnose`） |
| `ux.py validate` | 校验帧链继承、受控断言命名与 `friction_target` 三级归因 |
| `ux.py summarize` | 从帧链自动派生摩擦分布、归因落点、本体漂移与图谱增量 |
| `ux.py diff` | 视口感知跨版本语义 Diff，识别已消项、新退化与高危未复测区 |
| `ux.py merge` | 将审计覆盖率、基准预览图与断链安全回写本体 |
| `ux.py atlas` | 启动交互式 UX Atlas Web 工作台 |
| `ux.py taste` | 运行八维品位评判、纵向 `diff`、人机分歧校准与账本新陈代谢（Top-6 预算） |
| `ux.py kit` | 管理品类隔离黄金切片并编译 `<3000 tokens` 可执行 Design Kit 施工图纸 |
| `ux.py dissect` | 采集外部标杆 1:1 连续长图、`bbox` 骨架与真实动效编排沙盒 |

> 通过 `pip install -e .` 安装后，也可直接使用 `ux-walkthrough <子命令>`。

## 运行测试

```bash
python3 -m unittest discover -s tests -v
for f in viewer/*.js scripts/*.js; do node --check "$f"; done
```

## 许可协议

本项目采用 **[PolyForm Noncommercial License 1.0.0](LICENSE)**（非商业用途免费许可协议）：

- **非商业用途免费**：个人学习、科研实验、教育公益、非商业开源项目可免费使用、修改与分发。
- **商业用途需单独授权**：任何营利性组织、商业产品研发、咨询服务或 SaaS 运营中使用本项目，需提前向 `aigotowork` 申请商业授权，请通过 [GitHub Issues](https://github.com/aigotowork/ui-ux-walkthrough/issues) 联系。
