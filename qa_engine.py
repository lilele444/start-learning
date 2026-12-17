#!/usr/bin/env python3
"""
HW-LAB Real-Time Plain-Language Q&A Engine (Zero External Dependencies)
Supports:
  1. Mode A/B: OpenAI-compatible API / Local Ollama SSE streaming (Context-aware & plain-language)
  2. Mode C: Zero-config local instant engine (30+ hardware plain glossary + formula calculator + local card search)
"""

from __future__ import annotations

import json
import math
import re
import shutil
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Iterator

LLM_PRESETS = {
    "local": {
        "label": "零配置本地秒回模式（无需 Key）",
        "base_url": "",
        "model": "",
        "needs_key": False,
    },
    "deepseek": {
        "label": "DeepSeek 官方 API",
        "base_url": "https://api.deepseek.com/v1",
        "model": "deepseek-flash",
        "needs_key": True,
    },
    "siliconflow": {
        "label": "硅基流动 SiliconFlow（支持免费/低价模型）",
        "base_url": "https://api.siliconflow.cn/v1",
        "model": "Qwen/Qwen2.5-7B-Instruct",
        "needs_key": True,
    },
    "dashscope": {
        "label": "阿里云百炼 · 通义千问",
        "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1",
        "model": "qwen-plus",
        "needs_key": True,
    },
    "gemini_openai": {
        "label": "Google Gemini (OpenAI 兼容接口)",
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai",
        "model": "gemini-2.5-flash",
        "needs_key": True,
    },
    "ollama": {
        "label": "本地离线 Ollama（免费无需 Key）",
        "base_url": "http://127.0.0.1:11434/v1",
        "model": "qwen2.5:7b",
        "needs_key": False,
    },
    "custom": {
        "label": "自定义 OpenAI 兼容接口",
        "base_url": "https://api.openai.com/v1",
        "model": "gpt-4o-mini",
        "needs_key": True,
    },
}

DEFAULT_AI_CONFIG: dict[str, Any] = {
    "provider": "local",
    "base_url": "",
    "model": "",
    "api_key": "",
    "spoiler_free": True,
    "proxy_mode": "system",
    "proxy_url": "",
}

# Curated 30+ ultra-plain hardware glossary entries
GLOSSARY: list[dict[str, Any]] = [
    {
        "keys": ["磁饱和", "深度磁饱和", "isat", "饱和电流", "冰球杆", "电感饱和"],
        "title": "电感磁饱和与 Isat（饱和电流）",
        "one_liner": "Isat 是电感里面磁芯的「蓄磁上限」；电流超了磁芯彻底吸满，电感瞬间退化成 0Ω 铜线，电流飙升直接炸开关管！",
        "analogy": "把电感磁芯想成一块吸水的海绵：水倒太多海绵吸满一滴也装不下（饱和），后面的水直接猛冲出去挡不住。",
        "points": [
            "Isat 和 Irms 都是电感自己的参数，不是开关管的参数。",
            "Buck 标称 3A 只是平均电流，锯齿波最高峰值 Ipeak = Iout + ΔIL/2 更大！",
            "选型铁律：Isat 至少 ≥ 1.3 × Ipeak（高温下磁芯 Isat 还会掉 15%~25%）。",
            "示波器特征：三角波顶部突然向上翘起一个尖勾（冰球杆形状）。"
        ],
        "concept_id": "C1-IND",
    },
    {
        "keys": ["irms", "温升电流", "dcr", "电感发热"],
        "title": "电感 Irms（温升电流）与 DCR",
        "one_liner": "Irms 管的是电感外面绕的铜线会不会发烫烤糊，由铜线直流电阻 DCR 发热（P = I²·DCR）决定。",
        "analogy": "电感铜线越细、内阻 DCR 越大，通大电流就像细电线超载，会慢慢变烫。",
        "points": [
            "Irms 通常是让电感自己升温 40℃ 时的有效值电流。",
            "Irms 超标是「慢慢烫坏」，Isat 超标是「一瞬间炸开关管」。",
            "选电感两个数都要留余量：Irms ≥ 满载平均电流，Isat ≥ 1.3 × 峰值电流。"
        ],
        "concept_id": "C1-IND",
    },
    {
        "keys": ["磁珠", "ferrite", "600ω@100mhz", "电感与磁珠", "电感和磁珠"],
        "title": "磁珠（Ferrite Bead）与普通电感的区别",
        "one_liner": "磁珠低频是导线、高频变纯电阻把杂波吃掉转成微热；普通电感只挡不吃，容易跟电容发生共振反而放大噪声。",
        "analogy": "磁珠 = 吸音海绵（把吵闹声吃掉）；电感 = 硬玻璃墙（声音撞上去弹来弹去还产生回声共振）。",
        "points": [
            "磁珠最适合：几十 mA 小电流、怕吵的模拟电源（如 Zynq PLL / ADC）。",
            "两大禁区：① 大电流核电（如 1.0V/2A）绝不能串磁珠（DCR 掉压直接拉死芯片）；② 两块地平面之间别乱串磁珠！"
        ],
        "concept_id": "C1-FB",
    },
    {
        "keys": ["地弹", "跨分割", "回流路径", "agnd", "dgnd", "pgnd", "共地", "地平面"],
        "title": "地平面、回流路径与为什么不能在两地间乱串磁珠",
        "one_liner": "AGND/DGND/PGND 本来都是 0V 参考点（连一起绝不会正负短路）；高频回流电流紧贴信号线正下方走，被缝隙或磁珠挡住会绕大圈变成强辐射天线！",
        "analogy": "把信号线当成高架桥上的去程车流，地平面就是桥底下的回程车道。桥底下如果挖条沟（跨分割）或设路障（串磁珠），回程车被迫绕远路，乱成一锅粥（EMI 干扰暴增）。",
        "points": [
            "高频电流遵循「最小电感 / 最小环路面积」路径，紧贴信号正下方流回。",
            "现代高速板优先保持一整张完整统一的地平面，靠器件分区布局隔离，不要随便切碎地平面。",
            "高速信号换层时，旁边顺手打一颗地过孔（Stitching Via）给回流搭电梯。"
        ],
        "concept_id": "C1-FB",
    },
    {
        "keys": ["开尔文", "kelvin", "采样电阻", "四线", "铜皮电阻"],
        "title": "四线开尔文连接（Kelvin Sensing）",
        "one_liner": "大电流走外侧粗铜皮，两根细采样线必须从采样电阻焊盘「内侧正中心」单独拉去运放，彻底躲开铜皮自带的毫欧电阻误差！",
        "analogy": "别在挤满 5A 大货车的粗糙公路上量细微电压差，要从电阻脚内侧专门拉两条几乎不通电流的安静小路去量。",
        "points": [
            "几毫米 PCB 铜皮 + 焊锡就有 2~5mΩ 电阻，混进 10mΩ 采样电阻里会凭空多出 30%~50% 误差！",
            "运放输入端几乎不吃电流（微安级），所以细采样线上几乎零压降，量到的就是纯纯的采样电阻本体压降。"
        ],
        "concept_id": "C1-RES",
    },
    {
        "keys": ["耐压", "0402", "0603", "0805", "1206", "电阻耐压", "高压电阻", "拉弧"],
        "title": "贴片电阻耐压红线（高压必查）",
        "one_liner": "高压选电阻不能只算功率烫不烫，还要查封装的最大工作电压——小封装两头太近，不发热也会直接高压打火击穿！",
        "analogy": "就像两根高压电线不能离太近：0402 两端焊盘不到半毫米，200V 加在上面直接跳火花击穿。",
        "points": [
            "背熟 4 个封装耐压上限：0402 ≈ 50V ｜ 0603 ≈ 75V ｜ 0805 ≈ 150V ｜ 1206 ≈ 200V。",
            "200V/240V 高压母线分压：不要单颗硬扛，换 1206 大封装并用 2~3 颗串联分担电压，每颗实扛 ≤ 耐压的 60%。"
        ],
        "concept_id": "C1-RES",
    },
    {
        "keys": ["直流偏压", "dc bias", "dcbias", "x5r", "x7r", "y5v", "mlcc", "陶瓷电容", "薄膜电容"],
        "title": "MLCC 直流偏压衰减与介质选型",
        "one_liner": "X5R/X7R/Y5V 贴片陶瓷电容加上直流电压后有效容量会大幅缩水；封装越小、耐压越低掉得越狠！",
        "analogy": "已经塞满一半衣服的行李箱（直流电压占了空间），真正能伸缩吸收交流波纹的容量变小了。",
        "points": [
            "材质怎么挑：电源滤波选 X7R（最稳 ±15%）或 X5R；严禁 Y5V（高温直接掉 80%）。",
            "为什么不换薄膜电容？20uF 薄膜电容大得像半块麻将牌，塞不进贴片小封装；大容值用「多颗 1206 X7R」或「固态/铝电解 + MLCC」。",
            "降额铁律：耐压至少 ≥ 2 倍工作电压，最终以村田/TDK 的 DC-Bias 实测曲线为准。"
        ],
        "concept_id": "C1-CAP",
    },
    {
        "keys": ["自谐振", "srf", "esl", "esr", "去耦", "并联电容", "反谐振"],
        "title": "电容自谐振频率（SRF）与高低频去耦",
        "one_liner": "真实电容 = ESR + ESL + C 串联；信号频率低于 f_SRF 它是电容，超过 f_SRF 它会叛变成电感，失去滤波能力！",
        "analogy": "10uF 大电容像大力胖子，拦低频大浪但转身慢；0.1uF (0402) 像敏捷瘦子，专拦几十 MHz 高频小毛刺，两者并联覆盖更宽频段。",
        "points": [
            "公式：f_SRF = 1 / (2π√(L·C))，切记代入「偏压缩水后的有效容值」算！",
            "速算技巧：nH (10^-9) × uF (10^-6) = 10^-15，凑成偶数次幂（10^-16 或 10^-18）开根号绝不出错。",
            "可以点左侧「🛠️ 工具箱 → 交互实验室 → MLCC 阻抗曲线」直接看 V 字形曲线！"
        ],
        "concept_id": "C1-CAP",
    },
    {
        "keys": ["db", "分贝", "滚降", "十倍频", "截止频率", "rc滤波", "低通"],
        "title": "RC 截止频率与 dB（分贝）秒算口诀",
        "one_liner": "电压分贝 Gain(dB) = 20·log10(Vout/Vin)；一阶 RC 低通超过 fc = 1/(2πRC) 后，频率每涨 10 倍，电压缩水成原来的 1/10（降 20dB）。",
        "analogy": "分贝就是用「加减法」代替「乘除法」的工程记号，记住 4 个锚点数就不用按计算器。",
        "points": [
            "必背 4 个锚点：0.707 倍 = -3dB（截止频率）｜ 1/2 = -6dB ｜ 1/10 = -20dB ｜ 1/100 = -40dB。",
            "小算盘提示：你可以直接对我发「10k 10nF 截止频率」或「-20dB 是几倍」，我立刻帮你算！"
        ],
        "concept_id": "C1-RC",
    },
    {
        "keys": ["跟随器", "电压跟随器", "负载效应", "带负载", "缓冲"],
        "title": "运放电压跟随器与级联负载效应",
        "one_liner": "无源 RC 滤波器后面如果接一个阻值不大的后级，会被抢走一半电压且截止频率漂高；中间插一个运放电压跟随器隔离即可！",
        "analogy": "电压跟随器就像一个「只看不拿、自己出钱复刻」的传话门卫：输入电阻无穷大（绝不吸前级电流），输出电阻极小（随便带后级负载）。",
        "points": [
            "比如 10kΩ RC 后面直接接 10kΩ 后级：① 直流分压直接掉一半（-6dB）；② 两个 10kΩ 并联等效变 5kΩ，截止频率偷偷翻倍！",
            "工程经验：后级输入阻抗最好 ≥ 10 倍前级输出阻抗，否则加运放电压跟随器隔离。"
        ],
        "concept_id": "C1-RC",
    },
    {
        "keys": ["vgs(th)", "vth", "阈值电压", "rds(on)", "逻辑电平", "mos选型", "mosfet"],
        "title": "MOSFET 选型陷阱：Vgs(th) vs Rds(on)@Vgs",
        "one_liner": "Vgs(th) 只是 250uA 刚滴水的门槛，绝不是完全导通电压！3.3V MCU 直驱 NMOS 必须查手册是否明确标了「Rds(on) @ 2.5V / 3.3V」。",
        "analogy": "把 NMOS 当成水龙头：只标 @10V 的重型阀门把手太沉，3.3V 只拧开一条细缝，内阻高达几欧姆，通大电流直接烧红！",
        "points": [
            "MOS 三个脚叫：栅极(G)、漏极(D)、源极(S)——千万别叫成基极（基极是三极管的 B 极）。",
            "看 3.3V 能不能彻底打开，只看手册里「@Vgs ≤ 3.3V 的 Rds(on)」那一栏！"
        ],
        "concept_id": "C0-MOS",
    },
    {
        "keys": ["热阻", "rθja", "结温", "tj", "温升"],
        "title": "热阻 RθJA 与芯片结温 Tj 计算",
        "one_liner": "热阻 RθJA = 80℃/W 意思就是「芯片每发 1W 热，内部温度比周围空气高 80℃」；结温 Tj = 环境温度 Ta + 功耗 P × RθJA。",
        "analogy": "热阻就像芯片身上穿的棉袄厚度：棉袄越厚（RθJA 越大），发同样的热，里面闷得越烫！",
        "points": [
            "三步小学乘法：① 算功耗 P = I² × Rds(on)；② 算升温 ΔT = P × RθJA；③ 加环境温度 Tj = Ta + ΔT。",
            "硅芯片最高允许结温通常是 125℃ 或 150℃，工程上尽量控制在 85℃~100℃ 以内最安心。"
        ],
        "concept_id": "C0-MOS",
    },
    {
        "keys": ["高边", "pmos", "低边", "自举", "bootstrap", "vgs_max", "栅氧"],
        "title": "高边开关：为什么 3.3V 推不动高边 NMOS？高边 PMOS 怎么控？",
        "one_liner": "NMOS 高边导通时 S 极电压往上抬，反向压小 Vgs = 3.3V - Vs 导致卡死发烫；高边要么用自举升压把 G 举到比电源还高，要么改用「小 NMOS + 分压电阻 + 高边 PMOS」！",
        "analogy": "PMOS 的 S 极焊在高压电源上：G 等于电源电压（压差 0V）就关断，G 被拉低就导通。用一颗低边小 NMOS 当「拉绳开关」，把 3.3V MCU 和 12V/24V 高压彻底隔开！",
        "points": [
            "绝不能把 3.3V MCU 直接连 12V/24V PMOS 栅极：① 3.3V 依然比 12V 低 8.7V 关不掉；② 高压反灌烧毁 MCU。",
            "24V 以上高压 PMOS 必须加 R1/R2 分压，绝不能让 |Vgs| 超过 ±20V 栅极氧化层耐压红线！"
        ],
        "concept_id": "C0-MOS",
    },
    {
        "keys": ["开漏", "open-drain", "上拉电阻", "灌电流", "iol", "vol", "i2c", "线与"],
        "title": "I2C 开漏输出、灌电流 Iol 与低电平 VOL",
        "one_liner": "开漏引脚里面只有下拉开关没有上拉开关，靠外部电阻拉高；Rp 太小会灌电流过大拉不低 VOL 且烧口，Rp 太大给寄生电容充电太慢变锯齿波。",
        "analogy": "拴着橡皮筋（Rp）的绳子：每个芯片都能把它拽到地（拉低），松手靠橡皮筋弹回 3.3V（拉高）。橡皮筋太软弹太慢，太硬手拽不动还勒伤手！",
        "points": [
            "灌电流（Sink）：电流从 3.3V 经电阻倒灌进芯片引脚流到地，标准上限 Iol_max = 3mA（按总线上最弱的芯片算）。",
            "VOL_max = 0.4V：拉成逻辑 0 时，内部下拉 MOS 自身内阻上的残余电压绝不能超 0.4V，否则从机不认它是 0！",
            "阻值越小 → 上升越快抗干扰越强，但下拉电流与功耗 P = Vcc²/Rp 越大。"
        ],
        "concept_id": "C0-I2C",
    },
    {
        "keys": ["米勒", "miller", "qg", "开关损耗", "导通损耗", "栅极电阻"],
        "title": "MOSFET 米勒平台与开关损耗（第 2 周预告）",
        "one_liner": "MOS 开通瞬间，驱动电流有一段时间全被寄生电容 Cgd 抢去充电，导致 Vgs 停顿变平（米勒平台），此时电压和电流同时很大，发热最集中！",
        "analogy": "开大水闸的一瞬间，水闸卡在半开状态最费劲、水花冲刷最猛；卡得越久（米勒平台越长），开关损耗越容易烧管。",
        "points": [
            "导通损耗看 Rds(on)（开着的时候发的热）；开关损耗看 Qg 和开关频率 fsw（一开一关瞬间发的热）。",
            "栅极电阻 Rg 太大开关慢发热大，太小会产生高频振铃和 EMI 干扰。"
        ],
        "concept_id": "C0-MOS",
    },
    {
        "keys": ["虚短", "虚断", "运放", "cmrr", "压摆率", "gbw", "滞回"],
        "title": "运放核心直觉（第 3 周预告）",
        "one_liner": "负反馈闭环时运放拼命让两输入脚电压相等（虚短），且输入脚几乎不吸电流（虚断）；做快速开关阈值判断请用专用「比较器」，加正反馈形成「滞回」防抖。",
        "analogy": "运放像一个极度强迫症的调温师（一直微调让两端相等）；比较器像干脆利落的电灯开关（要么全亮要么全灭）。",
        "points": [
            "GBW 管小信号最高频率（带宽 = GBW / 增益）；压摆率 SR 管大信号电压最高爬坡速度。",
            "滞回比较器引入正反馈，让「开灯阈值」比「关灯阈值」高一点，小毛刺噪声就不会引起疯狂抖动。"
        ],
        "concept_id": "",
    },
    {
        "keys": ["buck", "伏秒平衡", "ccm", "dcm", "纹波", "弹簧接地", "ldo", "psrr"],
        "title": "LDO 与 Buck 开关电源核心（第 4 周预告）",
        "one_liner": "LDO 像可变电阻把多余电压全变成热（压差大必发烫）；Buck 靠高速开关 + 电感储能高效率降压，测纹波必用「接地弹簧针 + 20MHz 带宽限制」。",
        "analogy": "12V 降 3.3V：LDO 像拿手刹硬磨降速（手刹冒烟）；Buck 像一脚油门一脚滑行靠惯性（电感）稳在 3.3V，效率高达 90%+！",
        "points": [
            "Buck 占空比 D ≈ Vout / Vin；电感电流连续叫 CCM，轻载掉到 0 断续叫 DCM。",
            "用长鳄鱼夹测电源纹波会把开关磁场全吸进来变成满屏假毛刺，一定要换接地弹簧针！"
        ],
        "concept_id": "C1-IND",
    },
    {
        "keys": ["setup", "hold", "建立时间", "保持时间", "亚稳态", "打拍", "推挽", "悬空", "浮空"],
        "title": "数字时序 Setup/Hold 与 CMOS 输入悬空（第 5 周预告）",
        "one_liner": "建立时间是时钟来之前数据要提前站稳，保持时间是时钟过后数据要多站一会儿；CMOS 输入脚绝不能悬空，否则飘到 Vcc/2 让上下管同时导通发烫！",
        "analogy": "拍照（时钟沿）：按下快门前要提前摆好姿势（Setup），按下后别立刻乱动（Hold），否则照片糊成重影（亚稳态）。",
        "points": [
            "保持时间（Hold）违例靠「降低时钟频率」解决不了！因为它只跟同一个时钟沿有关。",
            "外部异步信号进 FPGA/Zynq 用两级触发器打拍，把亚稳态概率压到几百年不遇。"
        ],
        "concept_id": "",
    },
    {
        "keys": ["特征阻抗", "串联端接", "反射", "ddr3", "fly-by", "vtt", "等长"],
        "title": "高速信号反射、串联端接与 Zynq DDR3（第 6 周预告）",
        "one_liner": "判断要不要当高速线看「上升时间 Tr」而不是时钟频率；串联 22~33Ω 端接电阻必须紧靠发送端，把从接收端弹回来的反射波吃掉！",
        "analogy": "走廊里喊一嗓子（陡峭边沿），声音撞到对面墙（高阻接收端）弹回来变成回声（振铃）；在发声口放吸音板（源端匹配 Ro+Rs=50Ω）就把回声吞掉了。",
        "points": [
            "DDR3 地址/控制/时钟用 Fly-by 菊花链减少分支反射，末端端接到 VTT = 0.75V。",
            "数据线每组 8 根 DQ + 1 根 DM 各自以本组的 DQS 差分对严格等长。"
        ],
        "concept_id": "",
    },
    {
        "keys": ["非阻塞", "<=", "阻塞赋值", "同拍", "延后一拍", "晚一拍"],
        "title": "Verilog 非阻塞赋值 <= 与「晚一拍」规律",
        "one_liner": "在 `always @(posedge clk)` 里用 `<=`，所有右边全读「上升沿之前的旧值」，然后同一瞬间一起更新！",
        "analogy": "就像老师喊「起立交换座位」（时钟上升沿）：大家在喊口令前记住同桌原来的位置，喊完一起换——所以 `sync_n <= meta_n` 永远拿到的是上一拍的 `meta_n`，画波形就是把 `meta_n` 整体右移 1 拍！",
        "points": [
            "画时序图口诀：第 k 拍上升沿，所有 `reg` 读第 k-1 拍的值算新值，写进第 k 拍。",
            "时序逻辑（`always @(posedge clk)`）一律用 `<=`；组合逻辑（`assign` / `always @(*)`）用 `=`。"
        ],
        "concept_id": "",
    },
    {
        "keys": ["打两拍", "两级同步", "同步和消抖", "消抖", "meta_n", "sync_n"],
        "title": "两级同步（打两拍）vs 按键消抖的区别",
        "one_liner": "「打两拍」解决纳秒级亚稳态传播（`meta_n → sync_n`），「消抖计数」解决毫秒级机械弹簧弹跳（`cnt → confirm`），两者缺一不可！",
        "analogy": "外部按键像没系鞋带乱跑进门的人：先过两道安检门（两级 D 触发器）让他站稳不摔倒（防亚稳态），再观察 20ms 确认他是真要进来不是探头晃一下（消抖）。",
        "points": [
            "因为从 0 开始数，连续稳定 `STABLE` 次在第 `STABLE` 次采样前 `cnt` 已是 `STABLE-1`，所以判据写 `cnt == STABLE - 1`。",
            "确认按下当拍 `down <= 1`、`press <= 1`，下一拍 `different` 变 0 所以 `press` 自动回 0，长按只出 1 拍脉冲！"
        ],
        "concept_id": "",
    },
    {
        "keys": ["wire", "reg", "组合逻辑", "时序逻辑", "confirm", "assign"],
        "title": "画时序图怎么区分 wire（组合）和 reg（时序）？",
        "one_liner": "`reg` 像等红绿灯的汽车（只在时钟上升沿才变一次），`wire` 像直接焊死的电线（输入一变它当拍立刻跟着变）！",
        "analogy": "在 `key_event` 里：`sync_n` 刚在第 6 拍上升沿翻成 0，接在它后面的 `wire sampled_down = ~sync_n` 和 `different` 不用等第 7 拍，第 6 拍立刻翻成 1；但后面的 `reg cnt` 要等到第 7 拍上升沿才看到新的 `different=1` 并加 1！",
        "points": [
            "画每一拍的顺序：先按上一拍旧值算出本拍所有 `reg` 新值 → 再用本拍新的 `reg` 值立刻算出本拍所有 `wire` 值！",
            "`confirm` 用 `wire` 是为了让 `down`、`press`、`cnt` 在同一拍齐步动作，不晚一拍。"
        ],
        "concept_id": "",
    },
    {
        "keys": ["状态机", "fsm", "uart", "8n1", "低位先发", "单拍脉冲"],
        "title": "FPGA 状态机（FSM）与 UART 8N1 帧时序",
        "one_liner": "状态机靠 `case(state)` 根据当前状态和事件决定下一拍去哪；UART 8N1 永远「空闲1 → 起始0 → D0~D7 低位先发 → 停止1」！",
        "analogy": "在 `always` 开头先写一句 `valid <= 1'b0;`，只在进入成功分支时补一句 `valid <= 1'b1;`——利用 Verilog「同一块内后写覆盖前写」规则，自动保证脉冲只高 1 拍！",
        "points": [
            "发 `8'h96`（二进制 `1001_0110`）时，低位先发依次是 `0, 1, 1, 0, 1, 0, 0, 1`。",
            "启动发送当拍必须把 `data` 锁存进内部移位寄存器，并置 `busy=1` 屏蔽中途新 `start`。"
        ],
        "concept_id": "",
    },
    {
        "keys": ["禁止铺铜", "禁铺铜", "铺铜禁区", "碎铜", "孤岛", "天线挖空"],
        "title": "PCB 铺铜禁区红黑榜（哪些禁顶层？哪些全层挖空？）",
        "one_liner": "电感、晶振、光耦「禁顶层且底下不走线」；继电器、220V 强电、ESP32/RF 板载天线与网口「全层全挖空」；孤立尖碎铜必削掉！",
        "analogy": "铜皮就像一张金属锡纸：盖在电感底下会发烫损耗、盖在 Wi-Fi 天线下等于给手机套铁盒屏蔽信号、盖在 220V 强电下等于把火线和地拉近打火花！",
        "points": [
            "电感下方顶层禁止铺铜，且顶底层都不要穿走任何敏感信号线。",
            "板载天线放板边朝外，所有层彻底挖空，距地铜 ≥3mm、距金属壳/喇叭 ≥5mm。"
        ],
        "concept_id": "",
    },
    {
        "keys": ["3w", "stub", "残桩", "断头", "包地", "伴随地孔", "跨分割", "四层板"],
        "title": "PCB 高速布线 3W、Stub、伴随地孔与跨分割铁律",
        "one_liner": "3W 防相邻线串扰、Stub 断头必删防天线反射、高速线换层紧挨补地孔、底层高速总线绝不跨内 2 层电源分割缝！",
        "analogy": "高速信号像在高速公路飙车，参考地/电源平面是它正下方的地面影子；如果底下电源平面切了缝，影子撞墙绕大圈，整块板秒变强辐射天线！",
        "points": [
            "4 层板黄金叠层：Top(信号) / 内1(完整GND) / 内2(电源) / Bottom(信号)，内层设「信号层」铺铜最灵活。",
            "等长蛇形绕线按 Tab 设 3W 间距，否则相邻折返段互串等于白绕。"
        ],
        "concept_id": "",
    },
    {
        "keys": ["mark", "光学定位", "梯形", "爬电", "电气距离", "挖槽", "连锡", "泪滴"],
        "title": "SMT 工艺 Mark 点、安规爬电与焊盘防连锡规范",
        "one_liner": "4 个 Mark 点必须摆成非对称「梯形」防贴反；220V 强弱电靠「板框开槽」拉长爬电距离；相邻同网焊盘先引出再汇合防连锡！",
        "analogy": "如果 4 个定位点对称摆四角，板子转 180° 贴片机根本分不出正反；挖防爬电槽就像在高压和低压之间挖一条护城河，电流想沿板面爬过去必须绕远路！",
        "points": [
            "粗电源线进细 IC 焊盘前先 ≤ 焊盘宽出盘 10mil 再加粗；布完线统一加 100% 泪滴。",
            "经验载流：1A ≈ 1mm (40mil)，2A ≈ 2mm (80mil)，大电流优先铜皮填充。"
        ],
        "concept_id": "",
    },
    {
        "keys": ["gerber", "光绘", "cpl", "坐标文件", "pickplace", "装配图", "bom", "网表", "三视图", "xy坐标"],
        "title": "封装三视图（TOP VIEW）与生产加工 5 大文件",
        "one_liner": "画封装永远认准「TOP VIEW 俯视图 + 逆时针编号 + 中心原点(0,0)」防镜像反封装；打样贴片看清 Gerber / 装配图 / CPL / BOM / 网表！",
        "analogy": "贴片机是从正上方俯视把芯片贴在板子上的，照着仰视图画等于把芯片肚皮朝上焊，引脚全镜像反掉！",
        "points": [
            "CPL 坐标文件常用列（单位 mm）：Designator(位号)、Mid X/Y(中心)、Rotation(角度)、Footprint(封装)、Layer(层)、SMD(贴片)。",
            "嘉立创急救：拖不动查右侧「图层锁 & 过滤栏」，板子镜像反了按 `F` 翻转回来！"
        ],
        "concept_id": "",
    },
]


def _parse_val_unit(text: str, unit_map: dict[str, float]) -> list[tuple[float, str]]:
    units_pat = "|".join(sorted(unit_map.keys(), key=len, reverse=True))
    pat = re.compile(rf"(\d+(?:\.\d+)?)\s*({units_pat})(?![a-zA-Z])", re.IGNORECASE)
    out = []
    for m in pat.finditer(text):
        num = float(m.group(1))
        u_raw = m.group(2)
        u_key = next((k for k in unit_map if k.lower() == u_raw.lower()), None)
        if u_key:
            out.append((num * unit_map[u_key], f"{m.group(1)}{u_raw}"))
    return out


def try_formula_calc(msg: str) -> str | None:
    """Instant engineering calculator for common hardware questions."""
    low = msg.lower()

    r_units = {"mω": 1e-3, "mohm": 1e-3, "kω": 1e3, "kohm": 1e3, "k": 1e3, "MΩ": 1e6, "mohm_M": 1e6, "m": 1e6, "ω": 1.0, "ohm": 1.0}
    # Careful with case for mΩ vs MΩ! Parse case-sensitively for m/M
    res_matches = []
    for m in re.finditer(r"(\d+(?:\.\d+)?)\s*(mΩ|MΩ|kΩ|KΩ|Ω|mohm|kohm|Mohm|ohm|k|M)(?![a-zA-Z])", msg):
        val = float(m.group(1))
        u = m.group(2)
        mult = {"mΩ": 1e-3, "mohm": 1e-3, "Ω": 1.0, "ohm": 1.0, "kΩ": 1e3, "KΩ": 1e3, "kohm": 1e3, "k": 1e3, "MΩ": 1e6, "Mohm": 1e6, "M": 1e6}[u]
        res_matches.append((val * mult, f"{m.group(1)}{u}"))

    cap_matches = _parse_val_unit(msg, {"pf": 1e-12, "nf": 1e-9, "uf": 1e-6, "μf": 1e-6})
    ind_matches = _parse_val_unit(msg, {"nh": 1e-9, "uh": 1e-6, "μh": 1e-6, "mh": 1e-3})
    cur_matches = _parse_val_unit(msg, {"ma": 1e-3, "a": 1.0})
    volt_matches = _parse_val_unit(msg, {"mv": 1e-3, "v": 1.0})

    # 1. dB <-> Ratio converter
    if "db" in low or "分贝" in msg:
        m_db = re.search(r"(-?\d+(?:\.\d+)?)\s*(?:db|分贝)", low)
        m_frac = re.search(r"(\d+(?:\.\d+)?)\s*/\s*(\d+(?:\.\d+)?)", msg)
        if m_db and any(w in msg for w in ("几倍", "倍数", "多少倍", "衰减到", "缩")):
            db_val = float(m_db.group(1))
            ratio = 10 ** (db_val / 20.0)
            return (
                f"**🧮 dB → 电压倍数速算**\n\n"
                f"• 已知：**{db_val:g} dB**\n"
                f"• 电压幅度比 = `10^(dB / 20)` = **`{ratio:.4g}` 倍**（约 `{ratio*100:.1f}%`）\n"
                f"• 记住 4 个口算锚点：`0.707倍 = -3dB`、`1/2 = -6dB`、`1/10 = -20dB`、`1/100 = -40dB`。"
            )
        if m_frac:
            num, den = float(m_frac.group(1)), float(m_frac.group(2))
            if den > 0 and num > 0:
                ratio = num / den
                db_val = 20.0 * math.log10(ratio)
                return (
                    f"**🧮 电压倍数 → dB 速算**\n\n"
                    f"• 比例 `{m_frac.group(0)} = {ratio:.4g}` 倍\n"
                    f"• 代入 `20 × log10({ratio:.4g})` = **`{db_val:.2f} dB`**\n"
                    f"• 负号表示衰减，正号表示放大。"
                )

    # 2. RC Cutoff Frequency fc = 1 / (2*pi*R*C)
    if res_matches and cap_matches and any(w in low for w in ("截止", "fc", "滤波", "rc", "频率", "算")):
        R, r_str = res_matches[0]
        C, c_str = cap_matches[0]
        if R > 0 and C > 0:
            fc = 1.0 / (2.0 * math.pi * R * C)
            fc_fmt = f"{fc/1e6:.2f} MHz" if fc >= 1e6 else f"{fc/1e3:.2f} kHz" if fc >= 1e3 else f"{fc:.2f} Hz"
            return (
                f"**🧮 一阶 RC 截止频率速算**\n\n"
                f"• 已知：`R = {r_str}`，`C = {c_str}`\n"
                f"• 套公式：`fc = 1 / (2π × R × C)`\n"
                f"• 结果：**`fc ≈ {fc_fmt}`**（在此频率处信号衰减 -3dB 即剩 0.707 倍；到 `10×fc` 处衰减 -20dB 即剩 1/10）。"
            )

    # 3. LC Self-Resonant Frequency f_SRF = 1 / (2*pi*sqrt(L*C))
    if ind_matches and cap_matches:
        L, l_str = ind_matches[0]
        C, c_str = cap_matches[0]
        if L > 0 and C > 0:
            srf = 1.0 / (2.0 * math.pi * math.sqrt(L * C))
            srf_fmt = f"{srf/1e6:.2f} MHz" if srf >= 1e6 else f"{srf/1e3:.2f} kHz"
            return (
                f"**🧮 电容/LC 自谐振频率（SRF）速算**\n\n"
                f"• 已知：`L = {l_str}`，`C = {c_str}`\n"
                f"• 套公式：`f_SRF = 1 / (2π × √(L × C))`\n"
                f"• 结果：**`f_SRF ≈ {srf_fmt}`**\n"
                f"• 判别规律：工作频率 `< {srf_fmt}` 呈容性有效；`> {srf_fmt}` 呈感性失效！"
            )

    # 4. Conduction Power P = I^2 * R (+ optional Tj)
    if cur_matches and res_matches and any(w in low for w in ("发热", "损耗", "功耗", "功率", "温升", "结温", "p=")):
        I, i_str = cur_matches[0]
        R, r_str = res_matches[0]
        P = I * I * R
        p_fmt = f"{P*1000:.1f} mW ({P:.3f} W)" if P < 1 else f"{P:.2f} W"
        lines = [
            f"**🧮 导通发热功率速算**",
            "",
            f"• 已知：`I = {i_str}`，`R = {r_str}`",
            f"• 套公式：`P = I² × R` = **`{p_fmt}`**",
        ]
        m_rth = re.search(r"(\d+(?:\.\d+)?)\s*(?:℃/w|c/w|度/w)", low)
        if m_rth:
            rth = float(m_rth.group(1))
            dt = P * rth
            lines.append(f"• 按热阻 `{rth}℃/W`：温升 `ΔT = P × RθJA` = **`{dt:.1f}℃`**（加上环境温度 `Ta` 即结温 `Tj`）。")
        return "\n".join(lines)

    # 5. High-voltage Resistor Power P = V^2 / R + Voltage warning
    if volt_matches and res_matches and any(w in low for w in ("功率", "功耗", "发热", "耐压", "分压")):
        V, v_str = volt_matches[0]
        R, r_str = res_matches[0]
        if R > 0:
            P = (V * V) / R
            p_fmt = f"{P*1000:.2f} mW ({P:.4f} W)" if P < 1 else f"{P:.2f} W"
            warn = ""
            if V > 50:
                warn = f"\n• ⚠️ **耐压提醒**：`{v_str}` 已超过 `0402(50V)` 耐压红线（`0603≈75V, 0805≈150V, 1206≈200V`），高压请选大封装并多颗串联！"
            return (
                f"**🧮 电阻功耗与耐压速算**\n\n"
                f"• 已知：`V = {v_str}`，`R = {r_str}`\n"
                f"• 套公式：`P = V² / R` = **`{p_fmt}`**{warn}"
            )

    # 6. Buck Peak Current Ipeak = Iout + dIL / 2
    if len(cur_matches) >= 2 and any(w in low for w in ("峰值", "ipeak", "isat", "饱和", "电感", "纹波")):
        iout, iout_s = cur_matches[0]
        dil, dil_s = cur_matches[1]
        ipeak = iout + dil / 2.0
        rec_isat = ipeak * 1.3
        return (
            f"**🧮 Buck 电感峰值电流与 Isat 速算**\n\n"
            f"• 平均电流 `Iout = {iout_s}`，纹波 `ΔIL = {dil_s}`\n"
            f"• 峰值电流：`Ipeak = Iout + ΔIL / 2` = **`{ipeak:.2f} A`**\n"
            f"• 选电感铁律（留 30% 余量）：**`Isat ≥ 1.3 × Ipeak ≈ {rec_isat:.2f} A`**，同时 `Irms ≥ {iout:.2f} A`。"
        )

    return None


def answer_locally(user_msg: str, context: dict[str, Any], state: dict[str, Any], spoiler_free: bool = True) -> dict[str, Any]:
    """Zero-config local plain-language instant responder."""
    msg = user_msg.strip()
    low = msg.lower()
    concepts = state.get("concepts", [])
    questions = state.get("questions", [])
    q_map = {q["id"]: q for q in questions}
    c_map = {c["id"]: c for c in concepts}

    # 1. Try instant engineering formula calculator first
    calc_ans = try_formula_calc(msg)
    if calc_ans:
        return {"reply": calc_ans, "source": "local_calc", "matched_concept_id": ""}

    # 2. If user asks about current active question's principle/hint
    cur_qid = (context or {}).get("question_id")
    cur_cid = (context or {}).get("concept_id")
    asks_cur = any(w in msg for w in ("这题", "本题", "当前题", "这道题", "思路", "怎么算", "怎么做", "没看懂", "不懂这"))
    if asks_cur and cur_qid and cur_qid in q_map:
        q = q_map[cur_qid]
        cid = q.get("concept_id") or cur_cid
        c = c_map.get(cid)
        parts = [f"**💡 结合当前题 `{q['id']}` 的大白话思路（{'已开启防剧透' if spoiler_free else '完整参考'}）**\n"]
        if c:
            parts.append(f"• **底层一句话**：{c['one_liner']}")
            if c.get("analogy"):
                parts.append(f"• **生活类比**：{c['analogy'].splitlines()[0]}")
        if q.get("hint"):
            parts.append(f"• **解题切入点**：{q['hint']}")
        if not spoiler_free and q.get("mentor_rubric"):
            parts.append("\n**📌 参考要点（你关闭了防剧透）：**")
            for r in q["mentor_rubric"]:
                parts.append(f"• {r}")
        else:
            parts.append("\n👉 如果还是卡在某一个具体词或换算步骤，直接把那个词发给我，或者点下方 **「转交 Antigravity 导师」**！")
        return {"reply": "\n".join(parts), "source": "local_context", "matched_concept_id": cid or ""}

    # 3. Search curated plain-language glossary (highest clarity!)
    best_g = None
    best_score = 0
    for item in GLOSSARY:
        score = 0
        for kw in item["keys"]:
            if kw.lower() in low:
                score += max(3, len(kw))
        if score > best_score:
            best_score = score
            best_g = item

    if best_g and best_score >= 3:
        lines = [
            f"**💡 {best_g['title']}**",
            "",
            f"**一句话先懂**：{best_g['one_liner']}",
            "",
            f"**生活类比**：{best_g['analogy']}",
            "",
            "**记住这几点**：",
            *[f"• {p}" for p in best_g["points"]],
        ]
        return {
            "reply": "\n".join(lines),
            "source": "local_glossary",
            "matched_concept_id": best_g.get("concept_id", ""),
        }

    # 4. Fallback fuzzy search across concepts.json & reviews.json
    tokens = [t for t in re.findall(r"[a-z0-9_]+|[\u4e00-\u9fff]{2,}", low) if len(t) >= 2]
    best_c = None
    best_c_score = 0
    for c in concepts:
        hay = f"{c.get('title','')} {c.get('one_liner','')} {c.get('analogy','')}".lower()
        sc = sum(2 for t in tokens if t in hay)
        if sc > best_c_score:
            best_c_score = sc
            best_c = c

    if best_c and best_c_score >= 2:
        lines = [
            f"**📘 找到最相关的 1 分钟白话卡：{best_c['title']}**",
            "",
            f"**一句话**：{best_c['one_liner']}",
            "",
            f"**类比**：{best_c.get('analogy','')}",
        ]
        if best_c.get("remember"):
            lines.append("")
            lines.append("**核心红线**：")
            lines.extend(f"• {r}" for r in best_c["remember"])
        return {
            "reply": "\n".join(lines),
            "source": "local_concept",
            "matched_concept_id": best_c["id"],
        }

    # 5. Friendly miss -> guide to escalate or plug API Key
    cur_hint = f"（当前关联：`{cur_qid}`）" if cur_qid else ""
    reply = (
        f"这个问题超出了本地快速词典的预设范围 {cur_hint}。\n\n"
        f"**你现在有 2 个超省事的选择：**\n"
        f"1. **直接点下方「📤 转交 Antigravity 导师」**：我来亲自用超白话给你拆透，并直接把答案同步回这个问答框；\n"
        f"2. **或者试着发更短的关键词/算式给我秒回**（例如：`什么是磁饱和`、`0402耐压`、`开尔文怎么画`、`10k 10nF 截止频率`、`3A 20mΩ 发热`）；\n"
        f"3. 以后拿到 DeepSeek / 通义千问 / 硅基流动 API Key，点右上角 **⚙️** 填进去即可开启无限自由流式对话！"
    )
    return {"reply": reply, "source": "local_miss", "matched_concept_id": ""}


def build_tutor_messages(
    user_msg: str,
    context: dict[str, Any],
    state: dict[str, Any],
    history: list[dict[str, Any]],
    spoiler_free: bool = True,
) -> list[dict[str, str]]:
    """Build context-aware plain-language messages payload for OpenAI-compatible LLMs."""
    ctx_lines = [
        "你是 HW-LAB 的专属硬件研发白话教练。学生是研一学生，正在做 81 路电源功率板和 Zynq-7020 核心板，目前在补齐模电/数电工程基础。",
        "严格遵守以下极简白话回复规则：",
        "1. 第一句直接给「一句话白话结论」（≤30字）；",
        "2. 紧接着用 1 个生活类比（如海绵、水龙头、水管、公路）讲明白物理画面；",
        "3. 拆成 1/2/3 短步骤，每步不超过 2 行，绝不把多个生僻专业词塞在同一句里；",
        "4. 凡出现专业术语，立刻用括号给出一句人话翻译；",
        "5. 总长度尽量精炼（≤300字），读起来完全不费劲。",
    ]

    cur_qid = (context or {}).get("question_id")
    cur_cid = (context or {}).get("concept_id")
    cur_fpga = (context or {}).get("fpga_task_id")
    cur_pcb = (context or {}).get("pcb_drill_id")
    q_map = {q["id"]: q for q in state.get("questions", [])}
    c_map = {c["id"]: c for c in state.get("concepts", [])}
    f_map = {t["id"]: t for t in state.get("fpga_tasks", [])}
    p_map = {d["id"]: d for d in state.get("pcb_drills", [])}

    if cur_pcb and cur_pcb in p_map:
        pd = p_map[cur_pcb]
        ctx_lines.append(f"\n【学生当前正在做的 PCB 审图/绘图规范练习】{pd['id']} · {pd['title']}（来源：{pd.get('pdf_ref', '')}）")
        ctx_lines.append(f"场景：{pd.get('scenario', '')}")
        if pd.get("takeaway"):
            ctx_lines.append(f"核心规范要点：{pd['takeaway']}")
        if spoiler_free:
            ctx_lines.append("【防剧透开启】：请用大白话讲解对应的 PCB 工艺/EMC 原理与排查思路，不要一次性剧透全部答案坐标！")
    elif cur_fpga and cur_fpga in f_map:
        ft = f_map[cur_fpga]
        ctx_lines.append(f"\n【学生当前正在画的 FPGA 时序练习】{ft['id']} · {ft['title']}（{ft.get('params_label', '')}，共 {ft.get('cycles', 0)} 拍）")
        ctx_lines.append(f"练习目标：{ft.get('goal', '')}")
        ctx_lines.append(f"核心 Verilog 代码：\n```verilog\n{str(ft.get('verilog', ''))[:1600]}\n```")
        if (context or {}).get("cycle"):
            ctx_lines.append(f"学生当前正在看：第 {context['cycle']} 个时钟上升沿。")
        if spoiler_free:
            ctx_lines.append("【防剧透开启】：请用大白话讲清非阻塞赋值 <=、组合 wire 与时序 reg 的先后关系和推演方法，不要直接把整张 16 拍答案全部吐给学生！")
    elif cur_qid and cur_qid in q_map:
        q = q_map[cur_qid]
        ctx_lines.append(f"\n【学生当前正在看的题目】{q['id']} · {q['title']}")
        ctx_lines.append(f"题干：{q.get('prompt', '')}")
        if q.get("specs"):
            specs_txt = "；".join(f"{s['k']}={s['v']}" for s in q["specs"])
            ctx_lines.append(f"已知条件：{specs_txt}")
        if spoiler_free:
            ctx_lines.append("【防剧透开启】：请只用大白话讲解底层原理、公式含义和解题切入点，不要直接吐出本题的最终数值答案！")
        elif q.get("mentor_rubric"):
            ctx_lines.append(f"参考要点：{' | '.join(q['mentor_rubric'])}")
    elif cur_cid and cur_cid in c_map:
        c = c_map[cur_cid]
        ctx_lines.append(f"\n【学生当前正在看的白话速懂卡】{c['title']}：{c['one_liner']}")

    messages: list[dict[str, str]] = [{"role": "system", "content": "\n".join(ctx_lines)}]

    # Include last 6 turns of history for natural follow-up
    for item in history[-6:]:
        role = item.get("role")
        if role in ("user", "assistant") and item.get("content"):
            messages.append({"role": role, "content": str(item["content"])[:1200]})

    messages.append({"role": "user", "content": user_msg})
    return messages


def is_llm_configured(cfg: dict[str, Any]) -> bool:
    provider = (cfg.get("provider") or "local").strip()
    if provider == "local":
        return False
    base_url = (cfg.get("base_url") or "").strip()
    model = (cfg.get("model") or "").strip()
    api_key = (cfg.get("api_key") or "").strip()
    if not base_url or not model:
        return False
    if provider != "ollama" and not api_key:
        return False
    return True


def _build_opener(cfg: dict[str, Any]) -> urllib.request.OpenerDirector:
    mode = (cfg.get("proxy_mode") or "system").strip()
    if mode == "direct":
        return urllib.request.build_opener(urllib.request.ProxyHandler({}))
    if mode == "custom":
        purl = (cfg.get("proxy_url") or "").strip()
        if purl:
            return urllib.request.build_opener(urllib.request.ProxyHandler({"http": purl, "https": purl}))
    return urllib.request.build_opener()


def _friendly_conn_error(err: Exception, url: str) -> str:
    msg = str(err)
    if "10061" in msg or "actively refused" in msg.lower() or "积极拒绝" in msg:
        return (
            f"连接被拒绝（WinError 10061）：你的系统代理端口可能已关闭或更换。"
            f"如果连的是 DeepSeek / 通义千问 / 硅基流动等国内 API，请在上方把「网络连接」改为「直连（不走系统代理）」再试！"
        )
    return f"连接失败（{url}）：{msg}"


def stream_openai_compatible(cfg: dict[str, Any], messages: list[dict[str, str]]) -> Iterator[str]:
    """Stream tokens from any OpenAI-compatible /chat/completions endpoint using stdlib urllib."""
    base_url = cfg["base_url"].rstrip("/")
    url = base_url if base_url.endswith("/chat/completions") else f"{base_url}/chat/completions"
    headers = {"Content-Type": "application/json", "Accept": "text/event-stream"}
    api_key = (cfg.get("api_key") or "").strip()
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    body = json.dumps(
        {
            "model": cfg["model"].strip(),
            "messages": messages,
            "temperature": 0.4,
            "stream": True,
        }
    ).encode("utf-8")

    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    opener = _build_opener(cfg)
    try:
        with opener.open(req, timeout=45) as resp:
            ctype = (resp.headers.get("Content-Type") or "").lower()
            if "application/json" in ctype:
                raw = json.loads(resp.read().decode("utf-8", errors="replace"))
                content = raw.get("choices", [{}])[0].get("message", {}).get("content", "")
                if content:
                    yield content
                return

            for raw_line in resp:
                line = raw_line.decode("utf-8", errors="replace").strip()
                if not line or not line.startswith("data:"):
                    continue
                payload = line[5:].strip()
                if payload == "[DONE]":
                    break
                try:
                    obj = json.loads(payload)
                    delta = obj.get("choices", [{}])[0].get("delta", {})
                    piece = delta.get("content")
                    if piece:
                        yield piece
                except Exception:
                    continue
    except urllib.error.HTTPError as e:
        err_body = ""
        try:
            err_body = e.read().decode("utf-8", errors="replace")[:260]
        except Exception:
            pass
        if e.code == 401:
            raise RuntimeError("API Key 无效或未授权（HTTP 401），请检查右上角 ⚙️ 中的 Key。")
        if e.code == 404:
            raise RuntimeError(f"接口地址或模型名不存在（HTTP 404）：请核对 Base URL 与 Model。{err_body}")
        raise RuntimeError(f"大模型接口返回错误 HTTP {e.code}：{err_body}")
    except urllib.error.URLError as e:
        raise RuntimeError(_friendly_conn_error(e, url))


def test_llm_connection(cfg: dict[str, Any]) -> dict[str, Any]:
    if not is_llm_configured(cfg):
        return {"ok": False, "error": "请先选择非本地模式并填写 Base URL、模型名与 API Key。"}
    t0 = time.perf_counter()
    base_url = cfg["base_url"].rstrip("/")
    url = base_url if base_url.endswith("/chat/completions") else f"{base_url}/chat/completions"
    headers = {"Content-Type": "application/json"}
    if (cfg.get("api_key") or "").strip():
        headers["Authorization"] = f"Bearer {cfg['api_key'].strip()}"
    body = json.dumps(
        {
            "model": cfg["model"].strip(),
            "messages": [{"role": "user", "content": "回复OK即可"}],
            "max_tokens": 8,
            "stream": False,
        }
    ).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    opener = _build_opener(cfg)
    try:
        with opener.open(req, timeout=20) as resp:
            raw = json.loads(resp.read().decode("utf-8", errors="replace"))
            reply = raw.get("choices", [{}])[0].get("message", {}).get("content", "")
            ms = int((time.perf_counter() - t0) * 1000)
            return {"ok": True, "latency_ms": ms, "reply": reply.strip()[:40]}
    except urllib.error.HTTPError as e:
        detail = ""
        try:
            err_raw = e.read().decode("utf-8", errors="replace")
            err_json = json.loads(err_raw)
            detail = err_json.get("error", {}).get("message") or err_raw[:180]
        except Exception:
            pass
        hint = f"（{detail}）" if detail else "（请检查 API Key、模型名或余额）"
        return {"ok": False, "error": f"HTTP {e.code} {hint}"}
    except Exception as e:
        return {"ok": False, "error": _friendly_conn_error(e, url)}


def generate_fpga_timing_task(
    cfg: dict[str, Any],
    topic_or_code: str,
    cycles: int = 12,
) -> dict[str, Any]:
    """Use the configured OpenAI-compatible LLM to generate a structured FPGA Verilog + timing diagram exercise."""
    if not is_llm_configured(cfg):
        raise ValueError("尚未配置在线大模型 API Key，请先在右下角「💬 随时提问 → ⚙️ 设置」配置 DeepSeek / 通义千问等模型，或使用「手动粘贴 Verilog」建题。")

    cycles = max(6, min(20, int(cycles or 12)))
    sys_prompt = (
        "你是资深 FPGA / Verilog 教学工程师。请根据用户给的主题或 Verilog 代码，设计一道适合手画时序图理解编程逻辑的练习题。\n"
        "必须严格只输出合法的 JSON 对象（不要任何多余说明文字或 markdown 外壳），字段结构如下：\n"
        "{\n"
        '  "title": "任务标题（含模块名，简洁中文）",\n'
        '  "module_name": "verilog_module_name",\n'
        '  "difficulty": "标签（如 边沿检测 / 计数器 / 状态机）",\n'
        '  "params_label": "参数说明（如 WIDTH = 4）",\n'
        f'  "cycles": {cycles},\n'
        '  "goal": "一句话说明画完这道时序图能彻底搞懂什么逻辑",\n'
        '  "instructions": "简短作图提示（如先推演 reg 再画组合 wire）",\n'
        '  "verilog": "完整、简洁、可综合的 Verilog-2001 代码（带中文注释，所有输入同步于 posedge clk，异步低有效复位 rst_n）",\n'
        '  "signals": [\n'
        '    {"name": "sig_in", "kind": "input", "width": 1, "reset": "0", "values": ["0","1",...], "desc": "信号说明"},\n'
        '    {"name": "sig_reg", "kind": "reg", "width": 1, "reset": "0", "expected": ["0","1",...], "desc": "信号说明"},\n'
        '    {"name": "sig_cnt", "kind": "reg", "width": 4, "format": "dec", "reset": "0", "expected": ["0","1",...], "options": ["0","1","2","3"], "desc": "计数器"},\n'
        '    {"name": "sig_wire", "kind": "wire", "width": 1, "reset": "0", "expected": ["0","0",...], "desc": "组合信号"}\n'
        "  ],\n"
        '  "cycle_notes": {"3": "关键拍讲解（key 为 1..cycles 的字符串）"},\n'
        '  "thinking_questions": [\n'
        '    {"id": "q1", "prompt": "思考题 1"},\n'
        '    {"id": "q2", "prompt": "思考题 2"},\n'
        '    {"id": "q3", "prompt": "思考题 3"}\n'
        "  ]\n"
        "}\n"
        "严格要求：\n"
        f"1. signals 中不要包含 clk 和 rst_n（画布会自动画 clk 和 R 复位列），总信号数控制在 4~7 个；\n"
        f"2. 每个 input 信号的 values 数组长度必须严格等于 {cycles}，每个 reg/wire 信号的 expected 数组长度必须严格等于 {cycles}，所有元素均为字符串；\n"
        "3. Verilog 代码规范：所有 if / else if / else / case 分支必须写完整 begin ... end，每行只写 1 条语句，相关寄存器用清晰互斥嵌套决策树更新（禁止把相关逻辑拆成零散并列 if），计数器位宽充足无溢出；\n"
        "4. 务必按 Verilog 真实非阻塞赋值 <= 规则（第 k 拍 reg 读第 k-1 拍旧值更新，第 k 拍组合 wire 立即用第 k 拍新 reg 值计算）仔细逐拍核对 expected 数组，绝不出错！"
    )

    base_url = cfg["base_url"].rstrip("/")
    url = base_url if base_url.endswith("/chat/completions") else f"{base_url}/chat/completions"
    headers = {"Content-Type": "application/json"}
    if (cfg.get("api_key") or "").strip():
        headers["Authorization"] = f"Bearer {cfg['api_key'].strip()}"

    body = json.dumps(
        {
            "model": cfg["model"].strip(),
            "messages": [
                {"role": "system", "content": sys_prompt},
                {"role": "user", "content": f"请为以下内容生成 {cycles} 拍的 FPGA Verilog 代码与交互式时序练习题：\n\n{topic_or_code}"},
            ],
            "temperature": 0.2,
            "stream": False,
        }
    ).encode("utf-8")

    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    opener = _build_opener(cfg)
    try:
        with opener.open(req, timeout=60) as resp:
            raw = json.loads(resp.read().decode("utf-8", errors="replace"))
            content = raw.get("choices", [{}])[0].get("message", {}).get("content", "").strip()
    except urllib.error.HTTPError as e:
        err_txt = ""
        try:
            err_txt = e.read().decode("utf-8", errors="replace")[:200]
        except Exception:
            pass
        raise RuntimeError(f"AI 接口返回 HTTP {e.code}：{err_txt}")
    except Exception as e:
        raise RuntimeError(_friendly_conn_error(e, url))

    # Extract JSON payload cleanly even if wrapped in markdown code fence
    cleaned = content
    m_fence = re.search(r"```(?:json)?\s*(\{[\s\S]*\})\s*```", content)
    if m_fence:
        cleaned = m_fence.group(1)
    else:
        first_brace = content.find("{")
        last_brace = content.rfind("}")
        if first_brace != -1 and last_brace > first_brace:
            cleaned = content[first_brace : last_brace + 1]

    try:
        task = json.loads(cleaned)
    except Exception as exc:
        raise ValueError(f"AI 返回内容不是合法 JSON，请重试（{exc}）")

    # Normalize and validate lengths
    signals = task.get("signals") or []
    if not isinstance(signals, list) or len(signals) < 2:
        raise ValueError("AI 生成的信号列表不完整，请重试")

    norm_signals = []
    for s in signals:
        sname = str(s.get("name") or "").strip()
        if not sname or sname.lower() in ("clk", "sys_clk", "rst_n", "reset_n"):
            continue
        kind = str(s.get("kind") or "reg").lower()
        if kind not in ("input", "reg", "wire"):
            kind = "reg"
        width = int(s.get("width") or 1)
        reset_val = str(s.get("reset", "0"))
        entry: dict[str, Any] = {
            "name": sname,
            "kind": kind,
            "width": width,
            "reset": reset_val,
            "desc": str(s.get("desc") or ""),
        }
        if s.get("format"):
            entry["format"] = str(s["format"])
        if isinstance(s.get("options"), list) and s["options"]:
            entry["options"] = [str(x) for x in s["options"]]

        arr_key = "values" if kind == "input" else "expected"
        raw_arr = s.get(arr_key) or s.get("values") or s.get("expected") or []
        arr = [str(x) for x in raw_arr]
        if len(arr) < cycles:
            pad = arr[-1] if arr else reset_val
            arr.extend([pad] * (cycles - len(arr)))
        elif len(arr) > cycles:
            arr = arr[:cycles]
        entry[arr_key] = arr
        norm_signals.append(entry)

    if len(norm_signals) < 2:
        raise ValueError("AI 生成的有效非时钟信号不足，请换个描述重试")

    tqs = []
    for idx, q in enumerate(task.get("thinking_questions") or [], start=1):
        if isinstance(q, str) and q.strip():
            tqs.append({"id": f"q{idx}", "prompt": q.strip()})
        elif isinstance(q, dict) and str(q.get("prompt") or "").strip():
            tqs.append({"id": str(q.get("id") or f"q{idx}"), "prompt": str(q["prompt"]).strip()})

    verilog_code = str(task.get("verilog") or "").strip()
    verified_by = ""
    vlog_bin = shutil.which("vlog")
    if vlog_bin and verilog_code:
        tmp_dir = Path(tempfile.mkdtemp(prefix="hwlab_vlog_"))
        try:
            vlib_bin = shutil.which("vlib")
            if vlib_bin:
                subprocess.run([vlib_bin, "work"], cwd=str(tmp_dir), capture_output=True, timeout=8, check=False)
            rtl_file = tmp_dir / "gen_rtl.v"
            rtl_file.write_text(verilog_code + "\n", encoding="utf-8")
            chk = subprocess.run([vlog_bin, "-quiet", "gen_rtl.v"], cwd=str(tmp_dir), capture_output=True, text=True, timeout=12, check=False)
            if chk.returncode != 0:
                err_tail = ((chk.stdout or "") + "\n" + (chk.stderr or "")).strip()[:260]
                raise ValueError(f"AI 生成的 Verilog 代码未通过 ModelSim 语法编译，已自动拦截（请重试生成）：{err_tail}")
            verified_by = "ModelSim vlog 语法通过"
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)

    return {
        "title": str(task.get("title") or "AI 生成时序练习").strip(),
        "module_name": str(task.get("module_name") or "custom_rtl").strip(),
        "difficulty": str(task.get("difficulty") or "AI 定制").strip(),
        "params_label": str(task.get("params_label") or f"{cycles} 拍").strip(),
        "verified_by": verified_by,
        "cycles": cycles,
        "goal": str(task.get("goal") or "通过手画时序图理解该 Verilog 模块的逐拍行为。").strip(),
        "instructions": str(task.get("instructions") or "先推演每个 REG 上升沿后的值，再立刻画出组合 WIRE 信号。").strip(),
        "verilog": verilog_code,
        "signals": norm_signals,
        "cycle_notes": {str(k): str(v) for k, v in (task.get("cycle_notes") or {}).items()},
        "thinking_questions": tqs,
        "source": "ai_generated",
    }
