/**
 * Interactive real-time hardware physics simulators (Canvas-based, zero dependencies):
 * 1. Buck Converter Waveform & Inductor/Ripple Calculator
 * 2. MLCC Impedance Bode Plot & Parallel Anti-Resonance Visualizer
 * 3. I2C Pull-up Resistor Rise Time & Sink Current Trade-off Lab
 */

function setupCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(320, Math.floor(rect.width));
  const h = Math.max(240, Math.floor(rect.height));
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

window.renderLabsView = function renderLabsView(container) {
  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">工程交互实验室（用波形建立电路直觉）</h1>
        <p class="page-desc">拖动滑块直接观察真实物理公式与波形变化，直击你 81 路功率板和 Zynq-7020 核心板的高频考点。</p>
      </div>
    </div>

    <div class="filter-bar" id="lab-tabs">
      <button class="filter-pill active" data-lab="buck">⚡ Buck 开关电源波形与纹波</button>
      <button class="filter-pill" data-lab="mlcc">📉 MLCC 阻抗曲线与并联反谐振</button>
      <button class="filter-pill" data-lab="i2c">🔌 I2C 上拉电阻上升沿权衡器</button>
    </div>

    <div id="lab-stage"></div>
  `;

  let activeLab = "buck";
  const stage = container.querySelector("#lab-stage");
  const tabs = container.querySelectorAll("#lab-tabs .filter-pill");

  function mount(lab) {
    activeLab = lab;
    tabs.forEach((b) => b.classList.toggle("active", b.dataset.lab === lab));
    if (lab === "buck") mountBuckLab(stage);
    else if (lab === "mlcc") mountMlccLab(stage);
    else mountI2cLab(stage);
  }

  tabs.forEach((b) => b.addEventListener("click", () => mount(b.dataset.lab)));
  mount(activeLab);
};

/* ---------------- LAB 1: BUCK CONVERTER ---------------- */
function mountBuckLab(stage) {
  stage.innerHTML = `
    <div class="sim-grid">
      <div class="card">
        <div class="card-title">Buck 参数调节 <span class="badge badge-blue">81路功率板直通</span></div>
        <div class="slider-row">
          <div class="slider-head"><span>输入电压 Vin</span><span class="slider-val" id="b-vin-v">12.0 V</span></div>
          <input type="range" id="b-vin" min="5" max="48" step="0.5" value="12">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>输出电压 Vout</span><span class="slider-val" id="b-vout-v">3.3 V</span></div>
          <input type="range" id="b-vout" min="1.0" max="24" step="0.1" value="3.3">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>负载电流 Iout</span><span class="slider-val" id="b-iout-v">3.0 A</span></div>
          <input type="range" id="b-iout" min="0.1" max="10" step="0.1" value="3.0">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>开关频率 fsw</span><span class="slider-val" id="b-fsw-v">500 kHz</span></div>
          <input type="range" id="b-fsw" min="100" max="2000" step="50" value="500">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>电感量 L</span><span class="slider-val" id="b-l-v">4.7 uH</span></div>
          <input type="range" id="b-l" min="1" max="33" step="0.5" value="4.7">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>输出电容有效容值 Cout</span><span class="slider-val" id="b-c-v">22 uF</span></div>
          <input type="range" id="b-c" min="4.7" max="220" step="1" value="22">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>输出电容 ESR</span><span class="slider-val" id="b-esr-v">10 mΩ</span></div>
          <input type="range" id="b-esr" min="1" max="150" step="1" value="10">
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;margin-top:8px;cursor:pointer;">
          <input type="checkbox" id="b-async" checked style="width:auto;">
          <span>异步模式（下管二极管，允许进入 DCM 断续）</span>
        </label>
      </div>

      <div class="card">
        <div class="card-title">
          <span>实时示波器波形：电感电流 iL(t) & 输出纹波 ΔVout(t)</span>
          <span class="badge" id="b-mode-badge">CCM</span>
        </div>
        <canvas id="buck-canvas" class="sim-canvas"></canvas>
        <div class="metric-strip" id="buck-metrics"></div>
      </div>
    </div>
  `;

  const ids = ["b-vin", "b-vout", "b-iout", "b-fsw", "b-l", "b-c", "b-esr", "b-async"];
  function update() {
    let vin = parseFloat(document.getElementById("b-vin").value);
    let vout = parseFloat(document.getElementById("b-vout").value);
    if (vout >= vin - 0.3) {
      vout = Math.max(0.8, vin - 0.5);
      document.getElementById("b-vout").value = vout.toFixed(1);
    }
    const iout = parseFloat(document.getElementById("b-iout").value);
    const fswK = parseFloat(document.getElementById("b-fsw").value);
    const lUh = parseFloat(document.getElementById("b-l").value);
    const cUf = parseFloat(document.getElementById("b-c").value);
    const esrMo = parseFloat(document.getElementById("b-esr").value);
    const isAsync = document.getElementById("b-async").checked;

    document.getElementById("b-vin-v").textContent = `${vin.toFixed(1)} V`;
    document.getElementById("b-vout-v").textContent = `${vout.toFixed(1)} V`;
    document.getElementById("b-iout-v").textContent = `${iout.toFixed(1)} A`;
    document.getElementById("b-fsw-v").textContent = `${fswK} kHz`;
    document.getElementById("b-l-v").textContent = `${lUh.toFixed(1)} uH`;
    document.getElementById("b-c-v").textContent = `${cUf.toFixed(0)} uF`;
    document.getElementById("b-esr-v").textContent = `${esrMo} mΩ`;

    const fsw = fswK * 1e3;
    const T = 1 / fsw;
    const L = lUh * 1e-6;
    const C = cUf * 1e-6;
    const ESR = esrMo * 1e-3;

    const Dccm = vout / vin;
    const dIL_ccm = (vout * (1 - Dccm)) / (fsw * L);
    const iCrit = dIL_ccm / 2;
    const isDCM = isAsync && iout < iCrit;

    let D = Dccm, D2 = 1 - Dccm, iPeak, iValley, dIL;
    if (!isDCM) {
      dIL = dIL_ccm;
      iPeak = iout + dIL / 2;
      iValley = iout - dIL / 2;
    } else {
      // Exact DCM Buck: Iout = 0.5 * Ipeak * (D + D2), D2 = D*(Vin-Vout)/Vout
      // => D = sqrt(2 * L * fsw * Iout * Vout / (Vin * (Vin - Vout)))
      D = Math.sqrt((2 * L * fsw * iout * vout) / (vin * (vin - vout)));
      D2 = D * (vin - vout) / vout;
      iPeak = ((vin - vout) * D * T) / L;
      iValley = 0;
      dIL = iPeak;
    }

    const rRatio = iout > 0 ? (dIL / iout) * 100 : 0;
    const dV_esr = dIL * ESR * 1000; // mV
    const dV_cap = (dIL / (8 * fsw * C)) * 1000; // mV
    const dV_tot = Math.sqrt(dV_esr * dV_esr + dV_cap * dV_cap);
    const recIsat = iPeak * 1.3;

    const badge = document.getElementById("b-mode-badge");
    badge.textContent = isDCM ? "DCM 断续模式 (注意环路增益变化)" : "CCM 连续导通模式";
    badge.className = `badge ${isDCM ? "badge-amber" : "badge-green"}`;

    document.getElementById("buck-metrics").innerHTML = `
      <div class="metric-tile"><div class="k">实际占空比 D</div><div class="v">${(D * 100).toFixed(1)}%</div></div>
      <div class="metric-tile"><div class="k">纹波电流 ΔIL (占比 r)</div><div class="v">${dIL.toFixed(2)} A <span style="font-size:11px;color:var(--text-dim)">(${rRatio.toFixed(0)}%)</span></div></div>
      <div class="metric-tile"><div class="k">电感峰值 / 建议 Isat</div><div class="v">${iPeak.toFixed(2)} A / <span style="color:var(--warn)">≥${recIsat.toFixed(1)}A</span></div></div>
      <div class="metric-tile"><div class="k">CCM/DCM 临界电流</div><div class="v">${iCrit.toFixed(2)} A</div></div>
      <div class="metric-tile"><div class="k">ESR 纹波 / 容值纹波</div><div class="v">${dV_esr.toFixed(1)} / ${dV_cap.toFixed(1)} mV</div></div>
      <div class="metric-tile"><div class="k">合成输出纹波 ≈</div><div class="v" style="color:${dV_tot > 50 ? "var(--danger)" : "var(--success)"}">${dV_tot.toFixed(1)} mVpp</div></div>
    `;

    const canvas = document.getElementById("buck-canvas");
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = "#162238";
    ctx.lineWidth = 1;
    for (let x = 44; x < w - 16; x += (w - 60) / 8) {
      ctx.beginPath(); ctx.moveTo(x, 16); ctx.lineTo(x, h - 22); ctx.stroke();
    }
    for (let y = 24; y < h - 22; y += (h - 46) / 6) {
      ctx.beginPath(); ctx.moveTo(44, y); ctx.lineTo(w - 16, y); ctx.stroke();
    }

    // Channel 1 (top half): Inductor current iL(t) over 3 cycles
    const top0 = 26, topH = (h - 70) * 0.52;
    const iMaxPlot = Math.max(1, iPeak * 1.25);
    const iMinPlot = Math.min(0, iValley - 0.5);
    const mapY1 = (val) => top0 + topH - ((val - iMinPlot) / (iMaxPlot - iMinPlot)) * topH;

    // Zero line
    ctx.strokeStyle = "#334155";
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(44, mapY1(0)); ctx.lineTo(w - 16, mapY1(0)); ctx.stroke();
    ctx.setLineDash([]);

    // Draw iL(t)
    const cycles = 3;
    const plotW = w - 64;
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let c = 0; c < cycles; c++) {
      const x0 = 44 + (c / cycles) * plotW;
      const x1 = 44 + ((c + D) / cycles) * plotW;
      const x2 = 44 + ((c + Math.min(1, D + D2)) / cycles) * plotW;
      const x3 = 44 + ((c + 1) / cycles) * plotW;
      if (c === 0) ctx.moveTo(x0, mapY1(iValley));
      else ctx.lineTo(x0, mapY1(iValley));
      ctx.lineTo(x1, mapY1(iPeak));
      ctx.lineTo(x2, mapY1(iValley));
      if (x3 > x2) ctx.lineTo(x3, mapY1(iValley));
    }
    ctx.stroke();

    // Average line
    ctx.strokeStyle = "rgba(52, 211, 153, 0.7)";
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(44, mapY1(iout)); ctx.lineTo(w - 16, mapY1(iout)); ctx.stroke();
    ctx.setLineDash([]);

    // Channel 2 (bottom half): Output ripple AC waveform
    const bot0 = top0 + topH + 28, botH = (h - 70) * 0.44;
    const botMid = bot0 + botH / 2;
    ctx.strokeStyle = "#334155";
    ctx.beginPath(); ctx.moveTo(44, botMid); ctx.lineTo(w - 16, botMid); ctx.stroke();

    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const samples = 240;
    let maxAbs = 0.001;
    const vals = [];
    for (let i = 0; i <= samples; i++) {
      const ph = (i / samples) * cycles;
      const f = ph - Math.floor(ph);
      let il;
      if (f < D) il = iValley + (iPeak - iValley) * (f / D);
      else if (f < D + D2) il = iPeak - (iPeak - iValley) * ((f - D) / D2);
      else il = 0;
      const acI = il - iout;
      // Approximate combined ESR + integrated capacitive component
      const vEsr = acI * ESR * 1000;
      const vCap = -Math.cos(2 * Math.PI * f) * (dV_cap / 2);
      const v = vEsr + vCap;
      vals.push(v);
      maxAbs = Math.max(maxAbs, Math.abs(v));
    }
    for (let i = 0; i <= samples; i++) {
      const x = 44 + (i / samples) * plotW;
      const y = botMid - (vals[i] / (maxAbs * 1.25)) * (botH / 2);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Labels
    ctx.fillStyle = "#38bdf8";
    ctx.font = "12px Consolas, monospace";
    ctx.fillText(`CH1 iL(t): Peak=${iPeak.toFixed(2)}A, Avg=${iout.toFixed(1)}A`, 52, 20);
    ctx.fillStyle = "#fbbf24";
    ctx.fillText(`CH2 Vout AC 纹波: ≈${dV_tot.toFixed(1)}mVpp`, 52, bot0 - 8);
    ctx.fillStyle = "#64748b";
    ctx.fillText(`0A`, 14, mapY1(0) + 4);
    ctx.fillText(`3 个开关周期 (T = ${(T * 1e6).toFixed(2)} us)`, w - 220, h - 6);
  }

  ids.forEach((id) => document.getElementById(id).addEventListener("input", update));
  update();
}

/* ---------------- LAB 2: MLCC IMPEDANCE BODE ---------------- */
function mountMlccLab(stage) {
  stage.innerHTML = `
    <div class="sim-grid">
      <div class="card">
        <div class="card-title">双去耦电容参数 <span class="badge badge-blue">Zynq 去耦直通</span></div>
        <div class="slider-row">
          <div class="slider-head"><span>大电容 C1</span><span class="slider-val" id="m-c1-v">10 uF</span></div>
          <input type="range" id="m-c1" min="1" max="47" step="1" value="10">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>C1 寄生电感 ESL1 (封装越大越高)</span><span class="slider-val" id="m-l1-v">1.2 nH</span></div>
          <input type="range" id="m-l1" min="0.4" max="3.0" step="0.1" value="1.2">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>C1 ESR1</span><span class="slider-val" id="m-r1-v">15 mΩ</span></div>
          <input type="range" id="m-r1" min="3" max="100" step="1" value="15">
        </div>
        <hr style="border:none;border-top:1px solid var(--border);margin:12px 0;">
        <div class="slider-row">
          <div class="slider-head"><span>小电容 C2 (高频去耦)</span><span class="slider-val" id="m-c2-v">0.10 uF</span></div>
          <input type="range" id="m-c2" min="0.01" max="1.0" step="0.01" value="0.10">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>C2 寄生电感 ESL2 (0402/短过孔)</span><span class="slider-val" id="m-l2-v">0.5 nH</span></div>
          <input type="range" id="m-l2" min="0.2" max="2.0" step="0.1" value="0.5">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>C2 ESR2</span><span class="slider-val" id="m-r2-v">25 mΩ</span></div>
          <input type="range" id="m-r2" min="5" max="120" step="1" value="25">
        </div>
      </div>

      <div class="card">
        <div class="card-title">对数阻抗曲线 |Z(f)|：单电容 vs 并联（注意反谐振尖峰！）</div>
        <canvas id="mlcc-canvas" class="sim-canvas"></canvas>
        <div class="metric-strip" id="mlcc-metrics"></div>
      </div>
    </div>
  `;

  function cImpedance(f, C, L, R) {
    const w = 2 * Math.PI * f;
    return { re: R, im: w * L - 1 / (w * C) };
  }
  function cParallel(a, b) {
    const numRe = a.re * b.re - a.im * b.im;
    const numIm = a.re * b.im + a.im * b.re;
    const denRe = a.re + b.re;
    const denIm = a.im + b.im;
    const d2 = denRe * denRe + denIm * denIm;
    return { re: (numRe * denRe + numIm * denIm) / d2, im: (numIm * denRe - numRe * denIm) / d2 };
  }
  const cAbs = (z) => Math.hypot(z.re, z.im);

  function update() {
    const C1 = parseFloat(document.getElementById("m-c1").value) * 1e-6;
    const L1 = parseFloat(document.getElementById("m-l1").value) * 1e-9;
    const R1 = parseFloat(document.getElementById("m-r1").value) * 1e-3;
    const C2 = parseFloat(document.getElementById("m-c2").value) * 1e-6;
    const L2 = parseFloat(document.getElementById("m-l2").value) * 1e-9;
    const R2 = parseFloat(document.getElementById("m-r2").value) * 1e-3;

    document.getElementById("m-c1-v").textContent = `${(C1 * 1e6).toFixed(0)} uF`;
    document.getElementById("m-l1-v").textContent = `${(L1 * 1e9).toFixed(1)} nH`;
    document.getElementById("m-r1-v").textContent = `${(R1 * 1e3).toFixed(0)} mΩ`;
    document.getElementById("m-c2-v").textContent = `${(C2 * 1e6).toFixed(2)} uF`;
    document.getElementById("m-l2-v").textContent = `${(L2 * 1e9).toFixed(1)} nH`;
    document.getElementById("m-r2-v").textContent = `${(R2 * 1e3).toFixed(0)} mΩ`;

    const srf1 = 1 / (2 * Math.PI * Math.sqrt(L1 * C1));
    const srf2 = 1 / (2 * Math.PI * Math.sqrt(L2 * C2));
    // Anti-resonance approx between SRF1 & SRF2 where L1 resonates with C2
    const fAnti = 1 / (2 * Math.PI * Math.sqrt((L1 + L2) * ((C1 * C2) / (C1 + C2))));

    const canvas = document.getElementById("mlcc-canvas");
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);

    const padL = 52, padR = 20, padT = 28, padB = 34;
    const pw = w - padL - padR, ph = h - padT - padB;
    const fMin = 1e4, fMax = 1e9;
    const zMin = 1e-3, zMax = 1e2;

    const xMap = (f) => padL + ((Math.log10(f) - Math.log10(fMin)) / (Math.log10(fMax) - Math.log10(fMin))) * pw;
    const yMap = (z) => padT + ph - ((Math.log10(Math.max(zMin, Math.min(zMax, z))) - Math.log10(zMin)) / (Math.log10(zMax) - Math.log10(zMin))) * ph;

    // Grid
    ctx.strokeStyle = "#162238";
    ctx.fillStyle = "#64748b";
    ctx.font = "11px Consolas, monospace";
    for (let e = 4; e <= 9; e++) {
      const x = xMap(Math.pow(10, e));
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + ph); ctx.stroke();
      const lbl = e === 4 ? "10k" : e === 5 ? "100k" : e === 6 ? "1M" : e === 7 ? "10M" : e === 8 ? "100M" : "1G";
      ctx.fillText(lbl, x - 10, h - 12);
    }
    for (let e = -3; e <= 2; e++) {
      const y = yMap(Math.pow(10, e));
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + pw, y); ctx.stroke();
      const lbl = e === -3 ? "1mΩ" : e === -2 ? "10m" : e === -1 ? "0.1Ω" : e === 0 ? "1Ω" : e === 1 ? "10Ω" : "100Ω";
      ctx.fillText(lbl, 8, y + 4);
    }

    let peakZ = 0, peakF = fAnti;
    const N = 320;
    function plotCurve(fn, color, width, dash = []) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const f = Math.pow(10, 4 + (5 * i) / N);
        const z = fn(f);
        if (color === "#34d399" && f > srf1 && f < srf2 && z > peakZ) {
          peakZ = z; peakF = f;
        }
        const x = xMap(f), y = yMap(z);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    plotCurve((f) => cAbs(cImpedance(f, C1, L1, R1)), "#38bdf8", 1.7, [5, 4]);
    plotCurve((f) => cAbs(cImpedance(f, C2, L2, R2)), "#fbbf24", 1.7, [5, 4]);
    plotCurve((f) => cAbs(cParallel(cImpedance(f, C1, L1, R1), cImpedance(f, C2, L2, R2))), "#34d399", 2.6);

    // Legend
    ctx.fillStyle = "#38bdf8"; ctx.fillText("--- C1 单颗", padL + 8, 18);
    ctx.fillStyle = "#fbbf24"; ctx.fillText("--- C2 单颗", padL + 100, 18);
    ctx.fillStyle = "#34d399"; ctx.fillText("━━━ C1 || C2 并联总阻抗", padL + 195, 18);

    const fmtF = (f) => (f >= 1e6 ? `${(f / 1e6).toFixed(2)} MHz` : `${(f / 1e3).toFixed(0)} kHz`);
    document.getElementById("mlcc-metrics").innerHTML = `
      <div class="metric-tile"><div class="k">C1 自谐振频率 SRF1</div><div class="v">${fmtF(srf1)}</div></div>
      <div class="metric-tile"><div class="k">C2 自谐振频率 SRF2</div><div class="v">${fmtF(srf2)}</div></div>
      <div class="metric-tile"><div class="k">并联反谐振峰频率</div><div class="v" style="color:var(--warn)">${fmtF(peakF)}</div></div>
      <div class="metric-tile"><div class="k">反谐振峰值阻抗</div><div class="v" style="color:${peakZ > 1 ? "var(--danger)" : "var(--success)"}">${peakZ >= 1 ? peakZ.toFixed(2) + " Ω" : (peakZ * 1000).toFixed(0) + " mΩ"}</div></div>
    `;
  }

  ["m-c1", "m-l1", "m-r1", "m-c2", "m-l2", "m-r2"].forEach((id) =>
    document.getElementById(id).addEventListener("input", update)
  );
  update();
}

/* ---------------- LAB 3: I2C PULL-UP LAB ---------------- */
function mountI2cLab(stage) {
  stage.innerHTML = `
    <div class="sim-grid">
      <div class="card">
        <div class="card-title">I2C 总线参数调节 <span class="badge badge-blue">接口必考</span></div>
        <div class="slider-row">
          <div class="slider-head"><span>总线电压 VCC</span><span class="slider-val" id="i-vcc-v">3.3 V</span></div>
          <input type="range" id="i-vcc" min="1.8" max="5.0" step="0.1" value="3.3">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>上拉电阻 Rp</span><span class="slider-val" id="i-rp-v">4.7 kΩ</span></div>
          <input type="range" id="i-rp" min="0.1" max="50" step="0.1" value="4.7">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>总线寄生电容 Cbus</span><span class="slider-val" id="i-cbus-v">100 pF</span></div>
          <input type="range" id="i-cbus" min="10" max="400" step="10" value="100">
        </div>
        <div class="slider-row">
          <div class="slider-head"><span>速率模式</span></div>
          <select id="i-mode">
            <option value="100">Standard Mode (100kHz, tr ≤ 1000ns)</option>
            <option value="400" selected>Fast Mode (400kHz, tr ≤ 300ns)</option>
          </select>
        </div>
        <p style="font-size:12px;color:var(--text-muted);margin-top:10px;">
          试着把 Rp 拉到 <strong>0.1kΩ</strong>（看灌电流暴涨）或拉到 <strong>30kΩ</strong>（看上升沿慢到违例），瞬间理解面试题 DIAG-03！
        </p>
      </div>

      <div class="card">
        <div class="card-title">
          <span>I2C 上升沿 RC 充电波形 vs 规范上限</span>
          <span class="badge" id="i-verdict">PASS</span>
        </div>
        <canvas id="i2c-canvas" class="sim-canvas"></canvas>
        <div class="metric-strip" id="i2c-metrics"></div>
      </div>
    </div>
  `;

  function update() {
    const vcc = parseFloat(document.getElementById("i-vcc").value);
    const rpK = parseFloat(document.getElementById("i-rp").value);
    const cPf = parseFloat(document.getElementById("i-cbus").value);
    const mode = parseInt(document.getElementById("i-mode").value, 10);

    document.getElementById("i-vcc-v").textContent = `${vcc.toFixed(1)} V`;
    document.getElementById("i-rp-v").textContent = `${rpK.toFixed(1)} kΩ`;
    document.getElementById("i-cbus-v").textContent = `${cPf} pF`;

    const Rp = rpK * 1e3;
    const C = cPf * 1e-12;
    const trMaxNs = mode === 400 ? 300 : 1000;
    const tauNs = Rp * C * 1e9;
    // I2C 30% to 70% rise time = ln(0.7/0.3) * R * C ≈ 0.8473 * R * C
    const trNs = 0.8473 * tauNs;
    const volMax = 0.4;
    const iolMa = ((vcc - volMax) / Rp) * 1000;
    const rpMinK = ((vcc - volMax) / 0.003) / 1000;
    const rpMaxK = (trMaxNs * 1e-9) / (0.8473 * C) / 1000;

    const tooSlow = trNs > trMaxNs;
    const tooStrong = iolMa > 3.0;
    const verdictEl = document.getElementById("i-verdict");
    if (tooSlow) {
      verdictEl.textContent = "FAIL · 上升沿过缓 (Rp 太大)";
      verdictEl.className = "badge badge-red";
    } else if (tooStrong) {
      verdictEl.textContent = "FAIL · 灌电流超 3mA (Rp 太小)";
      verdictEl.className = "badge badge-red";
    } else {
      verdictEl.textContent = "PASS · 满足 I2C 规范";
      verdictEl.className = "badge badge-green";
    }

    document.getElementById("i2c-metrics").innerHTML = `
      <div class="metric-tile"><div class="k">30%→70% 上升时间 tr</div><div class="v" style="color:${tooSlow ? "var(--danger)" : "var(--success)"}">${trNs.toFixed(0)} ns</div></div>
      <div class="metric-tile"><div class="k">规范上限 tr_max</div><div class="v">${trMaxNs} ns</div></div>
      <div class="metric-tile"><div class="k">下拉灌电流 Iol (限 3mA)</div><div class="v" style="color:${tooStrong ? "var(--danger)" : "var(--success)"}">${iolMa.toFixed(2)} mA</div></div>
      <div class="metric-tile"><div class="k">推荐 Rp 合法区间</div><div class="v">${rpMinK.toFixed(2)} ~ ${rpMaxK.toFixed(2)} kΩ</div></div>
    `;

    const canvas = document.getElementById("i2c-canvas");
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);

    const padL = 52, padR = 20, padT = 28, padB = 34;
    const pw = w - padL - padR, ph = h - padT - padB;
    const tSpan = trMaxNs * 3.0;

    const xMap = (tNs) => padL + (tNs / tSpan) * pw;
    const yMap = (v) => padT + ph - (v / (vcc * 1.15)) * ph;

    // 30% and 70% threshold lines
    ctx.strokeStyle = "#334155";
    ctx.setLineDash([4, 4]);
    [0.3 * vcc, 0.7 * vcc].forEach((lv) => {
      ctx.beginPath(); ctx.moveTo(padL, yMap(lv)); ctx.lineTo(padL + pw, yMap(lv)); ctx.stroke();
    });
    // tr_max deadline line
    const t30 = -Math.log(0.7) * tauNs;
    const xDead = xMap(Math.min(tSpan, t30 + trMaxNs));
    ctx.strokeStyle = "#f87171";
    ctx.beginPath(); ctx.moveTo(xDead, padT); ctx.lineTo(xDead, padT + ph); ctx.stroke();
    ctx.setLineDash([]);

    // RC waveform
    ctx.strokeStyle = tooSlow || tooStrong ? "#f87171" : "#34d399";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 240; i++) {
      const t = (i / 240) * tSpan;
      const v = vcc * (1 - Math.exp(-t / Math.max(0.1, tauNs)));
      const x = xMap(t), y = yMap(v);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = "#94a3b8";
    ctx.font = "11px Consolas, monospace";
    ctx.fillText("70% Vcc", 4, yMap(0.7 * vcc) + 4);
    ctx.fillText("30% Vcc", 4, yMap(0.3 * vcc) + 4);
    ctx.fillStyle = "#f87171";
    ctx.fillText(`规范截止线 (tr_max=${trMaxNs}ns)`, Math.min(w - 190, xDead + 6), padT + 14);
    ctx.fillStyle = "#64748b";
    ctx.fillText(`0 ns`, padL, h - 10);
    ctx.fillText(`${tSpan.toFixed(0)} ns`, padL + pw - 42, h - 10);
  }

  ["i-vcc", "i-rp", "i-cbus", "i-mode"].forEach((id) =>
    document.getElementById(id).addEventListener("input", update)
  );
  update();
}
