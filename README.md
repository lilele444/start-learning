# ⚡ HW-LAB — 本地硬件研发白话教练与交互训练平台

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Dependencies](https://img.shields.io/badge/Dependencies-Zero-059669)](#快速开始)
[![Questions](https://img.shields.io/badge/Questions-43%20Engineering%20Drills-2563EB)](#核心功能)
[![Schematics](https://img.shields.io/badge/EDA%20Schematics-29%20SVGs-7C3AED)](#核心功能)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B.svg)](LICENSE)

**HW-LAB** 是一个**零第三方依赖、纯本地运行**的硬件研发学习与工程实战工作台，专为准备**硬件研发 / 电源硬件 / 高速数字 / FPGA 板级工程师**岗位的同学设计。

它不堆砌枯燥的长网课，而是把模电、数电、开关电源与高速 PCB 最容易踩坑的核心工程问题，做成「**1 分钟白话速懂卡 → 真实 EDA 级电路图刷题 → 交互仿真实验 → 实时可编辑本地 Markdown 笔记 → 流式 AI 答疑**」的完整学习闭环。

---

## ✨ 核心功能

| 模块 | 亮点特性 |
| :--- | :--- |
| **🧭 今日学习（掌握度通关制）** | 将第 1 周拆解为 **5 个固定核心知识点通关墙**（`🔴 待攻克` → `🟡 懂了大半` → `🟢 已掌握`），稳扎稳打全部变绿后再解锁第 2 ~ 6 周，彻底告别走马观花。 |
| **🎯 刷题练手（43 题 + 29 张 EDA 电路图）** | 覆盖摸底诊断、被动器件、二极管/三极管/MOSFET、运放比较器、LDO/Buck、数字接口与高速 PCB 排错；每题自带完整参数表、**可放大 SVG 工程原理图/数据手册曲线**及 **TI / ADI / Murata / NXP / AMD Xilinx / Yageo 原厂官方文档溯源**。 |
| **📝 我的笔记（实时可编辑 `.md` 工作台）** | 原生编辑本地 `notes/*.md` 文件（兼容 Obsidian / Typora / VS Code）：默认 **左编辑 + 右实时预览分屏**、支持 **GFM 表格 / 代码块 / 预览区直接勾选待办**、`800ms` 自动原子保存、`Ctrl+S`、4 套硬件笔记模板、安全回收站 `.trash/`；支持刷题页 **「📝 速记一笔」** 与问答框 **「📌 记入笔记」** 一键收藏。 |
| **📘 1 分钟白话速记卡 & 短板追踪** | 7 张高浓缩「一句话结论 + 生活类比 + 对比表 + 只背 2 条」图解卡，刷题时右上角一键抽屉查阅；配套短板状态看板与错题回炉队列。 |
| **💬 全局悬浮实时白话问答框** | 开箱即用 **零配置本地秒回**（30+ 硬件高频词典 + RC/SRF/结温/dB/Buck 峰值公式速算器）；点右上角 `⚙️ 设置` 填入任意 OpenAI 兼容 Key（**DeepSeek / 硅基流动 / 通义千问 / Gemini / 本地 Ollama**）即可切换 **真·SSE 流式 AI 答疑**，支持防剧透模式与代理/直连切换。 |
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

平台默认以 **⚡ 零配置本地秒回** 模式运行（免 Key 离线可用）。如需接入 DeepSeek、通义千问、硅基流动或本地 Ollama：

1. 点击页面右下角 **`💬 随时提问`** → 顶部 **`⚙️ 设置`**；
2. 选择引擎预设（例如 **DeepSeek 官方 API**，`Base URL` 为 `https://api.deepseek.com/v1`，模型填 `deepseek-flash` 或 `deepseek-chat`）；
3. 填入你自己的 API Key（仅保存在本地 `data/ai_config.json`，该文件已加入 `.gitignore` 不会被 Git 提交，且前端接口严格脱敏）；
4. 国内直连 API 建议将「网络连接方式」选为 **`直连（不走系统代理）`**，点击 **`🔌 测试连通`** 通过后保存即可。

---

## 📁 目录结构

```text
.
├── server.py               # 零依赖多线程 HTTP 服务（REST + SSE + 原子化持久化）
├── qa_engine.py            # 本地白话词典 + 硬件公式速算器 + OpenAI/Ollama 流式客户端
├── mentor_tools.py         # AI 导师读取待评改汇总与回写评改数据的命令行工具
├── start.ps1               # Windows PowerShell 一键启动脚本
├── LICENSE                 # MIT 开源协议
├── .gitignore              # 自动忽略本地 API Key、缓存与笔记回收站
├── static/                 # 零框架前端单页应用（支持亮色 / 暗黑模式）
│   ├── index.html          # 页面骨架与悬浮答疑抽屉
│   ├── styles.css          # 界面样式、分屏笔记编辑器与深色主题
│   ├── app.js              # 路由、刷题区、实时笔记工作台、问答框与 3s 热同步
│   ├── schematics.js       # 29 张 EDA 级 SVG 电路图与数据手册曲线库
│   └── simulators.js       # 3 个 Canvas 交互物理仿真实验室
├── data/                   # 本地 JSON 数据（明文可读、易迁移备份）
│   ├── questions.json      # 43 道工程题库（含完整已知参数与原厂文档引用）
│   ├── concepts.json       # 7 张 1 分钟白话速懂卡
│   ├── study_plan.json     # 掌握度通关制学习路线
│   ├── project_tracker.json# 功率板 & Zynq 核心板工程检查清单
│   ├── ai_config.example.json # 问答引擎配置示例（运行后自动生成本地 ai_config.json）
│   ├── submissions.json    # 本地答题提交记录（初始为空）
│   ├── reviews.json        # 导师评改记录（初始含欢迎留言）
│   ├── weaknesses.json     # 短板追踪库（初始为空）
│   ├── drafts.json         # 未提交草稿（初始为空）
│   └── qa_history.json     # 问答记录（初始为空）
└── notes/                  # 个人可编辑本地 Markdown 笔记目录
    ├── 00_欢迎使用与笔记上手指南.md
    └── 01_第1周被动器件白话速记卡.md
```

---

## 🧠 搭配 AI 编程助手（AI 导师闭环玩法）

HW-LAB 原生支持与任意本地 AI 助手（Antigravity / Cursor / Claude Code / Codex）协同批改：
1. 你在网页 `🎯 刷题练手` 填完作答并提交，系统会自动更新 `data/submissions.json` 与可读汇总 `data/latest_for_ai.md`；
2. 点击页面上的「📋 复制待评改口令」发给你的 AI 助手；
3. AI 助手读取 `data/latest_for_ai.md` 后，调用 `POST /api/mentor/apply`（或 `mentor_tools.py`）将结构化 4 段式评改、短板标签与定制加练题写回本地 JSON；
4. 网页每 3 秒自动热同步，评改卡片和通关墙进度实时刷新！

---

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源，欢迎 Star、Fork 或根据自己的方向（模拟 IC / 电源 / 嵌入式 / FPGA）自由扩展题库与电路图！
