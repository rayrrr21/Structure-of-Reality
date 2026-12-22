// v8-receipt.js — Honest RP04 15 mK Cryo-Till & Real-Time Shot-Averaging Integrator
// Imports strictly from science-data.js. Zero Math.random() — reproducible seeded traces & barcodes.

import { CAPS, RP04, META, computeReceiptStats, fmtSci, seededRng } from './science-data.js';

export function createReceiptLab({
  onChange = () => {},
  onFoley = () => {},
  onHaptic = () => {},
  onToast = () => {},
} = {}) {
  const state = {
    capIdx: 1,       // Default: Part III Reference (1e-21 J/K, SNR1 = 0.081, N_5sigma = 3,769)
    driftOn: true,
    cdsOn: true,
    shots: 1,        // Honest default: N = 1 (signal genuinely buried in thermal jitter!)
    torn: false,
    printing: false,
  };

  let holdRaf = 0;
  let holdActive = false;
  let holdStartMs = 0;
  let holdStartShots = 1;
  let lastGeigerMs = 0;
  let dragStartY = 0;
  let dragging = false;
  let dragOffset = 0;
  let traceCache = { pts: [], sigMin: 0, sigMax: 0, nPts: 140, yScale: 1 };
  let printTimer = 0;
  let disposed = false;

  const $ = id => document.getElementById(id);
  const elScope = $('scope-canvas');
  const elPaper = document.querySelector('.rc-paper');
  const elPaperWrap = document.querySelector('.rc-paper-wrap');
  const elStub = document.querySelector('.rc-stub');
  const elStamp = document.querySelector('.rc-stamp');
  const elBarcode = document.querySelector('.rc-barcode');
  const elAccumBtn = document.querySelector('.accum-btn');
  const elAccumFill = document.querySelector('.accum-fill');
  const elRailFill = document.querySelector('.accum-rail-fill');
  const elAccumVal = $('accum-n-val');
  const elAccumSnr = $('accum-snr-val');
  const elScopeLbl = document.querySelector('.scope-label');
  const elSerial = $('rc-serial');
  const elTolVal = $('rc-qmin');
  const elNoiseVal = $('rc-noise');
  const elSnr1Val = $('rc-snr1');
  const elSnrNVal = $('rc-snrn');
  const elTempJump = $('rc-dt');
  const elN3 = $('rc-n3');
  const elN5 = $('rc-n5');
  const elCapName = $('rc-cap-name');
  const elCapCtx = $('rc-cap-ctx');
  const elCdsStatus = $('rc-cds-status');
  const elDriftBtn = $('toggle-drift');
  const elCdsBtn = $('toggle-cds');
  const elNextCapBtn = $('btn-next-cap');
  const elReprintBtn = $('btn-reprint');
  const elShareBtn = $('btn-share-card');
  const elShotRange = $('shot-range');

  function getStats() {
    return computeReceiptStats({
      capIdx: state.capIdx,
      driftOn: state.driftOn,
      cdsOn: state.cdsOn,
      shots: state.shots,
      T_K: RP04.constants.T0_K,
    });
  }

  // Generate an honest scale-true Monte Carlo trace (averaged over N shots: σ scales as 1/√N!)
  function buildTrace(stats) {
    const nPts = 144;
    const stepIdx = Math.floor(nPts * 0.42);
    const rng = seededRng(stats.seedHash ^ 0x9E3779B9);
    const invSqrtN = 1 / Math.sqrt(stats.shots);
    const tauPts = 28; // thermal relaxation τ_th = 10 μs visual window

    // Normalized units where Landauer step peak = +1.0
    const whiteSigma = (stats.dE_white / stats.qMin) * invSqrtN;
    const driftSigma = stats.driftOn
      ? ((stats.cdsOn ? stats.dE_eff * 0.16 : stats.dE_eff * 0.92) / stats.qMin) * (stats.cdsOn ? invSqrtN : Math.pow(stats.shots, -0.18))
      : 0;

    // Box-Muller normal generator + pink 1/f random walk
    let walk = 0;
    const raw = new Array(nPts);
    for (let i = 0; i < nPts; i++) {
      const u1 = Math.max(1e-6, rng());
      const u2 = rng();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      const u3 = Math.max(1e-6, rng());
      const u4 = rng();
      const zp = Math.sqrt(-2 * Math.log(u3)) * Math.cos(2 * Math.PI * u4);
      walk = walk * 0.94 + zp * driftSigma * 0.28;
      // Exponential thermal decay step starting at t0 (Landauer bit reset)
      const signal = i >= stepIdx ? Math.exp(-(i - stepIdx) / tauPts) : 0;
      const noise = z * whiteSigma + walk;
      raw[i] = { signal, noise, total: signal + noise };
    }

    // Apply CDS subtraction visually (removes pre-trigger baseline average)
    let baseline = 0;
    if (stats.driftOn && stats.cdsOn) {
      let s = 0;
      for (let i = 0; i < stepIdx; i++) s += raw[i].total;
      baseline = s / stepIdx;
    }

    const pts = raw.map(r => r.total - baseline);
    const sigOnly = raw.map(r => r.signal);
    const maxAbs = Math.max(1.35, ...pts.map(v => Math.abs(v)));
    // Dynamic auto-range clamped nicely so N=1 looks genuinely chaotic while N_5σ frames the clean spike!
    const yScale = Math.min(24, maxAbs * 1.12);
    return { pts, sigOnly, stepIdx, nPts, yScale, sigmaN: 1 / Math.max(stats.snrN, 1e-4) };
  }

  function drawScope(stats) {
    if (!elScope) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = elScope.getBoundingClientRect();
    const w = Math.max(220, Math.round(rect.width || 420));
    const h = Math.max(120, Math.round(rect.height || 160));
    if (elScope.width !== w * dpr || elScope.height !== h * dpr) {
      elScope.width = w * dpr;
      elScope.height = h * dpr;
    }
    const ctx = elScope.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background obsidian phosphor plate
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, w, h);

    const trace = buildTrace(stats);
    traceCache = trace;
    const padX = 12, padY = 16;
    const plotW = w - padX * 2, plotH = h - padY * 2;
    const yOf = val => {
      const zeroY = padY + plotH * 0.66;
      const ampPx = plotH * 0.56;
      return zeroY - (val / trace.yScale) * ampPx;
    };

    // Subtle hairline graticule
    ctx.strokeStyle = 'rgba(240,234,220,0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const gy = padY + (plotH * i) / 4;
      ctx.beginPath(); ctx.moveTo(padX, gy); ctx.lineTo(w - padX, gy); ctx.stroke();
    }
    for (let i = 0; i <= 6; i++) {
      const gx = padX + (plotW * i) / 6;
      ctx.beginPath(); ctx.moveTo(gx, padY); ctx.lineTo(gx, h - padY); ctx.stroke();
    }

    const triggerX = padX + (trace.stepIdx / (trace.nPts - 1)) * plotW;
    ctx.strokeStyle = 'rgba(217,168,98,0.28)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(triggerX, padY); ctx.lineTo(triggerX, h - padY); ctx.stroke();
    ctx.setLineDash([]);

    // 1σ thermal jitter band around zero
    const bandTop = yOf(trace.sigmaN);
    const bandBot = yOf(-trace.sigmaN);
    ctx.fillStyle = stats.driftOn && !stats.cdsOn ? 'rgba(200,100,82,0.12)' : 'rgba(104,212,197,0.08)';
    ctx.fillRect(padX, Math.max(padY, bandTop), plotW, Math.max(1, Math.min(h - padY, bandBot) - Math.max(padY, bandTop)));

    // Zero line
    ctx.strokeStyle = 'rgba(240,234,220,0.22)';
    ctx.beginPath(); ctx.moveTo(padX, yOf(0)); ctx.lineTo(w - padX, yOf(0)); ctx.stroke();

    // Dashed ideal Landauer pulse overlay (subtle gold guide so eye sees where the hidden bill lives)
    ctx.strokeStyle = 'rgba(217,168,98,0.48)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let i = 0; i < trace.nPts; i++) {
      const x = padX + (i / (trace.nPts - 1)) * plotW;
      const y = yOf(trace.sigOnly[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Actual averaged noisy waveform (cryo teal when clean/locked, alert terracotta if drift contaminates)
    const waveColor = stats.driftOn && !stats.cdsOn
      ? '#c86452'
      : (stats.snrN >= 5 ? '#68d4c5' : (stats.snrN >= 3 ? '#d9a862' : 'rgba(240,234,220,0.82)'));
    ctx.strokeStyle = waveColor;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    for (let i = 0; i < trace.nPts; i++) {
      const x = padX + (i / (trace.nPts - 1)) * plotW;
      const y = Math.max(padY - 2, Math.min(h - padY + 2, yOf(trace.pts[i])));
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Corner micro-legend (canvas ≥10px legible)
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(240,234,220,0.52)';
    ctx.fillText(`t₀ reset`, triggerX + 4, padY + 10);
    ctx.fillStyle = 'rgba(217,168,98,0.8)';
    ctx.fillText(`scale ±${trace.yScale.toFixed(1)}× Q_min`, padX + 4, h - 5);
  }

  function renderBarcode(bits) {
    if (!elBarcode) return;
    elBarcode.innerHTML = '';
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${bits.length * 3} 32`);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '28');
    svg.setAttribute('aria-hidden', 'true');
    bits.forEach((b, i) => {
      if (!b) return;
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(i * 3));
      r.setAttribute('y', '0');
      r.setAttribute('width', i % 7 === 0 ? '2.4' : '1.6');
      r.setAttribute('height', '32');
      r.setAttribute('fill', '#171512');
      svg.appendChild(r);
    });
    elBarcode.appendChild(svg);
  }

  function updateStamp(stats, slam = false) {
    if (!elStamp) return;
    elStamp.className = 'rc-stamp';
    if (stats.status === '5SIGMA_LOCK') {
      elStamp.textContent = '5σ BILL VERIFIED';
      elStamp.classList.add('rc-stamp--cryo');
    } else if (stats.status === '3SIGMA_HINT') {
      elStamp.textContent = '3σ SIGNAL EMERGING';
      elStamp.classList.add('rc-stamp--gold');
    } else if (stats.status === 'DRIFT_CONTAMINATED' || stats.status === 'UNFILTERED_DRIFT') {
      elStamp.textContent = 'UNFILTERED 1/f DRIFT';
    } else {
      elStamp.textContent = `BURIED · ${stats.snrN.toFixed(2)}σ`;
      elStamp.classList.add('rc-stamp--gold');
    }
    if (slam) {
      void elStamp.offsetWidth;
      elStamp.classList.add('slam');
    }
  }

  function render(opts = {}) {
    const stats = getStats();
    if (elSerial) elSerial.textContent = stats.serial;
    if (elTolVal) elTolVal.textContent = `${fmtSci(stats.qMin, 3)} J`;
    if (elNoiseVal) elNoiseVal.textContent = `${fmtSci(stats.dE_avg_N, 2)} J`;
    if (elSnr1Val) elSnr1Val.textContent = `${stats.snr1.toFixed(4)} : 1`;
    if (elSnrNVal) elSnrNVal.textContent = `${stats.snrN.toFixed(2)}σ`;
    if (elTempJump) elTempJump.textContent = stats.dT_jump >= 1e-3 ? `${(stats.dT_jump * 1e3).toFixed(2)} mK` : `${(stats.dT_jump * 1e6).toFixed(1)} μK`;
    if (elN3) elN3.textContent = stats.n3sigma.toLocaleString();
    if (elN5) elN5.textContent = stats.n5sigma.toLocaleString();
    if (elCapName) elCapName.textContent = `${stats.cap.label} (${stats.cap.shortLabel})`;
    if (elCapCtx) elCapCtx.textContent = stats.cap.context;
    if (elCdsStatus) elCdsStatus.textContent = stats.driftOn ? (stats.cdsOn ? `CDS ACTIVE · ${stats.cdsReductionX.toFixed(2)}× SUPPRESSION` : '1/f DRIFT UNFILTERED') : 'WHITE PHONON FLOOR ONLY';
    if (elAccumVal) elAccumVal.textContent = stats.shots.toLocaleString();
    if (elAccumSnr) elAccumSnr.textContent = `${stats.snrN.toFixed(2)}σ`;

    // Log progress toward N_5σ (capped smoothly at 100%)
    const logMax = Math.log10(Math.max(10, stats.n5sigma * 1.4));
    const logNow = Math.log10(Math.max(1, stats.shots));
    const pct = Math.max(0, Math.min(100, (logNow / logMax) * 100));
    if (elAccumFill) elAccumFill.style.width = `${pct}%`;
    if (elRailFill) elRailFill.style.width = `${pct}%`;
    if (elShotRange) {
      elShotRange.value = String(Math.round((Math.log10(stats.shots) / Math.log10(260000)) * 1000));
    }
    if (elScopeLbl) {
      elScopeLbl.textContent = stats.shots === 1
        ? `SINGLE SHOT · SNR = ${stats.snr1.toFixed(3)} · ${stats.driftOn && !stats.cdsOn ? '1/f ON' : 'CDS ' + (stats.cdsOn ? 'ON' : 'OFF')}`
        : `AVG N = ${stats.shots.toLocaleString()} · SNR = ${stats.snrN.toFixed(2)}σ · ${stats.driftOn && !stats.cdsOn ? '1/f DRIFT' : (stats.cdsOn ? 'CDS LOCK' : 'WHITE')}`;
    }

    // Sync capacitor radiogroup cards
    document.querySelectorAll('.cap-btn').forEach((btn, idx) => {
      const sel = idx === state.capIdx;
      btn.classList.toggle('is-active', sel);
      btn.setAttribute('aria-checked', String(sel));
      btn.tabIndex = sel ? 0 : -1;
    });

    if (elDriftBtn) {
      elDriftBtn.classList.toggle('is-active', state.driftOn);
      elDriftBtn.setAttribute('aria-pressed', String(state.driftOn));
    }
    if (elCdsBtn) {
      elCdsBtn.classList.toggle('is-active', state.cdsOn);
      elCdsBtn.setAttribute('aria-pressed', String(state.cdsOn));
    }

    if (elPaper) {
      elPaper.classList.toggle('is-torn', state.torn);
      elPaper.classList.toggle('is-sigma5', stats.snrN >= 5 && (!stats.driftOn || stats.cdsOn));
      elPaper.classList.toggle('is-alert', stats.driftOn && !stats.cdsOn);
    }
    if (elStub) elStub.classList.toggle('is-visible', state.torn);

    updateStamp(stats, Boolean(opts.slam));
    renderBarcode(stats.barcodeBits);
    drawScope(stats);
    onChange(stats);
  }

  function triggerPrint() {
    if (state.printing) return;
    state.torn = false;
    state.printing = true;
    if (elPaper) {
      elPaper.style.transform = '';
      elPaper.classList.remove('is-torn');
      elPaper.classList.add('printing');
    }
    onFoley('print');
    onHaptic(18);
    clearTimeout(printTimer);
    printTimer = setTimeout(() => {
      state.printing = false;
      if (elPaper) elPaper.classList.remove('printing');
      onFoley('stamp');
      render({ slam: true });
    }, 520);
  }

  function performTear() {
    if (state.torn) return;
    state.torn = true;
    if (elPaper) {
      elPaper.style.transform = '';
      elPaper.classList.remove('is-dragging');
      elPaper.classList.add('is-torn');
    }
    if (elStub) elStub.classList.add('is-visible');
    onFoley('tear');
    onHaptic(28);
    onToast('Receipt torn — use "Next Capacitor →" or "Reprint" (capacitor preserved).');
  }

  // Hold-to-Accumulate logarithmic ramp (1 → N_5σ!)
  function stopHold() {
    holdActive = false;
    if (holdRaf) cancelAnimationFrame(holdRaf);
    holdRaf = 0;
    if (elAccumBtn) elAccumBtn.classList.remove('is-charging');
  }

  function stepHold(now) {
    if (!holdActive || disposed) return;
    const statsBefore = getStats();
    const t = Math.min(1, (now - holdStartMs) / 2900);
    const maxN = Math.max(statsBefore.n5sigma * 1.35, 3800);
    const startLog = Math.log10(Math.max(1, holdStartShots));
    const endLog = Math.log10(maxN);
    const nextN = Math.min(500000, Math.round(Math.pow(10, startLog + (endLog - startLog) * t)));
    const crossed5 = statsBefore.snrN < 5 && (statsBefore.snr1 * Math.sqrt(nextN) >= 5);
    state.shots = nextN;
    if (now - lastGeigerMs > Math.max(48, 150 - t * 95)) {
      lastGeigerMs = now;
      onFoley('geiger', t);
    }
    if (crossed5) {
      onFoley('lock');
      onHaptic(32);
      render({ slam: true });
    } else {
      render();
    }
    if (t >= 1) {
      stopHold();
      return;
    }
    holdRaf = requestAnimationFrame(stepHold);
  }

  function startHold() {
    if (holdActive) return;
    const stats = getStats();
    if (stats.shots >= stats.n5sigma * 1.3) state.shots = 1;
    holdActive = true;
    holdStartMs = performance.now();
    holdStartShots = state.shots;
    lastGeigerMs = 0;
    if (elAccumBtn) elAccumBtn.classList.add('is-charging');
    holdRaf = requestAnimationFrame(stepHold);
  }

  // Gallery 1200×1500 PNG Share-Card Exporter (awaited on document.fonts.ready)
  async function exportShareCard() {
    if (document.fonts?.ready) {
      try { await document.fonts.ready; } catch {}
    }
    const stats = getStats();
    const W = 1200, H = 1500;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');

    // Deep obsidian museum mat + warm cream thermal slip
    ctx.fillStyle = '#040507';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(217,168,98,0.06)';
    ctx.fillRect(72, 72, W - 144, H - 144);
    ctx.strokeStyle = 'rgba(217,168,98,0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(72, 72, W - 144, H - 144);

    // Thermal paper slip
    const px = 160, py = 128, pw = 880, ph = 1170;
    ctx.fillStyle = '#f4efe2';
    ctx.fillRect(px, py, pw, ph);

    // Subtle deterministic paper grain
    const gRng = seededRng(stats.seedHash);
    ctx.fillStyle = 'rgba(20,18,15,0.028)';
    for (let i = 0; i < 4200; i++) {
      ctx.fillRect(px + gRng() * pw, py + gRng() * ph, 2, 2);
    }

    // Header
    ctx.fillStyle = '#141310';
    ctx.font = '400 22px "JetBrains Mono", monospace';
    ctx.fillText('STRUCTURE OF REALITY  ·  RP04 CRYO-TILL', px + 56, py + 76);
    ctx.font = 'italic 400 58px "Instrument Serif", Georgia, serif';
    ctx.fillText('Thermodynamic Render Receipt', px + 56, py + 148);
    ctx.fillStyle = 'rgba(20,19,16,0.6)';
    ctx.font = '400 20px "JetBrains Mono", monospace';
    ctx.fillText(`SERIAL ${stats.serial}   ·   T₀ = 15.0 mK (181.7× < CMB)`, px + 56, py + 190);

    // Dashed rule helper
    const dash = y => {
      ctx.strokeStyle = 'rgba(20,19,16,0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.moveTo(px + 56, y); ctx.lineTo(px + pw - 56, y); ctx.stroke();
      ctx.setLineDash([]);
    };
    dash(py + 216);

    // Key receipt rows
    const rows = [
      ['LANDAUER TOLL  Q_min', `${fmtSci(stats.qMin, 3)} J`],
      ['ABSORBER  C', `${stats.cap.label} (${stats.cap.shortLabel})`],
      ['ENSEMBLE SHOTS  N', stats.shots.toLocaleString()],
      ['EFFECTIVE RMS NOISE (N)', `${fmtSci(stats.dE_avg_N, 2)} J`],
      ['SINGLE-SHOT SNR₁', `${stats.snr1.toFixed(4)} : 1`],
      ['INTEGRATED SNR(N)', `${stats.snrN.toFixed(2)}σ`],
      ['3σ / 5σ CYCLES NEEDED', `${stats.n3sigma.toLocaleString()} / ${stats.n5sigma.toLocaleString()}`],
      ['CDS FILTER (1/f DRIFT)', stats.driftOn ? (stats.cdsOn ? `ON · ${stats.cdsReductionX.toFixed(2)}× SUPPR.` : 'OFF · DRIFT EXPOSED') : 'WHITE FLOOR ONLY'],
    ];
    let ry = py + 272;
    rows.forEach(([k, v]) => {
      ctx.fillStyle = 'rgba(20,19,16,0.64)';
      ctx.font = '500 20px "JetBrains Mono", monospace';
      ctx.fillText(k, px + 56, ry);
      ctx.fillStyle = '#141310';
      ctx.textAlign = 'right';
      ctx.font = '600 21px "JetBrains Mono", monospace';
      ctx.fillText(v, px + pw - 56, ry);
      ctx.textAlign = 'left';
      ry += 44;
    });

    dash(ry - 8);

    // Embedded averaged oscilloscope trace card!
    const ox = px + 56, oy = ry + 18, ow = pw - 112, oh = 240;
    ctx.fillStyle = '#07090d';
    ctx.fillRect(ox, oy, ow, oh);
    const tr = traceCache.pts.length ? traceCache : buildTrace(stats);
    const yOf = val => oy + oh * 0.66 - (val / tr.yScale) * (oh * 0.56);
    ctx.strokeStyle = 'rgba(217,168,98,0.5)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    tr.sigOnly.forEach((v, i) => {
      const x = ox + 16 + (i / (tr.nPts - 1)) * (ow - 32);
      if (i === 0) ctx.moveTo(x, yOf(v)); else ctx.lineTo(x, yOf(v));
    });
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = stats.driftOn && !stats.cdsOn ? '#c86452' : '#68d4c5';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    tr.pts.forEach((v, i) => {
      const x = ox + 16 + (i / (tr.nPts - 1)) * (ow - 32);
      const y = Math.max(oy + 10, Math.min(oy + oh - 10, yOf(v)));
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Stamp box
    const stText = stats.status === '5SIGMA_LOCK' ? '5σ BILL VERIFIED'
      : stats.status === '3SIGMA_HINT' ? '3σ SIGNAL EMERGING'
      : stats.driftOn && !stats.cdsOn ? 'UNFILTERED 1/f DRIFT' : `BURIED · ${stats.snrN.toFixed(2)}σ`;
    const stCol = stats.driftOn && !stats.cdsOn ? '#a63e2c' : (stats.snrN >= 5 ? '#1b7a6d' : '#9c6c23');
    ctx.save();
    ctx.translate(px + pw - 245, oy + oh + 92);
    ctx.rotate(-0.07);
    ctx.strokeStyle = stCol; ctx.lineWidth = 4;
    ctx.strokeRect(-165, -34, 330, 68);
    ctx.fillStyle = stCol;
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(stText, 0, 9);
    ctx.restore();

    // Deterministic barcode
    const bx = px + 56, by = oy + oh + 58;
    ctx.fillStyle = '#141310';
    stats.barcodeBits.forEach((b, i) => {
      if (b) ctx.fillRect(bx + i * 7, by, i % 7 === 0 ? 5 : 3.2, 66);
    });

    // Honest footnote
    dash(py + ph - 122);
    ctx.fillStyle = 'rgba(20,19,16,0.62)';
    ctx.font = '400 16px "JetBrains Mono", monospace';
    ctx.fillText('* White-phonon floor (no amp/cable noise). +0.25% EM bias + shared seed=42.', px + 56, py + ph - 82);
    ctx.fillText('  Graphene ref: Kokkoniemi et al. (2020), Nature 586, 47–51 (Kelvin→15 mK*).', px + 56, py + ph - 54);

    // Outer gallery footer
    ctx.fillStyle = 'rgba(240,234,220,0.62)';
    ctx.font = '400 20px "JetBrains Mono", monospace';
    ctx.fillText('RAHMAN R. RICHARDSON  ·  THE STRUCTURE OF REALITY PROJECT', 160, 1368);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#d9a862';
    ctx.fillText(META.urls.site.replace(/^https?:\/\//, ''), 1040, 1368);

    const a = document.createElement('a');
    a.download = `structure-of-reality-receipt-${stats.serial}.png`;
    a.href = c.toDataURL('image/png');
    a.click();
    onFoley('latch');
    onToast(`Saved gallery share card ${stats.serial}.png`);
  }

  // Event bindings
  const handlers = [];
  const bind = (el, ev, fn, opts) => {
    if (!el) return;
    el.addEventListener(ev, fn, opts);
    handlers.push([el, ev, fn, opts]);
  };

  document.querySelectorAll('.cap-btn').forEach((btn, idx) => {
    bind(btn, 'click', () => {
      state.capIdx = idx;
      onFoley('latch');
      onHaptic(12);
      render({ slam: false });
    });
    bind(btn, 'keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const dir = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
      const next = (idx + dir + CAPS.length) % CAPS.length;
      state.capIdx = next;
      const target = document.querySelectorAll('.cap-btn')[next];
      target?.focus();
      onFoley('tick', 1 + next * 0.08);
      render();
    });
  });

  bind(elDriftBtn, 'click', () => {
    state.driftOn = !state.driftOn;
    onFoley('latch');
    render({ slam: true });
  });
  bind(elCdsBtn, 'click', () => {
    state.cdsOn = !state.cdsOn;
    onFoley('cds');
    onHaptic(14);
    render({ slam: true });
  });
  bind(elNextCapBtn, 'click', () => {
    state.capIdx = (state.capIdx + 1) % CAPS.length;
    onFoley('latch');
    triggerPrint();
  });
  bind(elReprintBtn, 'click', triggerPrint);
  bind(elShareBtn, 'click', exportShareCard);

  bind(elShotRange, 'input', e => {
    const t = Number(e.target.value) / 1000;
    state.shots = Math.max(1, Math.round(Math.pow(10, t * Math.log10(260000))));
    onFoley('tick', 0.8 + t * 0.8);
    render();
  });

  document.querySelectorAll('.accum-preset').forEach(btn => {
    bind(btn, 'click', () => {
      const mode = btn.dataset.preset;
      const st = getStats();
      state.shots = mode === '1' ? 1 : mode === '3s' ? st.n3sigma : mode === '5s' ? st.n5sigma : 100;
      if (mode === '5s') onFoley('lock'); else onFoley('geiger', mode === '3s' ? 0.72 : 0.35);
      render({ slam: mode === '5s' || mode === '3s' });
    });
  });

  if (elAccumBtn) {
    bind(elAccumBtn, 'pointerdown', e => { e.preventDefault(); startHold(); });
    bind(window, 'pointerup', stopHold);
    bind(window, 'pointercancel', stopHold);
    bind(elAccumBtn, 'keydown', e => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        const st = getStats();
        state.shots = st.shots < st.n3sigma ? st.n3sigma : (st.shots < st.n5sigma ? st.n5sigma : 1);
        onFoley(state.shots >= st.n5sigma ? 'lock' : 'geiger', 0.8);
        render({ slam: true });
      }
    });
  }

  // Tactile pointer drag-to-tear gesture on the thermal receipt slip
  if (elPaper && elPaperWrap) {
    bind(elPaper, 'pointerdown', e => {
      if (state.torn || e.target.closest('button, input, a')) return;
      dragging = true;
      dragStartY = e.clientY;
      dragOffset = 0;
      elPaper.classList.add('is-dragging');
      elPaper.setPointerCapture?.(e.pointerId);
    });
    bind(elPaper, 'pointermove', e => {
      if (!dragging) return;
      dragOffset = Math.max(0, e.clientY - dragStartY);
      const tilt = Math.min(8, dragOffset * 0.055);
      elPaper.style.transform = `translate3d(0, ${dragOffset}px, 0) rotate(${tilt}deg)`;
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      elPaper.classList.remove('is-dragging');
      if (dragOffset > 96) performTear();
      else elPaper.style.transform = '';
      dragOffset = 0;
    };
    bind(elPaper, 'pointerup', endDrag);
    bind(elPaper, 'pointercancel', endDrag);
  }

  const tearBtn = $('btn-tear-receipt');
  bind(tearBtn, 'click', () => {
    if (state.torn) triggerPrint();
    else performTear();
  });

  bind(window, 'resize', () => drawScope(getStats()));

  // Synchronous initial receipt render (honest N=1!)
  render();

  return {
    getState: () => ({ ...state }),
    getStats,
    setState(patch = {}) {
      Object.assign(state, patch);
      render();
    },
    triggerPrint,
    exportShareCard,
    dispose() {
      disposed = true;
      stopHold();
      clearTimeout(printTimer);
      handlers.forEach(([el, ev, fn, opts]) => el.removeEventListener(ev, fn, opts));
    },
  };
}
