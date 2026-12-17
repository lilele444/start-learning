/**
 * HW-LAB PCB Drawing Standards & Visual Audit Workbench
 * Grounded in: 蓝桥杯EDA&成图各类问题总结V2.5.pdf (103 pages) + IPC/EMC Industrial Alignment
 *
 * 3 Sub-Tabs:
 *   1. drills    — 6 Interactive SVG Spot-the-Bug Boards + 3 A-vs-B Comparison Boards + 3 Hard-Skill Quizzes
 *   2. cards     — 6 Searchable Plain-Language Reference Cards + 1-Click Clip to Markdown Notes
 *   3. checklist — 20-Item Pre-Fab/Pre-Submission Persistent Checklist (5 groups + reset)
 */

(function () {
  const pcbUI = {
    subTab: "drills", // "drills" | "cards" | "checklist"
    selectedDrillId: "PCB-01",
    cardSearch: "",
    // Local working state per drillId
    spotFound: {},       // drillId -> Set(hotspotId)
    spotRevealAll: {},   // drillId -> bool
    spotFeedback: {},    // drillId -> { type: "ok"|"bug", title, why, fix }
    cmpChoice: {},       // drillId -> "A" | "B" | ""
    cmpReasons: {},      // drillId -> Set(reasonId)
    cmpSubmitted: {},    // drillId -> { score, choiceOk, reasonHits, reasonTotal }
    quizAns: {},         // drillId -> { qId: optIdx }
    quizSubmitted: {},   // drillId -> { score, correctCount, total }
    mentorOpen: {},      // drillId -> bool
    mentorDraft: {},     // drillId -> string
    lastPcbPrompt: "",
  };

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getDrills() {
    return (window.app?.state?.pcb_drills) || [];
  }

  function getCards() {
    return (window.app?.state?.pcb_cards) || [];
  }

  function getChecklist() {
    return (window.app?.state?.pcb_checklist) || [];
  }

  function getProgress() {
    return (window.app?.state?.pcb_progress) || {
      attempts: {},
      checklist_done: {},
      submissions: [],
      reviews: [],
    };
  }

  function getActiveDrill() {
    const drills = getDrills();
    return drills.find((d) => d.id === pcbUI.selectedDrillId) || drills[0] || null;
  }

  function hydrateDrillFromServer(drill) {
    if (!drill) return;
    const att = getProgress().attempts?.[drill.id];
    if (!att) return;
    if (drill.mode === "spot" && !pcbUI.spotFound[drill.id]) {
      pcbUI.spotFound[drill.id] = new Set(att.found_bugs || []);
    }
    if (drill.mode === "compare" && pcbUI.cmpChoice[drill.id] === undefined && att.answers?.choice) {
      pcbUI.cmpChoice[drill.id] = att.answers.choice;
      pcbUI.cmpReasons[drill.id] = new Set(att.answers.reasons || []);
      if (att.score > 0 || att.status === "mastered") {
        pcbUI.cmpSubmitted[drill.id] = gradeCompare(drill, pcbUI.cmpChoice[drill.id], pcbUI.cmpReasons[drill.id]);
      }
    }
    if (drill.mode === "quiz" && !pcbUI.quizAns[drill.id] && att.answers && Object.keys(att.answers).length) {
      pcbUI.quizAns[drill.id] = { ...att.answers };
      if (att.score > 0 || att.status === "mastered") {
        pcbUI.quizSubmitted[drill.id] = gradeQuiz(drill, pcbUI.quizAns[drill.id]);
      }
    }
    if (pcbUI.mentorDraft[drill.id] === undefined && att.note) {
      pcbUI.mentorDraft[drill.id] = att.note;
    }
  }

  window.getPcbActiveContext = function () {
    const d = getActiveDrill();
    if (pcbUI.subTab === "cards") {
      return { view: "pcb", pcb_drill_id: d ? d.id : "", label: "PCB 绘图 · 规范速查手册" };
    }
    if (pcbUI.subTab === "checklist") {
      return { view: "pcb", pcb_drill_id: d ? d.id : "", label: "PCB 绘图 · 出图 20 项自检" };
    }
    if (!d) return { view: "pcb", label: "PCB 绘图规范实战" };
    return {
      view: "pcb",
      pcb_drill_id: d.id,
      label: `PCB · ${d.id} ${d.category}`,
    };
  };

  /* =========================================================================
   *  PCB SVG ARTWORK RENDERERS (9 EDA-Grade Top-Down / Stackup Diagrams)
   *  All XML entities strictly escaped (&amp; / &lt; / &gt;)
   * ========================================================================= */

  function svgDefsCommon() {
    return `
      <defs>
        <pattern id="pcb-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1e3a2d" stroke-width="0.6" />
        </pattern>
        <pattern id="pcb-pour-red" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="10" height="10" fill="#ef4444" fill-opacity="0.14" />
          <line x1="0" y1="0" x2="0" y2="10" stroke="#ef4444" stroke-opacity="0.26" stroke-width="1.4" />
        </pattern>
        <pattern id="pcb-pour-purple" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect width="12" height="12" fill="#a855f7" fill-opacity="0.12" />
          <line x1="0" y1="0" x2="0" y2="12" stroke="#c084fc" stroke-opacity="0.2" stroke-width="1.2" />
        </pattern>
        <pattern id="pcb-pour-teal" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="12" height="12" fill="#14b8a6" fill-opacity="0.12" />
          <line x1="0" y1="0" x2="0" y2="12" stroke="#2dd4bf" stroke-opacity="0.2" stroke-width="1.2" />
        </pattern>
      </defs>
    `;
  }

  function svgVia(cx, cy, rOuter = 6, rHole = 2.6, label = "") {
    return `
      <circle cx="${cx}" cy="${cy}" r="${rOuter}" fill="#f59e0b" stroke="#92400e" stroke-width="1" />
      <circle cx="${cx}" cy="${cy}" r="${rHole}" fill="#0a1610" />
      ${label ? `<text x="${cx}" y="${cy + rOuter + 10}" text-anchor="middle" font-size="8.5" fill="#fde68a" font-weight="700">${esc(label)}</text>` : ""}
    `;
  }

  function svgLegendBar(items) {
    let x = 22;
    const chunks = items.map((it) => {
      const w = it.w || 125;
      const out = `
        <rect x="${x}" y="9" width="12" height="10" rx="2" fill="${it.fill}" stroke="${it.stroke || "none"}" stroke-dasharray="${it.dash || ""}" stroke-width="1.2" />
        <text x="${x + 17}" y="18" font-size="10.5" fill="#cbd5e1" font-weight="600">${esc(it.text)}</text>
      `;
      x += w;
      return out;
    });
    return `
      <rect x="0" y="0" width="700" height="28" fill="#0b1512" />
      <line x1="0" y1="28" x2="700" y2="28" stroke="#1e3a2d" stroke-width="1" />
      ${chunks.join("")}
    `;
  }

  function renderSpotHotspotsOverlay(drill, foundSet, revealAll) {
    if (!drill || !drill.hotspots) return "";
    let bugCounter = 0;
    return drill.hotspots.map((h) => {
      const isBug = Boolean(h.is_bug);
      if (isBug) bugCounter += 1;
      const isFound = foundSet.has(h.id);
      const isShown = isFound || (revealAll && isBug);
      let cls = "pcb-hotspot";
      if (isFound && isBug) cls += " found-bug";
      else if (revealAll && isBug) cls += " revealed-bug";
      const badge = isShown
        ? `
          <rect x="${h.x + h.w - 46}" y="${h.y + 4}" width="42" height="18" rx="9" fill="${isFound ? "#10b981" : "#f59e0b"}" />
          <text x="${h.x + h.w - 25}" y="${h.y + 16.5}" text-anchor="middle" font-size="10" fill="#ffffff" font-weight="800">${isFound ? `已找#${bugCounter}` : `漏点#${bugCounter}`}</text>
        `
        : "";
      return `
        <g class="${cls}" data-hs-id="${esc(h.id)}" tabindex="0" role="button" aria-label="检查区域">
          <rect class="pcb-hs-rect" x="${h.x}" y="${h.y}" width="${h.w}" height="${h.h}" rx="7" />
          ${badge}
        </g>
      `;
    }).join("");
  }

  const PCB_SVG_BUILDERS = {
    // 1. PCB-01: Keepout & Copper Slivers (700 x 340)
    spot_keepout(drill, foundSet, revealAll) {
      return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 340" class="pcb-svg">
          ${svgDefsCommon()}
          <rect width="700" height="340" fill="#091310" />
          ${svgLegendBar([
            { fill: "url(#pcb-pour-red)", stroke: "#ef4444", text: "顶层铺铜/线 (红)", w: 136 },
            { fill: "#3b82f6", text: "底层走线 (蓝)", w: 112 },
            { fill: "#0d2419", stroke: "#22c55e", dash: "3 2", text: "已放禁铺铜 (绿框)", w: 142 },
            { fill: "#f59e0b", text: "地过孔 (金)", w: 96 },
            { fill: "none", stroke: "#facc15", text: "板框 (黄)", w: 90 },
          ])}

          <!-- PCB Board Outline & Full Top Copper Pour -->
          <rect x="20" y="34" width="660" height="292" rx="8" fill="#0d2419" stroke="#facc15" stroke-width="2" />
          <rect x="24" y="38" width="652" height="284" rx="6" fill="url(#pcb-grid)" />
          <rect x="28" y="42" width="644" height="276" rx="5" fill="url(#pcb-pour-red)" stroke="#ef4444" stroke-opacity="0.35" stroke-width="1" />

          <!-- h1 (45,48,170,118): Power Inductor L1 with copper underneath & blue trace under it -->
          <path d="M 54 148 L 106 148 L 116 92 L 154 92 L 166 148 L 208 148" fill="none" stroke="#3b82f6" stroke-width="3.2" stroke-linecap="round" />
          <text x="130" y="158" text-anchor="middle" font-size="9.5" fill="#93c5fd" font-weight="700">底层 SPI_CLK 穿过电感下</text>
          <rect x="76" y="72" width="22" height="54" rx="3" fill="#dc2626" stroke="#fca5a5" stroke-width="1.2" />
          <rect x="162" y="72" width="22" height="54" rx="3" fill="#dc2626" stroke="#fca5a5" stroke-width="1.2" />
          <rect x="92" y="66" width="76" height="66" rx="6" fill="#1e293b" stroke="#f8fafc" stroke-width="1.4" />
          <circle cx="130" cy="99" r="21" fill="none" stroke="#94a3b8" stroke-width="1.6" stroke-dasharray="4 2" />
          <text x="130" y="96" text-anchor="middle" font-size="11.5" fill="#f8fafc" font-weight="800">L1 10uH</text>
          <text x="130" y="110" text-anchor="middle" font-size="9" fill="#cbd5e1">功率电感</text>
          <text x="130" y="61" text-anchor="middle" font-size="9.5" fill="#fca5a5" font-weight="700">下方仍有红色顶层铺铜</text>

          <!-- h2 (248,48,176,118): Relay K1 + HV Terminal without keepout -->
          <rect x="260" y="74" width="84" height="62" rx="4" fill="#1e3a8a" fill-opacity="0.82" stroke="#f8fafc" stroke-width="1.4" />
          <text x="302" y="101" text-anchor="middle" font-size="11" fill="#ffffff" font-weight="800">K1 继电器</text>
          <text x="302" y="116" text-anchor="middle" font-size="9" fill="#bfdbfe">220V 触点侧</text>
          <line x1="344" y1="90" x2="368" y2="90" stroke="#ef4444" stroke-width="2.2" />
          <line x1="344" y1="120" x2="368" y2="120" stroke="#ef4444" stroke-width="2.2" />
          <rect x="366" y="72" width="46" height="66" rx="4" fill="#14532d" stroke="#f8fafc" stroke-width="1.4" />
          <circle cx="389" cy="90" r="8" fill="#f59e0b" stroke="#fef08a" stroke-width="1.5" />
          <circle cx="389" cy="90" r="3.5" fill="#0a1610" />
          <circle cx="389" cy="120" r="8" fill="#f59e0b" stroke="#fef08a" stroke-width="1.5" />
          <circle cx="389" cy="120" r="3.5" fill="#0a1610" />
          <text x="389" y="65" text-anchor="middle" font-size="9.5" fill="#fde047" font-weight="700">高压端子</text>
          <text x="336" y="156" text-anchor="middle" font-size="9.5" fill="#fca5a5" font-weight="700">全区满铺低压 GND 铜皮</text>

          <!-- h3 (462,42,190,128): ESP32 Antenna inside board over copper -->
          <rect x="478" y="62" width="92" height="86" rx="4" fill="#334155" stroke="#f8fafc" stroke-width="1.4" />
          <text x="524" y="102" text-anchor="middle" font-size="11" fill="#f8fafc" font-weight="800">ESP32-WROOM</text>
          <text x="524" y="117" text-anchor="middle" font-size="9" fill="#cbd5e1">距板边 18mm (板内)</text>
          <rect x="570" y="62" width="66" height="86" rx="2" fill="none" stroke="#f8fafc" stroke-width="1.2" stroke-dasharray="3 2" />
          <path d="M 578 136 L 578 76 L 592 76 L 592 128 L 606 128 L 606 76 L 620 76 L 620 132" fill="none" stroke="#facc15" stroke-width="2.6" />
          <text x="603" y="57" text-anchor="middle" font-size="9.5" fill="#fde047" font-weight="700">2.4G 板载天线</text>
          <text x="560" y="162" text-anchor="middle" font-size="9.5" fill="#fca5a5" font-weight="700">天线放板内且正下方有铜皮</text>

          <!-- ok1 (46,205,178,102): Crystal Y1 PROPER keepout + vias -->
          <rect x="60" y="216" width="150" height="80" rx="5" fill="#0d2419" stroke="#22c55e" stroke-width="1.8" stroke-dasharray="5 3" />
          <rect x="102" y="236" width="66" height="36" rx="4" fill="#475569" stroke="#f8fafc" stroke-width="1.4" />
          <rect x="96" y="242" width="10" height="24" fill="#ef4444" />
          <rect x="164" y="242" width="10" height="24" fill="#ef4444" />
          <text x="135" y="258" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">Y1 25MHz</text>
          ${svgVia(74, 228, 4.5, 2)}
          ${svgVia(196, 228, 4.5, 2)}
          ${svgVia(74, 284, 4.5, 2)}
          ${svgVia(196, 284, 4.5, 2)}
          <text x="135" y="290" text-anchor="middle" font-size="9" fill="#86efac" font-weight="700">顶层禁铜 + 无底线 + 包地孔</text>

          <!-- h4 (270,212,156,92): Sharp isolated dead copper slivers -->
          <rect x="278" y="218" width="140" height="80" rx="4" fill="#0d2419" stroke="#334155" stroke-width="1" />
          <line x1="286" y1="226" x2="412" y2="226" stroke="#ef4444" stroke-width="3" />
          <line x1="286" y1="290" x2="412" y2="290" stroke="#ef4444" stroke-width="3" />
          <polygon points="292,238 346,246 312,262 362,254 300,278" fill="#ef4444" fill-opacity="0.78" stroke="#fca5a5" stroke-width="1" />
          <polygon points="366,240 406,258 372,276 384,258" fill="#ef4444" fill-opacity="0.78" stroke="#fca5a5" stroke-width="1" />
          <text x="348" y="284" text-anchor="middle" font-size="9.5" fill="#fca5a5" font-weight="700">无过孔尖刺碎铜 (浮空)</text>

          <!-- ok2 (468,205,176,102): Optocoupler U_ISO PROPER keepout -->
          <rect x="484" y="216" width="144" height="80" rx="5" fill="#0d2419" stroke="#22c55e" stroke-width="1.8" stroke-dasharray="5 3" />
          <rect x="520" y="232" width="72" height="44" rx="3" fill="#1e293b" stroke="#f8fafc" stroke-width="1.4" />
          <rect x="506" y="240" width="14" height="10" fill="#ef4444" />
          <rect x="506" y="258" width="14" height="10" fill="#ef4444" />
          <rect x="592" y="240" width="14" height="10" fill="#ef4444" />
          <rect x="592" y="258" width="14" height="10" fill="#ef4444" />
          <text x="556" y="258" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">U_ISO 光耦</text>
          <text x="556" y="290" text-anchor="middle" font-size="9" fill="#86efac" font-weight="700">已放顶层禁铜 · 清晰隔离</text>

          ${renderSpotHotspotsOverlay(drill, foundSet, revealAll)}
        </svg>
      `;
    },

    // 2. PCB-02: Routing Craftsmanship (700 x 340)
    spot_routing(drill, foundSet, revealAll) {
      return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 340" class="pcb-svg">
          ${svgDefsCommon()}
          <rect width="700" height="340" fill="#091310" />
          ${svgLegendBar([
            { fill: "#ef4444", text: "顶层走线/焊盘 (红)", w: 145 },
            { fill: "#f59e0b", text: "IC/SMD 焊盘 (金)", w: 130 },
            { fill: "#f8fafc", text: "位号丝印 (白)", w: 115 },
            { fill: "#22c55e", text: "间距标注", w: 95 },
          ])}
          <rect x="20" y="34" width="660" height="292" rx="8" fill="#0c2017" stroke="#facc15" stroke-width="2" />
          <rect x="24" y="38" width="652" height="284" rx="6" fill="url(#pcb-grid)" />

          <!-- h1 (42,42,182,122): Stub + 90-degree corner -->
          <rect x="54" y="68" width="16" height="24" rx="2" fill="#f59e0b" />
          <rect x="194" y="122" width="16" height="24" rx="2" fill="#f59e0b" />
          <path d="M 70 80 L 146 80 L 146 134 L 194 134" fill="none" stroke="#ef4444" stroke-width="4" stroke-linejoin="miter" />
          <!-- Dead-end Stub sticking right -->
          <line x1="146" y1="80" x2="206" y2="80" stroke="#ef4444" stroke-width="4" stroke-linecap="round" />
          <circle cx="206" cy="80" r="3.5" fill="#fca5a5" />
          <text x="176" y="71" text-anchor="middle" font-size="9.5" fill="#fde047" font-weight="700">悬空线头</text>
          <text x="128" y="100" text-anchor="end" font-size="9.5" fill="#fca5a5" font-weight="700">90° 直角</text>
          <text x="133" y="156" text-anchor="middle" font-size="9.5" fill="#cbd5e1">信号线 CLK_OUT</text>

          <!-- h2 (258,42,184,122): Closed Signal Loop -->
          <rect x="272" y="90" width="16" height="24" rx="2" fill="#f59e0b" />
          <rect x="412" y="90" width="16" height="24" rx="2" fill="#f59e0b" />
          <path d="M 288 102 L 310 102 L 320 66 L 380 66 L 392 102 L 412 102" fill="none" stroke="#ef4444" stroke-width="3.6" />
          <path d="M 310 102 L 320 136 L 380 136 L 392 102" fill="none" stroke="#ef4444" stroke-width="3.6" />
          <text x="350" y="105" text-anchor="middle" font-size="10.5" fill="#fde047" font-weight="800">NET_A</text>
          <text x="350" y="156" text-anchor="middle" font-size="9.5" fill="#fca5a5" font-weight="700">同网络首尾闭合大环</text>

          <!-- h3 (472,42,182,122): Adjacent same-net pads bridged + overly wide trace crushing fine pad -->
          <rect x="492" y="54" width="142" height="44" rx="3" fill="#1e293b" stroke="#f8fafc" stroke-width="1.3" />
          <text x="563" y="80" text-anchor="middle" font-size="11" fill="#ffffff" font-weight="800">U1 (LQFP 细脚)</text>
          <!-- 6 fine pads -->
          <rect x="502" y="98" width="10" height="22" rx="1" fill="#f59e0b" />
          <rect x="524" y="98" width="10" height="22" rx="1" fill="#f59e0b" />
          <rect x="546" y="98" width="10" height="22" rx="1" fill="#f59e0b" />
          <rect x="568" y="98" width="10" height="22" rx="1" fill="#f59e0b" />
          <rect x="590" y="98" width="10" height="22" rx="1" fill="#f59e0b" />
          <rect x="612" y="98" width="10" height="22" rx="1" fill="#f59e0b" />
          <!-- Bad direct bridge between pad 2 and 3 -->
          <line x1="529" y1="110" x2="551" y2="110" stroke="#ef4444" stroke-width="6" />
          <line x1="551" y1="120" x2="551" y2="146" stroke="#ef4444" stroke-width="3" />
          <text x="536" y="138" text-anchor="middle" font-size="8.5" fill="#fde047" font-weight="700">紧贴横连</text>
          <!-- Huge wide 5V trace slamming straight onto pad 5 -->
          <line x1="595" y1="106" x2="595" y2="152" stroke="#ef4444" stroke-width="16" stroke-opacity="0.9" />
          <text x="616" y="148" text-anchor="middle" font-size="8.5" fill="#fca5a5" font-weight="700">超宽粗线压焊盘</text>

          <!-- h4 (42,198,266,112): Corner/short-edge pad exit + inconsistent trace width -->
          <rect x="62" y="232" width="48" height="24" rx="2" fill="#1e293b" stroke="#f8fafc" stroke-width="1.2" />
          <rect x="58" y="232" width="14" height="24" fill="#f59e0b" />
          <rect x="100" y="232" width="14" height="24" fill="#f59e0b" />
          <text x="86" y="248" text-anchor="middle" font-size="9.5" fill="#ffffff" font-weight="700">R1</text>

          <rect x="234" y="232" width="48" height="24" rx="2" fill="#1e293b" stroke="#f8fafc" stroke-width="1.2" />
          <rect x="230" y="232" width="14" height="24" fill="#f59e0b" />
          <rect x="272" y="232" width="14" height="24" fill="#f59e0b" />
          <text x="258" y="248" text-anchor="middle" font-size="9.5" fill="#ffffff" font-weight="700">R2</text>

          <!-- Awkward corner exit + changing widths -->
          <path d="M 114 233 L 136 218 L 154 244" fill="none" stroke="#ef4444" stroke-width="2.2" />
          <line x1="154" y1="244" x2="202" y2="244" stroke="#ef4444" stroke-width="8.5" />
          <path d="M 202 244 L 230 255" fill="none" stroke="#ef4444" stroke-width="2.2" />
          <text x="175" y="220" text-anchor="middle" font-size="9.5" fill="#fde047" font-weight="700">尖角斜出 + 线宽忽粗忽细</text>
          <text x="175" y="294" text-anchor="middle" font-size="9.5" fill="#cbd5e1">同一根信号线中间突变</text>

          <!-- ok1 (352,198,302,112): Clean 45-deg straight-edge center exit + 3W -->
          <rect x="372" y="218" width="46" height="22" rx="2" fill="#1e293b" stroke="#f8fafc" stroke-width="1.2" />
          <rect x="368" y="218" width="13" height="22" fill="#f59e0b" />
          <rect x="409" y="218" width="13" height="22" fill="#f59e0b" />
          <text x="395" y="233" text-anchor="middle" font-size="9.5" fill="#ffffff" font-weight="700">R3</text>

          <rect x="372" y="262" width="46" height="22" rx="2" fill="#1e293b" stroke="#f8fafc" stroke-width="1.2" />
          <rect x="368" y="262" width="13" height="22" fill="#f59e0b" />
          <rect x="409" y="262" width="13" height="22" fill="#f59e0b" />
          <text x="395" y="277" text-anchor="middle" font-size="9.5" fill="#ffffff" font-weight="700">R4</text>

          <path d="M 422 229 L 478 229 L 494 242 L 626 242" fill="none" stroke="#ef4444" stroke-width="3.2" />
          <path d="M 422 273 L 478 273 L 494 260 L 626 260" fill="none" stroke="#ef4444" stroke-width="3.2" />
          <line x1="560" y1="242" x2="560" y2="260" stroke="#22c55e" stroke-width="1.4" />
          <text x="580" y="255" font-size="9.5" fill="#86efac" font-weight="800">≥3W</text>
          <text x="510" y="298" text-anchor="middle" font-size="9.5" fill="#86efac" font-weight="700">直边居中出线 · 45° 拐角 · 线宽一致</text>

          ${renderSpotHotspotsOverlay(drill, foundSet, revealAll)}
        </svg>
      `;
    },

    // 3. PCB-03: Decoupling & DC-DC Power Layout (700 x 340)
    spot_power(drill, foundSet, revealAll) {
      return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 340" class="pcb-svg">
          ${svgDefsCommon()}
          <rect width="700" height="340" fill="#091310" />
          ${svgLegendBar([
            { fill: "#ef4444", text: "电源走线/铜皮 (红)", w: 145 },
            { fill: "#f59e0b", text: "焊盘/GND孔 (金)", w: 128 },
            { fill: "#38bdf8", text: "电容件 (蓝标)", w: 118 },
            { fill: "url(#pcb-pour-red)", stroke: "#ef4444", text: "顶层铺铜", w: 100 },
          ])}
          <rect x="20" y="34" width="660" height="292" rx="8" fill="#0d2219" stroke="#facc15" stroke-width="2" />
          <rect x="24" y="38" width="652" height="284" rx="6" fill="url(#pcb-grid)" />

          <!-- Top Power Flow Line -->
          <line x1="46" y1="98" x2="510" y2="98" stroke="#ef4444" stroke-width="5.5" />
          <text x="64" y="64" font-size="10" fill="#fde047" font-weight="800">电源流入 3.3V →</text>

          <!-- h1 (38,46,182,116): Reversed 100nF before 10uF -->
          <!-- Small cap C1 100nF FIRST -->
          <rect x="80" y="90" width="16" height="16" fill="#f59e0b" />
          <rect x="80" y="128" width="16" height="16" fill="#f59e0b" />
          <rect x="78" y="102" width="20" height="30" rx="2" fill="#0284c7" stroke="#f8fafc" stroke-width="1.2" />
          <text x="88" y="120" text-anchor="middle" font-size="8.5" fill="#ffffff" font-weight="800">100n</text>
          <text x="88" y="84" text-anchor="middle" font-size="9" fill="#fca5a5" font-weight="700">C1 (小)</text>
          ${svgVia(88, 152, 4.5, 2)}

          <!-- Large cap C2 10uF SECOND -->
          <rect x="150" y="86" width="26" height="20" fill="#f59e0b" />
          <rect x="150" y="130" width="26" height="20" fill="#f59e0b" />
          <rect x="148" y="100" width="30" height="34" rx="3" fill="#0369a1" stroke="#f8fafc" stroke-width="1.3" />
          <text x="163" y="120" text-anchor="middle" font-size="9.5" fill="#ffffff" font-weight="800">10uF</text>
          <text x="163" y="80" text-anchor="middle" font-size="9" fill="#fca5a5" font-weight="700">C2 (大)</text>
          ${svgVia(163, 156, 4.5, 2)}

          <!-- Middle arrow label -->
          <text x="330" y="88" text-anchor="middle" font-size="10" fill="#cbd5e1" font-weight="700">3.3V 主供电干线 →</text>

          <!-- h2 (438,44,212,122): Power hits MCU VDD FIRST, then stubs out to cap -->
          <rect x="456" y="74" width="84" height="66" rx="4" fill="#1e293b" stroke="#f8fafc" stroke-width="1.5" />
          <rect x="448" y="92" width="12" height="12" fill="#f59e0b" />
          <text x="498" y="102" text-anchor="middle" font-size="11" fill="#ffffff" font-weight="800">MCU 芯片</text>
          <text x="498" y="118" text-anchor="middle" font-size="9.5" fill="#fde047" font-weight="700">VDD 引脚</text>
          <!-- Stub going PAST VDD to cap on the right -->
          <path d="M 540 98 L 604 98" fill="none" stroke="#ef4444" stroke-width="3.2" />
          <rect x="598" y="90" width="16" height="16" fill="#f59e0b" />
          <rect x="598" y="126" width="16" height="16" fill="#f59e0b" />
          <rect x="596" y="102" width="20" height="28" rx="2" fill="#0284c7" stroke="#f8fafc" stroke-width="1.2" />
          <text x="606" y="119" text-anchor="middle" font-size="8.5" fill="#ffffff" font-weight="800">100n</text>
          <text x="572" y="86" text-anchor="middle" font-size="9" fill="#fca5a5" font-weight="700">先过芯片再接电容!</text>
          ${svgVia(606, 150, 4.5, 2)}

          <!-- h3 (40,196,226,116): DC-DC VIN/SW/VOUT routed with skinny 6mil trace -->
          <rect x="52" y="220" width="36" height="30" rx="3" fill="#1e293b" stroke="#f8fafc" stroke-width="1.2" />
          <text x="70" y="239" text-anchor="middle" font-size="9" fill="#fde047" font-weight="700">12V IN</text>
          <rect x="134" y="226" width="66" height="46" rx="4" fill="#1e293b" stroke="#f8fafc" stroke-width="1.4" />
          <text x="167" y="248" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">U_BUCK</text>
          <text x="167" y="262" text-anchor="middle" font-size="8.5" fill="#94a3b8">3A DC-DC</text>
          <!-- Skinny meandering 6mil trace -->
          <path d="M 88 235 L 106 235 L 106 290 L 122 290 L 122 248 L 134 248" fill="none" stroke="#ef4444" stroke-width="1.8" />
          <path d="M 200 248 L 254 248" fill="none" stroke="#ef4444" stroke-width="1.8" />
          <text x="150" y="302" text-anchor="middle" font-size="9.5" fill="#fca5a5" font-weight="700">VIN/VOUT 全用 6mil 细线绕远</text>

          <!-- h4 (286,196,168,116): Inductor under copper + long skinny SW node -->
          <rect x="296" y="206" width="148" height="96" rx="4" fill="url(#pcb-pour-red)" stroke="#ef4444" stroke-opacity="0.5" />
          <path d="M 254 248 L 296 248 L 316 218 L 348 218 L 348 242" fill="none" stroke="#ef4444" stroke-width="2" />
          <text x="322" y="213" text-anchor="middle" font-size="9" fill="#fde047" font-weight="700">细长 SW 天线</text>
          <rect x="346" y="232" width="68" height="48" rx="5" fill="#1e293b" stroke="#f8fafc" stroke-width="1.4" />
          <text x="380" y="258" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">L2 4.7uH</text>
          <text x="374" y="294" text-anchor="middle" font-size="9" fill="#fca5a5" font-weight="700">电感下未禁铺铜</text>

          <!-- ok1 (476,196,178,116): Clean cap GND close via -->
          <rect x="492" y="216" width="52" height="62" rx="4" fill="#1e293b" stroke="#f8fafc" stroke-width="1.3" />
          <text x="518" y="250" text-anchor="middle" font-size="10" fill="#ffffff" font-weight="700">VDD</text>
          <line x1="544" y1="234" x2="574" y2="234" stroke="#ef4444" stroke-width="5" />
          <rect x="572" y="226" width="18" height="16" fill="#f59e0b" />
          <rect x="572" y="264" width="18" height="16" fill="#f59e0b" />
          <rect x="570" y="238" width="22" height="30" rx="2" fill="#0284c7" stroke="#f8fafc" stroke-width="1.2" />
          <text x="581" y="256" text-anchor="middle" font-size="8.5" fill="#ffffff" font-weight="800">C4</text>
          <line x1="590" y1="272" x2="616" y2="272" stroke="#ef4444" stroke-width="5" />
          ${svgVia(620, 272, 6.5, 2.8, "GND")}
          <text x="568" y="302" text-anchor="middle" font-size="9" fill="#86efac" font-weight="700">电容 GND 紧挨焊盘打地孔</text>

          ${renderSpotHotspotsOverlay(drill, foundSet, revealAll)}
        </svg>
      `;
    },

    // 4. PCB-04: 4-Layer High-Speed Audit (700 x 340)
    spot_highspeed(drill, foundSet, revealAll) {
      return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 340" class="pcb-svg">
          ${svgDefsCommon()}
          <rect width="700" height="340" fill="#091310" />
          ${svgLegendBar([
            { fill: "#ef4444", text: "Top 走线 (红)", w: 115 },
            { fill: "#3b82f6", text: "Bottom 走线 (蓝)", w: 132 },
            { fill: "url(#pcb-pour-purple)", stroke: "#c084fc", dash: "4 2", text: "内2电源层分割缝 (紫)", w: 162 },
            { fill: "#f59e0b", text: "过孔 (金)", w: 90 },
          ])}
          <rect x="20" y="34" width="660" height="292" rx="8" fill="#0b1b15" stroke="#facc15" stroke-width="2" />
          <rect x="24" y="38" width="652" height="284" rx="6" fill="url(#pcb-grid)" />

          <!-- h1 (40,42,220,118): USB DP/DM asymmetric single-line via -->
          <rect x="48" y="64" width="22" height="58" rx="3" fill="#1e293b" stroke="#f8fafc" stroke-width="1.2" />
          <text x="59" y="96" text-anchor="middle" font-size="8.5" fill="#ffffff" font-weight="700">USB</text>
          <rect x="230" y="64" width="22" height="58" rx="3" fill="#1e293b" stroke="#f8fafc" stroke-width="1.2" />
          <text x="241" y="96" text-anchor="middle" font-size="8.5" fill="#ffffff" font-weight="700">IC</text>
          <!-- DP stays Top straight -->
          <line x1="70" y1="80" x2="230" y2="80" stroke="#ef4444" stroke-width="3" />
          <text x="150" y="73" text-anchor="middle" font-size="9" fill="#fca5a5" font-weight="700">USB_DP (全程顶层)</text>
          <!-- DM drops to bottom via 2 vias and detours -->
          <line x1="70" y1="104" x2="108" y2="104" stroke="#ef4444" stroke-width="3" />
          <path d="M 108 104 L 122 132 L 178 132 L 194 104" fill="none" stroke="#3b82f6" stroke-width="3" />
          <line x1="194" y1="104" x2="230" y2="104" stroke="#ef4444" stroke-width="3" />
          ${svgVia(108, 104, 5.5, 2.3)}
          ${svgVia(194, 104, 5.5, 2.3)}
          <text x="150" y="148" text-anchor="middle" font-size="9" fill="#93c5fd" font-weight="700">USB_DM 单根打孔换底层绕行!</text>

          <!-- h2 (292,42,170,118): High-speed CLK layer change missing companion GND via -->
          <line x1="304" y1="96" x2="376" y2="96" stroke="#ef4444" stroke-width="3.4" />
          <line x1="376" y1="96" x2="450" y2="96" stroke="#3b82f6" stroke-width="3.4" />
          ${svgVia(376, 96, 7, 3, "CLK换层")}
          <text x="376" y="70" text-anchor="middle" font-size="10" fill="#fde047" font-weight="700">CLK_100M (Top → Bot)</text>
          <text x="376" y="146" text-anchor="middle" font-size="9" fill="#fca5a5" font-weight="700">周围空荡荡 · 无伴随 GND 孔</text>

          <!-- ok1 (484,42,170,118): Curved ADC trace with guard ground vias -->
          <path d="M 498 118 Q 568 58 640 118" fill="none" stroke="#ef4444" stroke-width="3.2" />
          <path d="M 498 104 Q 568 44 640 104" fill="none" stroke="#22c55e" stroke-width="1.6" stroke-dasharray="4 2" />
          <path d="M 498 132 Q 568 72 640 132" fill="none" stroke="#22c55e" stroke-width="1.6" stroke-dasharray="4 2" />
          ${svgVia(522, 86, 4, 1.8)}
          ${svgVia(568, 66, 4, 1.8)}
          ${svgVia(614, 86, 4, 1.8)}
          ${svgVia(526, 114, 4, 1.8)}
          ${svgVia(568, 96, 4, 1.8)}
          ${svgVia(610, 114, 4, 1.8)}
          <text x="568" y="146" text-anchor="middle" font-size="9" fill="#86efac" font-weight="700">ADC 圆弧走线 + 两侧包地孔</text>

          <!-- h3 (42,196,360,116): Bottom SDRAM/DDR bus crossing Inner-2 5V | 3.3V split -->
          <rect x="52" y="206" width="154" height="96" rx="4" fill="url(#pcb-pour-purple)" stroke="#c084fc" stroke-width="1.4" stroke-dasharray="4 2" />
          <rect x="228" y="206" width="164" height="96" rx="4" fill="url(#pcb-pour-teal)" stroke="#2dd4bf" stroke-width="1.4" stroke-dasharray="4 2" />
          <text x="128" y="222" text-anchor="middle" font-size="9.5" fill="#e9d5ff" font-weight="700">内层2: 5V 电源铜皮</text>
          <text x="312" y="222" text-anchor="middle" font-size="9.5" fill="#99f6e4" font-weight="700">内层2: 3.3V 电源铜皮</text>
          <!-- Split gap highlight -->
          <rect x="208" y="206" width="18" height="96" fill="#050a08" />
          <text x="217" y="297" text-anchor="middle" font-size="8.5" fill="#f472b6" font-weight="800">缝</text>
          <!-- 4 Bottom-layer DDR/SDRAM bus lines crossing the split -->
          <line x1="60" y1="240" x2="384" y2="240" stroke="#3b82f6" stroke-width="2.6" />
          <line x1="60" y1="252" x2="384" y2="252" stroke="#3b82f6" stroke-width="2.6" />
          <line x1="60" y1="264" x2="384" y2="264" stroke="#3b82f6" stroke-width="2.6" />
          <line x1="60" y1="276" x2="384" y2="276" stroke="#3b82f6" stroke-width="2.6" />
          <text x="130" y="294" text-anchor="middle" font-size="9" fill="#93c5fd" font-weight="700">底层 SDRAM/DDR D0~D3 跨分割缝!</text>

          <!-- h4 (438,196,216,116): TP Test Point with long Stub -->
          <line x1="452" y1="226" x2="640" y2="226" stroke="#ef4444" stroke-width="3.4" />
          <text x="546" y="216" text-anchor="middle" font-size="9.5" fill="#fca5a5" font-weight="700">高速总线 QSPI_SCK</text>
          <!-- Long stub down to TP1 -->
          <line x1="546" y1="226" x2="546" y2="282" stroke="#ef4444" stroke-width="2.6" />
          <circle cx="546" cy="286" r="11" fill="#f59e0b" stroke="#fef08a" stroke-width="1.6" />
          <text x="546" y="290" text-anchor="middle" font-size="9" fill="#091310" font-weight="800">TP1</text>
          <text x="604" y="264" text-anchor="middle" font-size="9" fill="#fde047" font-weight="700">12mm 长支线</text>

          ${renderSpotHotspotsOverlay(drill, foundSet, revealAll)}
        </svg>
      `;
    },

    // 5. PCB-05: Safety Creepage, Mark Fiducials & Terminal Orientation (700 x 340)
    spot_dfm(drill, foundSet, revealAll) {
      return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 340" class="pcb-svg">
          ${svgDefsCommon()}
          <rect width="700" height="340" fill="#091310" />
          ${svgLegendBar([
            { fill: "url(#pcb-pour-red)", stroke: "#ef4444", text: "低压 GND 铺铜", w: 126 },
            { fill: "#f59e0b", text: "焊盘 / Mark点 (金)", w: 140 },
            { fill: "#14532d", stroke: "#f8fafc", text: "接插件本体", w: 108 },
            { fill: "none", stroke: "#facc15", text: "板框 (黄)", w: 90 },
          ])}
          <rect x="20" y="34" width="660" height="292" rx="8" fill="#0d2219" stroke="#facc15" stroke-width="2" />
          <rect x="24" y="38" width="652" height="284" rx="6" fill="url(#pcb-grid)" />

          <!-- h1 (42,46,228,250): 220V AC vs LV 3mm apart, GND poured into HV, no creepage slot -->
          <rect x="48" y="54" width="214" height="234" rx="5" fill="url(#pcb-pour-red)" stroke="#ef4444" stroke-opacity="0.45" />
          <rect x="58" y="88" width="66" height="148" rx="4" fill="#7f1d1d" stroke="#f8fafc" stroke-width="1.5" />
          <circle cx="91" cy="126" r="11" fill="#f59e0b" stroke="#fef08a" stroke-width="1.6" />
          <circle cx="91" cy="126" r="4.5" fill="#091310" />
          <text x="91" y="108" text-anchor="middle" font-size="9.5" fill="#fef08a" font-weight="800">AC_L</text>
          <circle cx="91" cy="196" r="11" fill="#f59e0b" stroke="#fef08a" stroke-width="1.6" />
          <circle cx="91" cy="196" r="4.5" fill="#091310" />
          <text x="91" y="178" text-anchor="middle" font-size="9.5" fill="#fef08a" font-weight="800">AC_N</text>
          <text x="91" y="78" text-anchor="middle" font-size="10.5" fill="#fde047" font-weight="800">220V 强电</text>

          <!-- Tiny 3mm gap arrow -->
          <line x1="126" y1="160" x2="168" y2="160" stroke="#facc15" stroke-width="1.6" stroke-dasharray="3 2" />
          <text x="147" y="152" text-anchor="middle" font-size="9.5" fill="#fde047" font-weight="800">仅 3.0mm</text>
          <text x="147" y="176" text-anchor="middle" font-size="8.5" fill="#fca5a5" font-weight="700">无开槽</text>

          <rect x="170" y="96" width="80" height="132" rx="4" fill="#1e293b" stroke="#f8fafc" stroke-width="1.4" />
          <text x="210" y="154" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">低压控制</text>
          <text x="210" y="172" text-anchor="middle" font-size="9" fill="#93c5fd">3.3V / GND</text>
          <text x="155" y="276" text-anchor="middle" font-size="9.5" fill="#fca5a5" font-weight="700">高压区误铺低压铜 + 爬电不足</text>

          <!-- h2 (292,40,362,116): 4 Mark fiducials placed symmetrically in 4 corners -->
          <rect x="314" y="54" width="318" height="88" rx="4" fill="#0a1c14" stroke="#94a3b8" stroke-width="1.4" stroke-dasharray="4 2" />
          <!-- 4 symmetric Mark points -->
          <circle cx="332" cy="70" r="6" fill="#f59e0b" stroke="#fef08a" stroke-width="1.4" />
          <circle cx="614" cy="70" r="6" fill="#f59e0b" stroke="#fef08a" stroke-width="1.4" />
          <circle cx="332" cy="126" r="6" fill="#f59e0b" stroke="#fef08a" stroke-width="1.4" />
          <circle cx="614" cy="126" r="6" fill="#f59e0b" stroke="#fef08a" stroke-width="1.4" />
          <rect x="332" y="70" width="282" height="56" fill="none" stroke="#f59e0b" stroke-opacity="0.55" stroke-dasharray="5 3" stroke-width="1.2" />
          <text x="473" y="94" text-anchor="middle" font-size="11" fill="#fde047" font-weight="800">4 颗 Mark 点矩形完全对称</text>
          <text x="473" y="112" text-anchor="middle" font-size="9.5" fill="#cbd5e1">左右/上下 180° 旋转完全重合</text>

          <!-- h3 (302,182,176,118): Terminal block opening facing INWARD -->
          <rect x="342" y="192" width="96" height="24" rx="3" fill="#1e293b" stroke="#94a3b8" stroke-width="1" />
          <text x="390" y="208" text-anchor="middle" font-size="9" fill="#cbd5e1">板内元件 U2</text>
          <!-- Terminal block near bottom edge, notch facing UP into board -->
          <rect x="330" y="236" width="120" height="54" rx="3" fill="#14532d" stroke="#f8fafc" stroke-width="1.5" />
          <rect x="368" y="230" width="44" height="10" rx="2" fill="#22c55e" stroke="#f8fafc" stroke-width="1.2" />
          <text x="390" y="261" text-anchor="middle" font-size="10" fill="#ffffff" font-weight="800">J2 接线端子</text>
          <text x="390" y="278" text-anchor="middle" font-size="9" fill="#fde047" font-weight="700">↑ 凸点/插线口朝板内!</text>
          <line x1="308" y1="318" x2="474" y2="318" stroke="#facc15" stroke-width="2" />

          <!-- ok1 (502,182,152,118): Mounting hole + FGND >=1.5mm clearance -->
          <rect x="514" y="192" width="128" height="98" rx="5" fill="#0d2419" stroke="#22c55e" stroke-width="1.5" stroke-dasharray="4 2" />
          <circle cx="578" cy="236" r="24" fill="none" stroke="#22c55e" stroke-width="1.3" stroke-dasharray="3 2" />
          <circle cx="578" cy="236" r="14" fill="#f59e0b" stroke="#fef08a" stroke-width="1.5" />
          <circle cx="578" cy="236" r="7.5" fill="#091310" />
          <text x="578" y="274" text-anchor="middle" font-size="9.5" fill="#86efac" font-weight="700">安装孔 FGND</text>
          <text x="578" y="286" text-anchor="middle" font-size="8.5" fill="#86efac">净空隔离 ≥1.5mm</text>

          ${renderSpotHotspotsOverlay(drill, foundSet, revealAll)}
        </svg>
      `;
    },

    // 6. PCB-06: Package Top/Bottom View & BGA Fanout (700 x 340)
    spot_package(drill, foundSet, revealAll) {
      // Build 4x4 BGA matrix for ok1 (476,44,182,252)
      const bgaPads = [];
      const bgaFan = [];
      const ox = 528;
      const oy = 112;
      const sp = 26;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const px = ox + c * sp;
          const py = oy + r * sp;
          const dx = c < 2 ? -10 : 10;
          const dy = r < 2 ? -10 : 10;
          bgaFan.push(`<line x1="${px}" y1="${py}" x2="${px + dx}" y2="${py + dy}" stroke="#ef4444" stroke-width="2" />`);
          bgaFan.push(`<circle cx="${px + dx}" cy="${py + dy}" r="3.4" fill="#f59e0b" stroke="#92400e" stroke-width="0.8" /><circle cx="${px + dx}" cy="${py + dy}" r="1.4" fill="#091310" />`);
          bgaPads.push(`<circle cx="${px}" cy="${py}" r="5.5" fill="#ef4444" stroke="#fca5a5" stroke-width="1" />`);
        }
      }
      return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 340" class="pcb-svg">
          ${svgDefsCommon()}
          <rect width="700" height="340" fill="#091310" />
          ${svgLegendBar([
            { fill: "#f59e0b", text: "焊盘 / 过孔 (金)", w: 132 },
            { fill: "#f8fafc", text: "丝印外框 (白)", w: 120 },
            { fill: "#ef4444", text: "顶层扇出 (红)", w: 118 },
            { fill: "#3b82f6", text: "底层出线 (蓝)", w: 118 },
          ])}
          <rect x="20" y="34" width="660" height="292" rx="8" fill="#0c2017" stroke="#facc15" stroke-width="2" />
          <rect x="24" y="38" width="652" height="284" rx="6" fill="url(#pcb-grid)" />

          <!-- h1 (40,44,196,252): QFN mirrored from Bottom View + silkscreen over pads + EP unnumbered -->
          <text x="138" y="66" text-anchor="middle" font-size="10.5" fill="#fde047" font-weight="800">自建 QFN-16 封装</text>
          <!-- Center EP unnumbered -->
          <rect x="106" y="128" width="64" height="64" rx="3" fill="#f59e0b" fill-opacity="0.75" stroke="#fef08a" stroke-width="1.2" />
          <text x="138" y="157" text-anchor="middle" font-size="9.5" fill="#091310" font-weight="800">EP 散热盘</text>
          <text x="138" y="172" text-anchor="middle" font-size="8.5" fill="#7f1d1d" font-weight="800">(未编末号)</text>
          <!-- Top pads (clockwise from right: mirrored!) -->
          <rect x="156" y="96" width="12" height="22" fill="#f59e0b" />
          <rect x="138" y="96" width="12" height="22" fill="#f59e0b" />
          <rect x="120" y="96" width="12" height="22" fill="#f59e0b" />
          <rect x="102" y="96" width="12" height="22" fill="#f59e0b" />
          <!-- Right pads -->
          <rect x="178" y="124" width="22" height="12" fill="#f59e0b" />
          <rect x="178" y="142" width="22" height="12" fill="#f59e0b" />
          <rect x="178" y="160" width="22" height="12" fill="#f59e0b" />
          <rect x="178" y="178" width="22" height="12" fill="#f59e0b" />
          <!-- Bottom pads -->
          <rect x="102" y="202" width="12" height="22" fill="#f59e0b" />
          <rect x="120" y="202" width="12" height="22" fill="#f59e0b" />
          <rect x="138" y="202" width="12" height="22" fill="#f59e0b" />
          <rect x="156" y="202" width="12" height="22" fill="#f59e0b" />
          <!-- Left pads -->
          <rect x="76" y="124" width="22" height="12" fill="#f59e0b" />
          <rect x="76" y="142" width="22" height="12" fill="#f59e0b" />
          <rect x="76" y="160" width="22" height="12" fill="#f59e0b" />
          <rect x="76" y="178" width="22" height="12" fill="#f59e0b" />
          <!-- Mirrored clockwise pin labels -->
          <circle cx="188" cy="108" r="4.5" fill="#f8fafc" />
          <text x="206" y="112" font-size="9.5" fill="#fde047" font-weight="800">Pin1</text>
          <text x="162" y="91" text-anchor="middle" font-size="8.5" fill="#fca5a5" font-weight="700">1</text>
          <text x="207" y="134" font-size="8.5" fill="#fca5a5" font-weight="700">2</text>
          <text x="207" y="152" font-size="8.5" fill="#fca5a5" font-weight="700">3</text>
          <text x="207" y="170" font-size="8.5" fill="#fca5a5" font-weight="700">4</text>
          <!-- Silkscreen cutting right across the pads! -->
          <rect x="86" y="108" width="104" height="104" fill="none" stroke="#f8fafc" stroke-width="2" />
          <text x="138" y="250" text-anchor="middle" font-size="9.5" fill="#fca5a5" font-weight="700">按 Bottom View 顺时针画反!</text>
          <text x="138" y="266" text-anchor="middle" font-size="9" fill="#fde047" font-weight="700">白色丝印框直接压过焊盘</text>

          <!-- h2 (266,44,182,124): Tightly crammed vias walling off inner plane -->
          <rect x="278" y="58" width="158" height="96" rx="4" fill="url(#pcb-pour-purple)" stroke="#c084fc" stroke-opacity="0.5" />
          <!-- Anti-pad cut slot caused by crammed vias -->
          <rect x="292" y="88" width="130" height="24" rx="12" fill="#08130e" />
          ${svgVia(304, 100, 7, 3)}
          ${svgVia(324, 100, 7, 3)}
          ${svgVia(344, 100, 7, 3)}
          ${svgVia(364, 100, 7, 3)}
          ${svgVia(384, 100, 7, 3)}
          ${svgVia(404, 100, 7, 3)}
          <line x1="354" y1="146" x2="354" y2="116" stroke="#3b82f6" stroke-width="3" />
          <text x="357" y="76" text-anchor="middle" font-size="9.5" fill="#fde047" font-weight="700">过孔紧贴 0.55mm 排成墙</text>
          <text x="357" y="148" text-anchor="middle" font-size="9" fill="#fca5a5" font-weight="700">割断内层平面 &amp; 底层穿不过</text>

          <!-- h3 (266,188,182,108): BGA decoupling cap placed far away -->
          <rect x="276" y="210" width="46" height="58" rx="3" fill="#1e293b" stroke="#f8fafc" stroke-width="1.2" />
          <text x="299" y="242" text-anchor="middle" font-size="9.5" fill="#ffffff" font-weight="700">BGA</text>
          <path d="M 322 238 L 352 238 L 368 258 L 414 258" fill="none" stroke="#ef4444" stroke-width="2.4" />
          <rect x="412" y="246" width="16" height="24" rx="2" fill="#0284c7" stroke="#f8fafc" stroke-width="1.2" />
          <text x="420" y="240" text-anchor="middle" font-size="8.5" fill="#fde047" font-weight="700">100nF</text>
          <text x="362" y="218" text-anchor="middle" font-size="9.5" fill="#fca5a5" font-weight="700">电容甩到 25mm 外</text>
          <text x="362" y="284" text-anchor="middle" font-size="9" fill="#cbd5e1">未就近贴 BGA 正背面</text>

          <!-- ok1 (476,44,182,252): Clean BGA 45-deg cross-channel fanout -->
          <text x="567" y="68" text-anchor="middle" font-size="10.5" fill="#86efac" font-weight="800">BGA 45° 十字通道扇出</text>
          <!-- Highlight central cross routing channels -->
          <rect x="561" y="92" width="12" height="118" fill="#22c55e" fill-opacity="0.16" />
          <rect x="508" y="145" width="118" height="12" fill="#22c55e" fill-opacity="0.16" />
          ${bgaFan.join("")}
          ${bgaPads.join("")}
          <text x="567" y="246" text-anchor="middle" font-size="9.5" fill="#86efac" font-weight="700">四象限 45° 对称扇出</text>
          <text x="567" y="264" text-anchor="middle" font-size="9" fill="#cbd5e1">中间十字走廊供底层畅通走线</text>

          ${renderSpotHotspotsOverlay(drill, foundSet, revealAll)}
        </svg>
      `;
    },

    // 7. PCB-07 Compare: Type-C / HDMI Interface A vs B (700 x 240)
    cmp_diff_interface() {
      return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 240" class="pcb-svg">
          ${svgDefsCommon()}
          <rect width="700" height="240" fill="#091310" />
          <!-- Left Panel: Plan A -->
          <rect x="14" y="14" width="328" height="212" rx="8" fill="#0c2017" stroke="#38bdf8" stroke-width="1.8" />
          <rect x="14" y="14" width="328" height="28" rx="8" fill="#0f2f24" />
          <text x="178" y="33" text-anchor="middle" font-size="12" fill="#e0f2fe" font-weight="800">方案 A</text>

          <!-- Connector -> ESD -> Choke -> MCU -->
          <rect x="26" y="72" width="44" height="92" rx="4" fill="#334155" stroke="#f8fafc" stroke-width="1.3" />
          <text x="48" y="121" text-anchor="middle" font-size="9.5" fill="#ffffff" font-weight="800">Type-C</text>

          <!-- Straight parallel DP/DM through ESD & R/Choke -->
          <line x1="70" y1="100" x2="274" y2="100" stroke="#ef4444" stroke-width="3" />
          <line x1="70" y1="116" x2="274" y2="116" stroke="#ef4444" stroke-width="3" />
          <!-- ESD in-line -->
          <rect x="100" y="90" width="36" height="36" rx="3" fill="#0369a1" stroke="#f8fafc" stroke-width="1.3" />
          <text x="118" y="112" text-anchor="middle" font-size="9" fill="#ffffff" font-weight="800">ESD</text>
          ${svgVia(118, 138, 4.5, 2, "GND")}
          <!-- Series resistors / Common mode choke -->
          <rect x="168" y="92" width="42" height="32" rx="3" fill="#1e293b" stroke="#f8fafc" stroke-width="1.2" />
          <text x="189" y="111" text-anchor="middle" font-size="8.5" fill="#fde047" font-weight="700">对称串阻</text>
          <!-- VBUS thick fill + multi-vias -->
          <rect x="70" y="156" width="196" height="16" rx="2" fill="#ef4444" fill-opacity="0.7" />
          ${svgVia(92, 164, 4, 1.8)}
          ${svgVia(110, 164, 4, 1.8)}
          ${svgVia(128, 164, 4, 1.8)}
          <text x="192" y="168" text-anchor="middle" font-size="8.5" fill="#ffffff" font-weight="800">VBUS 铜皮填充 + 多孔</text>

          <rect x="274" y="76" width="54" height="86" rx="4" fill="#1e293b" stroke="#f8fafc" stroke-width="1.4" />
          <text x="301" y="122" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">MCU</text>
          <text x="178" y="206" text-anchor="middle" font-size="9.5" fill="#cbd5e1">接口 → ESD → 串阻 → 芯片 · 同层顺排</text>

          <!-- Right Panel: Plan B -->
          <rect x="358" y="14" width="328" height="212" rx="8" fill="#0c2017" stroke="#f59e0b" stroke-width="1.8" />
          <rect x="358" y="14" width="328" height="28" rx="8" fill="#2a2112" />
          <text x="522" y="33" text-anchor="middle" font-size="12" fill="#fef3c7" font-weight="800">方案 B</text>

          <rect x="370" y="72" width="44" height="92" rx="4" fill="#334155" stroke="#f8fafc" stroke-width="1.3" />
          <text x="392" y="121" text-anchor="middle" font-size="9.5" fill="#ffffff" font-weight="800">Type-C</text>

          <!-- DP straight on Top -->
          <line x1="414" y1="100" x2="618" y2="100" stroke="#ef4444" stroke-width="3" />
          <!-- DM lone via detour on Bottom -->
          <line x1="414" y1="116" x2="466" y2="116" stroke="#ef4444" stroke-width="3" />
          <path d="M 466 116 L 484 74 L 552 74 L 568 116" fill="none" stroke="#3b82f6" stroke-width="3" />
          <line x1="568" y1="116" x2="618" y2="116" stroke="#ef4444" stroke-width="3" />
          ${svgVia(466, 116, 5, 2.2)}
          ${svgVia(568, 116, 5, 2.2)}

          <!-- ESD hanging off a LONG branch after MCU side -->
          <path d="M 594 100 L 594 164 L 520 164" fill="none" stroke="#ef4444" stroke-width="2.4" />
          <rect x="484" y="148" width="40" height="32" rx="3" fill="#0369a1" stroke="#f8fafc" stroke-width="1.3" />
          <text x="504" y="168" text-anchor="middle" font-size="9" fill="#ffffff" font-weight="800">ESD</text>

          <rect x="618" y="76" width="54" height="86" rx="4" fill="#1e293b" stroke="#f8fafc" stroke-width="1.4" />
          <text x="645" y="122" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">MCU</text>
          <text x="522" y="206" text-anchor="middle" font-size="9.5" fill="#cbd5e1">单根打孔绕层解交叉 + 芯片后拉长支线接 ESD</text>
        </svg>
      `;
    },

    // 8. PCB-08 Compare: 4-Layer Stackup A vs B (700 x 240)
    cmp_stackup() {
      return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 240" class="pcb-svg">
          ${svgDefsCommon()}
          <rect width="700" height="240" fill="#091310" />
          <!-- Left: Plan A -->
          <rect x="14" y="14" width="328" height="212" rx="8" fill="#0c2017" stroke="#38bdf8" stroke-width="1.8" />
          <rect x="14" y="14" width="328" height="28" rx="8" fill="#0f2f24" />
          <text x="178" y="33" text-anchor="middle" font-size="12" fill="#e0f2fe" font-weight="800">方案 A</text>

          <!-- Stackup Layers -->
          <rect x="36" y="56" width="284" height="26" rx="4" fill="#ef4444" fill-opacity="0.82" />
          <text x="178" y="73" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">L1 Top 顶层：主信号 + 主要器件</text>

          <rect x="36" y="92" width="284" height="26" rx="4" fill="#10b981" fill-opacity="0.82" />
          <text x="178" y="109" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">L2 内层 1：完整 GND 平面 (信号层铺铜)</text>

          <rect x="36" y="128" width="138" height="26" rx="4" fill="#a855f7" fill-opacity="0.82" />
          <text x="105" y="145" text-anchor="middle" font-size="10" fill="#ffffff" font-weight="800">L3 内2：3.3V</text>
          <rect x="182" y="128" width="138" height="26" rx="4" fill="#0ea5e9" fill-opacity="0.82" />
          <text x="251" y="145" text-anchor="middle" font-size="10" fill="#ffffff" font-weight="800">L3 内2：5V / 1.8V</text>

          <rect x="36" y="164" width="284" height="26" rx="4" fill="#3b82f6" fill-opacity="0.82" />
          <text x="178" y="181" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">L4 Bottom 底层：信号 + BGA 背面电容</text>

          <text x="178" y="212" text-anchor="middle" font-size="9.5" fill="#cbd5e1">顶底层均紧邻参考平面 · 回流路径最短</text>

          <!-- Right: Plan B -->
          <rect x="358" y="14" width="328" height="212" rx="8" fill="#0c2017" stroke="#f59e0b" stroke-width="1.8" />
          <rect x="358" y="14" width="328" height="28" rx="8" fill="#2a2112" />
          <text x="522" y="33" text-anchor="middle" font-size="12" fill="#fef3c7" font-weight="800">方案 B</text>

          <rect x="380" y="56" width="284" height="26" rx="4" fill="#a855f7" fill-opacity="0.8" />
          <text x="522" y="73" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">L1 Top 顶层：杂乱电源铺铜</text>

          <rect x="380" y="92" width="284" height="26" rx="4" fill="#ef4444" fill-opacity="0.72" />
          <text x="522" y="109" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">L2 内层 1：高速信号线 (紧邻L3互相串扰)</text>

          <rect x="380" y="128" width="284" height="26" rx="4" fill="#3b82f6" fill-opacity="0.72" />
          <text x="522" y="145" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">L3 内层 2：高速信号线 (无隔离地层)</text>

          <rect x="380" y="164" width="284" height="26" rx="4" fill="#10b981" fill-opacity="0.65" />
          <text x="522" y="181" text-anchor="middle" font-size="10.5" fill="#ffffff" font-weight="800">L4 Bottom 底层：主控 + 晶振全放背面</text>

          <text x="522" y="212" text-anchor="middle" font-size="9.5" fill="#cbd5e1">相邻双信号层强串扰 · 组装维修难</text>
        </svg>
      `;
    },

    // 9. PCB-09 Compare: Serpentine 3W Tuning & Fanout A vs B (700 x 240)
    cmp_length_fanout() {
      return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 240" class="pcb-svg">
          ${svgDefsCommon()}
          <rect width="700" height="240" fill="#091310" />
          <!-- Left: Plan A -->
          <rect x="14" y="14" width="328" height="212" rx="8" fill="#0c2017" stroke="#38bdf8" stroke-width="1.8" />
          <rect x="14" y="14" width="328" height="28" rx="8" fill="#0f2f24" />
          <text x="178" y="33" text-anchor="middle" font-size="12" fill="#e0f2fe" font-weight="800">方案 A</text>

          <!-- Clean 3W Serpentine (Top Red, same layer) -->
          <path d="M 32 76 L 60 76 L 66 58 L 86 58 L 92 94 L 114 94 L 120 58 L 142 58 L 148 76 L 222 76" fill="none" stroke="#ef4444" stroke-width="2.6" />
          <path d="M 32 118 L 62 118 L 68 104 L 88 104 L 94 134 L 116 134 L 122 104 L 144 104 L 150 118 L 222 118" fill="none" stroke="#ef4444" stroke-width="2.6" />
          <line x1="92" y1="68" x2="114" y2="68" stroke="#22c55e" stroke-width="1.4" />
          <text x="103" y="54" text-anchor="middle" font-size="9" fill="#86efac" font-weight="800">≥3W</text>
          <text x="128" y="156" text-anchor="middle" font-size="9" fill="#cbd5e1">D0~D7 同层 · 3W 宽距蛇形</text>

          <!-- Clean aligned via column with >=1mm pitch -->
          ${svgVia(266, 68, 5.5, 2.3)}
          ${svgVia(266, 102, 5.5, 2.3)}
          ${svgVia(266, 136, 5.5, 2.3)}
          ${svgVia(302, 68, 5.5, 2.3)}
          ${svgVia(302, 102, 5.5, 2.3)}
          ${svgVia(302, 136, 5.5, 2.3)}
          <line x1="244" y1="85" x2="324" y2="85" stroke="#3b82f6" stroke-width="2.2" />
          <line x1="244" y1="119" x2="324" y2="119" stroke="#3b82f6" stroke-width="2.2" />
          <text x="284" y="160" text-anchor="middle" font-size="8.5" fill="#86efac" font-weight="700">对齐 ≥1mm 可穿线</text>
          <text x="178" y="206" text-anchor="middle" font-size="9.5" fill="#cbd5e1">以最长线为基准调短线 · 过孔成列留走廊</text>

          <!-- Right: Plan B -->
          <rect x="358" y="14" width="328" height="212" rx="8" fill="#0c2017" stroke="#f59e0b" stroke-width="1.8" />
          <rect x="358" y="14" width="328" height="28" rx="8" fill="#2a2112" />
          <text x="522" y="33" text-anchor="middle" font-size="12" fill="#fef3c7" font-weight="800">方案 B</text>

          <!-- Tight 1W squished serpentine + mixed layers -->
          <path d="M 376 76 L 402 76 L 402 56 L 410 56 L 410 96 L 418 96 L 418 56 L 426 56 L 426 96 L 434 96 L 434 56 L 442 56 L 442 76 L 566 76" fill="none" stroke="#ef4444" stroke-width="2.6" />
          <path d="M 376 118 L 430 118 L 448 134 L 510 134 L 528 118 L 566 118" fill="none" stroke="#3b82f6" stroke-width="2.6" />
          ${svgVia(430, 118, 5, 2)}
          ${svgVia(528, 118, 5, 2)}
          <text x="422" y="50" text-anchor="middle" font-size="9" fill="#fca5a5" font-weight="800">1W 紧贴自串扰!</text>
          <text x="476" y="156" text-anchor="middle" font-size="9" fill="#93c5fd" font-weight="700">D0/D1 随意乱切顶底层</text>

          <!-- Scattered messy vias -->
          ${svgVia(602, 72, 5.5, 2.3)}
          ${svgVia(618, 82, 5.5, 2.3)}
          ${svgVia(632, 70, 5.5, 2.3)}
          ${svgVia(610, 100, 5.5, 2.3)}
          ${svgVia(640, 96, 5.5, 2.3)}
          ${svgVia(624, 118, 5.5, 2.3)}
          <text x="624" y="156" text-anchor="middle" font-size="8.5" fill="#fca5a5" font-weight="700">过孔乱扎堵死通道</text>
          <text x="522" y="206" text-anchor="middle" font-size="9.5" fill="#cbd5e1">过密蛇形提前耦合跳变 · 延时失真</text>
        </svg>
      `;
    },
  };

  // Expose pure SVG renderers for automated strict XML validation tests
  window.PCB_SVG_BUILDERS = PCB_SVG_BUILDERS;

  /* =========================================================================
   *  GRADING & PERSISTENCE HELPERS
   * ========================================================================= */

  function gradeCompare(drill, choice, reasonSet) {
    const choiceOk = choice === drill.correct_choice;
    const reasons = drill.reasons || [];
    let correctChecked = 0;
    let totalTrue = 0;
    let wrongChecked = 0;
    reasons.forEach((r) => {
      const picked = reasonSet.has(r.id);
      if (r.correct) {
        totalTrue += 1;
        if (picked) correctChecked += 1;
      } else if (picked) {
        wrongChecked += 1;
      }
    });
    const base = choiceOk ? 50 : 0;
    const reasonScore = totalTrue > 0
      ? Math.max(0, Math.round(((correctChecked - wrongChecked * 0.5) / totalTrue) * 50))
      : 50;
    const score = Math.min(100, base + reasonScore);
    return { score, choiceOk, correctChecked, totalTrue, wrongChecked };
  }

  function gradeQuiz(drill, ansMap) {
    const qs = drill.questions || [];
    let correctCount = 0;
    qs.forEach((q) => {
      if (Number(ansMap[q.id]) === Number(q.answer)) correctCount += 1;
    });
    const score = qs.length ? Math.round((correctCount / qs.length) * 100) : 0;
    return { score, correctCount, total: qs.length };
  }

  async function persistPcbAttempt(payload) {
    try {
      const res = await window.apiPost("/api/pcb/attempt", payload);
      if (window.app?.state) {
        window.app.state.version = res.version;
        const pp = window.app.state.pcb_progress || (window.app.state.pcb_progress = { attempts: {}, checklist_done: {}, submissions: [], reviews: [] });
        pp.attempts = pp.attempts || {};
        pp.attempts[payload.drill_id] = {
          drill_id: payload.drill_id,
          status: payload.status || "in_progress",
          score: payload.score || 0,
          found_bugs: payload.found_bugs || [],
          answers: payload.answers || {},
          note: payload.note || "",
        };
      }
      if (typeof window.updateSidebar === "function") window.updateSidebar();
      return res;
    } catch (err) {
      window.toast?.(`保存进度失败：${err.message}`, "warn");
      return null;
    }
  }

  async function clipPcbToNotes(sourceTag, heading, markdownBody) {
    try {
      const res = await window.apiPost("/api/note/append", {
        name: window.app?.quickNoteTarget || "__daily__",
        source_tag: sourceTag,
        heading,
        content: markdownBody,
        create_daily_if_missing: true,
      });
      if (window.app) {
        window.app.noteCache[res.name] = res.markdown;
        window.app.selectedNoteName = res.name;
        if (window.app.state) window.app.state.version = res.version;
      }
      window.toast?.(`📌 已实时存入笔记「${res.name}」！`, "success");
      await window.fetchState?.(true);
    } catch (err) {
      window.toast?.(`存入笔记失败：${err.message}`, "warn");
    }
  }

  function buildDrillClipMarkdown(drill) {
    const lines = [
      `> **来源依据**：${drill.pdf_ref || "《蓝桥杯EDA&成图各类问题总结V2.5》"}`,
      "",
    ];
    if (drill.mode === "spot") {
      lines.push("**审图必查违规点：**");
      (drill.hotspots || []).filter((h) => h.is_bug).forEach((b, idx) => {
        lines.push(`${idx + 1}. **${b.label}**`);
        lines.push(`   - 原因：${b.why}`);
        lines.push(`   - 改法：${b.fix}`);
      });
    } else if (drill.mode === "compare") {
      lines.push(`**规范方案**：${drill.correct_choice === "A" ? drill.option_a_label : drill.option_b_label}`);
      lines.push("");
      lines.push(`**核心工程依据**：${drill.explanation}`);
    } else if (drill.mode === "quiz") {
      (drill.questions || []).forEach((q, idx) => {
        lines.push(`${idx + 1}. ${q.prompt}`);
        lines.push(`   - ✅ **正确做法**：${q.options[q.answer]}`);
        lines.push(`   - 解析：${q.explain}`);
      });
    }
    if (drill.takeaway) {
      lines.push("");
      lines.push(`💡 **一句话口诀**：${drill.takeaway}`);
    }
    return lines.join("\n");
  }

  function buildCardClipMarkdown(card) {
    const lines = [
      `> **速查来源**：《蓝桥杯EDA&成图总结 V2.5》${card.pdf_ref}`,
      "",
      `**核心口诀**：${card.one_liner}`,
      "",
    ];
    if (card.table?.headers && card.table?.rows) {
      lines.push(`| ${card.table.headers.join(" | ")} |`);
      lines.push(`| ${card.table.headers.map(() => "---").join(" | ")} |`);
      card.table.rows.forEach((r) => {
        lines.push(`| ${r.map((c) => String(c).replace(/\|/g, "/")).join(" | ")} |`);
      });
    }
    if ((card.tips || []).length) {
      lines.push("");
      lines.push("**工程避坑补充：**");
      card.tips.forEach((t) => lines.push(`- ${t}`));
    }
    return lines.join("\n");
  }

  /* =========================================================================
   *  SUB-TAB 1: VISUAL AUDIT & DRILLS
   * ========================================================================= */

  function renderDrillsTab(drills, progress) {
    const active = getActiveDrill();
    if (!active) return `<div class="card empty-state">未加载到 PCB 训练题库，请刷新页面。</div>`;
    hydrateDrillFromServer(active);

    const pillsHtml = drills.map((d) => {
      const att = progress.attempts?.[d.id];
      const icon = att?.status === "mastered" ? "🟢"
        : att ? "🟡"
        : d.mode === "spot" ? "🔍"
        : d.mode === "compare" ? "⚖️" : "⚡";
      const isAct = d.id === active.id;
      return `
        <button type="button" class="fpga-task-pill ${isAct ? "active" : ""}" data-pcb-drill="${esc(d.id)}">
          <span>${icon}</span>
          <span>${esc(d.id)}</span>
          <span class="fpga-pill-sub">${esc(d.category)}</span>
        </button>
      `;
    }).join("");

    const promptBanner = pcbUI.lastPcbPrompt
      ? `
        <div class="hero-card" style="padding:14px 18px;margin-bottom:14px;">
          <div class="row-between">
            <div>
              <strong>✅ 审图心得 / 疑问已发送至本地数据桥！</strong>
              <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">复制下方口令粘贴给 Antigravity，我会结合你的 81 路功率板 / Zynq 核心板给你逐项点评。</div>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-primary btn-sm" id="pcb-copy-prompt">📋 复制点评口令</button>
              <button type="button" class="btn btn-sm btn-ghost" id="pcb-dismiss-prompt">收起</button>
            </div>
          </div>
        </div>`
      : "";

    let bodyHtml = "";
    if (active.mode === "spot") bodyHtml = renderSpotWorkspace(active);
    else if (active.mode === "compare") bodyHtml = renderCompareWorkspace(active);
    else bodyHtml = renderQuizWorkspace(active);

    // Mentor reviews for this drill
    const drillSubs = (progress.submissions || []).filter((s) => s.drill_id === active.id);
    const revMap = {};
    (progress.reviews || []).forEach((r) => { revMap[r.submission_id] = r; });
    const latestReview = drillSubs.map((s) => revMap[s.id]).filter(Boolean).pop();
    const reviewHtml = latestReview
      ? `
        <div class="card mt-16" style="border-color:rgba(16,185,129,0.45);background:var(--success-soft);">
          <div class="row-between" style="margin-bottom:6px;">
            <strong>🩺 Antigravity 导师 PCB 专项点评</strong>
            <span class="badge badge-green">${esc(latestReview.reviewed_at || "")}</span>
          </div>
          <div class="plain-md">${window.renderSimpleMarkdown ? window.renderSimpleMarkdown(latestReview.comment || latestReview.summary || "") : esc(latestReview.comment || "")}</div>
        </div>`
      : "";

    const idx = drills.findIndex((d) => d.id === active.id);
    const prevDrill = idx > 0 ? drills[idx - 1] : null;
    const nextDrill = idx < drills.length - 1 ? drills[idx + 1] : null;
    const mentorOpen = Boolean(pcbUI.mentorOpen[active.id]);
    const noteVal = pcbUI.mentorDraft[active.id] || "";

    return `
      ${promptBanner}
      <div class="fpga-task-strip">${pillsHtml}</div>

      <div class="card">
        <div class="row-between" style="margin-bottom:8px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <span class="badge badge-blue">${esc(active.id)}</span>
            <span class="badge">${esc(active.category)}</span>
            <span class="badge badge-amber">${esc(active.difficulty)}</span>
            <span class="badge" title="依据文档页码">📖 ${esc(active.pdf_ref)}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${(active.project_links || []).map((p) => `<span class="badge badge-green">🔗 ${esc(p)}</span>`).join("")}
          </div>
        </div>
        <h2 style="font-size:18px;margin:4px 0 8px;">${esc(active.title)}</h2>
        <p style="color:var(--text-muted);font-size:13.8px;margin-bottom:14px;">${esc(active.scenario)}</p>

        ${bodyHtml}

        <div class="row-between mt-16" style="padding-top:14px;border-top:1px solid var(--border);">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" id="pcb-clip-drill">📌 收藏本节规范入笔记</button>
            <button type="button" class="btn btn-sm btn-ghost" id="pcb-toggle-mentor">${mentorOpen ? "收起导师提问" : "💬 结合我的板卡问导师"}</button>
          </div>
          <div style="display:flex;gap:8px;">
            ${prevDrill ? `<button type="button" class="btn btn-sm" data-pcb-jump="${esc(prevDrill.id)}">← 上一关</button>` : ""}
            ${nextDrill ? `<button type="button" class="btn btn-sm btn-primary" data-pcb-jump="${esc(nextDrill.id)}">下一关 (${esc(nextDrill.id)}) →</button>` : ""}
          </div>
        </div>

        ${mentorOpen ? `
          <div class="pcb-mentor-box mt-12">
            <label for="pcb-mentor-note" style="font-size:13px;font-weight:700;display:block;margin-bottom:6px;">
              ✍️ 记下你在「81路功率板 / Zynq-7020核心板」里的联想或疑问，提交给 Antigravity 导师点评：
            </label>
            <textarea id="pcb-mentor-note" rows="3" placeholder="例如：我 81 路功率板上有 8 颗 Buck 电感靠得很近，禁止铺铜区应该连成一整片还是各自框起来？">${esc(noteVal)}</textarea>
            <div class="row-between mt-12">
              <span style="font-size:12px;color:var(--text-dim);">提交后会同步写入 <code>latest_for_ai.md</code> 并生成一键复制口令</span>
              <button type="button" class="btn btn-primary btn-sm" id="pcb-send-mentor">📤 提交给 Antigravity 导师</button>
            </div>
          </div>` : ""}
      </div>
      ${reviewHtml}
    `;
  }

  function renderSpotWorkspace(drill) {
    if (!pcbUI.spotFound[drill.id]) pcbUI.spotFound[drill.id] = new Set();
    const foundSet = pcbUI.spotFound[drill.id];
    const revealAll = Boolean(pcbUI.spotRevealAll[drill.id]);
    const bugs = (drill.hotspots || []).filter((h) => h.is_bug);
    const foundBugs = bugs.filter((b) => foundSet.has(b.id));
    const allDone = bugs.length > 0 && foundBugs.length === bugs.length;
    const fb = pcbUI.spotFeedback[drill.id];

    const builder = PCB_SVG_BUILDERS[drill.svg_key];
    const svgHtml = builder ? builder(drill, foundSet, revealAll) : `<div class="empty-state">未找到 PCB 视图：${esc(drill.svg_key)}</div>`;

    const fbBanner = fb
      ? `
        <div class="pcb-fb-banner ${fb.type === "bug" ? "is-bug" : "is-ok"} mt-12">
          <div style="font-weight:800;margin-bottom:4px;">${fb.type === "bug" ? "🎯 揪出违规点：" : "✅ "}${esc(fb.title)}</div>
          <div style="font-size:13.2px;line-height:1.55;"><strong>原理解析：</strong>${esc(fb.why)}</div>
          <div style="font-size:13.2px;line-height:1.55;margin-top:3px;"><strong>规范改法：</strong>${esc(fb.fix)}</div>
        </div>`
      : `<div class="pcb-fb-banner is-hint mt-12">👆 <strong>操作提示</strong>：直接点击上方 PCB 图里你怀疑画错了的器件或走线区域（图里也混入了 1~2 处画得很规范的对照区哦！）。</div>`;

    const shownBugs = revealAll ? bugs : foundBugs;
    const bugListHtml = shownBugs.length
      ? `
        <div class="pcb-bug-grid mt-12">
          ${shownBugs.map((b, i) => {
            const isSelfFound = foundSet.has(b.id);
            return `
              <div class="pcb-bug-card ${isSelfFound ? "found" : "revealed"}">
                <div class="row-between" style="margin-bottom:4px;">
                  <strong>${isSelfFound ? "✅" : "👁️"} 隐患 #${i + 1}：${esc(b.label)}</strong>
                </div>
                <div style="font-size:13px;color:var(--text-muted);margin-bottom:4px;"><strong>为什么坑：</strong>${esc(b.why)}</div>
                <div style="font-size:13px;"><strong>规范改法：</strong>${esc(b.fix)}</div>
              </div>
            `;
          }).join("")}
        </div>`
      : "";

    const takeawayHtml = (allDone || revealAll) && drill.takeaway
      ? `<div class="pcb-takeaway mt-12">💡 <strong>本图核心口诀：</strong>${esc(drill.takeaway)}</div>`
      : "";

    return `
      <div class="row-between" style="margin-bottom:10px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="badge ${allDone ? "badge-green" : "badge-blue"}" style="font-size:13px;padding:4px 10px;">
            ${allDone ? `🎉 全部揪出 (${foundBugs.length}/${bugs.length})` : `🔍 已揪出 ${foundBugs.length} / ${bugs.length} 处违规`}
          </span>
          <span style="font-size:12.5px;color:var(--text-dim);">点图审板 · 找全自动通关</span>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-sm" id="pcb-spot-reveal">${revealAll ? "🙈 隐藏未找解析" : "👁️ 显示全部解析"}</button>
          <button type="button" class="btn btn-sm btn-ghost" id="pcb-spot-reset">🔄 重新审图</button>
        </div>
      </div>

      <div class="pcb-svg-wrap">${svgHtml}</div>
      ${fbBanner}
      ${bugListHtml}
      ${takeawayHtml}
    `;
  }

  function renderCompareWorkspace(drill) {
    const choice = pcbUI.cmpChoice[drill.id] || "";
    if (!pcbUI.cmpReasons[drill.id]) pcbUI.cmpReasons[drill.id] = new Set();
    const reasonSet = pcbUI.cmpReasons[drill.id];
    const result = pcbUI.cmpSubmitted[drill.id] || null;
    const builder = PCB_SVG_BUILDERS[drill.svg_key];
    const svgHtml = builder ? builder(drill) : "";

    const reasonsHtml = (drill.reasons || []).map((r) => {
      const checked = reasonSet.has(r.id);
      let cls = "pcb-reason-opt";
      let mark = "";
      if (result) {
        if (r.correct && checked) { cls += " is-right"; mark = "✅ 选对"; }
        else if (r.correct && !checked) { cls += " is-missed"; mark = "⚠️ 漏选"; }
        else if (!r.correct && checked) { cls += " is-wrong"; mark = "❌ 误选"; }
      }
      return `
        <label class="${cls}">
          <input type="checkbox" data-cmp-reason="${esc(r.id)}" ${checked ? "checked" : ""} />
          <span style="flex:1;">${esc(r.text)}</span>
          ${mark ? `<span style="font-size:12px;font-weight:700;flex-shrink:0;">${mark}</span>` : ""}
        </label>
      `;
    }).join("");

    const resultBanner = result
      ? `
        <div class="fpga-grade-banner ${result.score >= 80 ? "pass" : "warn"} mt-12">
          <div>
            <strong>${result.score >= 80 ? "🎉 审图判断精准通关！" : "💡 还有几处依据没抓全"}</strong>
            · 得分 <strong>${result.score} / 100</strong>（方案选择：${result.choiceOk ? "✅ 正确" : `❌ 应选方案 ${drill.correct_choice}`}；依据命中 ${result.correctChecked}/${result.totalTrue}）
          </div>
          <div style="margin-top:8px;color:var(--text);line-height:1.6;"><strong>🛠️ 工程详析：</strong>${esc(drill.explanation)}</div>
        </div>`
      : "";

    return `
      <div class="pcb-svg-wrap">${svgHtml}</div>

      <div class="mt-16">
        <div style="font-weight:700;font-size:14px;margin-bottom:8px;">① 哪一个方案符合大厂与竞赛工程规范？</div>
        <div class="pcb-cmp-choices">
          <button type="button" class="pcb-choice-card ${choice === "A" ? "selected" : ""}" data-cmp-choice="A">
            <div class="pcb-choice-tag">方案 A</div>
            <div style="font-size:13.2px;line-height:1.5;">${esc(drill.option_a_label)}</div>
          </button>
          <button type="button" class="pcb-choice-card ${choice === "B" ? "selected" : ""}" data-cmp-choice="B">
            <div class="pcb-choice-tag">方案 B</div>
            <div style="font-size:13.2px;line-height:1.5;">${esc(drill.option_b_label)}</div>
          </button>
        </div>
      </div>

      <div class="mt-16">
        <div style="font-weight:700;font-size:14px;margin-bottom:8px;">② 勾选支持你判断的正确工程依据（多选，剔除干扰项）：</div>
        <div class="pcb-reason-list">${reasonsHtml}</div>
      </div>

      <div class="row-between mt-16">
        <button type="button" class="btn btn-sm btn-ghost" id="pcb-cmp-reset">🔄 清空重选</button>
        <button type="button" class="btn btn-primary" id="pcb-cmp-submit">✅ 提交核对</button>
      </div>

      ${resultBanner}
    `;
  }

  function renderQuizWorkspace(drill) {
    if (!pcbUI.quizAns[drill.id]) pcbUI.quizAns[drill.id] = {};
    const ansMap = pcbUI.quizAns[drill.id];
    const result = pcbUI.quizSubmitted[drill.id] || null;
    const qs = drill.questions || [];

    const qCards = qs.map((q, qi) => {
      const picked = ansMap[q.id];
      const optsHtml = (q.options || []).map((opt, oi) => {
        const isSel = Number(picked) === oi;
        let cls = "pcb-quiz-opt";
        if (isSel) cls += " selected";
        if (result) {
          if (oi === q.answer) cls += " is-right";
          else if (isSel && oi !== q.answer) cls += " is-wrong";
        }
        const letter = String.fromCharCode(65 + oi);
        return `
          <button type="button" class="${cls}" data-quiz-q="${esc(q.id)}" data-quiz-opt="${oi}">
            <span class="pcb-opt-letter">${letter}</span>
            <span style="flex:1;text-align:left;">${esc(opt)}</span>
          </button>
        `;
      }).join("");

      const expHtml = result
        ? `<div class="pcb-quiz-exp"><strong>${Number(picked) === q.answer ? "✅ 回答正确！" : `💡 正确答案是 ${String.fromCharCode(65 + q.answer)}：`}</strong>${esc(q.explain)}</div>`
        : "";

      return `
        <div class="pcb-quiz-card">
          <div style="font-weight:700;font-size:14px;margin-bottom:10px;line-height:1.55;">
            <span class="badge badge-blue" style="margin-right:6px;">Q${qi + 1}</span>
            ${esc(q.prompt)}
          </div>
          <div class="pcb-quiz-opts">${optsHtml}</div>
          ${expHtml}
        </div>
      `;
    }).join("");

    const resBanner = result
      ? `
        <div class="fpga-grade-banner ${result.score >= 75 ? "pass" : "warn"} mt-12">
          <strong>${result.score >= 75 ? "🎉 本关硬技能通关！" : "💪 再巩固一下错题解析"}</strong>
          · 答对 <strong>${result.correctCount} / ${result.total}</strong> 题（${result.score} 分）
        </div>
        ${drill.takeaway ? `<div class="pcb-takeaway mt-12">💡 <strong>本关口诀：</strong>${esc(drill.takeaway)}</div>` : ""}`
      : "";

    return `
      <div class="pcb-quiz-list">${qCards}</div>
      <div class="row-between mt-16">
        <button type="button" class="btn btn-sm btn-ghost" id="pcb-quiz-reset">🔄 清空重做</button>
        <button type="button" class="btn btn-primary" id="pcb-quiz-submit">✅ 提交核对 (${Object.keys(ansMap).length}/${qs.length})</button>
      </div>
      ${resBanner}
    `;
  }

  /* =========================================================================
   *  SUB-TAB 2: SEARCHABLE REFERENCE CARDS (6 PLAIN-LANGUAGE HANDBOOK CARDS)
   * ========================================================================= */

  function renderCardsTab(cards) {
    const q = (pcbUI.cardSearch || "").trim().toLowerCase();
    const filtered = !q
      ? cards
      : cards.filter((c) => {
          const hay = [
            c.title, c.tag, c.pdf_ref, c.one_liner,
            ...(c.tips || []),
            ...((c.table?.headers) || []),
            ...((c.table?.rows || []).flat()),
          ].join(" ").toLowerCase();
          return hay.includes(q);
        });

    const cardsHtml = filtered.length
      ? filtered.map((c) => {
          const tblHtml = c.table?.headers && c.table?.rows
            ? `
              <div class="plain-table-wrap mt-12">
                <table class="plain-table">
                  <thead><tr>${c.table.headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
                  <tbody>
                    ${c.table.rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`).join("")}
                  </tbody>
                </table>
              </div>`
            : "";
          const tipsHtml = (c.tips || []).length
            ? `
              <div class="pcb-card-tips mt-12">
                ${c.tips.map((t) => `<div>💡 ${esc(t)}</div>`).join("")}
              </div>`
            : "";
          return `
            <div class="card pcb-ref-card">
              <div class="row-between" style="margin-bottom:8px;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="badge badge-blue">${esc(c.tag)}</span>
                  <span class="badge">📖 ${esc(c.pdf_ref)}</span>
                </div>
                <button type="button" class="btn btn-sm" data-clip-card="${esc(c.id)}">📌 存入我的笔记</button>
              </div>
              <h3 style="font-size:16px;margin:0 0 8px;">${esc(c.title)}</h3>
              <div class="pcb-takeaway" style="margin-top:0;">${esc(c.one_liner)}</div>
              ${tblHtml}
              ${tipsHtml}
            </div>
          `;
        }).join("")
      : `<div class="card empty-state">没有找到包含「${esc(pcbUI.cardSearch)}」的规范词条，试试搜：<code>铺铜</code> / <code>Mark</code> / <code>3W</code> / <code>爬电</code> / <code>CPL</code> / <code>快捷键</code></div>`;

    return `
      <div class="card" style="padding:14px 18px;margin-bottom:14px;">
        <div class="pcb-search-row">
          <input type="text" id="pcb-card-search" value="${esc(pcbUI.cardSearch)}" placeholder="🔎 秒查 103 页 PDF 精华（试试输入：电感 / 3W / Mark / 爬电 / CPL / Shift+S / 封装）..." />
          ${pcbUI.cardSearch ? `<button type="button" class="btn btn-sm btn-ghost" id="pcb-card-search-clear">清空</button>` : ""}
          <span style="font-size:12.5px;color:var(--text-dim);white-space:nowrap;">命中 ${filtered.length} / ${cards.length} 张卡</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
          ${["铺铜", "3W", "DC-DC", "Mark", "CPL", "快捷键", "BGA", "四层板"].map((kw) => `
            <button type="button" class="qa-chip" data-pcb-kw="${esc(kw)}">${esc(kw)}</button>
          `).join("")}
        </div>
      </div>
      <div class="pcb-cards-stack">${cardsHtml}</div>
    `;
  }

  /* =========================================================================
   *  SUB-TAB 3: 20-ITEM PRE-FAB CHECKLIST
   * ========================================================================= */

  function renderChecklistTab(items, progress) {
    const doneMap = progress.checklist_done || {};
    const doneCount = items.filter((it) => Boolean(doneMap[it.id])).length;
    const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;

    // Group items preserving order
    const groups = [];
    const groupMap = {};
    items.forEach((it) => {
      if (!groupMap[it.group]) {
        groupMap[it.group] = [];
        groups.push({ name: it.group, items: groupMap[it.group] });
      }
      groupMap[it.group].push(it);
    });

    const groupsHtml = groups.map((g) => {
      const gDone = g.items.filter((x) => Boolean(doneMap[x.id])).length;
      return `
        <div class="card pcb-chk-group">
          <div class="row-between" style="margin-bottom:10px;">
            <strong style="font-size:14.8px;">${esc(g.name)}</strong>
            <span class="badge ${gDone === g.items.length ? "badge-green" : ""}">${gDone}/${g.items.length}</span>
          </div>
          <div class="pcb-chk-items">
            ${g.items.map((it) => {
              const checked = Boolean(doneMap[it.id]);
              return `
                <label class="pcb-chk-row ${checked ? "done" : ""}">
                  <input type="checkbox" data-pcb-chk="${esc(it.id)}" ${checked ? "checked" : ""} />
                  <span style="flex:1;line-height:1.5;">${esc(it.title)}</span>
                  <span class="badge" style="flex-shrink:0;">${esc(it.pdf_ref)}</span>
                </label>
              `;
            }).join("")}
          </div>
        </div>
      `;
    }).join("");

    return `
      <div class="card" style="margin-bottom:14px;">
        <div class="row-between">
          <div>
            <strong style="font-size:16px;">✅ 投板打样 / 交卷前 20 项防翻车自检清单</strong>
            <div style="font-size:12.8px;color:var(--text-muted);margin-top:3px;">
              每画完一块板（如 81 路功率板、Zynq 核心板或蓝桥杯赛题），导出 Gerber 前逐条打勾核对，勾选状态自动存盘！
            </div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <span class="badge ${doneCount === items.length ? "badge-green" : "badge-blue"}" style="font-size:13px;padding:4px 10px;">
              已核对 ${doneCount} / ${items.length} 项 (${pct}%)
            </span>
            <button type="button" class="btn btn-sm" id="pcb-chk-clip">📌 清单存入笔记</button>
            <button type="button" class="btn btn-sm btn-ghost" id="pcb-chk-reset">🔄 重置全部（开新板）</button>
          </div>
        </div>
        <div class="progress-track mt-12" style="height:8px;">
          <div class="progress-fill" style="width:${pct}%;"></div>
        </div>
      </div>
      <div class="pcb-chk-stack">${groupsHtml}</div>
    `;
  }

  /* =========================================================================
   *  MAIN RENDER ENTRYPOINT & EVENT BINDING
   * ========================================================================= */

  window.renderPcbDesignView = function (main) {
    const drills = getDrills();
    const cards = getCards();
    const checklist = getChecklist();
    const progress = getProgress();
    const sourceDoc = window.app?.state?.pcb_source_doc || "蓝桥杯EDA&成图各类问题总结V2.5.pdf";

    if (drills.length && !drills.some((d) => d.id === pcbUI.selectedDrillId)) {
      pcbUI.selectedDrillId = drills[0].id;
    }

    const masteredCount = drills.filter((d) => progress.attempts?.[d.id]?.status === "mastered").length;
    const chkDoneCount = checklist.filter((c) => Boolean(progress.checklist_done?.[c.id])).length;

    let tabBody = "";
    if (pcbUI.subTab === "drills") tabBody = renderDrillsTab(drills, progress);
    else if (pcbUI.subTab === "cards") tabBody = renderCardsTab(cards);
    else tabBody = renderChecklistTab(checklist, progress);

    main.innerHTML = `
      <div class="arena-toolbar" style="margin-bottom:12px;">
        <div>
          <div style="font-weight:800;font-size:18px;">📐 PCB 绘图规范与审图找茬训练台</div>
          <div style="font-size:12.5px;color:var(--text-dim);margin-top:2px;">知识依据：${esc(sourceDoc)}</div>
        </div>
        <div class="pcb-subtabs">
          <button type="button" class="btn btn-sm ${pcbUI.subTab === "drills" ? "btn-primary" : ""}" data-pcb-tab="drills">
            🔍 审图与实战 (${masteredCount}/${drills.length})
          </button>
          <button type="button" class="btn btn-sm ${pcbUI.subTab === "cards" ? "btn-primary" : ""}" data-pcb-tab="cards">
            📚 规范速查手册 (${cards.length}卡)
          </button>
          <button type="button" class="btn btn-sm ${pcbUI.subTab === "checklist" ? "btn-primary" : ""}" data-pcb-tab="checklist">
            ✅ 出图 20 项自检 (${chkDoneCount}/${checklist.length})
          </button>
        </div>
      </div>
      ${tabBody}
    `;

    // Bind top sub-tabs
    main.querySelectorAll("[data-pcb-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        pcbUI.subTab = btn.dataset.pcbTab;
        window.renderPcbDesignView(main);
        window.updateQaContextUI?.();
      });
    });

    if (pcbUI.subTab === "drills") bindDrillsEvents(main, drills);
    else if (pcbUI.subTab === "cards") bindCardsEvents(main, cards);
    else bindChecklistEvents(main, checklist);

    window.updateQaContextUI?.();
  };

  function bindDrillsEvents(main, drills) {
    const active = getActiveDrill();
    if (!active) return;

    // Pill selection & Prev/Next jumps
    main.querySelectorAll("[data-pcb-drill], [data-pcb-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        pcbUI.selectedDrillId = btn.dataset.pcbDrill || btn.dataset.pcbJump;
        window.renderPcbDesignView(main);
      });
    });

    main.querySelector("#pcb-copy-prompt")?.addEventListener("click", () => {
      window.copyText?.(pcbUI.lastPcbPrompt);
    });
    main.querySelector("#pcb-dismiss-prompt")?.addEventListener("click", () => {
      pcbUI.lastPcbPrompt = "";
      window.renderPcbDesignView(main);
    });

    // Clip drill summary to notes
    main.querySelector("#pcb-clip-drill")?.addEventListener("click", async () => {
      await clipPcbToNotes(active.id, active.title.slice(0, 32), buildDrillClipMarkdown(active));
    });

    // Mentor note toggle & submit
    main.querySelector("#pcb-toggle-mentor")?.addEventListener("click", () => {
      pcbUI.mentorOpen[active.id] = !pcbUI.mentorOpen[active.id];
      window.renderPcbDesignView(main);
      if (pcbUI.mentorOpen[active.id]) document.getElementById("pcb-mentor-note")?.focus();
    });
    const mentorTa = main.querySelector("#pcb-mentor-note");
    mentorTa?.addEventListener("input", () => {
      pcbUI.mentorDraft[active.id] = mentorTa.value;
    });
    main.querySelector("#pcb-send-mentor")?.addEventListener("click", async () => {
      const noteText = (pcbUI.mentorDraft[active.id] || "").trim();
      if (!noteText) return window.toast?.("先写下你的板卡联想或疑问再提交哦！", "warn");
      const att = getProgress().attempts?.[active.id] || {};
      const res = await persistPcbAttempt({
        drill_id: active.id,
        status: att.status || "in_progress",
        score: att.score || 0,
        found_bugs: att.found_bugs || Array.from(pcbUI.spotFound[active.id] || []),
        answers: att.answers || {},
        note: noteText,
        send_to_mentor: true,
      });
      if (res?.ai_prompt) {
        pcbUI.lastPcbPrompt = res.ai_prompt;
        window.toast?.("📤 已提交给 Antigravity 导师！点击上方按钮复制口令即可。", "success");
        await window.fetchState?.(true);
      }
    });

    // Mode-specific event handlers
    if (active.mode === "spot") {
      const bugs = (active.hotspots || []).filter((h) => h.is_bug);
      main.querySelectorAll(".pcb-hotspot").forEach((el) => {
        const handleClick = async () => {
          const hsId = el.dataset.hsId;
          const hs = (active.hotspots || []).find((x) => x.id === hsId);
          if (!hs) return;
          if (!pcbUI.spotFound[active.id]) pcbUI.spotFound[active.id] = new Set();
          const set = pcbUI.spotFound[active.id];

          if (hs.is_bug) {
            const wasNew = !set.has(hs.id);
            set.add(hs.id);
            pcbUI.spotFeedback[active.id] = { type: "bug", title: hs.label, why: hs.why, fix: hs.fix };
            const foundCount = bugs.filter((b) => set.has(b.id)).length;
            const score = bugs.length ? Math.round((foundCount / bugs.length) * 100) : 100;
            const status = foundCount === bugs.length ? "mastered" : "in_progress";
            if (wasNew) {
              if (status === "mastered") {
                window.toast?.(`🎉 太棒了！${active.id} 全部 ${bugs.length} 处隐患已揪出通关！`, "success");
              } else {
                window.toast?.(`🎯 揪出第 ${foundCount}/${bugs.length} 处隐患！`, "info");
              }
              await persistPcbAttempt({
                drill_id: active.id,
                status,
                score,
                found_bugs: Array.from(set),
                note: pcbUI.mentorDraft[active.id] || "",
              });
            }
          } else {
            pcbUI.spotFeedback[active.id] = { type: "ok", title: hs.label, why: hs.why, fix: hs.fix };
            window.toast?.("✅ 这处画得很规范，继续找别的违规区！", "info");
          }
          window.renderPcbDesignView(main);
        };
        el.addEventListener("click", handleClick);
        el.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleClick();
          }
        });
      });

      main.querySelector("#pcb-spot-reveal")?.addEventListener("click", () => {
        pcbUI.spotRevealAll[active.id] = !pcbUI.spotRevealAll[active.id];
        window.renderPcbDesignView(main);
      });
      main.querySelector("#pcb-spot-reset")?.addEventListener("click", () => {
        pcbUI.spotFound[active.id] = new Set();
        pcbUI.spotRevealAll[active.id] = false;
        pcbUI.spotFeedback[active.id] = null;
        window.renderPcbDesignView(main);
      });
    } else if (active.mode === "compare") {
      main.querySelectorAll("[data-cmp-choice]").forEach((btn) => {
        btn.addEventListener("click", () => {
          pcbUI.cmpChoice[active.id] = btn.dataset.cmpChoice;
          window.renderPcbDesignView(main);
        });
      });
      main.querySelectorAll("[data-cmp-reason]").forEach((chk) => {
        chk.addEventListener("change", () => {
          if (!pcbUI.cmpReasons[active.id]) pcbUI.cmpReasons[active.id] = new Set();
          if (chk.checked) pcbUI.cmpReasons[active.id].add(chk.dataset.cmpReason);
          else pcbUI.cmpReasons[active.id].delete(chk.dataset.cmpReason);
        });
      });
      main.querySelector("#pcb-cmp-reset")?.addEventListener("click", () => {
        pcbUI.cmpChoice[active.id] = "";
        pcbUI.cmpReasons[active.id] = new Set();
        pcbUI.cmpSubmitted[active.id] = null;
        window.renderPcbDesignView(main);
      });
      main.querySelector("#pcb-cmp-submit")?.addEventListener("click", async () => {
        const ch = pcbUI.cmpChoice[active.id] || "";
        if (!ch) return window.toast?.("请先点击选择「方案 A」或「方案 B」！", "warn");
        const rSet = pcbUI.cmpReasons[active.id] || new Set();
        const res = gradeCompare(active, ch, rSet);
        pcbUI.cmpSubmitted[active.id] = res;
        const status = res.score >= 80 ? "mastered" : "in_progress";
        await persistPcbAttempt({
          drill_id: active.id,
          status,
          score: res.score,
          answers: { choice: ch, reasons: Array.from(rSet) },
          note: pcbUI.mentorDraft[active.id] || "",
        });
        window.toast?.(status === "mastered" ? `🎉 审图通关！得分 ${res.score}` : `得分 ${res.score}，对照下方工程解析复盘一下！`, status === "mastered" ? "success" : "info");
        window.renderPcbDesignView(main);
      });
    } else if (active.mode === "quiz") {
      main.querySelectorAll("[data-quiz-q]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!pcbUI.quizAns[active.id]) pcbUI.quizAns[active.id] = {};
          pcbUI.quizAns[active.id][btn.dataset.quizQ] = Number(btn.dataset.quizOpt);
          window.renderPcbDesignView(main);
        });
      });
      main.querySelector("#pcb-quiz-reset")?.addEventListener("click", () => {
        pcbUI.quizAns[active.id] = {};
        pcbUI.quizSubmitted[active.id] = null;
        window.renderPcbDesignView(main);
      });
      main.querySelector("#pcb-quiz-submit")?.addEventListener("click", async () => {
        const ansMap = pcbUI.quizAns[active.id] || {};
        const qs = active.questions || [];
        if (Object.keys(ansMap).length < qs.length) {
          return window.toast?.(`还有 ${qs.length - Object.keys(ansMap).length} 道小题没选完，选完一起核对吧！`, "warn");
        }
        const res = gradeQuiz(active, ansMap);
        pcbUI.quizSubmitted[active.id] = res;
        const status = res.score >= 75 ? "mastered" : "in_progress";
        await persistPcbAttempt({
          drill_id: active.id,
          status,
          score: res.score,
          answers: ansMap,
          note: pcbUI.mentorDraft[active.id] || "",
        });
        window.toast?.(status === "mastered" ? `🎉 通关！答对 ${res.correctCount}/${res.total} 题` : `答对 ${res.correctCount}/${res.total} 题，看看解析！`, status === "mastered" ? "success" : "info");
        window.renderPcbDesignView(main);
      });
    }
  }

  function bindCardsEvents(main, cards) {
    const inp = main.querySelector("#pcb-card-search");
    if (inp) {
      inp.addEventListener("input", () => {
        const pos = inp.selectionStart;
        pcbUI.cardSearch = inp.value;
        window.renderPcbDesignView(main);
        const nextInp = document.getElementById("pcb-card-search");
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(pos, pos); } catch { /* ignore */ }
        }
      });
    }
    main.querySelector("#pcb-card-search-clear")?.addEventListener("click", () => {
      pcbUI.cardSearch = "";
      window.renderPcbDesignView(main);
    });
    main.querySelectorAll("[data-pcb-kw]").forEach((btn) => {
      btn.addEventListener("click", () => {
        pcbUI.cardSearch = btn.dataset.pcbKw;
        window.renderPcbDesignView(main);
      });
    });
    main.querySelectorAll("[data-clip-card]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const c = cards.find((x) => x.id === btn.dataset.clipCard);
        if (!c) return;
        await clipPcbToNotes(c.id, c.title.slice(0, 32), buildCardClipMarkdown(c));
      });
    });
  }

  function bindChecklistEvents(main, checklist) {
    main.querySelectorAll("[data-pcb-chk]").forEach((chk) => {
      chk.addEventListener("change", async () => {
        const itemId = chk.dataset.pcbChk;
        const done = chk.checked;
        try {
          const res = await window.apiPost("/api/pcb/checklist", { item_id: itemId, done });
          if (window.app?.state) {
            window.app.state.version = res.version;
            const pp = window.app.state.pcb_progress || (window.app.state.pcb_progress = { attempts: {}, checklist_done: {}, submissions: [], reviews: [] });
            pp.checklist_done = pp.checklist_done || {};
            pp.checklist_done[itemId] = done;
          }
          window.renderPcbDesignView(main);
        } catch (err) {
          window.toast?.(`保存自检状态失败：${err.message}`, "warn");
        }
      });
    });

    main.querySelector("#pcb-chk-reset")?.addEventListener("click", async () => {
      try {
        const res = await window.apiPost("/api/pcb/checklist", { reset_all: true });
        if (window.app?.state) {
          window.app.state.version = res.version;
          if (window.app.state.pcb_progress) window.app.state.pcb_progress.checklist_done = {};
        }
        window.toast?.("🔄 已清空全部 20 项自检，可以开始下一块板核对了！", "info");
        window.renderPcbDesignView(main);
      } catch (err) {
        window.toast?.(`重置失败：${err.message}`, "warn");
      }
    });

    main.querySelector("#pcb-chk-clip")?.addEventListener("click", async () => {
      const doneMap = getProgress().checklist_done || {};
      const lines = [
        "> 来源：《蓝桥杯EDA&成图各类问题总结V2.5》全流程出图核对清单",
        "",
      ];
      let lastG = "";
      checklist.forEach((it) => {
        if (it.group !== lastG) {
          lines.push(`#### ${it.group}`);
          lastG = it.group;
        }
        lines.push(`- [${doneMap[it.id] ? "x" : " "}] ${it.title}（${it.pdf_ref}）`);
      });
      await clipPcbToNotes("PCB自检清单", "PCB 出图前 20 项防翻车清单", lines.join("\n"));
    });
  }
})();
