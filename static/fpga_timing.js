/**
 * HW-LAB FPGA Code -> Interactive Timing Diagram Workbench
 * Features:
 *   - Syntax-highlighted Verilog RTL viewer + signal role legend (INPUT / REG / WIRE)
 *   - Interactive WaveDrom/ModelSim-style SVG canvas:
 *       * 1-bit signals: click or swipe-drag to draw 0/1 waveforms, right-click to clear
 *       * Multi-bit bus/counter/FSM rows: click to pick or type value, Enter/Tab steps to next cycle
 *   - Cycle-exact auto-grading (stops at FIRST error cycle, spoiler-free by default)
 *   - Optional reference waveform ghost overlay + interactive Cycle Microscope (pre-edge vs post-edge)
 *   - Thinking questions + submit to Antigravity mentor (renders aligned wave table in latest_for_ai.md)
 *   - One-click DeepSeek AI Verilog timing task generator + manual paste builder
 *   - A4 landscape printable blank timing sheet + 1-click clip summary to Markdown Notes
 */

(function () {
  const fpgaUI = {
    selectedTaskId: "",
    codeCollapsed: false,
    signalLegendOpen: false,
    createOpen: false,
    createTab: "ai", // "ai" | "manual"
    generating: false,
    checkedResults: {}, // taskId -> grade result
    showOverlay: {},    // taskId -> bool
    microscopeOpen: false,
    microscopeCycle: 1, // 1..cycles
    activeBusEdit: null, // { taskId, sigName, cycleIdx }
    draftSaveTimer: null,
    lastFpgaPrompt: "",
    // Local working copy of drawn waveforms & thinking answers per taskId
    workWave: {},
    workAns: {},
  };

  window.getFpgaActiveContext = function () {
    const tasks = (window.app?.state?.fpga_tasks) || [];
    const t = tasks.find((x) => x.id === fpgaUI.selectedTaskId) || tasks[0];
    if (!t) return { view: "fpga", label: "FPGA 时序练习" };
    return {
      view: "fpga",
      fpga_task_id: t.id,
      cycle: fpgaUI.microscopeOpen ? fpgaUI.microscopeCycle : undefined,
      label: `FPGA · ${t.id} ${t.module_name}${fpgaUI.microscopeOpen ? ` (第${fpgaUI.microscopeCycle}拍)` : ""}`,
    };
  };

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function highlightVerilog(code) {
    const lines = String(code || "").replace(/\r\n/g, "\n").split("\n");
    const kwRe = /\b(module|endmodule|parameter|localparam|input|output|inout|wire|reg|always|posedge|negedge|begin|end|if|else|case|endcase|default|assign|or|and)\b/g;
    return lines
      .map((raw, idx) => {
        const cIdx = raw.indexOf("//");
        const mainPart = cIdx >= 0 ? raw.slice(0, cIdx) : raw;
        const cmtPart = cIdx >= 0 ? raw.slice(cIdx) : "";
        let h = esc(mainPart);
        // Highlight bit literals like 4'b0001, 32'd0, 8'h96
        h = h.replace(/\b(\d+&#39;[bBdDhHoO][0-9a-fA-F_]+)\b/g, '<span class="vl-num">$1</span>');
        // Highlight non-blocking assignment <=
        h = h.replace(/&lt;=/g, '<span class="vl-nba">&lt;=</span>');
        // Highlight directives like `timescale
        h = h.replace(/(`[a-zA-Z_]+)/g, '<span class="vl-dir">$1</span>');
        // Highlight keywords
        h = h.replace(kwRe, '<span class="vl-kw">$1</span>');
        if (cmtPart) {
          h += `<span class="vl-cmt">${esc(cmtPart)}</span>`;
        }
        return `<div class="vl-line"><span class="vl-ln">${idx + 1}</span><span class="vl-code">${h || " "}</span></div>`;
      })
      .join("");
  }

  function ensureTaskWorkingState(task) {
    const tid = task.id;
    const savedDraft = (window.app?.state?.fpga_drafts || {})[tid];
    if (!fpgaUI.workWave[tid]) {
      const initW = {};
      const srcW = savedDraft?.waveforms || {};
      (task.signals || []).forEach((s) => {
        if (s.kind === "input") return;
        const arr = Array.isArray(srcW[s.name]) ? srcW[s.name].slice(0, task.cycles) : [];
        while (arr.length < task.cycles) arr.push("");
        initW[s.name] = arr;
      });
      fpgaUI.workWave[tid] = initW;
    }
    if (!fpgaUI.workAns[tid]) {
      fpgaUI.workAns[tid] = { ...(savedDraft?.thinking_answers || {}) };
    }
  }

  function normalizeVal(val, sig) {
    const raw = String(val ?? "").trim();
    if (!raw) return "";
    const fmt = sig.format || (sig.width === 1 ? "bit" : "dec");
    if (fmt === "bit") {
      if (raw === "0" || raw === "1") return raw;
      return raw.replace(/^1'b/i, "");
    }
    if (fmt === "dec") {
      const cleaned = raw.replace(/^\d+'d/i, "").replace(/_/g, "");
      if (/^\d+$/.test(cleaned)) return String(parseInt(cleaned, 10));
      return cleaned.toLowerCase();
    }
    if (fmt === "bin") {
      return raw.replace(/^\d+'b/i, "").replace(/_/g, "").toLowerCase();
    }
    if (fmt === "hex") {
      return raw.replace(/^\d+'h/i, "").replace(/^0x/i, "").replace(/_/g, "").toUpperCase();
    }
    if (fmt === "enum") {
      return raw.toUpperCase();
    }
    return raw.toLowerCase();
  }

  function valuesMatch(got, exp, sig) {
    const g = normalizeVal(got, sig);
    const e = normalizeVal(exp, sig);
    if (!g || !e) return false;
    if (g === e) return true;
    // Flexible enum matching: "1:WAIT" matches "1" or "WAIT"
    if (sig.format === "enum" && e.includes(":")) {
      const [code, name] = e.split(":");
      if (g === code || g === name) return true;
    }
    // Flexible B0..B9 matching with pure digits
    if (sig.format === "enum" && /^B\d+$/.test(e) && g === e.slice(1)) return true;
    return false;
  }

  function gradeTask(task) {
    ensureTaskWorkingState(task);
    const wave = fpgaUI.workWave[task.id];
    const editableSigs = (task.signals || []).filter((s) => s.kind !== "input" && Array.isArray(s.expected));
    if (!editableSigs.length) {
      return { hasExpected: false, correct: 0, total: 0, pct: 0, blankCount: 0, cellStatus: {}, firstError: null };
    }

    let total = 0;
    let correct = 0;
    let blankCount = 0;
    const cellStatus = {}; // sigName -> array of "ok" | "wrong" | "blank"
    editableSigs.forEach((s) => { cellStatus[s.name] = new Array(task.cycles).fill("blank"); });

    let firstError = null;
    // Scan cycle by cycle (1..N) so we always locate the EARLIEST failing clock edge!
    for (let c = 0; c < task.cycles; c++) {
      for (const s of editableSigs) {
        total++;
        const got = (wave[s.name] || [])[c] ?? "";
        const exp = (s.expected || [])[c] ?? "";
        if (!String(got).trim()) {
          blankCount++;
          cellStatus[s.name][c] = "blank";
          if (!firstError) {
            firstError = {
              cycle: c + 1,
              sig: s.name,
              kind: s.kind,
              got: "（未画）",
              exp,
              isBlank: true,
              hint: buildErrorHint(task, s, c, "", exp),
            };
          }
        } else if (valuesMatch(got, exp, s)) {
          correct++;
          cellStatus[s.name][c] = "ok";
        } else {
          cellStatus[s.name][c] = "wrong";
          if (!firstError || firstError.isBlank) {
            firstError = {
              cycle: c + 1,
              sig: s.name,
              kind: s.kind,
              got,
              exp,
              isBlank: false,
              hint: buildErrorHint(task, s, c, got, exp),
            };
          }
        }
      }
    }

    const pct = total ? Math.round((correct / total) * 100) : 0;
    return { hasExpected: true, correct, total, pct, blankCount, cellStatus, firstError };
  }

  function buildErrorHint(task, sig, cIdx, got, exp) {
    const cyc = cIdx + 1;
    const customNote = (task.cycle_notes || {})[String(cyc)];
    if (customNote) return customNote;
    if (sig.kind === "wire") {
      return `注意 \`${sig.name}\` 是组合逻辑（wire），它会紧跟着第 ${cyc} 拍刚刚更新好的寄存器值「当拍立刻变化」，不用等到下一拍！`;
    }
    return `注意 \`${sig.name}\` 是时序寄存器（reg），在第 ${cyc} 拍上升沿采用非阻塞赋值 <=，它读取的是「第 ${cyc - 1 === 0 ? "R(复位)" : cyc - 1} 拍的旧值」来决定第 ${cyc} 拍的新值！`;
  }

  function scheduleFpgaDraftSave(task) {
    if (fpgaUI.draftSaveTimer) clearTimeout(fpgaUI.draftSaveTimer);
    fpgaUI.draftSaveTimer = setTimeout(async () => {
      try {
        const res = await window.apiPost("/api/fpga/draft", {
          task_id: task.id,
          waveforms: fpgaUI.workWave[task.id],
          thinking_answers: fpgaUI.workAns[task.id],
        });
        if (window.app?.state) {
          window.app.state.version = res.version;
          window.app.state.fpga_drafts = window.app.state.fpga_drafts || {};
          window.app.state.fpga_drafts[task.id] = {
            task_id: task.id,
            waveforms: fpgaUI.workWave[task.id],
            thinking_answers: fpgaUI.workAns[task.id],
          };
        }
        const stEl = document.getElementById("fpga-save-status");
        if (stEl) stEl.textContent = `已自动保存 ${new Date().toTimeString().slice(0, 8)}`;
      } catch {
        // ignore transient save error
      }
    }, 650);
  }

  /* ---------- Interactive SVG Waveform Renderer ---------- */
  function buildWaveformSvgHtml(task) {
    ensureTaskWorkingState(task);
    const cycles = task.cycles;
    const signals = task.signals || [];
    const wave = fpgaUI.workWave[task.id];
    const grade = fpgaUI.checkedResults[task.id] || null;
    const showOverlay = Boolean(fpgaUI.showOverlay[task.id]);

    const labelW = 198;
    const resetW = 54;
    const cellW = cycles <= 12 ? 58 : cycles <= 16 ? 48 : 42;
    const hdrH = 44;
    const rowH = 44;
    const totalRows = signals.length + 1; // +1 for clk
    const svgW = labelW + resetW + cycles * cellW + 14;
    const svgH = hdrH + totalRows * rowH + 10;
    const xStart = labelW + resetW;

    const parts = [];
    parts.push(`<svg id="fpga-wave-svg" class="fpga-wave-svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" xmlns="http://www.w3.org/2000/svg">`);

    // Header background
    parts.push(`<rect x="0" y="0" width="${svgW}" height="${hdrH}" class="fw-hdr-bg"/>`);
    parts.push(`<text x="12" y="27" class="fw-hdr-txt">信号（类型）</text>`);
    parts.push(`<text x="${labelW + resetW / 2}" y="27" text-anchor="middle" class="fw-hdr-sub">R 复位</text>`);

    // Cycle header numbers & vertical rising-edge dashed guides
    for (let c = 0; c < cycles; c++) {
      const cx = xStart + c * cellW;
      const isMicro = fpgaUI.microscopeOpen && fpgaUI.microscopeCycle === c + 1;
      if (isMicro) {
        parts.push(`<rect x="${cx}" y="${hdrH}" width="${cellW}" height="${totalRows * rowH}" class="fw-micro-col"/>`);
      }
      parts.push(`<text x="${cx + cellW / 2}" y="20" text-anchor="middle" class="fw-cyc-num ${isMicro ? "active" : ""}" data-pick-cyc="${c + 1}" style="cursor:pointer;">${c + 1}</text>`);
      parts.push(`<text x="${cx + 4}" y="36" class="fw-edge-arrow">↑</text>`);
      parts.push(`<line x1="${cx}" y1="${hdrH - 6}" x2="${cx}" y2="${hdrH + totalRows * rowH}" class="fw-edge-line"/>`);
    }
    // Right border & Reset border
    parts.push(`<line x1="${labelW}" y1="0" x2="${labelW}" y2="${hdrH + totalRows * rowH}" class="fw-grid-v"/>`);
    parts.push(`<line x1="${xStart}" y1="0" x2="${xStart}" y2="${hdrH + totalRows * rowH}" class="fw-reset-sep"/>`);
    parts.push(`<line x1="${xStart + cycles * cellW}" y1="${hdrH}" x2="${xStart + cycles * cellW}" y2="${hdrH + totalRows * rowH}" class="fw-grid-v"/>`);

    // Row 0: CLK waveform (rising edge at start of each cycle column!)
    const clkY = hdrH;
    parts.push(`<line x1="0" y1="${clkY}" x2="${svgW}" y2="${clkY}" class="fw-grid-h"/>`);
    parts.push(`<text x="12" y="${clkY + 26}" class="fw-sig-name">clk</text>`);
    parts.push(`<rect x="134" y="${clkY + 13}" width="52" height="18" rx="4" class="fw-tag-clk"/>`);
    parts.push(`<text x="160" y="${clkY + 25}" text-anchor="middle" class="fw-tag-txt">CLOCK</text>`);
    // Reset half low -> rising edge at every xStart + c*cellW
    const clkHi = clkY + 11;
    const clkLo = clkY + rowH - 11;
    let clkD = `M ${labelW + 4} ${clkLo} H ${xStart}`;
    for (let c = 0; c < cycles; c++) {
      const x0 = xStart + c * cellW;
      const xm = x0 + cellW / 2;
      const x1 = x0 + cellW;
      clkD += ` V ${clkHi} H ${xm} V ${clkLo} H ${x1}`;
    }
    parts.push(`<path d="${clkD}" class="fw-clk-path"/>`);

    // Signal rows
    signals.forEach((sig, sIdx) => {
      const y0 = hdrH + (sIdx + 1) * rowH;
      const isInput = sig.kind === "input";
      const is1Bit = (sig.width || 1) === 1;
      const vals = isInput ? (sig.values || []) : (wave[sig.name] || []);
      const expVals = sig.expected || [];
      const rowStatus = grade?.cellStatus?.[sig.name] || null;

      if (sIdx % 2 === 1) {
        parts.push(`<rect x="0" y="${y0}" width="${svgW}" height="${rowH}" class="fw-row-alt"/>`);
      }
      parts.push(`<line x1="0" y1="${y0}" x2="${svgW}" y2="${y0}" class="fw-grid-h"/>`);

      // Left label + badge
      parts.push(`<text x="12" y="${y0 + 26}" class="fw-sig-name">${esc(sig.name)}</text>`);
      const tagCls = sig.kind === "input" ? "fw-tag-in" : sig.kind === "wire" ? "fw-tag-wire" : "fw-tag-reg";
      const tagLbl = sig.kind === "input" ? "INPUT" : sig.kind === "wire" ? "WIRE" : "REG";
      parts.push(`<rect x="134" y="${y0 + 13}" width="52" height="18" rx="4" class="${tagCls}"/>`);
      parts.push(`<text x="160" y="${y0 + 25}" text-anchor="middle" class="fw-tag-txt">${tagLbl}</text>`);

      // Cell highlight backgrounds (grade wrong/ok or active bus edit)
      if (!isInput) {
        for (let c = 0; c < cycles; c++) {
          const cx = xStart + c * cellW;
          const st = rowStatus ? rowStatus[c] : "";
          const isEditingBus = fpgaUI.activeBusEdit && fpgaUI.activeBusEdit.taskId === task.id && fpgaUI.activeBusEdit.sigName === sig.name && fpgaUI.activeBusEdit.cycleIdx === c;
          if (isEditingBus) {
            parts.push(`<rect x="${cx + 1}" y="${y0 + 1}" width="${cellW - 2}" height="${rowH - 2}" class="fw-cell-editing"/>`);
          } else if (st === "wrong") {
            parts.push(`<rect x="${cx + 1}" y="${y0 + 1}" width="${cellW - 2}" height="${rowH - 2}" class="fw-cell-wrong"/>`);
          } else if (st === "ok") {
            parts.push(`<rect x="${cx + 1}" y="${y0 + 1}" width="${cellW - 2}" height="${rowH - 2}" class="fw-cell-ok"/>`);
          }
        }
      }

      const hiY = y0 + 11;
      const loY = y0 + rowH - 11;
      const midY = y0 + rowH / 2;

      if (is1Bit) {
        // Draw Reset column value
        const rBit = String(sig.reset ?? "0") === "1" ? "1" : "0";
        const rY = rBit === "1" ? hiY : loY;
        const waveCls = isInput ? "fw-path-in" : sig.kind === "wire" ? "fw-path-wire" : "fw-path-reg";
        parts.push(`<path d="M ${labelW + 4} ${rY} H ${xStart}" class="${waveCls} fw-path-reset"/>`);
        parts.push(`<text x="${labelW + resetW / 2}" y="${rBit === "1" ? loY - 2 : hiY + 9}" text-anchor="middle" class="fw-bit-mini">${rBit}</text>`);

        // Optional expected ghost overlay for editable signals
        if (!isInput && showOverlay && expVals.length === cycles) {
          let gd = `M ${xStart} ${rY}`;
          let prevG = rBit;
          for (let c = 0; c < cycles; c++) {
            const bit = String(expVals[c]) === "1" ? "1" : "0";
            const cy = bit === "1" ? hiY : loY;
            const cx0 = xStart + c * cellW;
            const cx1 = cx0 + cellW;
            if (bit !== prevG) gd += ` V ${cy}`;
            gd += ` H ${cx1}`;
            prevG = bit;
          }
          parts.push(`<path d="${gd}" class="fw-path-ghost"/>`);
        }

        // Draw user/input 1-bit waveform segments (handling blanks cleanly!)
        let d = "";
        let prevBit = rBit;
        let drawing = false;
        for (let c = 0; c < cycles; c++) {
          const v = String(vals[c] ?? "").trim();
          const cx0 = xStart + c * cellW;
          const cx1 = cx0 + cellW;
          if (v === "0" || v === "1") {
            const cy = v === "1" ? hiY : loY;
            if (!drawing) {
              if (c === 0) {
                d += `M ${cx0} ${rY}`;
                if (v !== rBit) d += ` V ${cy}`;
                d += ` H ${cx1}`;
              } else {
                d += ` M ${cx0} ${cy} H ${cx1}`;
              }
              drawing = true;
            } else {
              if (v !== prevBit) d += ` V ${cy}`;
              d += ` H ${cx1}`;
            }
            prevBit = v;
            parts.push(`<text x="${cx0 + cellW / 2}" y="${v === "1" ? loY - 2 : hiY + 9}" text-anchor="middle" class="fw-bit-mini">${v}</text>`);
          } else {
            drawing = false;
            prevBit = "";
            if (!isInput) {
              parts.push(`<line x1="${cx0 + 6}" y1="${midY}" x2="${cx1 - 6}" y2="${midY}" class="fw-blank-dash"/>`);
            }
          }
        }
        if (d) {
          parts.push(`<path d="${d}" class="${waveCls}"/>`);
        }
      } else {
        // Multi-bit bus / counter / FSM state hexagon segments
        const rTxt = String(sig.reset ?? "0");
        parts.push(buildBusHex(labelW + 2, y0 + 8, resetW - 4, rowH - 16, rTxt, "fw-bus-reset"));
        for (let c = 0; c < cycles; c++) {
          const cx0 = xStart + c * cellW;
          const v = String(vals[c] ?? "").trim();
          const st = rowStatus ? rowStatus[c] : "";
          const busCls = isInput
            ? "fw-bus-in"
            : !v
            ? "fw-bus-empty"
            : st === "wrong"
            ? "fw-bus-wrong"
            : sig.kind === "wire"
            ? "fw-bus-wire"
            : "fw-bus-reg";
          const displayTxt = v || (isInput ? "" : "?");
          parts.push(buildBusHex(cx0 + 2, y0 + 8, cellW - 4, rowH - 16, displayTxt, busCls));
          if (!isInput && showOverlay && expVals[c] && (!v || st === "wrong")) {
            parts.push(`<text x="${cx0 + cellW / 2}" y="${y0 + rowH - 2}" text-anchor="middle" class="fw-exp-mini">${esc(expVals[c])}</text>`);
          }
        }
      }

      // Interactive transparent hit targets on top of each editable cell
      if (!isInput) {
        for (let c = 0; c < cycles; c++) {
          const cx0 = xStart + c * cellW;
          parts.push(
            `<rect x="${cx0}" y="${y0}" width="${cellW}" height="${rowH}" class="fw-hit" data-sig="${esc(sig.name)}" data-cyc="${c}" data-bit="${is1Bit ? "1" : "0"}" data-y0="${y0}" data-rh="${rowH}"/>`
          );
        }
      }
    });

    parts.push(`<line x1="0" y1="${hdrH + totalRows * rowH}" x2="${svgW}" y2="${hdrH + totalRows * rowH}" class="fw-grid-h"/>`);
    parts.push(`</svg>`);
    return parts.join("");
  }

  function buildBusHex(x, y, w, h, label, cls) {
    const cut = Math.min(6, w / 4);
    const ym = y + h / 2;
    const pts = `${x + cut},${y} ${x + w - cut},${y} ${x + w},${ym} ${x + w - cut},${y + h} ${x + cut},${y + h} ${x},${ym}`;
    const fs = label.length >= 6 ? 10 : label.length >= 4 ? 11 : 12;
    return `<polygon points="${pts}" class="${cls}"/><text x="${x + w / 2}" y="${ym + 4}" text-anchor="middle" font-size="${fs}" class="fw-bus-txt ${cls === "fw-bus-empty" ? "empty" : ""}">${esc(label)}</text>`;
  }

  /* ---------- Cycle Microscope Panel (Pre-Edge vs Post-Edge) ---------- */
  function buildMicroscopeHtml(task) {
    if (!fpgaUI.microscopeOpen) return "";
    const cyc = Math.max(1, Math.min(task.cycles, fpgaUI.microscopeCycle || 1));
    fpgaUI.microscopeCycle = cyc;
    const idx = cyc - 1;
    const sigs = task.signals || [];

    const rows = sigs.map((s) => {
      const arr = s.kind === "input" ? (s.values || []) : (s.expected || []);
      const beforeVal = idx === 0 ? (s.reset ?? "0") : (arr[idx - 1] ?? s.reset ?? "0");
      const afterVal = arr[idx] ?? "—";
      const changed = String(beforeVal) !== String(afterVal);
      const roleCls = s.kind === "input" ? "badge" : s.kind === "wire" ? "badge-amber" : "badge-blue";
      const roleLbl = s.kind === "input" ? "INPUT" : s.kind === "wire" ? "WIRE 组合" : "REG 时序";
      return `
        <tr class="${changed ? "micro-changed" : ""}">
          <td><code>${esc(s.name)}</code> <span class="badge ${roleCls}" style="font-size:10.5px;">${roleLbl}</span></td>
          <td><code>${esc(beforeVal)}</code></td>
          <td><strong><code>${esc(afterVal)}</code></strong> ${changed ? "✨" : ""}</td>
          <td style="color:var(--text-muted);font-size:12.5px;">${esc(s.desc || "")}</td>
        </tr>`;
    }).join("");

    const note = (task.cycle_notes || {})[String(cyc)] || "本拍按时钟上升沿正常推进：所有 REG 先读「上升沿前旧值」同步更新，组合 WIRE 紧跟着新 REG 值立即更新。";

    return `
      <div class="card fpga-microscope mt-12">
        <div class="row-between">
          <div>
            <strong>🎬 逐拍显微镜 · 第 ${cyc} / ${task.cycles} 个时钟上升沿</strong>
            <span style="font-size:12.5px;color:var(--text-muted);margin-left:8px;">看清「上升沿前（读）」→「上升沿后（写）」</span>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            <button type="button" class="btn btn-sm" id="btn-micro-prev" ${cyc <= 1 ? "disabled" : ""}>← 上一拍</button>
            <button type="button" class="btn btn-sm" id="btn-micro-next" ${cyc >= task.cycles ? "disabled" : ""}>下一拍 →</button>
            <button type="button" class="btn btn-sm btn-ghost" id="btn-micro-close">✕ 收起</button>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:12px;margin:10px 0;">
          <span style="font-size:12px;color:var(--text-dim);">第 1 拍</span>
          <input type="range" id="fpga-micro-slider" min="1" max="${task.cycles}" value="${cyc}" style="flex:1;" />
          <span style="font-size:12px;color:var(--text-dim);">第 ${task.cycles} 拍</span>
        </div>
        <div class="plain-takeaway" style="margin-bottom:10px;font-size:13.5px;">💡 第 ${cyc} 拍解析：${esc(note)}</div>
        <div class="plain-table-wrap">
          <table class="plain-table">
            <thead><tr><th>信号</th><th>上升沿前（第 ${cyc === 1 ? "R" : cyc - 1} 拍旧值）</th><th>上升沿后（第 ${cyc} 拍新值）</th><th>职责</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;
  }

  /* ---------- Bus Value Quick Editor Strip ---------- */
  function buildBusEditorBar(task) {
    const ed = fpgaUI.activeBusEdit;
    if (!ed || ed.taskId !== task.id) return "";
    const sig = (task.signals || []).find((s) => s.name === ed.sigName);
    if (!sig) return "";
    const curVal = (fpgaUI.workWave[task.id]?.[sig.name] || [])[ed.cycleIdx] ?? "";
    const opts = sig.options || [];

    return `
      <div class="fpga-bus-bar" id="fpga-bus-bar">
        <span style="font-weight:700;font-size:13px;">✏️ 填写 <code>${esc(sig.name)}</code> 第 ${ed.cycleIdx + 1} 拍数值：</span>
        <input type="text" id="fpga-bus-input" value="${esc(curVal)}" placeholder="输入数值后按 Enter 跳下一拍" style="width:155px;padding:5px 9px;font-size:13px;font-family:var(--font-mono);" />
        ${opts.length ? `<div style="display:flex;gap:5px;flex-wrap:wrap;">${opts.map((o) => `<button type="button" class="btn btn-sm ${curVal === o ? "btn-primary" : ""}" data-bus-opt="${esc(o)}">${esc(o)}</button>`).join("")}</div>` : ""}
        <button type="button" class="btn btn-sm btn-ghost" id="fpga-bus-prev">← 上一拍</button>
        <button type="button" class="btn btn-sm btn-primary" id="fpga-bus-next">确定并下一拍 →</button>
        <button type="button" class="btn btn-sm btn-ghost" id="fpga-bus-close">完成</button>
      </div>`;
  }

  /* ---------- Grade Feedback Banner ---------- */
  function buildGradeBanner(task) {
    const g = fpgaUI.checkedResults[task.id];
    if (!g) return "";
    if (!g.hasExpected) {
      return `
        <div class="fpga-grade-banner info mt-12">
          <strong>📝 自定义自由画板</strong>：本题未预设标准答案，画完后点击下方「📤 提交给导师批改」，让 Antigravity 逐拍核对！
        </div>`;
    }
    if (g.pct === 100) {
      return `
        <div class="fpga-grade-banner pass mt-12">
          <div><strong>🎉 100% 全部画对！（${g.correct}/${g.total} 拍完全匹配 ModelSim 周期模型）</strong> 你已经彻底吃透 <code>${esc(task.module_name)}</code> 的时序逻辑！</div>
        </div>`;
    }
    const fe = g.firstError;
    return `
      <div class="fpga-grade-banner warn mt-12">
        <div class="row-between">
          <div>
            <strong>🔍 自检匹配度：${g.pct}%（${g.correct}/${g.total} 拍正确${g.blankCount ? `，还有 ${g.blankCount} 格未画` : ""}）</strong>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm" id="btn-banner-overlay">${fpgaUI.showOverlay[task.id] ? "🙈 隐藏标准波形" : "👁️ 叠加标准波形对比"}</button>
            <button type="button" class="btn btn-sm btn-primary" id="btn-banner-micro">🎬 用显微镜看第 ${fe ? fe.cycle : 1} 拍</button>
          </div>
        </div>
        ${fe ? `
          <div style="margin-top:8px;font-size:13.4px;line-height:1.6;">
            <div><strong>首个需要检查的位置：</strong>第 <strong>${fe.cycle}</strong> 拍 · 信号 <code>${esc(fe.sig)}</code>（你画的是 <code>${esc(fe.got)}</code>）</div>
            <div style="color:var(--text-muted);margin-top:3px;">💡 <strong>防剧透思路提示</strong>：${esc(fe.hint)}</div>
          </div>` : ""}
      </div>`;
  }

  /* ---------- AI / Manual Task Creator Panel ---------- */
  function buildCreateTaskPanel() {
    if (!fpgaUI.createOpen) return "";
    const cfg = window.app?.state?.qa_config || {};
    const aiReady = Boolean(cfg.llm_ready);
    return `
      <div class="card fpga-create-panel" style="margin-bottom:16px;">
        <div class="row-between" style="margin-bottom:10px;">
          <div style="display:flex;gap:8px;align-items:center;">
            <strong>✨ 新增 Verilog 时序练习题</strong>
            <div class="note-mode-group">
              <button type="button" class="note-mode-btn ${fpgaUI.createTab === "ai" ? "active" : ""}" data-ctab="ai">🤖 AI 一键出题</button>
              <button type="button" class="note-mode-btn ${fpgaUI.createTab === "manual" ? "active" : ""}" data-ctab="manual">🛠️ 手动粘贴 Verilog 建题</button>
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-ghost" id="fc-close">✕ 收起</button>
        </div>

        ${fpgaUI.createTab === "ai" ? `
          <div style="font-size:12.8px;color:var(--text-muted);margin-bottom:8px;">
            ${aiReady ? `🟢 已直连流式 AI（<code>${esc(cfg.model || cfg.provider)}</code>）：输入想学的 FPGA 主题，或直接粘贴一段 Verilog 代码，自动生成交互式时序练习！` : `⚠️ 尚未配置在线 AI Key（点右下角「💬 随时提问 → ⚙️ 设置」填入 DeepSeek Key 即可启用；或切换右侧「手动粘贴建题」免 Key 使用）。`}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
            <button type="button" class="qa-chip" data-ai-idea="上升沿与下降沿检测器（输入 sig_in，输出 pos_pulse 和 neg_pulse）">上升沿/下降沿检测</button>
            <button type="button" class="qa-chip" data-ai-idea="4 位可加载循环移位寄存器（支持 load 和 shift）">4位循环移位寄存器</button>
            <button type="button" class="qa-chip" data-ai-idea="简单 PWM 占空比发生器（PERIOD=4, DUTY=2）">PWM 占空比发生器</button>
            <button type="button" class="qa-chip" data-ai-idea="三拍脉冲展宽器（输入 1 拍触发脉冲，输出保持 3 拍高电平）">单拍脉冲展宽器</button>
          </div>
          <textarea id="fc-ai-prompt" placeholder="输入你想学的 FPGA 模块主题，或者直接粘贴 AI 写好的一段 Verilog 代码..." style="min-height:86px;"></textarea>
          <div class="row-between mt-12">
            <div style="display:flex;align-items:center;gap:8px;font-size:13px;">
              <label for="fc-ai-cycles" style="color:var(--text-muted);">画布拍数：</label>
              <select id="fc-ai-cycles" style="width:auto;padding:4px 10px;font-size:13px;">
                <option value="8">8 拍</option>
                <option value="10">10 拍</option>
                <option value="12" selected>12 拍（推荐）</option>
                <option value="16">16 拍</option>
              </select>
            </div>
            <button type="button" class="btn btn-primary" id="fc-ai-submit" ${fpgaUI.generating ? "disabled" : ""}>${fpgaUI.generating ? "⏳ 正在生成 Verilog 与参考波形..." : "✨ 生成并开始画时序图"}</button>
          </div>
        ` : `
          <div class="grid-2" style="gap:12px;">
            <div>
              <label style="font-size:12px;font-weight:600;color:var(--text-muted);">题目标题</label>
              <input type="text" id="fc-m-title" placeholder="例如：上升沿检测器 (edge_det)" />
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:var(--text-muted);">总时钟拍数（4 ~ 20）</label>
              <input type="number" id="fc-m-cycles" value="10" min="4" max="20" />
            </div>
          </div>
          <div class="mt-12">
            <label style="font-size:12px;font-weight:600;color:var(--text-muted);">粘贴 Verilog 代码</label>
            <textarea id="fc-m-verilog" style="min-height:100px;font-family:var(--font-mono);font-size:12.5px;" placeholder="module edge_det (...);&#10;  ...&#10;endmodule"></textarea>
          </div>
          <div class="mt-12">
            <label style="font-size:12px;font-weight:600;color:var(--text-muted);">信号行定义（每行 1 个信号：<code>信号名, input|reg|wire, 位宽, 复位初值, 输入序列(仅input填)</code>）</label>
            <textarea id="fc-m-signals" style="min-height:82px;font-family:var(--font-mono);font-size:12.5px;">sig_in, input, 1, 0, 0011100110
sig_d1, reg, 1, 0
pos_edge, wire, 1, 0</textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;margin-top:10px;">
            <button type="button" class="btn btn-primary" id="fc-m-submit">✅ 创建自由画板</button>
          </div>
        `}
      </div>`;
  }

  /* ---------- A4 Landscape Printable Blank Practice Sheet ---------- */
  function openPrintableSheet(task) {
    const cycles = task.cycles;
    const signals = task.signals || [];
    const labelW = 160;
    const resetW = 46;
    const cellW = Math.floor(880 / cycles);
    const hdrH = 44;
    const rowH = 44;
    const totalRows = signals.length + 1;
    const svgW = labelW + resetW + cycles * cellW + 10;
    const svgH = hdrH + totalRows * rowH + 6;
    const xStart = labelW + resetW;

    let svg = `<svg viewBox="0 0 ${svgW} ${svgH}" width="100%" xmlns="http://www.w3.org/2000/svg" style="font:14px Consolas,monospace;">`;
    for (let r = 0; r <= totalRows; r++) {
      const y = hdrH + r * rowH;
      svg += `<line x1="0" y1="${y}" x2="${svgW}" y2="${y}" stroke="#bdcbd7"/>`;
    }
    svg += `<line x1="${labelW}" y1="0" x2="${labelW}" y2="${hdrH + totalRows * rowH}" stroke="#94a3b8"/>`;
    svg += `<line x1="${xStart}" y1="0" x2="${xStart}" y2="${hdrH + totalRows * rowH}" stroke="#334155" stroke-width="1.5"/>`;
    svg += `<text x="6" y="26" fill="#134d69" font-weight="700">信号 / 上升沿</text>`;
    svg += `<text x="${labelW + resetW / 2}" y="26" text-anchor="middle" fill="#475569">R</text>`;
    for (let c = 0; c < cycles; c++) {
      const cx = xStart + c * cellW;
      svg += `<line x1="${cx}" y1="${hdrH - 4}" x2="${cx}" y2="${hdrH + totalRows * rowH}" stroke="#8498ae" stroke-dasharray="4 4"/>`;
      svg += `<text x="${cx + cellW / 2}" y="26" text-anchor="middle" fill="#134d69" font-weight="700">${c + 1}</text>`;
    }
    // clk
    const hi = hdrH + 10, lo = hdrH + rowH - 10;
    let cd = `M ${labelW + 4} ${lo} H ${xStart}`;
    for (let c = 0; c < cycles; c++) {
      const x0 = xStart + c * cellW;
      cd += ` V ${hi} H ${x0 + cellW / 2} V ${lo} H ${x0 + cellW}`;
    }
    svg += `<text x="6" y="${hdrH + 27}" fill="#183451">clk</text><path d="${cd}" stroke="#1e4b72" stroke-width="2" fill="none"/>`;

    signals.forEach((s, i) => {
      const y0 = hdrH + (i + 1) * rowH;
      svg += `<text x="6" y="${y0 + 27}" fill="#183451">${esc(s.name)} (${s.kind})</text>`;
      svg += `<text x="${labelW + resetW / 2}" y="${y0 + 27}" text-anchor="middle" fill="#475569">${esc(s.reset ?? "0")}</text>`;
      if (s.kind === "input") {
        if ((s.width || 1) === 1) {
          const syHi = y0 + 10, syLo = y0 + rowH - 10;
          let d = "";
          (s.values || []).forEach((v, c) => {
            const yy = String(v) === "1" ? syHi : syLo;
            d += (c === 0 ? `M ${xStart} ${yy}` : ` V ${yy}`) + ` H ${xStart + (c + 1) * cellW}`;
          });
          svg += `<path d="${d}" stroke="#07786e" stroke-width="2.2" fill="none"/>`;
        } else {
          (s.values || []).forEach((v, c) => {
            svg += `<text x="${xStart + c * cellW + cellW / 2}" y="${y0 + 27}" text-anchor="middle" fill="#07786e">${esc(v)}</text>`;
          });
        }
      }
    });
    svg += `</svg>`;

    const tqHtml = (task.thinking_questions || []).length
      ? `<div style="margin-top:14px;font-size:13px;"><strong>思考题：</strong><ol style="margin:6px 0 0 18px;">${task.thinking_questions.map((q) => `<li>${esc(q.prompt)}</li>`).join("")}</ol></div>`
      : "";

    const win = window.open("", "_blank");
    if (!win) return window.toast("浏览器拦截了弹窗，请允许本地弹窗后重试打印。", "warn");
    win.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(task.title)} · 空白时序练习纸</title>
      <style>*{box-sizing:border-box}body{margin:0;background:#eef2f7;color:#132b42;font:14px/1.55 "Microsoft YaHei",sans-serif}
      main{background:#fff;max-width:1180px;margin:20px auto;padding:24px 32px}
      header{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
      h1{font-size:20px;margin:0}button{background:#134d69;color:#fff;border:0;border-radius:6px;padding:8px 18px;cursor:pointer}
      @page{size:A4 landscape;margin:10mm}@media print{body,main{background:#fff;margin:0;padding:0}button{display:none}}</style></head>
      <body><main><header><div><small>${esc(task.id)} · ${esc(task.params_label || "")}</small><h1>${esc(task.title)}</h1></div>
      <button onclick="window.print()">🖨️ 打印 A4 横版</button></header>
      <p style="margin:4px 0 12px;">${esc(task.instructions || "")}</p>${svg}${tqHtml}</main></body></html>`);
    win.document.close();
  }

  /* ---------- Main Entry Point ---------- */
  window.renderFpgaTimingView = function (main) {
    const tasks = window.app?.state?.fpga_tasks || [];
    const defaultId = window.app?.state?.fpga_default_task_id || "FPGA-02";
    if (!fpgaUI.selectedTaskId || !tasks.some((t) => t.id === fpgaUI.selectedTaskId)) {
      fpgaUI.selectedTaskId = tasks.some((t) => t.id === defaultId) ? defaultId : (tasks[0]?.id || "");
    }
    const task = tasks.find((t) => t.id === fpgaUI.selectedTaskId) || tasks[0] || null;
    if (task) ensureTaskWorkingState(task);

    const subs = (window.app?.state?.fpga_submissions || []).filter((s) => task && s.task_id === task.id);
    const revs = window.app?.state?.fpga_reviews || [];
    const latestSub = subs[subs.length - 1] || null;
    const latestRev = latestSub ? revs.find((r) => r.submission_id === latestSub.id) : null;

    const taskTabsHtml = tasks.map((t) => {
      const done = (window.app?.state?.fpga_submissions || []).some(
        (s) => s.task_id === t.id && (s.auto_grade?.pct === 100)
      );
      return `
        <button type="button" class="fpga-task-pill ${task && t.id === task.id ? "active" : ""}" data-fpga-tid="${esc(t.id)}">
          <span>${done ? "✅" : "⏱️"} ${esc(t.id)}</span>
          <span class="fpga-pill-sub">${esc(t.module_name)}</span>
        </button>`;
    }).join("");

    const postBanner = fpgaUI.lastFpgaPrompt
      ? `
        <div class="hero-card warn" style="padding:12px 16px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div><strong>✅ 时序图与思考题已保存提交！</strong> 把口令发给 Antigravity 即可逐拍批改</div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-success btn-sm" id="fpga-copy-last">📋 复制批改口令</button>
            <button type="button" class="btn btn-sm btn-ghost" id="fpga-dismiss-last">关闭</button>
          </div>
        </div>`
      : "";

    main.innerHTML = `
      <div class="page-header" style="margin-bottom:12px;">
        <div>
          <h1 class="page-title">⏱️ FPGA 代码 → 交互式画时序图</h1>
          <p class="page-desc">看懂 AI 写的 Verilog 代码最硬核的办法：自己逐拍推演 REG / WIRE / 计数器画波形，点一下立刻定位第 1 个错拍！</p>
        </div>
        <div class="header-actions">
          <button type="button" class="btn btn-primary btn-sm" id="btn-fpga-create">${fpgaUI.createOpen ? "✕ 收起新建" : "✨ AI 生成 / 新建 Verilog 题"}</button>
        </div>
      </div>

      ${buildCreateTaskPanel()}
      ${postBanner}

      <div class="fpga-task-strip" id="fpga-task-strip">${taskTabsHtml}</div>

      ${task ? `
        <div class="card" style="margin-bottom:14px;">
          <div class="row-between">
            <div>
              <span class="badge badge-blue">${esc(task.id)}</span>
              <span class="badge" style="margin-left:4px;">${esc(task.difficulty || "时序实战")}</span>
              <span class="badge badge-green" style="margin-left:4px;">${esc(task.params_label || "")}</span>
              ${task.verified_by ? `<span class="badge badge-green" style="margin-left:4px;" title="已通过真实 RTL 编译器与官方 Testbench 仿真核验">✅ ${esc(task.verified_by)}</span>` : ""}
              <h2 style="margin:8px 0 4px;font-size:18px;">${esc(task.title)}</h2>
              <div style="font-size:13.3px;color:var(--text-muted);">🎯 ${esc(task.goal || "")}</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-self:flex-start;">
              <button type="button" class="btn btn-sm" id="btn-fpga-copy-v">📋 复制代码</button>
              <button type="button" class="btn btn-sm btn-ghost" id="btn-fpga-toggle-code">${fpgaUI.codeCollapsed ? "👁️ 展开代码" : "🔽 折叠代码"}</button>
            </div>
          </div>

          ${!fpgaUI.codeCollapsed ? `
            <div class="vl-box mt-12">${highlightVerilog(task.verilog)}</div>
          ` : ""}

          <details class="quiet-drawer" ${fpgaUI.signalLegendOpen ? "open" : ""}>
            <summary>📋 信号职责表（共 ${(task.signals || []).length} 个信号 · 记住：WIRE 看本拍即时变，REG 在上升沿采上一拍）</summary>
            <div class="plain-table-wrap" style="margin-top:8px;">
              <table class="plain-table">
                <thead><tr><th>信号名</th><th>类型</th><th>位宽</th><th>复位值 R</th><th>职责说明</th></tr></thead>
                <tbody>
                  ${(task.signals || []).map((s) => `
                    <tr>
                      <td><code>${esc(s.name)}</code></td>
                      <td><span class="badge ${s.kind === "input" ? "" : s.kind === "wire" ? "badge-amber" : "badge-blue"}">${s.kind === "input" ? "INPUT 锁定" : s.kind === "wire" ? "WIRE 组合" : "REG 时序"}</span></td>
                      <td>${s.width || 1} bit</td>
                      <td><code>${esc(s.reset ?? "0")}</code></td>
                      <td>${esc(s.desc || "")}</td>
                    </tr>`).join("")}
                </tbody>
              </table>
            </div>
          </details>
        </div>

        <div class="card" style="margin-bottom:14px;">
          <div class="row-between" style="margin-bottom:8px;">
            <div>
              <strong style="font-size:15.5px;">📈 交互式时序图画布（${task.cycles} 拍）</strong>
              <span id="fpga-save-status" style="font-size:11.8px;color:var(--text-dim);margin-left:8px;">操作提示：1-bit 格子点上半=1、下半=0，支持按住横扫连画，右键清空；多 bit 格子点击填数</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-fpga-check">✅ 检查时序图</button>
              <button type="button" class="btn btn-sm ${fpgaUI.microscopeOpen ? "btn-primary" : ""}" id="btn-fpga-micro">🎬 逐拍显微镜</button>
              <button type="button" class="btn btn-sm" id="btn-fpga-overlay">${fpgaUI.showOverlay[task.id] ? "🙈 隐参考" : "👁️ 叠参考"}</button>
              <button type="button" class="btn btn-sm btn-ghost" id="btn-fpga-clear">🧹 清空重画</button>
              <button type="button" class="btn btn-sm btn-ghost" id="btn-fpga-print">🖨️ 打印空白纸</button>
              <button type="button" class="btn btn-sm btn-ghost" id="btn-fpga-note">📌 存入笔记</button>
            </div>
          </div>

          <div style="font-size:12.6px;color:var(--text-muted);margin-bottom:10px;">
            ℹ️ ${esc(task.instructions || "")}
          </div>

          ${buildBusEditorBar(task)}

          <div class="fpga-wave-wrap" id="fpga-wave-wrap">
            ${buildWaveformSvgHtml(task)}
          </div>

          ${buildGradeBanner(task)}
          ${buildMicroscopeHtml(task)}
        </div>

        ${latestRev ? `
          <div class="card review-card" style="margin-bottom:14px;">
            <div class="row-between">
              <strong>🩺 导师时序图评改（${esc(latestRev.submission_id)}）</strong>
              <span class="score-pill">${esc(latestRev.score ?? "-")} 分</span>
            </div>
            <div class="plain-takeaway mt-12">${esc(latestRev.one_line_takeaway || latestRev.summary || "")}</div>
            ${latestRev.detailed_critique ? `<div style="margin-top:10px;font-size:13.8px;line-height:1.7;">${window.renderSimpleMarkdown(latestRev.detailed_critique)}</div>` : ""}
          </div>` : ""}

        <div class="card">
          <div class="row-between">
            <div>
              <strong style="font-size:15.5px;">🧠 关键思考题（画完顺手答完，彻底吃透编程逻辑）</strong>
            </div>
            <button type="button" class="btn btn-success btn-sm" id="btn-fpga-submit">📤 提交时序图 + 思考题给导师</button>
          </div>
          ${(task.thinking_questions || []).length ? (task.thinking_questions || []).map((q, idx) => `
            <div class="part-block">
              <label class="part-label" for="ftq-${esc(q.id)}">${idx + 1}. ${esc(q.prompt)}</label>
              <textarea id="ftq-${esc(q.id)}" data-ftq-id="${esc(q.id)}" style="min-height:66px;" placeholder="结合你刚画的时序图，用大白话写下你的理解...">${esc(fpgaUI.workAns[task.id]?.[q.id] || "")}</textarea>
            </div>`).join("") : `<div style="font-size:13px;color:var(--text-dim);margin-top:8px;">本题暂无预设思考题，画完可直接核对或提交给导师点评。</div>`}
        </div>
      ` : `<div class="card empty-state">暂无 FPGA 时序练习题，点右上角「✨ AI 生成 / 新建」创建第一题！</div>`}
    `;

    bindFpgaEvents(main, task);
  };

  function bindFpgaEvents(main, task) {
    // Task switcher
    main.querySelectorAll("[data-fpga-tid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        fpgaUI.selectedTaskId = btn.dataset.fpgaTid;
        fpgaUI.activeBusEdit = null;
        fpgaUI.microscopeCycle = 1;
        window.renderFpgaTimingView(main);
        window.updateQaContextUI?.();
      });
    });

    // Creator panel toggles
    main.querySelector("#btn-fpga-create")?.addEventListener("click", () => {
      fpgaUI.createOpen = !fpgaUI.createOpen;
      window.renderFpgaTimingView(main);
    });
    main.querySelector("#fc-close")?.addEventListener("click", () => {
      fpgaUI.createOpen = false;
      window.renderFpgaTimingView(main);
    });
    main.querySelectorAll("[data-ctab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        fpgaUI.createTab = btn.dataset.ctab;
        window.renderFpgaTimingView(main);
      });
    });
    main.querySelectorAll("[data-ai-idea]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const ta = main.querySelector("#fc-ai-prompt");
        if (ta) { ta.value = chip.dataset.aiIdea; ta.focus(); }
      });
    });

    // AI Generate Task
    main.querySelector("#fc-ai-submit")?.addEventListener("click", async () => {
      const topic = (main.querySelector("#fc-ai-prompt")?.value || "").trim();
      const cycles = parseInt(main.querySelector("#fc-ai-cycles")?.value || "12", 10);
      if (!topic) return window.toast("先输入一个 FPGA 主题，或者粘贴一段 Verilog 代码！", "warn");
      fpgaUI.generating = true;
      window.renderFpgaTimingView(main);
      try {
        const res = await window.apiPost("/api/fpga/generate", { topic_or_code: topic, cycles });
        fpgaUI.createOpen = false;
        fpgaUI.selectedTaskId = res.task.id;
        window.toast(`✨ 已生成新时序题：${res.task.title}！`, "success");
        await window.fetchState(true);
      } catch (err) {
        window.toast(`生成失败：${err.message}`, "warn");
      } finally {
        fpgaUI.generating = false;
        window.renderFpgaTimingView(main);
      }
    });

    // Manual Create Task
    main.querySelector("#fc-m-submit")?.addEventListener("click", async () => {
      const title = (main.querySelector("#fc-m-title")?.value || "").trim();
      const cycles = parseInt(main.querySelector("#fc-m-cycles")?.value || "10", 10);
      const verilog = (main.querySelector("#fc-m-verilog")?.value || "").trim();
      const rawLines = (main.querySelector("#fc-m-signals")?.value || "").split("\n").map((x) => x.trim()).filter(Boolean);
      const signals = [];
      for (const ln of rawLines) {
        const cols = ln.split(",").map((x) => x.trim());
        if (!cols[0]) continue;
        const kind = (cols[1] || "reg").toLowerCase();
        const width = parseInt(cols[2] || "1", 10) || 1;
        const reset = cols[3] ?? "0";
        const s = { name: cols[0], kind, width, reset, desc: "" };
        if (kind === "input") {
          const seqStr = cols[4] || "";
          s.values = width === 1 && !seqStr.includes(" ") ? seqStr.split("") : seqStr.split(/\s+/).filter(Boolean);
        }
        signals.push(s);
      }
      if (!title || !verilog || !signals.length) {
        return window.toast("请填完题目标题、Verilog 代码和信号行定义！", "warn");
      }
      try {
        const res = await window.apiPost("/api/fpga/task/create", { title, cycles, verilog, signals, source: "manual" });
        fpgaUI.createOpen = false;
        fpgaUI.selectedTaskId = res.task.id;
        window.toast(`✅ 已创建自定义画板：${res.task.title}`, "success");
        await window.fetchState(true);
      } catch (err) {
        window.toast(`创建失败：${err.message}`, "warn");
      }
    });

    main.querySelector("#fpga-copy-last")?.addEventListener("click", () => window.copyText(fpgaUI.lastFpgaPrompt));
    main.querySelector("#fpga-dismiss-last")?.addEventListener("click", () => { fpgaUI.lastFpgaPrompt = ""; window.renderFpgaTimingView(main); });

    if (!task) return;

    main.querySelector("#btn-fpga-copy-v")?.addEventListener("click", () => {
      navigator.clipboard?.writeText(task.verilog || "");
      window.toast("已复制 Verilog 代码", "info");
    });
    main.querySelector("#btn-fpga-toggle-code")?.addEventListener("click", () => {
      fpgaUI.codeCollapsed = !fpgaUI.codeCollapsed;
      window.renderFpgaTimingView(main);
    });

    // Toolbar buttons
    main.querySelector("#btn-fpga-check")?.addEventListener("click", () => {
      fpgaUI.checkedResults[task.id] = gradeTask(task);
      window.renderFpgaTimingView(main);
    });
    main.querySelector("#btn-fpga-micro")?.addEventListener("click", () => {
      fpgaUI.microscopeOpen = !fpgaUI.microscopeOpen;
      window.renderFpgaTimingView(main);
      window.updateQaContextUI?.();
    });
    main.querySelector("#btn-fpga-overlay")?.addEventListener("click", () => {
      fpgaUI.showOverlay[task.id] = !fpgaUI.showOverlay[task.id];
      window.renderFpgaTimingView(main);
    });
    main.querySelector("#btn-banner-overlay")?.addEventListener("click", () => {
      fpgaUI.showOverlay[task.id] = !fpgaUI.showOverlay[task.id];
      window.renderFpgaTimingView(main);
    });
    main.querySelector("#btn-banner-micro")?.addEventListener("click", () => {
      const fe = fpgaUI.checkedResults[task.id]?.firstError;
      fpgaUI.microscopeOpen = true;
      if (fe) fpgaUI.microscopeCycle = fe.cycle;
      window.renderFpgaTimingView(main);
      window.updateQaContextUI?.();
    });
    main.querySelector("#btn-fpga-clear")?.addEventListener("click", () => {
      if (!window.confirm("确定清空当前时序图重画吗？")) return;
      (task.signals || []).forEach((s) => {
        if (s.kind !== "input") fpgaUI.workWave[task.id][s.name] = new Array(task.cycles).fill("");
      });
      delete fpgaUI.checkedResults[task.id];
      fpgaUI.activeBusEdit = null;
      scheduleFpgaDraftSave(task);
      window.renderFpgaTimingView(main);
    });
    main.querySelector("#btn-fpga-print")?.addEventListener("click", () => openPrintableSheet(task));

    // Clip summary into Markdown Notes!
    main.querySelector("#btn-fpga-note")?.addEventListener("click", async () => {
      const g = gradeTask(task);
      const notesLines = Object.entries(task.cycle_notes || {})
        .map(([k, v]) => `- **第 ${k} 拍**：${v}`);
      const content = [
        `> 🎯 **目标**：${task.goal || ""}`,
        g.hasExpected ? `- 自检结果：**${g.pct}%（${g.correct}/${g.total} 拍）**` : "",
        "",
        "```verilog",
        task.verilog,
        "```",
        notesLines.length ? "\n**关键时钟拍要点：**\n" + notesLines.join("\n") : "",
      ].filter(Boolean).join("\n");
      try {
        const res = await window.apiPost("/api/note/append", {
          name: window.app?.quickNoteTarget || "__daily__",
          source_tag: task.id,
          heading: task.title,
          content,
          create_daily_if_missing: true,
        });
        if (window.app) {
          window.app.noteCache[res.name] = res.markdown;
          window.app.state.version = res.version;
        }
        window.toast(`📌 已将 ${task.id} 代码与关键拍要点存入「${res.name}」！`, "success");
        await window.fetchState(true);
      } catch (err) {
        window.toast(`存入笔记失败：${err.message}`, "warn");
      }
    });

    // Submit to mentor
    main.querySelector("#btn-fpga-submit")?.addEventListener("click", async () => {
      const g = gradeTask(task);
      fpgaUI.checkedResults[task.id] = g;
      try {
        const res = await window.apiPost("/api/fpga/submit", {
          task_id: task.id,
          waveforms: fpgaUI.workWave[task.id],
          thinking_answers: fpgaUI.workAns[task.id],
          auto_grade: { correct: g.correct, total: g.total, pct: g.pct },
        });
        fpgaUI.lastFpgaPrompt = res.ai_prompt;
        window.toast(`📤 已提交 ${task.id}（${res.submission_id}）！`, "success");
        await window.fetchState(true);
      } catch (err) {
        window.toast(`提交失败：${err.message}`, "warn");
      }
    });

    // Thinking questions auto-save
    main.querySelectorAll("textarea[data-ftq-id]").forEach((ta) => {
      ta.addEventListener("input", () => {
        fpgaUI.workAns[task.id][ta.dataset.ftqId] = ta.value;
        scheduleFpgaDraftSave(task);
      });
    });

    // Microscope controls
    main.querySelector("#btn-micro-prev")?.addEventListener("click", () => {
      if (fpgaUI.microscopeCycle > 1) { fpgaUI.microscopeCycle--; window.renderFpgaTimingView(main); window.updateQaContextUI?.(); }
    });
    main.querySelector("#btn-micro-next")?.addEventListener("click", () => {
      if (fpgaUI.microscopeCycle < task.cycles) { fpgaUI.microscopeCycle++; window.renderFpgaTimingView(main); window.updateQaContextUI?.(); }
    });
    main.querySelector("#btn-micro-close")?.addEventListener("click", () => {
      fpgaUI.microscopeOpen = false;
      window.renderFpgaTimingView(main);
      window.updateQaContextUI?.();
    });
    main.querySelector("#fpga-micro-slider")?.addEventListener("input", (e) => {
      fpgaUI.microscopeCycle = parseInt(e.target.value, 10);
      window.renderFpgaTimingView(main);
      window.updateQaContextUI?.();
    });

    // Bus editor bindings
    bindBusBarEvents(main, task);

    // Interactive SVG waveform painting & clicking!
    bindSvgCanvasInteractions(main, task);
  }

  function bindBusBarEvents(main, task) {
    const ed = fpgaUI.activeBusEdit;
    if (!ed || ed.taskId !== task.id) return;
    const inp = main.querySelector("#fpga-bus-input");
    if (inp) {
      inp.focus();
      inp.select();
    }
    function commitBusVal(val, stepDelta) {
      fpgaUI.workWave[task.id][ed.sigName][ed.cycleIdx] = String(val ?? "").trim();
      if (fpgaUI.checkedResults[task.id]?.cellStatus?.[ed.sigName]) {
        fpgaUI.checkedResults[task.id].cellStatus[ed.sigName][ed.cycleIdx] = "";
      }
      scheduleFpgaDraftSave(task);
      const nextC = ed.cycleIdx + stepDelta;
      if (stepDelta !== 0 && nextC >= 0 && nextC < task.cycles) {
        fpgaUI.activeBusEdit = { taskId: task.id, sigName: ed.sigName, cycleIdx: nextC };
      } else if (stepDelta === 0) {
        fpgaUI.activeBusEdit = null;
      }
      window.renderFpgaTimingView(main);
    }
    main.querySelectorAll("[data-bus-opt]").forEach((b) => {
      b.addEventListener("click", () => commitBusVal(b.dataset.busOpt, 1));
    });
    main.querySelector("#fpga-bus-prev")?.addEventListener("click", () => commitBusVal(inp?.value ?? "", -1));
    main.querySelector("#fpga-bus-next")?.addEventListener("click", () => commitBusVal(inp?.value ?? "", 1));
    main.querySelector("#fpga-bus-close")?.addEventListener("click", () => commitBusVal(inp?.value ?? "", 0));
    inp?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey)) {
        e.preventDefault();
        commitBusVal(inp.value, 1);
      } else if (e.key === "Tab" && e.shiftKey) {
        e.preventDefault();
        commitBusVal(inp.value, -1);
      } else if (e.key === "Escape") {
        fpgaUI.activeBusEdit = null;
        window.renderFpgaTimingView(main);
      }
    });
  }

  function bindSvgCanvasInteractions(main, task) {
    const wrap = main.querySelector("#fpga-wave-wrap");
    if (!wrap) return;

    let painting = false;
    let paintSig = "";
    let paintVal = "1";

    function redrawSvgInPlace() {
      wrap.innerHTML = buildWaveformSvgHtml(task);
      attachSvgListeners();
    }

    function set1BitCell(sigName, cycIdx, val) {
      if (fpgaUI.workWave[task.id][sigName][cycIdx] === val) return false;
      fpgaUI.workWave[task.id][sigName][cycIdx] = val;
      if (fpgaUI.checkedResults[task.id]?.cellStatus?.[sigName]) {
        fpgaUI.checkedResults[task.id].cellStatus[sigName][cycIdx] = "";
      }
      scheduleFpgaDraftSave(task);
      return true;
    }

    function attachSvgListeners() {
      const svg = wrap.querySelector("#fpga-wave-svg");
      if (!svg) return;

      // Click cycle number to inspect in microscope
      svg.querySelectorAll("[data-pick-cyc]").forEach((el) => {
        el.addEventListener("click", () => {
          fpgaUI.microscopeOpen = true;
          fpgaUI.microscopeCycle = parseInt(el.dataset.pickCyc, 10);
          window.renderFpgaTimingView(main);
          window.updateQaContextUI?.();
        });
      });

      svg.querySelectorAll(".fw-hit").forEach((rect) => {
        const sigName = rect.dataset.sig;
        const cycIdx = parseInt(rect.dataset.cyc, 10);
        const is1Bit = rect.dataset.bit === "1";

        rect.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          fpgaUI.workWave[task.id][sigName][cycIdx] = "";
          if (fpgaUI.checkedResults[task.id]?.cellStatus?.[sigName]) {
            fpgaUI.checkedResults[task.id].cellStatus[sigName][cycIdx] = "";
          }
          scheduleFpgaDraftSave(task);
          redrawSvgInPlace();
        });

        rect.addEventListener("pointerdown", (e) => {
          if (e.button !== 0) return;
          if (!is1Bit) {
            fpgaUI.activeBusEdit = { taskId: task.id, sigName, cycleIdx: cycIdx };
            window.renderFpgaTimingView(main);
            return;
          }
          e.preventDefault();
          const cur = fpgaUI.workWave[task.id][sigName][cycIdx];
          // Determine click half (top half -> 1, bottom half -> 0); if already that value, toggle!
          const rBox = rect.getBoundingClientRect();
          const relY = (e.clientY - rBox.top) / Math.max(1, rBox.height);
          const wanted = relY < 0.5 ? "1" : "0";
          paintVal = cur === wanted ? (wanted === "1" ? "0" : "1") : wanted;
          paintSig = sigName;
          painting = true;
          set1BitCell(sigName, cycIdx, paintVal);
          redrawSvgInPlace();
        });

        rect.addEventListener("pointerenter", () => {
          if (!painting || !is1Bit || sigName !== paintSig) return;
          if (set1BitCell(sigName, cycIdx, paintVal)) {
            redrawSvgInPlace();
          }
        });
      });
    }

    const stopPaint = () => { painting = false; paintSig = ""; };
    window.removeEventListener("pointerup", window._hwFpgaStopPaint);
    window._hwFpgaStopPaint = stopPaint;
    window.addEventListener("pointerup", stopPaint);

    attachSvgListeners();
  }
})();
