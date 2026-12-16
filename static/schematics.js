/**
 * HW-LAB Publication-Grade EDA Schematic & Datasheet Curve Library (29 Drawings)
 * Realistic Altium/KiCad-style complete peripheral circuits, real part numbers,
 * standard IEEE/IEC symbols, title blocks, and vendor-aligned characteristic curves.
 */

(function () {
  // ---------- Sheet Frame + Title Block ----------
  const sheet = (w, h, refDoc, sheetCode, body) => `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <defs>
        <pattern id="eda-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="var(--sch-grid)" stroke-width="0.7"/>
        </pattern>
        <marker id="arr-sig" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--sch-accent)"/>
        </marker>
        <marker id="arr-warn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--sch-danger)"/>
        </marker>
        <marker id="arr-ok" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--sch-ok)"/>
        </marker>
      </defs>
      <rect width="${w}" height="${h}" fill="url(#eda-grid)"/>
      <rect x="4" y="4" width="${w - 8}" height="${h - 8}" rx="4" fill="none" stroke="var(--sch-border)" stroke-width="1.2"/>
      ${body}
      <!-- Miniature EDA Title Block -->
      <g>
        <rect x="${w - 224}" y="${h - 24}" width="218" height="18" fill="var(--sch-box-bg)" stroke="var(--sch-border)" stroke-width="1"/>
        <line x1="${w - 156}" y1="${h - 24}" x2="${w - 156}" y2="${h - 6}" stroke="var(--sch-border)" stroke-width="1"/>
        <text x="${w - 190}" y="${h - 11.5}" text-anchor="middle" class="sch-pin">${sheetCode}</text>
        <text x="${w - 82}" y="${h - 11.5}" text-anchor="middle" class="sch-pin">REF: ${refDoc}</text>
      </g>
    </svg>`;

  // ---------- Standard IEEE/IEC Primitives ----------
  const wire = (pts, cls = "sch-w", extra = "") =>
    `<polyline points="${pts.map((p) => p.join(",")).join(" ")}" class="${cls}" ${extra}/>`;

  const dot = (x, y, cls = "sch-dot") => `<circle cx="${x}" cy="${y}" r="3" class="${cls}"/>`;
  const txt = (x, y, str, cls = "sch-t", anchor = "start") =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}">${str}</text>`;

  const gnd = (x, y, label = "") => `
    <g class="sch-gnd">
      <line x1="${x}" y1="${y}" x2="${x}" y2="${y + 8}"/>
      <line x1="${x - 10}" y1="${y + 8}" x2="${x + 10}" y2="${y + 8}"/>
      <line x1="${x - 6.5}" y1="${y + 12.5}" x2="${x + 6.5}" y2="${y + 12.5}"/>
      <line x1="${x - 3}" y1="${y + 17}" x2="${x + 3}" y2="${y + 17}"/>
    </g>
    ${label ? txt(x, y + 28, label, "sch-pin", "middle") : ""}`;

  const vcc = (x, y, label) => `
    <g class="sch-pwr">
      <line x1="${x}" y1="${y}" x2="${x}" y2="${y - 9}"/>
      <line x1="${x - 10}" y1="${y - 9}" x2="${x + 10}" y2="${y - 9}" stroke-width="2.4"/>
    </g>
    ${txt(x, y - 14, label, "sch-hi", "middle")}`;

  const netFlag = (x, y, label, dir = "right", cls = "sch-hi") => {
    const dx = dir === "right" ? 1 : -1;
    return `
      <polygon points="${x},${y} ${x + dx * 8},${y - 6} ${x + dx * 8},${y + 6}" fill="var(--sch-box-bg)" stroke="var(--sch-accent)" stroke-width="1.3"/>
      ${txt(x + dx * 12, y + 4, label, cls, dir === "right" ? "start" : "end")}`;
  };

  // Horizontal Zigzag Resistor: leads (cx-22, cy) to (cx+22, cy)
  const resH = (cx, cy, label = "", sub = "", dy = -11) => `
    <path d="M${cx - 22},${cy} l3,0 l3.5,-6 l6,12 l6,-12 l6,12 l6,-12 l3.5,6 l4,0" class="sch-comp"/>
    ${label ? txt(cx, cy + dy, label, "sch-t", "middle") : ""}
    ${sub ? txt(cx, cy + (dy < 0 ? 16 : -10), sub, "sch-tm", "middle") : ""}`;

  // Vertical Zigzag Resistor: leads (cx, cy-22) to (cx, cy+22)
  const resV = (cx, cy, label = "", side = "right", sub = "") => {
    const lx = side === "right" ? cx + 12 : cx - 12;
    const anc = side === "right" ? "start" : "end";
    return `
      <path d="M${cx},${cy - 22} l0,3 l6,3.5 l-12,6 l12,6 l-12,6 l12,6 l-6,3.5 l0,4" class="sch-comp"/>
      ${label ? txt(lx, cy + (sub ? -2 : 4), label, "sch-t", anc) : ""}
      ${sub ? txt(lx, cy + 12, sub, "sch-tm", anc) : ""}`;
  };

  // Vertical Capacitor: leads cy-15 to cy+15
  const capV = (cx, cy, label = "", side = "right", sub = "") => {
    const lx = side === "right" ? cx + 14 : cx - 14;
    const anc = side === "right" ? "start" : "end";
    return `
      <g class="sch-cap">
        <line x1="${cx}" y1="${cy - 15}" x2="${cx}" y2="${cy - 3.5}"/>
        <line x1="${cx - 11}" y1="${cy - 3.5}" x2="${cx + 11}" y2="${cy - 3.5}" stroke-width="2.2"/>
        <line x1="${cx - 11}" y1="${cy + 3.5}" x2="${cx + 11}" y2="${cy + 3.5}" stroke-width="2.2"/>
        <line x1="${cx}" y1="${cy + 3.5}" x2="${cx}" y2="${cy + 15}"/>
      </g>
      ${label ? txt(lx, cy + (sub ? -2 : 4), label, "sch-t", anc) : ""}
      ${sub ? txt(lx, cy + 12, sub, "sch-tm", anc) : ""}`;
  };

  // Polarized Cap (Electrolytic/Tantalum) vertical
  const polCapV = (cx, cy, label = "", side = "right", sub = "") => {
    const lx = side === "right" ? cx + 14 : cx - 14;
    const anc = side === "right" ? "start" : "end";
    return `
      <g class="sch-cap">
        <line x1="${cx}" y1="${cy - 15}" x2="${cx}" y2="${cy - 3.5}"/>
        <line x1="${cx - 11}" y1="${cy - 3.5}" x2="${cx + 11}" y2="${cy - 3.5}" stroke-width="2.4"/>
        <path d="M${cx - 11},${cy + 6} Q${cx},${cy + 1} ${cx + 11},${cy + 6}" fill="none" stroke-width="2.2"/>
        <line x1="${cx}" y1="${cy + 3.5}" x2="${cx}" y2="${cy + 15}"/>
      </g>
      <text x="${cx - 13}" y="${cy - 6}" class="sch-pin">+</text>
      ${label ? txt(lx, cy + (sub ? -2 : 4), label, "sch-t", anc) : ""}
      ${sub ? txt(lx, cy + 12, sub, "sch-tm", anc) : ""}`;
  };

  const capH = (cx, cy, label = "", dy = -14) => `
    <g class="sch-cap">
      <line x1="${cx - 14}" y1="${cy}" x2="${cx - 3.5}" y2="${cy}"/>
      <line x1="${cx - 3.5}" y1="${cy - 10}" x2="${cx - 3.5}" y2="${cy + 10}" stroke-width="2.2"/>
      <line x1="${cx + 3.5}" y1="${cy - 10}" x2="${cx + 3.5}" y2="${cy + 10}" stroke-width="2.2"/>
      <line x1="${cx + 3.5}" y1="${cy}" x2="${cx + 14}" y2="${cy}"/>
    </g>
    ${label ? txt(cx, cy + dy, label, "sch-t", "middle") : ""}`;

  // Horizontal Inductor: cx-24 to cx+24
  const indH = (cx, cy, label = "", sub = "") => `
    <path d="M${cx - 24},${cy} l2,0 a5.5,6.5 0 0,1 11,0 a5.5,6.5 0 0,1 11,0 a5.5,6.5 0 0,1 11,0 a5.5,6.5 0 0,1 11,0 l2,0" class="sch-ind"/>
    <line x1="${cx - 21}" y1="${cy - 9}" x2="${cx + 21}" y2="${cy - 9}" stroke="var(--sch-accent2)" stroke-width="1.3"/>
    ${label ? txt(cx, cy - 14, label, "sch-t", "middle") : ""}
    ${sub ? txt(cx, cy + 16, sub, "sch-tm", "middle") : ""}`;

  // Vertical Inductor: cy-18 to cy+18
  const indV = (cx, cy, label = "", side = "right") => `
    <path d="M${cx},${cy - 18} l0,2 a5,5.5 0 0,1 0,11 a5,5.5 0 0,1 0,11 a5,5.5 0 0,1 0,11 l0,2" class="sch-ind"/>
    ${label ? txt(side === "right" ? cx + 11 : cx - 11, cy + 4, label, "sch-tm", side === "right" ? "start" : "end") : ""}`;

  // Standard Ferrite Bead symbol horizontal: cx-22 to cx+22
  const fbH = (cx, cy, label = "", sub = "") => `
    <line x1="${cx - 22}" y1="${cy}" x2="${cx - 14}" y2="${cy}" class="sch-w"/>
    <line x1="${cx + 14}" y1="${cy}" x2="${cx + 22}" y2="${cy}" class="sch-w"/>
    <rect x="${cx - 14}" y="${cy - 7}" width="28" height="14" rx="2" fill="var(--sch-box-bg)" stroke="var(--sch-accent2)" stroke-width="2"/>
    <line x1="${cx - 9}" y1="${cy + 7}" x2="${cx + 9}" y2="${cy - 7}" stroke="var(--sch-accent2)" stroke-width="2"/>
    ${label ? txt(cx, cy - 12, label, "sch-t", "middle") : ""}
    ${sub ? txt(cx, cy + 19, sub, "sch-tm", "middle") : ""}`;

  // IEEE N-Channel Enhancement MOSFET (Vertical): G(x-22, y), D(x+11, y-22), S(x+11, y+22)
  const nmos = (x, y, label = "", showDiode = true) => `
    <g class="sch-semi">
      <line x1="${x - 22}" y1="${y}" x2="${x - 7}" y2="${y}"/>
      <line x1="${x - 7}" y1="${y - 14}" x2="${x - 7}" y2="${y + 14}" stroke-width="2.2"/>
      <line x1="${x - 2}" y1="${y - 15}" x2="${x - 2}" y2="${y - 7}" stroke-width="2.2"/>
      <line x1="${x - 2}" y1="${y - 3.5}" x2="${x - 2}" y2="${y + 3.5}" stroke-width="2.2"/>
      <line x1="${x - 2}" y1="${y + 7}" x2="${x - 2}" y2="${y + 15}" stroke-width="2.2"/>
      <polyline points="${x - 2},${y - 11} ${x + 11},${y - 11} ${x + 11},${y - 22}"/>
      <polyline points="${x - 2},${y} ${x + 11},${y} ${x + 11},${y + 22}"/>
      <line x1="${x - 2}" y1="${y + 11}" x2="${x + 11}" y2="${y + 11}"/>
      <polygon points="${x - 1},${y} ${x + 6},${y - 3.5} ${x + 6},${y + 3.5}" class="sch-semi-fill"/>
      <circle cx="${x + 11}" cy="${y + 11}" r="2" class="sch-semi-fill"/>
      ${
        showDiode
          ? `<polyline points="${x + 11},${y + 11} ${x + 20},${y + 11} ${x + 20},${y - 11} ${x + 11},${y - 11}" stroke-width="1.1" opacity="0.7"/>
             <polygon points="${x + 20},${y - 3.5} ${x + 16.5},${y + 3.5} ${x + 23.5},${y + 3.5}" class="sch-semi-fill" opacity="0.7"/>
             <line x1="${x + 16.5}" y1="${y - 3.5}" x2="${x + 23.5}" y2="${y - 3.5}" stroke-width="1.2" opacity="0.7"/>`
          : ""
      }
    </g>
    ${txt(x - 16, y - 5, "G", "sch-pin", "middle")}
    ${txt(x + 16, y - 16, "D", "sch-pin")}
    ${txt(x + 16, y + 22, "S", "sch-pin")}
    ${label ? txt(x + 26, y + 4, label, "sch-t") : ""}`;

  // Horizontal High-Side NMOS: D(x-22, y-10), S(x+22, y-10), G(x, y+18)
  const nmosHoriz = (x, y, label = "") => `
    <g class="sch-semi">
      <line x1="${x}" y1="${y + 18}" x2="${x}" y2="${y + 7}"/>
      <line x1="${x - 14}" y1="${y + 7}" x2="${x + 14}" y2="${y + 7}" stroke-width="2.2"/>
      <line x1="${x - 15}" y1="${y + 2}" x2="${x - 7}" y2="${y + 2}" stroke-width="2.2"/>
      <line x1="${x - 3.5}" y1="${y + 2}" x2="${x + 3.5}" y2="${y + 2}" stroke-width="2.2"/>
      <line x1="${x + 7}" y1="${y + 2}" x2="${x + 15}" y2="${y + 2}" stroke-width="2.2"/>
      <polyline points="${x - 11},${y + 2} ${x - 11},${y - 10} ${x - 24},${y - 10}"/>
      <polyline points="${x + 11},${y + 2} ${x + 11},${y - 10} ${x + 24},${y - 10}"/>
      <polyline points="${x},${y + 2} ${x},${y - 10} ${x + 11},${y - 10}"/>
      <polygon points="${x},${y + 1} ${x - 3.5},${y - 6} ${x + 3.5},${y - 6}" class="sch-semi-fill"/>
      <circle cx="${x + 11}" cy="${y - 10}" r="2" class="sch-semi-fill"/>
    </g>
    ${txt(x - 20, y - 15, "D", "sch-pin", "middle")}
    ${txt(x + 20, y - 15, "S", "sch-pin", "middle")}
    ${label ? txt(x, y - 20, label, "sch-t", "middle") : ""}`;

  // IEEE P-Channel Enhancement MOSFET (Vertical): G(x-22, y), S(x+11, y-22), D(x+11, y+22)
  const pmos = (x, y, label = "") => `
    <g class="sch-semi">
      <line x1="${x - 22}" y1="${y}" x2="${x - 7}" y2="${y}"/>
      <line x1="${x - 7}" y1="${y - 14}" x2="${x - 7}" y2="${y + 14}" stroke-width="2.2"/>
      <line x1="${x - 2}" y1="${y - 15}" x2="${x - 2}" y2="${y - 7}" stroke-width="2.2"/>
      <line x1="${x - 2}" y1="${y - 3.5}" x2="${x - 2}" y2="${y + 3.5}" stroke-width="2.2"/>
      <line x1="${x - 2}" y1="${y + 7}" x2="${x - 2}" y2="${y + 15}" stroke-width="2.2"/>
      <polyline points="${x - 2},${y - 11} ${x + 11},${y - 11} ${x + 11},${y - 22}"/>
      <polyline points="${x - 2},${y} ${x + 11},${y} ${x + 11},${y - 11}"/>
      <polyline points="${x - 2},${y + 11} ${x + 11},${y + 11} ${x + 11},${y + 22}"/>
      <polygon points="${x + 8},${y} ${x + 1},${y - 3.5} ${x + 1},${y + 3.5}" class="sch-semi-fill"/>
      <circle cx="${x + 11}" cy="${y - 11}" r="2" class="sch-semi-fill"/>
      <!-- Body Diode D -> S -->
      <polyline points="${x + 11},${y + 11} ${x + 20},${y + 11} ${x + 20},${y - 11} ${x + 11},${y - 11}" stroke-width="1.1" opacity="0.7"/>
      <polygon points="${x + 20},${y - 3.5} ${x + 16.5},${y + 3.5} ${x + 23.5},${y + 3.5}" class="sch-semi-fill" opacity="0.7"/>
      <line x1="${x + 16.5}" y1="${y - 3.5}" x2="${x + 23.5}" y2="${y - 3.5}" stroke-width="1.2" opacity="0.7"/>
    </g>
    ${txt(x - 16, y - 5, "G", "sch-pin", "middle")}
    ${txt(x + 16, y - 16, "S", "sch-pin")}
    ${txt(x + 16, y + 22, "D", "sch-pin")}
    ${label ? txt(x + 26, y + 4, label, "sch-t") : ""}`;

  // Horizontal Reverse-Polarity PMOS (D on left x-24, S on right x+24, G bottom y+20)
  const pmosHoriz = (x, y, label = "") => `
    <g class="sch-semi">
      <line x1="${x}" y1="${y + 22}" x2="${x}" y2="${y + 8}"/>
      <line x1="${x - 15}" y1="${y + 8}" x2="${x + 15}" y2="${y + 8}" stroke-width="2.2"/>
      <line x1="${x - 16}" y1="${y + 2.5}" x2="${x - 7.5}" y2="${y + 2.5}" stroke-width="2.2"/>
      <line x1="${x - 3.5}" y1="${y + 2.5}" x2="${x + 3.5}" y2="${y + 2.5}" stroke-width="2.2"/>
      <line x1="${x + 7.5}" y1="${y + 2.5}" x2="${x + 16}" y2="${y + 2.5}" stroke-width="2.2"/>
      <polyline points="${x - 12},${y + 2.5} ${x - 12},${y - 10} ${x - 26},${y - 10}"/>
      <polyline points="${x + 12},${y + 2.5} ${x + 12},${y - 10} ${x + 26},${y - 10}"/>
      <polyline points="${x},${y + 2.5} ${x},${y - 10} ${x + 12},${y - 10}"/>
      <polygon points="${x},${y - 7} ${x - 3.5},${y + 0.5} ${x + 3.5},${y + 0.5}" class="sch-semi-fill"/>
      <!-- Body Diode D -> S -->
      <polyline points="${x - 12},${y - 10} ${x - 12},${y - 22} ${x + 12},${y - 22} ${x + 12},${y - 10}" stroke-width="1.2"/>
      <polygon points="${x + 4},${y - 22} ${x - 4},${y - 26.5} ${x - 4},${y - 17.5}" class="sch-warn-fill"/>
      <line x1="${x + 4}" y1="${y - 26.5}" x2="${x + 4}" y2="${y - 17.5}" stroke="var(--sch-warn)" stroke-width="1.8"/>
    </g>
    ${txt(x - 22, y - 15, "D", "sch-pin", "middle")}
    ${txt(x + 22, y - 15, "S", "sch-pin", "middle")}
    ${txt(x + 9, y + 22, "G", "sch-pin")}
    ${label ? txt(x, y - 32, label, "sch-hi", "middle") : ""}`;

  // NPN BJT: B(x-18, y), C(x+10, y-22), E(x+10, y+22)
  const npn = (x, y, label = "") => `
    <g class="sch-semi">
      <line x1="${x - 18}" y1="${y}" x2="${x - 4}" y2="${y}"/>
      <line x1="${x - 4}" y1="${y - 14}" x2="${x - 4}" y2="${y + 14}" stroke-width="2.5"/>
      <polyline points="${x - 4},${y - 6} ${x + 10},${y - 15} ${x + 10},${y - 22}"/>
      <polyline points="${x - 4},${y + 6} ${x + 10},${y + 15} ${x + 10},${y + 22}"/>
      <polygon points="${x + 9},${y + 14} ${x + 1},${y + 12} ${x + 5},${y + 6.5}" class="sch-semi-fill"/>
    </g>
    ${txt(x - 13, y - 5, "B", "sch-pin", "middle")}
    ${txt(x + 15, y - 14, "C", "sch-pin")}
    ${txt(x + 15, y + 20, "E", "sch-pin")}
    ${label ? txt(x + 24, y + 4, label, "sch-t") : ""}`;

  // Vertical diode pointing UP (cathode top): leads cy+14 to cy-14
  const diodeUp = (cx, cy, kind = "std", label = "", side = "right") => `
    <g class="sch-diode">
      <line x1="${cx}" y1="${cy + 14}" x2="${cx}" y2="${cy - 14}"/>
      <polygon points="${cx},${cy - 6} ${cx - 7},${cy + 6} ${cx + 7},${cy + 6}" class="sch-diode-fill"/>
      ${
        kind === "zener" || kind === "tvs"
          ? `<polyline points="${cx - 9},${cy - 3.5} ${cx - 6.5},${cy - 6} ${cx + 6.5},${cy - 6} ${cx + 9},${cy - 8.5}" fill="none" stroke-width="1.9"/>`
          : kind === "schottky"
          ? `<polyline points="${cx - 8},${cy - 3} ${cx - 8},${cy - 6} ${cx + 8},${cy - 6} ${cx + 8},${cy - 9}" fill="none" stroke-width="1.9"/>`
          : `<line x1="${cx - 7}" y1="${cy - 6}" x2="${cx + 7}" y2="${cy - 6}" stroke-width="2"/>`
      }
    </g>
    ${label ? txt(side === "right" ? cx + 13 : cx - 13, cy + 4, label, "sch-t", side === "right" ? "start" : "end") : ""}`;

  // Horizontal diode pointing RIGHT (cathode right): leads cx-14 to cx+14
  const diodeRight = (cx, cy, kind = "std", label = "", dy = -11) => `
    <g class="sch-diode">
      <line x1="${cx - 14}" y1="${cy}" x2="${cx + 14}" y2="${cy}"/>
      <polygon points="${cx + 6},${cy} ${cx - 6},${cy - 7} ${cx - 6},${cy + 7}" class="sch-diode-fill"/>
      ${
        kind === "schottky"
          ? `<polyline points="${cx + 3},${cy - 8} ${cx + 6},${cy - 8} ${cx + 6},${cy + 8} ${cx + 9},${cy + 8}" fill="none" stroke-width="1.9"/>`
          : `<line x1="${cx + 6}" y1="${cy - 7}" x2="${cx + 6}" y2="${cy + 7}" stroke-width="2"/>`
      }
    </g>
    ${label ? txt(cx, cy + dy, label, "sch-t", "middle") : ""}`;

  // Op-Amp Triangle: inputs (x, y-13) and (x, y+13), out (x+58, y)
  const opamp = (x, y, minusTop = true, label = "", vpos = "", vneg = "") => `
    <g class="sch-semi">
      <polygon points="${x},${y - 26} ${x},${y + 26} ${x + 58},${y}" class="sch-box-fill" stroke-width="2"/>
      ${vpos ? `<line x1="${x + 22}" y1="${y - 16}" x2="${x + 22}" y2="${y - 28}" class="sch-pwr"/>` : ""}
      ${vneg ? `<line x1="${x + 22}" y1="${y + 16}" x2="${x + 22}" y2="${y + 28}" class="sch-gnd-w"/>` : ""}
    </g>
    ${txt(x + 9, y - 9, minusTop ? "−" : "+", "sch-hi", "middle")}
    ${txt(x + 9, y + 17, minusTop ? "+" : "−", "sch-hi", "middle")}
    ${label ? txt(x + 26, y + 4, label, "sch-pin", "middle") : ""}
    ${vpos ? txt(x + 22, y - 32, vpos, "sch-pin", "middle") : ""}
    ${vneg ? txt(x + 22, y + 38, vneg, "sch-pin", "middle") : ""}`;

  // Reusable Realistic Sync Buck Full Schematic core (used by buck_topology, buck_hotloop, inductor_sat)
  function syncBuckCore(ox, oy, opts = {}) {
    const showHotLoop = Boolean(opts.hotLoop);
    const vinLbl = opts.vin || "VIN +12V";
    const voutLbl = opts.vout || "VOUT 3.3V";
    const lLbl = opts.lLbl || "L1 4.7uH";
    return `
      <!-- Input Rail & Cin -->
      ${vcc(ox + 26, oy + 46, vinLbl)}
      ${wire([[ox + 26, oy + 46], [ox + 166, oy + 46]], "sch-pwr")}
      ${dot(ox + 72, oy + 46)} ${dot(ox + 114, oy + 46)}
      ${wire([[ox + 72, oy + 46], [ox + 72, oy + 96]])}
      ${polCapV(ox + 72, oy + 111, "C1 22uF", "left", "Bulk")}
      ${wire([[ox + 72, oy + 126], [ox + 72, oy + 178]])}
      ${wire([[ox + 114, oy + 46], [ox + 114, oy + 96]])}
      ${capV(ox + 114, oy + 111, "C2 100nF", "right", "高频旁路")}
      ${wire([[ox + 114, oy + 126], [ox + 114, oy + 178]])}

      <!-- Bootstrap Diode D1 & C_BST -->
      ${wire([[ox + 150, oy + 20], [ox + 176, oy + 20]], "sch-accent2")}
      ${txt(ox + 146, oy + 23, "5V_INT", "sch-pin", "end")}
      ${diodeRight(ox + 190, oy + 20, "schottky", "D1", -9)}
      ${wire([[ox + 204, oy + 20], [ox + 222, oy + 20]], "sch-accent2")}
      ${capH(ox + 236, oy + 20, "C_BST 0.1uF", -11)}
      ${wire([[ox + 250, oy + 20], [ox + 268, oy + 20], [ox + 268, oy + 46]], "sch-accent2")}

      <!-- Real IEEE High-Side NMOS Q1 -->
      ${nmosHoriz(ox + 190, oy + 56, "Q1 (HS-NMOS)")}
      ${wire([[ox + 190, oy + 74], [ox + 190, oy + 90]], "sch-sig")}
      ${txt(ox + 190, oy + 102, "HO_DRV", "sch-pin", "middle")}

      <!-- SW Node & Real IEEE Low-Side NMOS Q2 -->
      ${wire([[ox + 214, oy + 46], [ox + 304, oy + 46]], "sch-warn-w")}
      ${dot(ox + 268, oy + 46)}
      ${txt(ox + 281, oy + 38, "SW", "sch-warn-t", "middle")}
      ${wire([[ox + 268, oy + 46], [ox + 268, oy + 92]])}
      ${nmos(ox + 257, oy + 114, "Q2 (LS)", true)}
      ${wire([[ox + 268, oy + 136], [ox + 268, oy + 178]])}
      ${txt(ox + 218, oy + 118, "LO_DRV", "sch-pin", "end")}

      <!-- Inductor L1 & Cout & Feedback Divider -->
      ${indH(ox + 328, oy + 46, lLbl, opts.lSub || "")}
      ${wire([[ox + 352, oy + 46], [ox + 492, oy + 46]], "sch-pwr")}
      ${dot(ox + 394, oy + 46)} ${dot(ox + 452, oy + 46)}
      ${netFlag(ox + 492, oy + 46, voutLbl, "right", "sch-hi")}

      ${wire([[ox + 394, oy + 46], [ox + 394, oy + 96]])}
      ${capV(ox + 394, oy + 111, "C3 47uF", "right", "X7R")}
      ${wire([[ox + 394, oy + 126], [ox + 394, oy + 178]])}

      <!-- Feedback Divider Rfb1 / Rfb2 -> FB -->
      ${wire([[ox + 452, oy + 46], [ox + 452, oy + 62]])}
      ${resV(ox + 452, oy + 84, "Rfb1", "right")}
      ${wire([[ox + 452, oy + 106], [ox + 452, oy + 122]])}
      ${dot(ox + 452, oy + 114)}
      ${wire([[ox + 452, oy + 114], [ox + 486, oy + 114]], "sch-sig")}
      ${txt(ox + 490, oy + 118, "FB", "sch-hi")}
      ${resV(ox + 452, oy + 144, "Rfb2", "right")}
      ${wire([[ox + 452, oy + 166], [ox + 452, oy + 178]])}

      <!-- PGND Return Bus -->
      ${wire([[ox + 56, oy + 178], [ox + 466, oy + 178]], "sch-gnd-w")}
      ${dot(ox + 72, oy + 178)} ${dot(ox + 114, oy + 178)} ${dot(ox + 268, oy + 178)} ${dot(ox + 394, oy + 178)} ${dot(ox + 452, oy + 178)}
      ${gnd(ox + 268, oy + 178, "PGND")}

      ${
        showHotLoop
          ? `<rect x="${ox + 102}" y="${oy + 32}" width="194" height="154" rx="10" fill="rgba(220,38,38,0.08)" stroke="var(--sch-danger)" stroke-width="2.3" stroke-dasharray="7,4"/>
             ${txt(ox + 199, oy + 201, "▲ HOT LOOP (高频脉冲热回路：C2 → Q1 → Q2 → PGND)", "sch-bad-t", "middle")}`
          : ""
      }`;
  }

  // ---------- 29 Complete EDA-Grade Schematics ----------
  const SCHEMATICS = {
    inductor_sat: {
      title: "Buck 功率电感回路（左）& 示波器正常三角波 vs 深度磁饱和「冰球杆」畸变对比（右）",
      ref: "TI SLVA477B / Würth",
      svg: sheet(760, 275, "TI SLVA477B / Würth", "W1-IND", `
        <!-- Left: Realistic Buck Power Stage -->
        ${vcc(38, 52, "VIN +12V")}
        ${wire([[38, 52], [140, 52]], "sch-pwr")}
        ${dot(76, 52)}
        ${wire([[76, 52], [76, 102]])}
        ${capV(76, 117, "Cin 22uF", "left")}
        ${wire([[76, 132], [76, 198]])}

        ${nmosHoriz(164, 62, "Q1 (HS)")}
        ${wire([[188, 52], [250, 52]], "sch-warn-w")}
        ${dot(222, 52)}
        ${txt(234, 43, "SW", "sch-warn-t")}
        ${wire([[222, 52], [222, 102]])}
        ${nmos(211, 124, "Q2", true)}
        ${wire([[222, 146], [222, 198]])}

        ${indH(274, 52, "L1 4.7uH", "Irms=4A, Isat=3.2A")}
        ${wire([[298, 52], [386, 52]], "sch-pwr")}
        ${dot(342, 52)}
        ${netFlag(386, 52, "3.3V / 3A", "right", "sch-hi")}
        ${wire([[342, 52], [342, 102]])}
        ${capV(342, 117, "Cout", "right", "47uF")}
        ${wire([[342, 132], [342, 198]])}
        ${wire([[62, 198], [358, 198]], "sch-gnd-w")}
        ${dot(76, 198)} ${dot(222, 198)} ${dot(342, 198)}
        ${gnd(222, 198, "PGND")}
        ${txt(196, 240, "Buck 峰值电流 Ipeak = Iout + ΔIL/2 &gt; Iout", "sch-tm", "middle")}

        <!-- Right: Oscilloscope Inductor Current Waveform Comparison -->
        <rect x="444" y="18" width="300" height="222" rx="7" class="sch-panel"/>
        ${txt(594, 38, "示波器实测 iL(t)：正常 vs 磁饱和炸管", "sch-hi", "middle")}
        <!-- Axes -->
        ${wire([[474, 52], [474, 210], [726, 210]])}
        ${txt(469, 58, "iL(A)", "sch-pin", "end")}
        ${txt(726, 224, "t", "sch-pin", "end")}
        <!-- Isat Red Threshold Line -->
        ${wire([[474, 112], [724, 112]], "sch-warn-w", 'stroke-dasharray="6,4"')}
        ${txt(722, 106, "Isat 饱和红线 (3.2A)", "sch-bad-t", "end")}
        <!-- Normal CCM Triangle (Green) -->
        <polyline points="484,182 528,130 572,182 616,130 660,182" class="sch-ok-w" stroke-width="2.2"/>
        ${txt(526, 226, "绿线：正常 CCM 三角波", "sch-ok-t", "middle")}
        <!-- Saturated Hockey-Stick Spike (Red) -->
        <path d="M572,182 L610,126 Q622,108 634,58 L646,182" fill="none" stroke="var(--sch-danger)" stroke-width="2.6"/>
        ${txt(676, 74, "冰球杆尖峰!", "sch-bad-t", "middle")}
        ${txt(678, 90, "L→0 秒炸 MOS", "sch-bad-t", "middle")}
      `)
    },

    ferrite_bead_curve: {
      title: "Zynq 磁珠滤波正确 vs 错误接法（左）& ADI AN-1368 磁珠 Z/R/X 实测曲线（右）",
      ref: "ADI AN-1368 / BLM18PG601",
      svg: sheet(760, 280, "ADI AN-1368 / BLM18PG", "W1-FB", `
        <!-- Top-Left: Correct PLL 1.8V Pi-Filter -->
        <rect x="16" y="16" width="388" height="114" rx="6" class="sch-panel"/>
        ${txt(26, 33, "✅ 正确：小电流模拟电源 Π 型滤波 (20mA)", "sch-ok-t")}
        ${txt(26, 68, "1.8V_IN", "sch-hi")}
        ${wire([[78, 64], [146, 64]], "sch-pwr")}
        ${dot(106, 64)}
        ${wire([[106, 64], [106, 74]])}
        ${capV(106, 89, "C1 1uF", "left")}
        ${wire([[106, 104], [106, 108]])}
        ${gnd(106, 108)}
        ${fbH(168, 64, "FB1 600Ω@100MHz", "BLM18PG601SN1")}
        ${wire([[190, 64], [296, 64]], "sch-pwr")}
        ${dot(236, 64)}
        ${wire([[236, 64], [236, 74]])}
        ${capV(236, 89, "C2 0.1uF", "right")}
        ${wire([[236, 104], [236, 108]])}
        ${gnd(236, 108)}
        ${netFlag(296, 64, "Zynq PLL/ADC", "right", "sch-ok-t")}

        <!-- Bottom-Left: Wrong 1.0V/2A Core Rail -->
        <rect x="16" y="142" width="388" height="106" rx="6" fill="rgba(220,38,38,0.06)" stroke="var(--sch-danger)" stroke-dasharray="5,3"/>
        ${txt(26, 160, "❌ 禁忌：大电流核电 (2A) 或两地之间乱串磁珠", "sch-bad-t")}
        ${txt(26, 198, "1.0V_SW", "sch-t")}
        ${wire([[82, 194], [148, 194]], "sch-pwr")}
        ${fbH(170, 194, "FB2 (DCR=0.3Ω)", "ΔV = 2A×0.3Ω = 0.6V!")}
        ${wire([[192, 194], [290, 194]], "sch-warn-w")}
        ${netFlag(290, 194, "仅剩 0.4V 崩溃!", "right", "sch-bad-t")}

        <!-- Right: ADI AN-1368 Z / R / X Frequency Curve -->
        <rect x="420" y="16" width="324" height="232" rx="6" class="sch-panel"/>
        ${txt(582, 35, "磁珠真实阻抗曲线 (BLM18PG601SN1)", "sch-hi", "middle")}
        ${wire([[458, 48], [458, 206], [728, 206]])}
        ${txt(454, 54, "Ω", "sch-pin", "end")}
        ${txt(460, 220, "1MHz", "sch-pin")}
        ${txt(534, 220, "10MHz", "sch-pin", "middle")}
        ${txt(616, 220, "100MHz", "sch-hi", "middle")}
        ${txt(704, 220, "1GHz", "sch-pin", "middle")}
        <!-- Vertical crossover line -->
        ${wire([[572, 52], [572, 206]], "sch-w", 'stroke-dasharray="4,4" opacity="0.5"')}
        ${txt(512, 66, "低频感性区", "sch-tm", "middle")}
        ${txt(650, 66, "高频纯阻耗能区!", "sch-bad-t", "middle")}
        <!-- |Z| curve -->
        <path d="M462,200 C515,194 555,140 616,76 C658,64 692,98 724,148" fill="none" stroke="var(--sch-accent)" stroke-width="2.4"/>
        <!-- R curve (dominates at 100MHz!) -->
        <path d="M462,204 C535,202 574,158 622,82 C664,74 696,108 724,154" fill="none" stroke="var(--sch-danger)" stroke-width="2.2" stroke-dasharray="6,3"/>
        <!-- X curve (peaks early then drops) -->
        <path d="M462,201 C516,192 552,148 576,126 C604,132 630,180 718,200" fill="none" stroke="var(--sch-ok)" stroke-width="1.8" stroke-dasharray="3,3"/>
        <!-- Legend -->
        ${txt(468, 238, "━━ |Z|总阻   --- R(电阻吃噪声)   ··· X(感抗)", "sch-pin")}
      `)
    },

    hv_resistor_series: {
      title: "240V 高压母线多颗 1206 电阻串联分压 + 钳位保护 + 跟随器采样完整电路",
      ref: "Yageo RC Series Datasheet",
      svg: sheet(760, 255, "Yageo RC1206 (200V)", "W1-HV", `
        ${vcc(46, 84, "HV_BUS 240V")}
        ${wire([[46, 84], [90, 84]], "sch-pwr")}
        ${resH(112, 84, "R1 330kΩ", "1206 (扛80V)")}
        ${wire([[134, 84], [176, 84]], "sch-pwr")}
        ${resH(198, 84, "R2 330kΩ", "1206 (扛80V)")}
        ${wire([[220, 84], [262, 84]], "sch-pwr")}
        ${resH(284, 84, "R3 330kΩ", "1206 (扛80V)")}
        ${wire([[306, 84], [520, 84]], "sch-sig")}
        ${dot(358, 84)} ${dot(418, 84)} ${dot(474, 84)}

        <!-- Bottom Divider R4 -->
        ${wire([[358, 84], [358, 114]])}
        ${resV(358, 136, "R4 10kΩ", "left", "1% 0603")}
        ${wire([[358, 158], [358, 198]])}
        ${gnd(358, 198)}

        <!-- Filter Cap C1 -->
        ${wire([[418, 84], [418, 121]])}
        ${capV(418, 136, "C1 10nF", "right")}
        ${wire([[418, 151], [418, 198]])}
        ${gnd(418, 198)}

        <!-- Clamp Schottky Diodes BAT54S -->
        ${vcc(474, 42, "3.3V")}
        ${wire([[474, 42], [474, 49]])}
        ${diodeUp(474, 63, "schottky", "D1", "right")}
        ${wire([[474, 77], [474, 84]])}
        ${wire([[474, 84], [474, 122]])}
        ${diodeUp(474, 136, "schottky", "D2", "right")}
        ${wire([[474, 150], [474, 198]])}
        ${gnd(474, 198)}

        <!-- Unity Gain Buffer OpAmp U1 -->
        ${opamp(520, 97, false, "U1", "3.3V", "GND")}
        ${wire([[578, 97], [648, 97]], "sch-sig")}
        ${dot(610, 97)}
        ${wire([[610, 97], [610, 146], [502, 146], [502, 110], [520, 110]])}
        ${netFlag(648, 97, "ADC_IN", "right", "sch-ok-t")}

        ${txt(38, 228, "封装耐压红线 (Yageo RC)：0402=50V ｜ 0603=75V ｜ 0805=150V ｜ 1206=200V（高压必须多颗串联！）", "sch-warn-t")}
      `)
    },

    kelvin_sense: {
      title: "2512 毫欧电流采样电阻 PCB 顶层铜皮俯视图：错误取样 vs TI SBOA170 四线开尔文连接",
      ref: "TI SBOA170",
      svg: sheet(760, 270, "TI SBOA170 (Kelvin)", "W1-KLV", `
        <!-- Left & Right Heavy Power Copper Pours -->
        <rect x="26" y="64" width="154" height="58" rx="4" fill="rgba(220,38,38,0.18)" stroke="var(--sch-pwr)" stroke-width="2"/>
        ${txt(95, 90, "5A 功率大铜皮", "sch-bad-t", "middle")}
        ${txt(95, 108, "(含 R_copper ≈ 3mΩ)", "sch-tm", "middle")}

        <rect x="330" y="64" width="154" height="58" rx="4" fill="rgba(220,38,38,0.18)" stroke="var(--sch-pwr)" stroke-width="2"/>
        ${txt(412, 90, "5A 功率大铜皮", "sch-bad-t", "middle")}
        ${txt(412, 108, "→ 去往负载", "sch-tm", "middle")}

        <!-- 2512 SMD Shunt Resistor Pads & Body -->
        <rect x="172" y="58" width="38" height="70" rx="3" fill="rgba(217,119,6,0.28)" stroke="var(--sch-warn)" stroke-width="2"/>
        <rect x="300" y="58" width="38" height="70" rx="3" fill="rgba(217,119,6,0.28)" stroke="var(--sch-warn)" stroke-width="2"/>
        <rect x="210" y="64" width="90" height="58" rx="3" class="sch-box"/>
        ${txt(255, 89, "Rs = 10mΩ", "sch-hi", "middle")}
        ${txt(255, 107, "2512 1% 1W", "sch-tm", "middle")}

        <!-- WRONG tap (top, dashed red) -->
        ${dot(126, 64, "sch-warn-fill")} ${dot(384, 64, "sch-warn-fill")}
        ${wire([[126, 64], [126, 30], [384, 30], [384, 64]], "sch-warn-w", 'stroke-dasharray="5,3"')}
        ${txt(255, 24, "❌ 错误：从功率铜皮外侧引线（混入 3mΩ 铜阻 → 凭空多 30% 误差！）", "sch-bad-t", "middle")}

        <!-- CORRECT Kelvin inner-pad center differential traces (bottom, emerald) -->
        ${dot(208, 126)} ${dot(302, 126)}
        ${wire([[208, 126], [208, 178], [520, 178]], "sch-ok-w")}
        ${wire([[302, 126], [302, 198], [520, 198]], "sch-ok-w")}
        ${txt(354, 168, "✅ 正确开尔文：焊盘内侧正中心独立差分引出（零大电流压降）", "sch-ok-t", "middle")}
        ${txt(486, 173, "IN+", "sch-pin")} ${txt(486, 212, "IN−", "sch-pin")}

        <!-- INA240 Amplifier -->
        <rect x="520" y="152" width="124" height="72" rx="6" class="sch-box"/>
        ${txt(582, 182, "U1: INA240", "sch-hi", "middle")}
        ${txt(582, 200, "电流检测放大器", "sch-tm", "middle")}
        ${wire([[644, 188], [692, 188]], "sch-sig")}
        ${netFlag(692, 188, "IOUT_ADC", "right", "sch-hi")}
      `)
    },

    mlcc_decouple: {
      title: "5V 芯片去耦完整原理图（左）& Murata MLCC 直流偏压容值衰减实测趋势曲线（右）",
      ref: "Murata SimSurfing / UG933",
      svg: sheet(760, 275, "Murata / Xilinx UG933", "W1-MLCC", `
        <!-- Left: Full Decoupling Network -->
        ${vcc(40, 44, "VCC_5V")}
        ${wire([[40, 44], [322, 44]], "sch-pwr")}
        ${dot(106, 44)} ${dot(222, 44)}

        <!-- C1 10uF 0603 X5R -->
        ${wire([[106, 44], [106, 56]])}
        ${resV(106, 78, "ESR1≈10mΩ", "right")}
        ${indV(106, 118, "ESL1≈1.0nH", "right")}
        ${capV(106, 158, "C1 10uF/10V", "right", "0603 X5R")}
        ${wire([[106, 173], [106, 208]])}

        <!-- C2 0.1uF 0402 X7R -->
        ${wire([[222, 44], [222, 56]])}
        ${resV(222, 78, "ESR2≈20mΩ", "right")}
        ${indV(222, 118, "ESL2≈0.45nH", "right")}
        ${capV(222, 158, "C2 0.1uF/16V", "right", "0402 X7R")}
        ${wire([[222, 173], [222, 208]])}

        <!-- IC U1 -->
        <rect x="322" y="34" width="96" height="174" rx="6" class="sch-box"/>
        ${txt(370, 68, "U1 IC", "sch-hi", "middle")}
        ${txt(330, 50, "VDD", "sch-pin")}
        ${txt(330, 198, "VSS", "sch-pin")}
        ${txt(370, 118, "1~100MHz", "sch-warn-t", "middle")}
        ${txt(370, 136, "高速开关噪声", "sch-tm", "middle")}
        ${wire([[40, 208], [322, 208]], "sch-gnd-w")}
        ${dot(106, 208)} ${dot(222, 208)}
        ${gnd(40, 208, "GND")}

        <!-- Right: Murata DC-Bias Curve -->
        <rect x="438" y="18" width="306" height="224" rx="6" class="sch-panel"/>
        ${txt(591, 37, "Murata 实测趋势：直流偏压容值衰减曲线", "sch-hi", "middle")}
        ${wire([[478, 52], [478, 196], [728, 196]])}
        ${txt(474, 58, "100%", "sch-pin", "end")}
        ${txt(474, 126, "50%", "sch-pin", "end")}
        ${txt(474, 196, "0%", "sch-pin", "end")}
        ${txt(478, 212, "0V", "sch-pin", "middle")}
        ${txt(598, 212, "5V (工作点)", "sch-warn-t", "middle")}
        ${txt(716, 212, "10V", "sch-pin", "middle")}
        <!-- 5V vertical line -->
        ${wire([[598, 56], [598, 196]], "sch-warn-w", 'stroke-dasharray="4,3"')}
        <!-- 1206 25V X7R (Good, green) -->
        <path d="M478,56 C530,58 580,68 720,96" fill="none" stroke="var(--sch-ok)" stroke-width="2.4"/>
        ${txt(656, 76, "1206/25V X7R (~85%)", "sch-ok-t", "middle")}
        <!-- 0603 10V X5R (Bad drop, red) -->
        <path d="M478,56 C512,68 552,118 598,144 C644,166 686,178 720,183" fill="none" stroke="var(--sch-danger)" stroke-width="2.6"/>
        ${dot(598, 144, "sch-warn-fill")}
        ${txt(662, 144, "0603/10V X5R", "sch-bad-t", "middle")}
        ${txt(662, 160, "5V 仅剩 ~35%!", "sch-bad-t", "middle")}
      `)
    },

    nmos_low_high: {
      title: "低边 NMOS 完整开关电路 (AO3400A) vs 高边 NMOS 直驱陷阱对比",
      ref: "AO3400A / TI SLVA462",
      svg: sheet(760, 270, "AO3400A / SLVA462", "W2-MOS", `
        <!-- Left: Complete Low-Side Switch -->
        <rect x="16" y="16" width="356" height="226" rx="7" class="sch-panel"/>
        ${txt(28, 36, "✅ (1) 真实低边 NMOS 开关（含限流 + 默认下拉）", "sch-ok-t")}
        ${vcc(260, 56, "+12V_PWR")}
        ${wire([[260, 56], [260, 66]], "sch-pwr")}
        ${resV(260, 88, "R_load 6Ω", "right", "12V/2A 阻性")}
        ${wire([[260, 110], [260, 134]])}
        ${nmos(249, 156, "Q1 AO3400A", true)}
        ${wire([[260, 178], [260, 206]])}
        ${gnd(260, 206, "Vs=0V")}
        <!-- Gate Drive: MCU -> R1(100) -> G + R2(100k) pull-down -->
        <rect x="26" y="138" width="84" height="36" rx="5" class="sch-box"/>
        ${txt(68, 154, "MCU GPIO", "sch-hi", "middle")} ${txt(68, 168, "0 / 3.3V", "sch-pin", "middle")}
        ${wire([[110, 156], [134, 156]], "sch-sig")}
        ${resH(156, 156, "R1 100Ω")}
        ${wire([[178, 156], [227, 156]], "sch-sig")}
        ${dot(194, 156)}
        ${wire([[194, 156], [194, 168]])}
        ${resV(194, 190, "R2 100k", "left")}
        ${wire([[194, 212], [194, 218]])}
        ${gnd(194, 212)}

        <!-- Right: High-Side Trap -->
        <rect x="388" y="16" width="356" height="226" rx="7" fill="rgba(220,38,38,0.05)" stroke="var(--sch-danger)" stroke-dasharray="5,3"/>
        ${txt(400, 36, "❌ (2) 高边 NMOS 直驱陷阱（无法彻底导通！）", "sch-bad-t")}
        ${vcc(622, 56, "+12V_PWR")}
        ${wire([[622, 56], [622, 72]], "sch-pwr")}
        ${nmos(611, 94, "Q1 (NMOS)", true)}
        ${wire([[622, 116], [622, 144]])}
        ${dot(622, 130)} ${txt(634, 134, "Vs = ? (卡死~1.8V)", "sch-bad-t")}
        ${resV(622, 166, "R_load 6Ω", "right", "负载压降不足")}
        ${wire([[622, 188], [622, 206]])}
        ${gnd(622, 206, "GND")}
        <rect x="402" y="76" width="84" height="36" rx="5" class="sch-box"/>
        ${txt(444, 92, "MCU GPIO", "sch-hi", "middle")} ${txt(444, 106, "0 / 3.3V", "sch-pin", "middle")}
        ${wire([[486, 94], [589, 94]], "sch-sig")}
        ${txt(494, 164, "反证：若 Vs=12V", "sch-bad-t", "middle")}
        ${txt(494, 182, "则 Vgs = 3.3−12 = −8.7V 关断!", "sch-bad-t", "middle")}
      `)
    },

    highside_pmos: {
      title: "工业标准 12V 高边 PMOS 开关完整原理图（含 Q2 电平隔离、R1/R2 分压、R3 栅极下拉）",
      ref: "AO3401A / AO3400A",
      svg: sheet(760, 270, "AO3401A / AO3400A", "W2-PM12", `
        ${vcc(370, 42, "+12V_IN")}
        ${wire([[290, 42], [492, 42]], "sch-pwr")}
        ${dot(290, 42)} ${dot(370, 42)} ${dot(492, 42)}
        <!-- Input Bulk Cap -->
        ${wire([[290, 42], [290, 74]])}
        ${capV(290, 89, "C1 10uF", "left", "25V")}
        ${wire([[290, 104], [290, 120]])}
        ${gnd(290, 120)}

        <!-- R1 pull-up + R2 divider -->
        ${wire([[370, 42], [370, 56]])}
        ${resV(370, 78, "R1 10kΩ", "left", "关断拉到12V")}
        ${wire([[370, 100], [370, 126]])}
        ${dot(370, 114)}
        ${wire([[370, 114], [459, 114]], "sch-sig")}
        ${txt(412, 107, "Vg=6V(开)/12V(关)", "sch-pin", "middle")}
        ${resV(370, 148, "R2 10kΩ", "left", "限幅分压")}
        ${wire([[370, 170], [370, 184]])}

        <!-- Q1 High-Side PMOS -->
        ${wire([[492, 42], [492, 92]], "sch-pwr")}
        ${pmos(481, 114, "Q1 PMOS")}
        ${wire([[492, 136], [492, 152]])}
        ${resV(492, 174, "R_load 6Ω", "right", "12V / 2A 负载")}
        ${wire([[492, 196], [492, 216]])}
        ${gnd(492, 216, "GND")}

        <!-- Q2 Low-Side NMOS Level Shifter -->
        ${nmos(359, 206, "Q2 AO3400A", false)}
        ${wire([[370, 228], [370, 234]])}
        ${gnd(370, 228)}

        <!-- MCU + R4(1k) + R3(100k pull-down) -->
        <rect x="30" y="188" width="102" height="36" rx="5" class="sch-box"/>
        ${txt(81, 204, "MCU GPIO", "sch-hi", "middle")} ${txt(81, 218, "3.3V开 / 0V关", "sch-pin", "middle")}
        ${wire([[132, 206], [176, 206]], "sch-sig")}
        ${resH(198, 206, "R4 1kΩ")}
        ${wire([[220, 206], [337, 206]], "sch-sig")}
        ${dot(256, 206)}
        ${wire([[256, 206], [256, 212]])}
        ${resV(256, 234, "R3 100k", "left")}
        ${txt(144, 72, "绝不能把 MCU 3.3V 直连 Q1 栅极：", "sch-bad-t", "middle")}
        ${txt(144, 90, "① 3.3V 关不掉 Q1；② 12V 反灌烧 MCU!", "sch-bad-t", "middle")}
      `)
    },

    highside_pmos_24v: {
      title: "24V 高边 PMOS 开关完整原理图（R1=R2=10kΩ 分压保护 |Vgs|=12V ≤ ±20V 红线）",
      ref: "PMOS ±20V Vgs_max",
      svg: sheet(760, 270, "PMOS ±20V Vgs_max", "REM-04", `
        ${vcc(370, 42, "+24V_BUS")}
        ${wire([[290, 42], [492, 42]], "sch-pwr")}
        ${dot(290, 42)} ${dot(370, 42)} ${dot(492, 42)}
        ${wire([[290, 42], [290, 74]])}
        ${capV(290, 89, "C1 10uF", "left", "35V X7R")}
        ${wire([[290, 104], [290, 120]])}
        ${gnd(290, 120)}

        ${wire([[370, 42], [370, 56]])}
        ${resV(370, 78, "R1 10kΩ", "left", "关断拉到24V")}
        ${wire([[370, 100], [370, 126]])}
        ${dot(370, 114)}
        ${wire([[370, 114], [459, 114]], "sch-sig")}
        ${txt(412, 107, "Vg=12V(开)/24V(关)", "sch-ok-t", "middle")}
        ${resV(370, 148, "R2 10kΩ", "left", "保命分压!")}
        ${wire([[370, 170], [370, 184]])}

        ${wire([[492, 42], [492, 92]], "sch-pwr")}
        ${pmos(481, 114, "Q1 PMOS (±20V)")}
        ${wire([[492, 136], [492, 152]])}
        ${resV(492, 174, "R_load 8Ω", "right", "24V / 3A 负载")}
        ${wire([[492, 196], [492, 216]])}
        ${gnd(492, 216, "GND")}

        ${nmos(359, 206, "Q2 AO3400A", false)}
        ${wire([[370, 228], [370, 234]])}
        ${gnd(370, 228)}

        <rect x="30" y="188" width="102" height="36" rx="5" class="sch-box"/>
        ${txt(81, 204, "MCU GPIO", "sch-hi", "middle")} ${txt(81, 218, "0V关 / 3.3V开", "sch-pin", "middle")}
        ${wire([[132, 206], [176, 206]], "sch-sig")}
        ${resH(198, 206, "R4 1kΩ")}
        ${wire([[220, 206], [337, 206]], "sch-sig")}
        ${dot(256, 206)}
        ${resV(256, 234, "R3 100k", "left")}
        ${txt(144, 72, "24V 高压必须有 R2 分压：", "sch-warn-t", "middle")}
        ${txt(144, 90, "无 R2 时 Vgs = −24V，击穿 ±20V 栅氧!", "sch-bad-t", "middle")}
      `)
    },

    i2c_pullup: {
      title: "NXP UM10204 标准 I2C 双线开漏总线完整结构（主/从均含 SDA/SCL 下拉 MOS 与缓冲）",
      ref: "NXP UM10204 / TI SLVA689",
      svg: sheet(760, 270, "NXP UM10204 / SLVA689", "W5-I2C", `
        ${vcc(370, 36, "VCC_3V3")}
        ${wire([[324, 36], [416, 36]], "sch-pwr")}
        ${dot(324, 36)} ${dot(416, 36)}
        ${wire([[324, 36], [324, 48]])}
        ${resV(324, 70, "R1 2.2kΩ", "left")}
        ${wire([[324, 92], [324, 128]])} ${dot(324, 128)}
        ${wire([[416, 36], [416, 48]])}
        ${resV(416, 70, "R2 2.2kΩ", "right")}
        ${wire([[416, 92], [416, 176]])} ${dot(416, 176)}

        <!-- Bus Wires -->
        ${wire([[190, 128], [570, 128]], "sch-sig")}
        ${txt(250, 121, "SDA (400kHz)", "sch-hi", "middle")}
        ${wire([[190, 176], [570, 176]], "sch-accent2")}
        ${txt(250, 169, "SCL (tr ≤ 300ns)", "sch-t", "middle")}

        <!-- Master Block (Dual Open-Drain NMOS) -->
        <rect x="20" y="64" width="170" height="176" rx="7" class="sch-box"/>
        ${txt(105, 84, "Master (Zynq-7020)", "sch-hi", "middle")}
        ${nmos(124, 138, "", false)}
        ${wire([[135, 116], [135, 128], [190, 128]])} ${dot(135, 128)}
        ${nmos(124, 186, "", false)}
        ${wire([[135, 164], [135, 176], [190, 176]])} ${dot(135, 176)}
        ${wire([[135, 208], [135, 224]])} ${gnd(135, 220)}
        ${txt(64, 142, "TX_SDA", "sch-pin", "middle")}
        ${txt(64, 190, "TX_SCL", "sch-pin", "middle")}
        ${txt(74, 224, "Iol≤3mA", "sch-tm", "middle")}

        <!-- Slave Block (Open-Drain + Input Buffers) -->
        <rect x="570" y="64" width="170" height="176" rx="7" class="sch-box"/>
        ${txt(655, 84, "Slaves (PMIC / Sensor)", "sch-ok-t", "middle")}
        ${nmos(622, 138, "", false)}
        ${wire([[570, 128], [633, 128], [633, 116]])} ${dot(633, 128)}
        ${nmos(622, 186, "", false)}
        ${wire([[570, 176], [633, 176], [633, 164]])} ${dot(633, 176)}
        ${wire([[633, 208], [633, 224]])} ${gnd(633, 220)}
        ${txt(694, 142, "ACK/Data", "sch-pin", "middle")}
        ${txt(694, 190, "施密特输入", "sch-pin", "middle")}
        ${txt(694, 224, "VOL≤0.4V", "sch-warn-t", "middle")}

        <!-- Distributed Cbus on SDA & SCL -->
        ${dot(498, 128)}
        ${wire([[498, 128], [498, 188]], "sch-warn-w", 'stroke-dasharray="4,3"')}
        ${capV(498, 203, "Cbus≈150pF", "left")}
        ${wire([[498, 218], [498, 224]])} ${gnd(498, 220)}
      `)
    },

    buck_topology: {
      title: "同步 Buck 降压转换器完整功率级原理图（含自举二极管 D1、Q1/Q2、L1 与 FB 反馈）",
      ref: "TI SLVA477B",
      svg: sheet(760, 265, "TI SLVA477B (Buck)", "W4-BUCK", syncBuckCore(110, 20, { lSub: "CCM/DCM" }))
    },

    buck_hotloop: {
      title: "真实同步 Buck 原理图上的高频脉冲热回路 (Hot Loop, 红色虚线) vs 连续电感回路",
      ref: "TI SNVA021 (AN-1149)",
      svg: sheet(760, 270, "TI SNVA021 / SLPA005", "W4-HOT", syncBuckCore(110, 18, { hotLoop: true, lSub: "连续三角波" }))
    },

    buck_ripple: {
      title: "Buck 输出纹波三分量分解 & 示波器接地弹簧针 vs 15cm 鳄鱼夹环路对比",
      ref: "TI SLPA005 / SNVA021",
      svg: sheet(760, 245, "TI SLPA005 (Ripple)", "W4-RIP", `
        <rect x="18" y="18" width="376" height="196" rx="7" class="sch-panel"/>
        ${txt(32, 38, "输出电容端真实纹波 = ESR 三角 + 容值抛物线 + ESL 尖刺", "sch-hi")}
        ${wire([[42, 54], [42, 168], [376, 168]])}
        <path d="M48,128 L96,90 L144,128 L192,90 L240,128 L288,90 L336,128" class="sch-sig" stroke-width="2.2"/>
        <path d="M96,90 L96,62 L101,96 M192,90 L192,62 L197,96 M288,90 L288,62 L293,96" stroke="var(--sch-danger)" stroke-width="2" fill="none"/>
        ${txt(48, 188, "蓝线：ΔIL·ESR + ΔIL/(8·fsw·C)    红刺：开关沿 ESL 尖峰", "sch-tm")}

        <rect x="410" y="18" width="332" height="196" rx="7" class="sch-panel"/>
        ${txt(424, 38, "示波器规范测纹波四要素 (20MHz 限宽 + AC + 1X)", "sch-ok-t")}
        <ellipse cx="496" cy="112" rx="58" ry="34" fill="none" stroke="var(--sch-danger)" stroke-width="2.2" stroke-dasharray="5,3"/>
        ${txt(496, 116, "15cm 长鳄鱼夹", "sch-bad-t", "middle")}
        ${txt(496, 164, "❌ 大环形天线狂拾开关磁场", "sch-bad-t", "middle")}
        <circle cx="654" cy="112" r="13" fill="none" stroke="var(--sch-ok)" stroke-width="2.6"/>
        ${txt(654, 144, "✅ 接地弹簧针", "sch-ok-t", "middle")}
        ${txt(654, 164, "紧贴 Cout 焊盘", "sch-tm", "middle")}
      `)
    },

    rc_filter: {
      title: "一阶无源 RC 低通滤波器（R1=10kΩ, C1=10nF）与后级 Rin=10kΩ 负载效应电路",
      ref: "TI SLOD006 / SLOA093",
      svg: sheet(760, 225, "TI SLOD006 / SLOA093", "W1-RC", `
        ${netFlag(76, 82, "VIN (信号+16kHz噪声)", "left", "sch-hi")}
        ${wire([[76, 82], [180, 82]])}
        ${resH(202, 82, "R1 10kΩ", "1%")}
        ${wire([[224, 82], [430, 82]])}
        ${dot(320, 82)}
        ${wire([[320, 82], [320, 112]])}
        ${capV(320, 127, "C1 = ? (10nF)", "right", "fc ≈ 1.6kHz")}
        ${wire([[320, 142], [320, 174]])}
        ${txt(388, 70, "VOUT", "sch-hi")}

        <!-- Dashed Low-Impedance Next Stage -->
        <rect x="460" y="42" width="256" height="148" rx="7" fill="rgba(220,38,38,0.06)" stroke="var(--sch-danger)" stroke-dasharray="5,4"/>
        ${txt(588, 62, "❌ 未加电压跟随器直连低阻后级", "sch-bad-t", "middle")}
        ${wire([[430, 82], [514, 82]], "sch-warn-w", 'stroke-dasharray="4,3"')}
        ${wire([[514, 82], [514, 102]])}
        ${resV(514, 124, "后级 Rin = 10kΩ", "right", "分压掉一半 + fc漂高2倍!")}
        ${wire([[514, 146], [514, 174]])}

        ${wire([[120, 174], [556, 174]], "sch-gnd-w")}
        ${dot(320, 174)} ${dot(514, 174)}
        ${gnd(320, 174, "GND")}
      `)
    },

    tvs_clamp: {
      title: "12V 电源入口完整防护电路（保险丝 + 肖特基防反接 + SMBJ TVS 钳位窗口）",
      ref: "SMBJ TVS / SS34 Datasheet",
      svg: sheet(760, 235, "SMBJ TVS / SS34", "W2-TVS", `
        ${txt(26, 62, "12V_IN", "sch-hi")}
        ${wire([[76, 58], [116, 58]], "sch-pwr")}
        <rect x="116" y="49" width="44" height="18" rx="3" class="sch-box"/>
        ${txt(138, 62, "F1 3A", "sch-pin", "middle")}
        ${wire([[160, 58], [216, 58]], "sch-pwr")}
        ${dot(190, 58)}
        ${wire([[190, 58], [190, 74]])}
        ${diodeUp(190, 88, "tvs", "D1 SMBJ15A", "right")}
        ${wire([[190, 102], [190, 114]])} ${gnd(190, 114)}
        ${diodeRight(230, 58, "schottky", "D2 SS34 (肖特基)", -12)}
        ${wire([[244, 58], [340, 58]], "sch-pwr")}
        ${dot(294, 58)}
        ${wire([[294, 58], [294, 74]])}
        ${capV(294, 89, "C1 10uF", "right")}
        ${wire([[294, 104], [294, 114]])} ${gnd(294, 114)}
        <rect x="340" y="34" width="166" height="50" rx="6" class="sch-box"/>
        ${txt(423, 55, "U1 DC-DC 芯片", "sch-hi", "middle")}
        ${txt(423, 73, "VIN 绝对上限 24V", "sch-bad-t", "middle")}

        <!-- Voltage window axis -->
        ${wire([[46, 174], [714, 174]])}
        <circle cx="112" cy="174" r="5.5" fill="var(--sch-ok)"/>${txt(112, 156, "13.2V max", "sch-ok-t", "middle")}
        <circle cx="246" cy="174" r="5.5" fill="var(--sch-accent)"/>${txt(246, 156, "VRWM (15V)", "sch-hi", "middle")}
        <circle cx="386" cy="174" r="5.5" fill="var(--sch-warn)"/>${txt(386, 156, "VBR (16.7V)", "sch-warn-t", "middle")}
        <circle cx="526" cy="174" r="5.5" fill="#f97316"/>${txt(526, 156, "VC (22V)", "sch-warn-t", "middle")}
        <circle cx="658" cy="174" r="5.5" fill="var(--sch-danger)"/>${txt(658, 156, "IC上限 24V", "sch-bad-t", "middle")}
        ${txt(380, 200, "严格不等式：Vwork_max  &lt;  VRWM  &lt;  VBR  &lt;  VC  &lt;  IC_AbsMax", "sch-tm", "middle")}
      `)
    },

    bjt_switch: {
      title: "NPN 三极管 (MMBT3904) 深度饱和驱动 12V/100mA 继电器完整电路（含续流保护位）",
      ref: "onsemi MMBT3904",
      svg: sheet(760, 255, "onsemi MMBT3904", "W2-BJT", `
        ${vcc(392, 34, "+12V_RELAY")}
        ${wire([[392, 34], [392, 46]], "sch-pwr")}
        ${dot(392, 44)}
        <!-- Dashed Relay Package with Real Coil Symbol -->
        <rect x="352" y="50" width="98" height="72" rx="6" class="sch-panel" stroke-dasharray="5,3"/>
        ${txt(360, 64, "K1 继电器", "sch-pin")}
        ${wire([[392, 46], [392, 68]])}
        ${indV(392, 86, "120Ω/100mA", "right")}
        ${wire([[392, 104], [392, 144]])}
        ${dot(392, 130)}

        <!-- Missing Flyback Diode Slot -->
        ${wire([[392, 44], [520, 44], [520, 66]], "sch-warn-w", 'stroke-dasharray="4,3"')}
        ${wire([[392, 130], [520, 130], [520, 108]], "sch-warn-w", 'stroke-dasharray="4,3"')}
        <rect x="480" y="66" width="188" height="42" rx="6" fill="rgba(220,38,38,0.07)" stroke="var(--sch-danger)" stroke-dasharray="4,3"/>
        ${txt(574, 84, "第 (2) 问：必须并联什么器件?", "sch-bad-t", "middle")}
        ${txt(574, 100, "(如 1N4148 / SS14，方向怎么接?)", "sch-tm", "middle")}

        <!-- NPN Q1 -->
        ${npn(382, 166, "Q1 MMBT3904 (hFE≥100)")}
        ${wire([[392, 188], [392, 210]])}
        ${gnd(392, 210, "GND")}

        <!-- MCU + Rb + R_pd -->
        <rect x="46" y="148" width="102" height="36" rx="5" class="sch-box"/>
        ${txt(97, 164, "MCU GPIO", "sch-hi", "middle")} ${txt(97, 178, "0 / 3.3V", "sch-pin", "middle")}
        ${wire([[148, 166], [216, 166]], "sch-sig")}
        ${resH(238, 166, "Rb = ?", "Vbe≈0.7V")}
        ${wire([[260, 166], [364, 166]], "sch-sig")}
        ${dot(304, 166)}
        ${wire([[304, 166], [304, 176]])}
        ${resV(304, 198, "Rpd 10k", "left")}
        ${wire([[304, 220], [304, 224]])} ${gnd(304, 218)}
      `)
    },

    miller_waveform: {
      title: "MOSFET 栅极驱动回路（左）& 开通瞬态 Vgs 米勒平台与 Vds·Id 损耗交叠（右）",
      ref: "TI SLUA618A",
      svg: sheet(760, 250, "TI SLUA618A (Miller)", "W2-MIL", `
        <!-- Left: Gate Drive with Slow-On / Fast-Off Diode -->
        <rect x="18" y="24" width="240" height="196" rx="6" class="sch-panel"/>
        ${txt(30, 44, "经典驱动：慢开快关网络", "sch-hi")}
        <rect x="30" y="106" width="56" height="34" rx="4" class="sch-box"/>
        ${txt(58, 127, "DRV", "sch-hi", "middle")}
        ${wire([[86, 123], [116, 123]], "sch-sig")}
        ${dot(104, 123)}
        ${resH(138, 123, "Rg_on")}
        ${wire([[160, 123], [186, 123]], "sch-sig")}
        ${dot(174, 123)}
        <!-- Parallel fast-off diode (pointing left towards DRV) -->
        ${wire([[104, 123], [104, 82], [122, 82]])}
        <g class="sch-diode">
          <line x1="122" y1="82" x2="154" y2="82"/>
          <polygon points="132,82 144,76 144,88" class="sch-diode-fill"/>
          <line x1="132" y1="76" x2="132" y2="88" stroke-width="2"/>
        </g>
        ${wire([[154, 82], [174, 82], [174, 123]])}
        ${txt(138, 70, "D_off (快关)", "sch-tm", "middle")}
        ${nmos(208, 123, "Q1", true)}
        ${wire([[219, 145], [219, 184]])} ${gnd(219, 184)}
        ${wire([[219, 101], [219, 76]])} ${txt(219, 68, "48V/10A", "sch-pin", "middle")}

        <!-- Right: Miller Plateau Scope Trace -->
        <rect x="274" y="24" width="468" height="196" rx="6" class="sch-panel"/>
        <rect x="444" y="34" width="128" height="162" fill="rgba(220,38,38,0.12)" stroke="var(--sch-danger)" stroke-dasharray="4,3"/>
        ${txt(508, 50, "米勒平台 (高损耗区)", "sch-bad-t", "middle")}
        <path d="M294,110 L374,110 L444,78 L572,78 L636,48 L724,48" class="sch-sig" stroke-width="2.5"/>
        ${txt(302, 66, "Vgs (0→12V)", "sch-hi")}
        <path d="M294,132 L444,132 L572,188 L724,188" class="sch-warn-w" stroke-width="2.3"/>
        ${txt(302, 148, "Vds (48V→0V)", "sch-warn-t")}
        <path d="M294,188 L394,188 L444,136 L724,136" class="sch-ok-w" stroke-width="2.3"/>
        ${txt(638, 128, "Id (0→10A)", "sch-ok-t")}
        ${txt(508, 212, "平台期间驱动电流全在给 Cgd 充电，Vds 与 Id 同时很大！", "sch-tm", "middle")}
      `)
    },

    pmos_softstart: {
      title: "12V 入口 PMOS 防反接 (D接输入, S接后级) + 稳压管钳位 + Cgs 缓启动完整电路",
      ref: "AO3401A / SOA Guide",
      svg: sheet(760, 245, "PMOS Reverse &amp; SoftStart", "W2-REV", `
        ${txt(26, 78, "VIN ±12V", "sch-hi")}
        ${wire([[94, 74], [250, 74]], "sch-pwr")}
        ${pmosHoriz(276, 84, "Q1 PMOS (体二极管 D → S)")}
        ${wire([[302, 74], [612, 74]], "sch-pwr")}
        ${netFlag(612, 74, "VOUT_12V", "right", "sch-ok-t")}

        <!-- Gate Pull-down R1 -->
        ${wire([[276, 106], [276, 134]])}
        ${dot(276, 128)}
        ${resV(276, 156, "R1 100kΩ", "left")}
        ${wire([[276, 178], [276, 198]])} ${gnd(276, 198)}

        <!-- G-S Zener D1 + Soft-Start Cap C1 -->
        ${dot(386, 74)} ${dot(472, 74)}
        ${wire([[276, 128], [472, 128]])}
        ${dot(386, 128)}
        ${wire([[386, 128], [386, 114]])}
        ${diodeUp(386, 100, "zener", "D1 12V", "right")}
        ${wire([[386, 86], [386, 74]])}
        ${wire([[472, 128], [472, 116]])}
        ${capV(472, 101, "C_ss 100nF", "right", "缓启动")}
        ${wire([[472, 86], [472, 74]])}

        <!-- Heavy Load Cap 1000uF -->
        ${dot(566, 74)}
        ${wire([[566, 74], [566, 118]])}
        ${polCapV(566, 133, "C_load", "right", "1000uF")}
        ${wire([[566, 148], [566, 198]])} ${gnd(566, 198)}
      `)
    },

    opamp_diff: {
      title: "24V 高端 10mΩ 采样 + 普通 5V 运放四电阻差分放大电路（揭示共模与 1% 电阻失配坑）",
      ref: "TI INA240 / SLOD006",
      svg: sheet(760, 250, "TI INA240 / SLOD006", "W3-DIFF", `
        ${vcc(48, 44, "24V_BUS")}
        ${wire([[48, 44], [148, 44]], "sch-pwr")}
        ${resH(170, 44, "Rs 10mΩ", "5A → ΔV=50mV")}
        ${wire([[192, 44], [304, 44]], "sch-pwr")}
        ${netFlag(304, 44, "TO LOAD 5A", "right", "sch-t")}
        ${dot(120, 44)} ${dot(220, 44)}

        <!-- Inverting Path R1(10k) & Feedback R2(200k) -->
        ${wire([[220, 44], [220, 114], [272, 114]])}
        ${resH(294, 114, "R1 10k(1%)")}
        ${wire([[316, 114], [430, 114]])}
        ${dot(384, 114)}
        ${wire([[384, 114], [384, 70], [442, 70]])}
        ${resH(464, 70, "R2 200k(1%)")}
        ${wire([[486, 70], [534, 70], [534, 127]])} ${dot(534, 127)}

        <!-- Non-Inverting Path R3(10k) & R4(200k) -->
        ${wire([[120, 44], [120, 140], [272, 140]])}
        ${resH(294, 140, "R3 10k(1%)")}
        ${wire([[316, 140], [430, 140]])}
        ${dot(384, 140)}
        ${wire([[384, 140], [384, 158]])}
        ${resV(384, 180, "R4 200k(1%)", "left")}
        ${wire([[384, 202], [384, 212]])} ${gnd(384, 212)}

        ${opamp(430, 127, true, "U1", "5V!", "GND")}
        ${wire([[488, 127], [608, 127]], "sch-sig")}
        ${netFlag(608, 127, "VOUT", "right", "sch-hi")}
        ${txt(570, 96, "⚠️ 24V 共模 × 1% 电阻失配", "sch-bad-t")}
        ${txt(570, 114, "CMRR 暴跌至 ~34dB!", "sch-bad-t")}
      `)
    },

    hysteresis_comp: {
      title: "反相滞回比较器（施密特触发器，正反馈 R2 形成 VTH=2.75V / VTL=2.25V 迟滞防抖）",
      ref: "TI Circuit Cookbook",
      svg: sheet(760, 240, "TI Hysteresis Cookbook", "W3-HYST", `
        ${netFlag(102, 82, "VIN (含纹波)", "left", "sch-hi")}
        ${wire([[102, 82], [296, 82]])}

        ${netFlag(92, 108, "Vref 2.5V", "left", "sch-t")}
        ${wire([[92, 108], [154, 108]])}
        ${resH(176, 108, "R1 10kΩ")}
        ${wire([[198, 108], [296, 108]])}
        ${dot(256, 108)}

        ${opamp(296, 95, true, "COMP", "5V", "GND")}
        ${wire([[354, 95], [472, 95]], "sch-sig")}
        ${dot(428, 95)}
        ${netFlag(472, 95, "VOUT (0/5V)", "right", "sch-hi")}

        ${wire([[256, 108], [256, 174], [322, 174]], "sch-ok-w")}
        ${resH(344, 174, "R2 90kΩ (正反馈)")}
        ${wire([[366, 174], [428, 174], [428, 95]], "sch-ok-w")}

        <!-- Mini Hysteresis Transfer Loop on Right -->
        <rect x="572" y="34" width="166" height="162" rx="6" class="sch-panel"/>
        ${txt(655, 52, "迟滞翻转窗口 ΔV=0.5V", "sch-ok-t", "middle")}
        ${wire([[592, 168], [724, 168]])} ${wire([[598, 66], [598, 174]])}
        ${wire([[602, 86], [682, 86], [682, 158], [718, 158]], "sch-sig")}
        ${wire([[682, 158], [634, 158], [634, 86]], "sch-ok-w")}
        ${txt(634, 184, "VTL", "sch-pin", "middle")} ${txt(682, 184, "VTH", "sch-pin", "middle")}
      `)
    },

    opamp_capload: {
      title: "运放单位增益跟随器直驱 10uF 容性负载（内部 Ro 与 CL 构成额外极点引发自激）",
      ref: "TI SLOD006",
      svg: sheet(760, 225, "TI SLOD006 (Cap Load)", "W3-CAP", `
        ${netFlag(90, 114, "VREF 2.5V", "left", "sch-hi")}
        ${wire([[90, 114], [190, 114]])}
        ${opamp(190, 101, true, "U1 G=1", "5V", "GND")}
        ${wire([[248, 101], [272, 101]])}
        ${resH(294, 101, "内部 Ro≈50Ω", "开环输出阻")}
        ${wire([[316, 101], [472, 101]], "sch-sig")}
        ${dot(358, 101)} ${dot(428, 101)}
        ${wire([[358, 101], [358, 42], [156, 42], [156, 88], [190, 88]])}
        ${wire([[428, 101], [428, 128]])}
        ${capV(428, 143, "CL = 10uF", "right", "陶瓷大容性负载")}
        ${wire([[428, 158], [428, 180]])} ${gnd(428, 180)}

        <!-- Ringing oscillation scope trace -->
        <rect x="526" y="42" width="210" height="126" rx="6" class="sch-panel"/>
        ${txt(631, 62, "输出端剧烈自激振荡!", "sch-bad-t", "middle")}
        <path d="M544,114 q11,-34 22,0 q11,34 22,0 q11,-34 22,0 q11,34 22,0 q11,-34 22,0 q11,34 22,0 q11,-34 22,0" fill="none" stroke="var(--sch-danger)" stroke-width="2.2"/>
        ${txt(631, 156, "解法：串隔离电阻 Riso / 双反馈", "sch-ok-t", "middle")}
      `)
    },

    ldo_thermal: {
      title: "AMS1117-3.3 完整典型电路（12V → 3.3V / 200mA 结温核算与输出电容 ESR 稳定性）",
      ref: "AMS1117 / TI SLVA079",
      svg: sheet(760, 225, "AMS1117 / TI SLVA079", "W4-LDO", `
        ${vcc(56, 82, "VIN +12V")}
        ${wire([[56, 82], [234, 82]], "sch-pwr")}
        ${dot(132, 82)}
        ${wire([[132, 82], [132, 108]])}
        ${capV(132, 123, "C1 10uF", "left", "25V")}
        ${wire([[132, 138], [132, 174]])}

        <!-- AMS1117 3-Pin IC -->
        <rect x="234" y="46" width="174" height="74" rx="6" fill="rgba(220,38,38,0.08)" stroke="var(--sch-danger)" stroke-width="2"/>
        ${txt(244, 86, "3:IN", "sch-pin")} ${txt(398, 86, "2:OUT", "sch-pin", "end")} ${txt(321, 114, "1:GND", "sch-pin", "middle")}
        ${txt(321, 68, "U1: AMS1117-3.3", "sch-bad-t", "middle")}
        ${txt(321, 90, "RθJA=90℃/W", "sch-t", "middle")}
        ${wire([[321, 120], [321, 174]])}

        ${wire([[408, 82], [608, 82]], "sch-sig")}
        ${dot(498, 82)}
        ${wire([[498, 82], [498, 108]])}
        ${polCapV(498, 123, "C2 22uF", "right", "钽电容 (需ESR稳环!)")}
        ${wire([[498, 138], [498, 174]])}
        ${netFlag(608, 82, "3.3V / 200mA", "right", "sch-hi")}

        ${wire([[112, 174], [520, 174]], "sch-gnd-w")}
        ${dot(132, 174)} ${dot(321, 174)} ${dot(498, 174)}
        ${gnd(321, 174, "GND")}
      `)
    },

    level_shift: {
      title: "3.3V 直连 Zynq 1.8V Bank 的内部 ESD 钳位反灌路径（左）& 单 NMOS 电平转换示意（右）",
      ref: "Xilinx DS187 / NXP AN10441",
      svg: sheet(760, 235, "Xilinx DS187 / AN10441", "W5-LVL", `
        <!-- Left: 3.3V -> 1.8V ESD Clamp Injection -->
        <rect x="20" y="54" width="112" height="106" rx="6" class="sch-box"/>
        ${txt(76, 98, "3.3V 外设", "sch-hi", "middle")} ${txt(76, 118, "TX = 3.3V", "sch-warn-t", "middle")}
        ${wire([[132, 106], [238, 106]], "sch-warn-w", 'marker-end="url(#arr-warn)"')}
        ${txt(185, 94, "大反灌电流!", "sch-bad-t", "middle")}

        <rect x="242" y="24" width="222" height="168" rx="6" class="sch-panel"/>
        ${txt(353, 44, "Zynq 1.8V Bank (最大 2.3V)", "sch-hi", "middle")}
        ${vcc(302, 68, "VCCO 1.8V")}
        ${wire([[242, 106], [372, 106]])}
        ${dot(302, 106)}
        ${wire([[302, 106], [302, 98]])}
        ${diodeUp(302, 84, "std", "ESD 导通!", "right")}
        ${wire([[302, 70], [302, 68]])}
        <rect x="372" y="88" width="76" height="36" rx="4" class="sch-box"/>
        ${txt(410, 110, "输入级", "sch-t", "middle")}
        ${txt(353, 176, "抬高 1.8V 轨 / 烧毁 ESD", "sch-bad-t", "middle")}

        <!-- Right: Single-NMOS Bidirectional Level Shifter (I2C only!) -->
        <rect x="484" y="24" width="256" height="168" rx="6" class="sch-panel"/>
        ${txt(612, 44, "单 NMOS 双向转换 (仅低速 I2C)", "sch-ok-t", "middle")}
        ${vcc(554, 72, "1.8V")} ${vcc(674, 72, "3.3V")}
        ${resV(554, 96, "R1", "left")} ${resV(674, 96, "R2", "right")}
        ${wire([[508, 128], [590, 128]])} ${dot(554, 128)}
        ${wire([[638, 128], [722, 128]])} ${dot(674, 128)}
        ${nmosHoriz(614, 138, "Q1 BSS138")}
        ${wire([[614, 156], [614, 174], [554, 174], [554, 72]], "sch-sig", 'opacity="0.5"')}
        ${txt(612, 184, "高速 50MHz SPI 请用推挽 74AVC4T245", "sch-pin", "middle")}
      `)
    },

    timing_diagram: {
      title: "同频双触发器 FF1 → 组合逻辑 → FF2 时序路径（左）& Setup / Hold 波形窗口（右）",
      ref: "Xilinx UG949",
      svg: sheet(760, 235, "Xilinx UG949 (STA)", "W5-STA", `
        <rect x="28" y="42" width="84" height="62" rx="6" class="sch-box"/>
        ${txt(70, 68, "FF1", "sch-hi", "middle")} ${txt(70, 88, "Tco=1.5ns", "sch-pin", "middle")}
        ${wire([[112, 72], [176, 72]], "sch-sig", 'marker-end="url(#arr-sig)"')}
        <rect x="180" y="50" width="134" height="44" rx="6" class="sch-panel"/>
        ${txt(247, 76, "Comb (Tcomb)", "sch-t", "middle")}
        ${wire([[314, 72], [376, 72]], "sch-sig", 'marker-end="url(#arr-sig)"')}
        <rect x="380" y="42" width="96" height="62" rx="6" class="sch-box"/>
        ${txt(428, 64, "FF2", "sch-ok-t", "middle")} ${txt(428, 80, "Tsu=1.0ns", "sch-pin", "middle")} ${txt(428, 95, "Th=0.5ns", "sch-pin", "middle")}

        ${wire([[70, 104], [70, 154], [428, 154], [428, 104]], "sch-warn-w")}
        <rect x="188" y="138" width="122" height="28" rx="4" class="sch-box"/>
        ${txt(249, 156, "Tskew = +0.3ns", "sch-warn-t", "middle")}
        ${txt(249, 188, "时钟周期 T = 10ns (100MHz)", "sch-tm", "middle")}

        <!-- Right: Waveform -->
        <rect x="502" y="24" width="238" height="178" rx="6" class="sch-panel"/>
        ${txt(621, 44, "FF2 采样窗口 (Tsu + Th)", "sch-hi", "middle")}
        <rect x="614" y="60" width="38" height="114" fill="rgba(220,38,38,0.12)" stroke="var(--sch-danger)" stroke-dasharray="3,3"/>
        <polyline points="520,104 634,104 634,68 724,68" class="sch-warn-w"/>
        ${txt(524, 96, "CLK2", "sch-pin")}
        <polyline points="520,158 594,158 606,130 668,130 680,158 724,158" class="sch-ok-w"/>
        ${txt(524, 150, "D2", "sch-pin")}
        ${txt(622, 188, "Tsu", "sch-bad-t", "end")} ${txt(640, 188, "Th", "sch-bad-t")}
      `)
    },

    cmos_inv: {
      title: "标准 CMOS 反相器输入悬空 (Floating ≈ Vcc/2) → 上下管同时导通直通电流",
      ref: "TI SCBA004",
      svg: sheet(760, 240, "TI SCBA004 (Floating)", "W5-CMOS", `
        ${vcc(318, 36, "VCC 3.3V")}
        ${wire([[318, 36], [318, 48]], "sch-pwr")}
        ${pmos(307, 70, "Q1 PMOS (半导通)")}
        ${wire([[318, 92], [318, 128]])}
        ${dot(318, 110)}
        ${wire([[318, 110], [414, 110]], "sch-sig")}
        ${netFlag(414, 110, "OUT (随机震荡)", "right", "sch-warn-t")}
        ${nmos(307, 150, "Q2 NMOS (半导通)", false)}
        ${wire([[318, 172], [318, 192]])} ${gnd(318, 192, "GND")}

        ${wire([[190, 110], [250, 110], [250, 70], [285, 70]], "sch-warn-w")}
        ${wire([[250, 110], [250, 150], [285, 150]], "sch-warn-w")}
        ${dot(250, 110)}
        ${txt(108, 104, "悬空输入 (Floating)", "sch-bad-t", "middle")}
        ${txt(108, 124, "感应飘到 ≈ 1.65V", "sch-tm", "middle")}

        ${wire([[532, 48], [532, 182]], "sch-warn-w", 'stroke-dasharray="6,3" marker-end="url(#arr-warn)"')}
        ${txt(546, 108, "VCC → GND 穿通直通电流!", "sch-bad-t")}
        ${txt(546, 128, "待机功耗暴增 + 芯片异常发烫", "sch-tm")}
      `)
    },

    can_rs485: {
      title: "工业 RS-485 / CAN 100m 差分总线完整终端匹配与隔离示意（两端 120Ω）",
      ref: "TI SLLA272D",
      svg: sheet(760, 220, "TI SLLA272D (RS-485)", "W5-485", `
        ${wire([[92, 62], [668, 62]], "sch-sig")}
        ${wire([[92, 114], [668, 114]], "sch-accent2")}
        ${dot(92, 62)} ${dot(92, 114)} ${dot(668, 62)} ${dot(668, 114)}
        ${resV(92, 88, "RT1 120Ω", "left", "始端匹配")}
        ${resV(668, 88, "RT2 120Ω", "right", "末端匹配")}

        <rect x="196" y="140" width="96" height="44" rx="5" class="sch-box"/>
        ${txt(244, 160, "Node 1", "sch-hi", "middle")} ${txt(244, 176, "隔离收发器", "sch-pin", "middle")}
        <rect x="332" y="140" width="96" height="44" rx="5" class="sch-box"/>
        ${txt(380, 160, "Node 2", "sch-hi", "middle")} ${txt(380, 176, "无终端电阻", "sch-pin", "middle")}
        <rect x="468" y="140" width="96" height="44" rx="5" class="sch-box"/>
        ${txt(516, 160, "Node N", "sch-hi", "middle")} ${txt(516, 176, "共模−7~+12V", "sch-pin", "middle")}

        ${wire([[232, 140], [232, 62]])} ${wire([[256, 140], [256, 114]])}
        ${wire([[368, 140], [368, 62]])} ${wire([[392, 140], [392, 114]])}
        ${wire([[504, 140], [504, 62]])} ${wire([[528, 140], [528, 114]])}
        ${txt(380, 38, "120Ω 差分双绞线 A/B (或 CANH/CANL) · 远距离不同机柜须隔离防地电位差", "sch-hi", "middle")}
      `)
    },

    zynq_power_seq: {
      title: "Zynq-7020 官方上电时序链 (PG→EN 级联 + 上拉电阻) 与 PS_POR_B 监控复位",
      ref: "Xilinx DS187 / UG933",
      svg: sheet(760, 225, "Xilinx DS187 / UG933", "W5-SEQ", `
        <rect x="24" y="54" width="128" height="72" rx="6" class="sch-box"/>
        ${txt(88, 78, "U1 Buck #1", "sch-hi", "middle")} ${txt(88, 98, "1.0V VCCINT", "sch-t", "middle")} ${txt(88, 116, "PG1 (开漏)", "sch-pin", "middle")}
        ${wire([[152, 92], [214, 92]], "sch-ok-w", 'marker-end="url(#arr-ok)"')}
        ${dot(180, 92)} ${wire([[180, 92], [180, 74]])} ${resV(180, 52, "10k", "right")}

        <rect x="218" y="54" width="128" height="72" rx="6" class="sch-box"/>
        ${txt(282, 78, "U2 Buck #2", "sch-hi", "middle")} ${txt(282, 98, "1.8V VCCAUX", "sch-t", "middle")} ${txt(282, 116, "EN2 ← PG1", "sch-pin", "middle")}
        ${wire([[346, 92], [408, 92]], "sch-ok-w", 'marker-end="url(#arr-ok)"')}
        ${dot(374, 92)} ${wire([[374, 92], [374, 74]])} ${resV(374, 52, "10k", "right")}

        <rect x="412" y="54" width="132" height="72" rx="6" class="sch-box"/>
        ${txt(478, 78, "U3 Buck #3", "sch-warn-t", "middle")} ${txt(478, 98, "1.5V DDR / 3.3V", "sch-t", "middle")} ${txt(478, 116, "EN3 ← PG2", "sch-pin", "middle")}
        ${wire([[544, 92], [600, 92]], "sch-ok-w", 'marker-end="url(#arr-ok)"')}

        <rect x="604" y="54" width="130" height="72" rx="6" class="sch-box"/>
        ${txt(669, 78, "U4 复位芯片", "sch-ok-t", "middle")} ${txt(669, 98, "TPS3808", "sch-t", "middle")} ${txt(669, 116, "→ PS_POR_B", "sch-pin", "middle")}

        ${txt(380, 174, "严格时序爬升：1.0V 核电 → 1.8V 辅助 → 1.5V/3.3V IO → 延时释放 PS_POR_B 复位", "sch-tm", "middle")}
      `)
    },

    series_term: {
      title: "50Ω 高速时钟线源端串联端接完整电路（Rs=27Ω 紧靠 TX 焊盘实现 Ro + Rs ≈ Z0）",
      ref: "Bogatin SI / UG933",
      svg: sheet(760, 210, "Bogatin SI / UG933", "W6-TRM", `
        <rect x="30" y="50" width="132" height="74" rx="6" class="sch-box"/>
        ${txt(96, 76, "Zynq TX 驱动", "sch-hi", "middle")} ${txt(96, 96, "内阻 Ro ≈ 20Ω", "sch-t", "middle")} ${txt(96, 114, "Tr = 0.8ns", "sch-pin", "middle")}
        ${wire([[162, 87], [190, 87]])}
        ${resH(212, 87, "Rs 27Ω 0402", "紧靠 TX 引脚!")}
        ${wire([[234, 87], [268, 87]])}
        <rect x="268" y="73" width="290" height="28" rx="4" class="sch-panel"/>
        ${txt(413, 91, "PCB 微带传输线 Z0 = 50Ω (长度 12cm)", "sch-ok-t", "middle")}
        ${wire([[558, 87], [590, 87]])}
        <rect x="590" y="50" width="136" height="74" rx="6" class="sch-box"/>
        ${txt(658, 76, "PHY / Flash RX", "sch-hi", "middle")} ${txt(658, 96, "高阻 CMOS 输入", "sch-t", "middle")} ${txt(658, 114, "Cin ≈ 3pF", "sch-pin", "middle")}
        ${txt(380, 166, "从高阻 RX 全反射折返的波，回到源端被 Ro + Rs = 47Ω ≈ Z0 彻底吸收，无二次振铃！", "sch-tm", "middle")}
      `)
    },

    split_plane: {
      title: "6 层板高速走线跨参考平面分割缝隙 → 高频回流绕大圈引发阻抗突变与 EMI",
      ref: "Henry Ott EMC / Bogatin",
      svg: sheet(760, 235, "Ott EMC / Bogatin SI", "W6-SPL", `
        <rect x="44" y="34" width="302" height="126" rx="6" class="sch-panel"/>
        ${txt(62, 56, "L2 参考平面 A (DGND)", "sch-hi")}
        <rect x="394" y="34" width="320" height="126" rx="6" class="sch-panel"/>
        ${txt(412, 56, "L2 参考平面 B (被切开的 AGND / 电源)", "sch-ok-t")}
        ${txt(370, 122, "缝隙", "sch-bad-t", "middle")}

        ${wire([[84, 90], [672, 90]], "sch-warn-w", 'stroke-width="3.2" marker-end="url(#arr-sig)"')}
        ${txt(206, 78, "L1 顶层高速信号线 (125MHz, Tr=0.6ns)", "sch-warn-t")}

        ${wire([[672, 100], [404, 100], [404, 180], [336, 180], [336, 100], [84, 100]], "sch-warn-w", 'stroke-dasharray="6,4" marker-end="url(#arr-warn)"')}
        ${txt(380, 206, "最小电感回流被迫绕大圈 → 阻抗突变反射 + 大环路辐射天线 EMI + 串扰！", "sch-bad-t", "middle")}
      `)
    },

    ddr3_flyby: {
      title: "Zynq-7020 双颗 16-bit DDR3 (32-bit 位宽)：Fly-by 菊花链 + VTT (0.75V) 末端端接",
      ref: "Xilinx UG933 (DDR3)",
      svg: sheet(760, 240, "Xilinx UG933 (DDR3)", "W6-DDR3", `
        <rect x="26" y="34" width="126" height="154" rx="6" class="sch-box"/>
        ${txt(89, 98, "Zynq-7020", "sch-hi", "middle")}
        ${txt(89, 118, "PS DDR3 Ctrl", "sch-t", "middle")}
        ${txt(89, 138, "VDDQ = 1.5V", "sch-pin", "middle")}

        <!-- Fly-by ADD/CMD/CTRL/CLK -->
        ${wire([[152, 60], [584, 60]], "sch-warn-w")}
        ${txt(354, 48, "ADD / CMD / CTRL / CLK (Fly-by 极短 Stub 菊花链)", "sch-warn-t", "middle")}
        ${dot(286, 60)} ${dot(462, 60)}
        ${wire([[286, 60], [286, 86]], "sch-warn-w")}
        ${wire([[462, 60], [462, 86]], "sch-warn-w")}

        <!-- Rtt to VTT 0.75V -->
        ${resH(606, 60, "Rtt 40~50Ω")}
        ${wire([[628, 60], [678, 60]], "sch-pwr")}
        ${vcc(678, 60, "VTT 0.75V")}
        ${dot(678, 60)} ${wire([[678, 60], [678, 88]])} ${capV(678, 103, "C_vtt", "right", "0.1uF")}
        ${wire([[678, 118], [678, 130]])} ${gnd(678, 130)}

        <!-- Two DDR3 ICs -->
        <rect x="228" y="86" width="116" height="58" rx="5" class="sch-box"/>
        ${txt(286, 110, "U2: DDR3 #1", "sch-ok-t", "middle")} ${txt(286, 128, "DQ[15:0] (Lane 0/1)", "sch-pin", "middle")}
        <rect x="404" y="86" width="116" height="58" rx="5" class="sch-box"/>
        ${txt(462, 110, "U3: DDR3 #2", "sch-ok-t", "middle")} ${txt(462, 128, "DQ[31:16] (Lane 2/3)", "sch-pin", "middle")}

        <!-- Point-to-Point Byte Lanes -->
        ${wire([[152, 160], [286, 160], [286, 144]], "sch-sig")}
        ${wire([[152, 174], [462, 174], [462, 144]], "sch-accent2")}
        ${txt(380, 204, "等长铁律：每组 8×DQ + DM 严格跟本组 DQS 等长；ADD/CMD/CTRL 以差分 CLK 为基准等长", "sch-tm", "middle")}
      `)
    }
  };

  window.renderSchematic = function renderSchematic(key) {
    const item = SCHEMATICS[key];
    if (!item) return "";
    return `
      <div class="schematic-box" data-sch-key="${key}">
        <div class="schematic-caption">
          <span>原理图 · ${item.title}</span>
          <button type="button" class="btn-zoom-sch" data-zoom-sch="${key}">🔍 放大看图</button>
        </div>
        <div class="schematic-canvas">${item.svg}</div>
      </div>`;
  };

  window.getSchematicData = function getSchematicData(key) {
    return SCHEMATICS[key] || null;
  };
})();
