# ⚡ HW-LAB — 本地硬件研发白话教练与交互训练平台

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Dependencies](https://img.shields.io/badge/Dependencies-Zero-059669)](#快速开始)
[![Hardware Drills](https://img.shields.io/badge/Hardware-43%20Drills%20%2B%2029%20SVGs-2563EB)](#核心功能)
[![FPGA Timing](https://img.shields.io/badge/FPGA%20Timing-ModelSim%20Verified-0D9488)](#核心功能)
[![PCB Audit](https://img.shields.io/badge/PCB%20Audit-9%20Board%20SVGs%20%2B%2020%20Checks-D97706)](#核心功能)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B.svg)](LICENSE)

**HW-LAB** 是一个**零第三方依赖、纯本地运行**的硬件研发学习与工程实战工作台，专为准备**硬件研发 / 电源硬件 / 高速 PCB / FPGA 逻辑设计**岗位的同学设计。

它不堆砌枯燥的长网课，而是把模电、数电、开关电源、FPGA 逐拍时序与 PCB 绘图规范最容易踩坑的核心工程问题，做成「**1 分钟白话速懂卡 → 真实 EDA 电路图刷题 → FPGA 交互式手画时序图 → PCB 可视化审图找茬 → 实时可编辑本地 Markdown 笔记 → 流式 AI 答疑**」的完整学习闭环。

---

## ✨ 核心功能

| 模块 | 亮点特性 |
| :--- | :--- |
| **🧭 今日学习（掌握度通关制）** | 将第 1 周拆解为 **5 个固定核心知识点通关墙**（`🔴 待攻克` → `🟡 懂了大半` → `🟢 已掌握`），稳扎稳打全部变绿后再解锁第 2 ~ 6 周，彻底告别走马观花。 |
| **🎯 刷题练手（43 题 + 29 张 EDA 电路图）** | 覆盖摸底诊断、被动器件、二极管/三极管/MOSFET、运放比较器、LDO/Buck、数字接口与高速 PCB 排错；每题自带完整参数表、**可放大 SVG 工程原理图/数据手册曲线**及 **TI / ADI / Murata / NXP / AMD Xilinx / Yageo 原厂官方文档溯源**。 |
| **⏱️ FPGA 时序（代码 → 交互手画波形工作台）** | **全新上线**：内置 5 道经 **ModelSim 10.4 实跑验证（100% 比特级一致）** 的 Verilog-2001 经典模块（流水灯、按键两级同步消抖、饱和秒表、反应力 6 状态机 FSM、UART 8N1 发送器）；VS Code 深色语法高亮（禁用连字清晰区分 `<=`）、WaveDrom 风格 **点击/横扫拖拽交互式 SVG 时序画布**、防剧透首错拍定位、**🎬 逐拍显微镜**（对比上升沿前旧值 vs 后新值）、**✨ AI 一键出 Verilog 新题**（本机安装 ModelSim 时自动 `vlog` 语法验真）与 A4 横版空白纸打印。 |
| **📐 PCB 绘图（可视化审图找茬与规范训练台）** | **全新上线**：浓缩百页级 EDA 实战规范与 IPC/EMC 工程标准，提供 **3 大实战子模块**：① **12 关审图实战**（6 幅可点击找茬的 EDA 俯视多层 PCB SVG：铺铜禁区/碎铜、Stub/直角/环路、DC-DC 去耦、4 层板差分/伴随地孔/跨分割、220V 安规爬电/Mark 梯形防反/端子朝向、QFN 俯仰视镜像/BGA 扇出 + 3 关 A/B 方案对比 + 3 关网络识网/安规/交付快练）；② **6 张可实时检索规范速查卡**（一键存入笔记）；③ **20 项投板打样前持久化自检清单**（支持重置开新板）。 |
| **📝 我的笔记（实时可编辑 `.md` 工作台）** | 原生编辑本地 `notes/*.md` 文件（兼容 Obsidian / Typora / VS Code）：默认 **左编辑 + 右实时预览分屏**、支持 **GFM 表格 / 代码块 / 预览区直接勾选待办**、`800ms` 自动原子保存、`Ctrl+S`、4 套硬件笔记模板、安全回收站 `.trash/`；支持刷题页、FPGA 页、PCB 页与问答框 **一键「📌 记入笔记」**。 |
| **📘 1 分钟白话速记卡 & 短板追踪** | 7 张高浓缩「一句话结论 + 生活类比 + 对比表 + 只背 2 条」图解卡，刷题时右上角一键抽屉查阅；配套短板状态看板与错题回炉队列。 |
| **💬 全局悬浮实时白话问答框** | 开箱即用 **零配置本地秒回**（覆盖模电/数电/FPGA 时序/PCB 规范的高频词典 + RC/SRF/结温/dB/Buck 峰值公式速算器）；点右上角 `⚙️ 设置` 填入任意 OpenAI 兼容 Key（**DeepSeek / 硅基流动 / 通义千问 / Gemini / 本地 Ollama**）即可切换 **真·SSE 流式 AI 答疑**，自动感知当前题型/Verilog 拍号/PCB 关卡上下文，支持防剧透模式与代理/直连切换。 |
| **🛠️ 工具箱（物理实验室 + 双板卡闭环）** | 内置 **3 个 Canvas 交互实验室**（Buck 波形与电感纹波、MLCC Bode 阻抗与双电容反谐振、I2C 上拉权衡）、典型功率板与 Zynq 核心板检查清单，以及面向 AI 导师（如 Antigravity / Claude / Codex）的本地 Markdown/JSON 数据桥接接口。 |

---

## 🚀 快速开始

只需要安装 **Python 3.10+**，**无需 `pip install` 任何依赖**，下载后 10 秒即可跑起来！

### 1. 获取项目

```bash
git clone https://github.com/lilele444/start-learning.git
cd start-learning
```

> 也可以直接从本仓库右侧 [Releases](https://github.com/lilele444/start-learning/releases) 下载 `.zip` 压缩包并解压。

### 2. 启动本地服务

- **Windows PowerShell 一键启动（自动弹出浏览器）**：
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\start.ps1
  ```
- **Windows / macOS / Linux 通用启动命令**：
  ```bash
  python server.py --host 127.0.0.1 --port 8765
  ```

启动后在浏览器打开：**http://127.0.0.1:8765**

---

## 🤖 配置在线流式 AI 答疑（可选）

平台默认以 **⚡ 零配置本地秒回** 模式运行（免 Key 离线可用）。如需接入 DeepSeek、通义千问、硅基流动或本地 Ollama（同时解锁 **FPGA AI 自动出题**）：

1. 点击页面右下角 **`💬 随时提问`** → 顶部 **`⚙️ 设置`**；
2. 选择引擎预设（例如 **DeepSeek 官方 API**，`Base URL` 为 `https://api.deepseek.com/v1`，模型填 `deepseek-flash` 或 `deepseek-chat`）；
3. 填入你自己的 API Key（仅保存在本地 `data/ai_config.json`，该文件已加入 `.gitignore` 不会被 Git 提交，且前端接口严格脱敏）；
4. 国内直连 API 建议将「网络连接方式」选为 **`直连（不走系统代理）`**，点击 **`🔌 测试连通`** 通过后保存即可。

---

## 📁 目录结构

```text
.
├── server.py                  # 零依赖多线程 HTTP 服务（REST + SSE + 原子化持久化）
├── qa_engine.py               # 本地白话词典（模电/数电/FPGA/PCB）+ 速算器 + 流式 LLM 客户端
├── mentor_tools.py            # AI 导师读取待评改汇总与回写评改数据的命令行工具
├── start.ps1                  # Windows PowerShell 一键启动脚本
├── LICENSE                    # MIT 开源协议
├── .gitignore                 # 自动忽略本地 API Key、缓存与笔记回收站
├── static/                    # 零框架前端单页应用（支持亮色 / 暗黑模式）
│   ├── index.html             # 页面骨架与悬浮答疑抽屉
│   ├── styles.css             # 全站样式、分屏笔记、FPGA 波形画布与 PCB 俯视审图样式
│   ├── app.js                 # 路由、刷题区、实时笔记工作台、问答框与 3s 热同步
│   ├── schematics.js          # 29 张 EDA 级 SVG 电路图与数据手册曲线库
│   ├── simulators.js          # 3 个 Canvas 交互物理仿真实验室
│   ├── fpga_timing.js         # FPGA 代码 → 交互式 SVG 时序画布与逐拍显微镜
│   └── pcb_design.js          # PCB 9 幅多层俯视 SVG 审图找茬 + 规范速查 + 20 项自检清单
├── data/                      # 本地 JSON 数据（明文可读、易迁移备份）
│   ├── questions.json         # 43 道模电/数电/电源/高速硬件工程题库
│   ├── concepts.json          # 7 张 1 分钟白话速懂卡
│   ├── fpga_tasks.json        # 5 道经 ModelSim 10.4 验真的 Verilog-2001 时序题
│   ├── pcb_drills.json        # 12 关 PCB 审图/对比/硬技能题 + 6 张速查卡 + 20 项出图清单
│   ├── study_plan.json        # 掌握度通关制学习路线
│   ├── project_tracker.json   # 功率板 & Zynq 核心板工程检查清单
│   ├── ai_config.example.json # 问答引擎配置示例（运行后自动生成本地 ai_config.json）
│   ├── submissions.json       # 本地硬件答题提交记录（初始为空）
│   ├── fpga_submissions.json  # 本地 FPGA 时序画图记录（初始为空）
│   ├── pcb_progress.json      # 本地 PCB 审图与 20 项清单进度（初始为空）
│   ├── reviews.json           # 导师评改记录（初始含欢迎留言）
│   ├── weaknesses.json        # 短板追踪库（初始为空）
│   ├── drafts.json            # 未提交草稿（初始为空）
│   └── qa_history.json        # 问答记录（初始为空）
└── notes/                     # 个人可编辑本地 Markdown 笔记目录
    ├── 00_欢迎使用与笔记上手指南.md
    └── 01_第1周被动器件白话速记卡.md
```

---

## 🧠 搭配 AI 编程助手（AI 导师闭环玩法）

HW-LAB 原生支持与任意本地 AI 助手（Antigravity / Cursor / Claude Code / Codex）协同批改：
1. 你在网页 `🎯 刷题练手`、`⏱️ FPGA 时序` 或 `📐 PCB 绘图` 提交作答/手绘波形/审图疑问，系统会自动更新本地 JSON 与可读汇总 `data/latest_for_ai.md`；
2. 点击页面上的「📋 复制待评改口令」发给你的 AI 助手；
3. AI 助手读取 `data/latest_for_ai.md` 后，调用 `POST /api/mentor/apply`（或 `mentor_tools.py`）将结构化 4 段式评改、FPGA/PCB 专项点评与定制加练题写回本地；
4. 网页每 3 秒自动热同步，评改卡片和通关墙进度实时刷新！

---

## 📋 更新日志

- **v1.2.0 (2026-12-17)**
  - 新增 **「📐 PCB 绘图规范与审图找茬训练台」**：9 幅纯 XML 1.0 多层 EDA 俯视/叠层 PCB 交互 SVG、12 关审图找茬/A-B 选优/硬技能快练、6 张可检索规范白话卡与 20 项出图前持久化自检清单。
  - 新增 **「⏱️ FPGA 代码 → 交互式手画时序图工作台」**：5 道经 ModelSim 10.4 官方 Testbench 与逐拍波形 100% 比特级验真的 Verilog-2001 经典模块、点击/横扫画波形画布、逐拍显微镜、无连字代码视图与 AI 出题（支持本机 `vlog` 自动验真）。
  - 扩展本地问答引擎：新增 FPGA 时序与 PCB 绘图专项词典，并自动注入当前 Verilog 拍号 / PCB 关卡上下文。
- **v1.0.0**
  - 首发模电/数电掌握度通关工作台、43 题 + 29 张 EDA SVG 电路图、3 个 Canvas 仿真实验室、实时可编辑 Markdown 分屏笔记与零配置/流式 AI 悬浮问答框。

---

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源，欢迎 Star、Fork 或根据自己的方向（模拟 IC / 电源 / 高速 PCB / 嵌入式 / FPGA）自由扩展题库与训练模块！
