// v8-ui.js — Editorial DOM Controller, Horizon SVG + train.csv Theatre, Specimen Archive & Reticle
// Imports strictly from science-data.js. Zero race conditions, full A11y & URL deep-link sync.

import { META, VIEWS, OBS_META, RP01, KAGGLE, PLATES, ERRATA, CITATIONS, BIBTEX, fmtSci, encodeUrlState } from './science-data.js';

export function createEditorialUI({
  onChapter = () => {},
  onMode = () => {},
  onStation = () => {},
  onRho = () => {},
  onHorizon = () => {},
  onHeat = () => {},
  onTriggerStation = () => {},
  onToggleAudio = () => {},
  onReplayPortal = () => {},
  onEnterPortal = () => {},
  onFoley = () => {},
  getReceiptState = () => ({}),
} = {}) {
  const $ = id => document.getElementById(id);
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
  const finePointer = window.matchMedia?.('(pointer: fine)')?.matches || false;

  const state = {
    chapter: 0,
    mode: 'intuition',
    station: 0,
    rho: 28,
    horizonSys: 'lorenz63',
    horizonNorm: 0.36,
    heat: 0.25,
    introOpen: true,
    archiveOpen: false,
    shortcutsOpen: false,
    archiveTab: 'plates',
    divDist: 0.0005,
    lastVel: 0,
    receiptSnrN: 0.08,
    shutterGen: 0,
    lastFocused: null,
  };

  let toastTimer = 0;
  function toast(msg) {
    const el = document.querySelector('.toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  // Cryptographic scramble-decode tick for key readouts
  const GLYPHS = '0123456789·−+=λτΣΔ';
  function scrambleText(el, finalText, ms = 260) {
    if (!el) return;
    if (reducedMotion || !finalText) { el.textContent = finalText; return; }
    const start = performance.now();
    const len = finalText.length;
    const step = now => {
      const p = Math.min(1, (now - start) / ms);
      let out = '';
      for (let i = 0; i < len; i++) {
        const ch = finalText[i];
        if (ch === ' ' || p > (i / len) * 0.72 + 0.28) out += ch;
        else out += GLYPHS[(Math.floor(now * 0.08) + i * 7) % GLYPHS.length];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = finalText;
    };
    requestAnimationFrame(step);
  }

  function syncUrl() {
    try {
      const rc = getReceiptState();
      const view = VIEWS[state.chapter]?.id || 'overview';
      const hash = encodeUrlState({
        view, station: state.station, mode: state.mode, horizon: state.horizonSys,
        capIdx: rc.capIdx ?? 1, driftOn: rc.driftOn ?? true, cdsOn: rc.cdsOn ?? true, shots: rc.shots ?? 1,
      });
      if (window.location.hash !== hash) history.replaceState(null, '', hash);
    } catch {}
  }

  // Continuous scroll-visibility envelope with strict pointer-events gating!
  const views = Array.from(document.querySelectorAll('.view'));
  function applyScrollEnvelope(s) {
    views.forEach((el, idx) => {
      const dist = Math.abs(s - idx);
      const alpha = Math.max(0, Math.min(1, 1 - dist * 1.45));
      el.style.opacity = alpha.toFixed(3);
      if (window.innerWidth > 760) {
        const dy = (idx - s) * 26;
        el.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;
      } else {
        el.style.transform = '';
      }
      const interactive = alpha > 0.55 && !state.introOpen;
      el.classList.toggle('is-interactive', interactive);
      el.classList.toggle('is-current', idx === Math.round(s));
      el.setAttribute('aria-hidden', String(!interactive));
      if ('inert' in el) el.inert = !interactive;
    });

    // Vertical depth ruler fill + knob
    const pct = Math.max(0, Math.min(100, (s / 4) * 100));
    const rf = document.querySelector('.ruler-fill');
    const rk = document.querySelector('.ruler-knob');
    if (rf) rf.style.height = `${pct}%`;
    if (rk) rk.style.top = `${pct}%`;
  }

  function setChapter(idx, { silent = false, skipCallback = false } = {}) {
    const c = Math.max(0, Math.min(4, idx | 0));
    state.chapter = c;
    document.body.dataset.chapter = String(c);
    document.querySelectorAll('.nav-links a, .rail-btn').forEach(el => {
      const match = Number(el.dataset.ch) === c;
      el.classList.toggle('is-active', match);
      if (match) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
    });
    const rCount = document.querySelector('.rail-counter');
    if (rCount) rCount.textContent = `${VIEWS[c].code} / 05`;
    const rLbl = document.querySelector('.rail-counter-label');
    if (rLbl) rLbl.textContent = VIEWS[c].label.toUpperCase();
    document.querySelectorAll('.rail-seg').forEach((seg, i) => seg.classList.toggle('is-active', i === c));
    // Re-trigger split-line reveals cleanly inside current view
    const activeView = views[c];
    if (activeView) {
      activeView.querySelectorAll('.split-line').forEach(sl => {
        sl.classList.remove('is-revealed');
        void sl.offsetWidth;
        sl.classList.add('is-revealed');
      });
    }
    if (!skipCallback) onChapter(c);
    if (!silent) onFoley('tick', 0.9 + c * 0.08);
    syncUrl();
  }

  function setMode(mode, originEl = null) {
    state.mode = mode === 'physicist' ? 'physicist' : 'intuition';
    document.body.dataset.mode = state.mode;
    const sw = document.querySelector('.hw-switch');
    if (sw) {
      sw.classList.toggle('on', state.mode === 'physicist');
      sw.setAttribute('aria-checked', String(state.mode === 'physicist'));
    }
    const lbl = document.querySelector('.lumen-tag');
    if (lbl) scrambleText(lbl, state.mode === 'physicist' ? 'PHYSICIST LENS' : 'EXPLORER LENS', 220);
    let origin = null;
    if (originEl) {
      const r = originEl.getBoundingClientRect();
      origin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    onMode(state.mode, origin);
    onFoley('latch', state.mode === 'physicist' ? 1.18 : 0.88);
    syncUrl();
  }

  // Generation-guarded CRT phosphor shutter on station switches!
  function setStation(idx, { silent = false } = {}) {
    const s = Math.max(0, Math.min(3, idx | 0));
    state.station = s;
    const gen = ++state.shutterGen;
    const shutter = document.querySelector('.crt-shutter');
    if (shutter && !reducedMotion && !silent) {
      shutter.classList.remove('is-flashing');
      void shutter.offsetWidth;
      shutter.classList.add('is-flashing');
      onFoley('shutter');
    }
    const apply = () => {
      if (gen !== state.shutterGen) return;
      const meta = OBS_META[s];
      document.querySelectorAll('.sys-tab').forEach((btn, i) => {
        const sel = i === s;
        btn.classList.toggle('is-active', sel);
        btn.setAttribute('aria-checked', String(sel));
        btn.tabIndex = sel ? 0 : -1;
      });
      const setTxt = (id, t, scr = false) => {
        const el = $(id);
        if (!el) return;
        if (scr) scrambleText(el, t, 240); else el.textContent = t;
      };
      setTxt('obs-code', `${meta.code} · ${meta.tag}`, true);
      setTxt('obs-title', meta.title);
      setTxt('obs-intuition', meta.intuition);
      setTxt('obs-equation', meta.equation);
      setTxt('obs-badge', meta.honestyBadge);
      setTxt('obs-cta-btn', meta.ctaLabel);
      const mg = $('obs-metrics');
      if (mg) {
        mg.innerHTML = meta.metrics.map(m =>
          `<div class="metric-cell"><div class="metric-k">${m.k}</div><div class="metric-v">${m.v}</div></div>`
        ).join('');
      }
      const rhoRow = document.querySelector('.rho-inline');
      if (rhoRow) rhoRow.classList.toggle('is-hidden', s !== 0);
      onStation(s);
      syncUrl();
    };
    if (!silent && !reducedMotion) setTimeout(apply, 90);
    else apply();
  }

  function setRho(val) {
    state.rho = Math.max(20, Math.min(34, Number(val) || 28));
    const sl = document.querySelector('.rho-slider');
    if (sl) sl.value = String(state.rho);
    const readout = $('rho-readout');
    if (readout) {
      const note = state.rho < 24.74 ? 'PRE-CHAOS (HOPF)' : state.rho === 32 ? 'KAGGLE OOD HOLDOUT' : state.rho === 28 ? 'CANONICAL CHAOS' : 'CHAOTIC REGIME';
      readout.textContent = `ρ = ${state.rho.toFixed(1)} · ${note}`;
    }
    document.querySelectorAll('.rho-chip').forEach(ch => {
      ch.classList.toggle('is-active', Math.abs(Number(ch.dataset.rho) - state.rho) < 0.25);
    });
    onRho(state.rho);
  }

  // Interactive RP01 Horizon SVG Caliper (verified Part3_v2.md rows + Unicode 10⁻⁴!)
  function renderHorizonSvg() {
    const svg = $('rp01-svg');
    if (!svg) return;
    const sys = RP01.systems[state.horizonSys];
    const W = 720, H = 220, px = 54, py = 20, pw = W - 78, ph = H - 54;
    const rows = sys.rows;
    const maxLt = rows[rows.length - 1][1];
    const xOf = lt => px + (lt / maxLt) * pw;
    // Log scale 10⁻⁴ .. 10² (exact 0.000 mapped cleanly to labeled floor marker)
    const logMin = -4, logMax = 2;
    const yOf = val => {
      const clamped = Math.max(1e-4, Math.min(100, val));
      const lv = Math.log10(clamped);
      return py + ph - ((lv - logMin) / (logMax - logMin)) * ph;
    };

    const mkPath = colIdx => rows.map((r, i) => `${i === 0 ? 'M' : 'L'}${xOf(r[1]).toFixed(1)},${yOf(r[colIdx]).toFixed(1)}`).join(' ');
    const eksPath = mkPath(2);
    const enksPath = mkPath(3);
    const pcrbPath = mkPath(4);
    const calX = px + state.horizonNorm * pw;

    // Nearest verified row for live caliper readout
    const targetLt = state.horizonNorm * maxLt;
    let nearest = rows[0];
    rows.forEach(r => { if (Math.abs(r[1] - targetLt) < Math.abs(nearest[1] - targetLt)) nearest = r; });

    const cliffRect = sys.cliffLt
      ? `<rect x="${xOf(sys.cliffLt[0]).toFixed(1)}" y="${py}" width="${(xOf(sys.cliffLt[1]) - xOf(sys.cliffLt[0])).toFixed(1)}" height="${ph}" fill="rgba(200,100,82,0.12)" />
         <text x="${((xOf(sys.cliffLt[0]) + xOf(sys.cliffLt[1])) / 2).toFixed(1)}" y="${py + 13}" fill="#c86452" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="middle">CLIFF</text>`
      : `<text x="${px + pw / 2}" y="${py + 18}" fill="#68d4c5" font-size="11" font-family="JetBrains Mono, monospace" text-anchor="middle">LINEAR CONTROL — NO ENCRYPTION HORIZON</text>`;

    const ticks = [-4, -2, 0, 2].map(e => {
      const y = py + ph - ((e - logMin) / (logMax - logMin)) * ph;
      const lbl = e === 0 ? '1' : e === 2 ? '100' : e === -2 ? '10⁻²' : '10⁻⁴';
      return `<line x1="${px}" y1="${y}" x2="${px + pw}" y2="${y}" stroke="rgba(240,234,220,0.08)" />
              <text x="${px - 8}" y="${y + 4}" fill="rgba(240,234,220,0.52)" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="end">${lbl}</text>`;
    }).join('');

    const dots = rows.map(r => {
      const isNear = r === nearest;
      const cx = xOf(r[1]).toFixed(1), cy = yOf(r[2]).toFixed(1);
      return `<circle cx="${cx}" cy="${cy}" r="${isNear ? 5.5 : 3}" fill="${isNear ? '#d9a862' : '#c86452'}" stroke="#040507" stroke-width="1.2" />`;
    }).join('');

    svg.innerHTML = `
      ${cliffRect}
      ${ticks}
      <line x1="${px}" y1="${py + ph}" x2="${px + pw}" y2="${py + ph}" stroke="rgba(240,234,220,0.22)" />
      <path d="${pcrbPath}" fill="none" stroke="rgba(240,234,220,0.58)" stroke-width="1.6" stroke-dasharray="4 3" />
      <path d="${enksPath}" fill="none" stroke="#68d4c5" stroke-width="2" />
      <path d="${eksPath}" fill="none" stroke="#c86452" stroke-width="2.2" />
      ${dots}
      <line x1="${calX.toFixed(1)}" y1="${py}" x2="${calX.toFixed(1)}" y2="${py + ph}" stroke="#d9a862" stroke-width="1.4" />
      <text x="${px}" y="${H - 8}" fill="rgba(240,234,220,0.5)" font-size="10" font-family="JetBrains Mono, monospace">0 ${sys.key === 'dho' ? 's' : 'LT'}</text>
      <text x="${px + pw}" y="${H - 8}" fill="rgba(240,234,220,0.5)" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="end">${maxLt.toFixed(1)} ${sys.key === 'dho' ? 's' : 'LT'}</text>
      <text x="${px + pw - 6}" y="${py + ph - 6}" fill="rgba(240,234,220,0.48)" font-size="9.5" font-family="JetBrains Mono, monospace" text-anchor="end">0.000 plotted at 10⁻⁴ floor · PCRB tr(J⁻¹) dashed</text>
    `;

    const setT = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    setT('cal-lt', `${nearest[1].toFixed(2)} ${sys.key === 'dho' ? 's' : 'LT'}`);
    setT('cal-eks', nearest[2].toFixed(3));
    setT('cal-enks', nearest[3].toFixed(3));
    setT('cal-pcrb', fmtSci(nearest[4], 2));
    setT('cal-eig', `+${fmtSci(nearest[5], 2)}`);
    setT('hz-unit-note', `${RP01.unitNote} (${sys.lambda1 ? `λ₁ = ${sys.lambda1} s⁻¹ · τ_L = ${sys.tauL.toFixed(2)} s` : 'linear stable control'})`);
  }

  function setHorizon(sysKey, norm = state.horizonNorm) {
    state.horizonSys = RP01.systems[sysKey] ? sysKey : 'lorenz63';
    state.horizonNorm = Math.max(0, Math.min(1, Number(norm)));
    document.querySelectorAll('.radio-btn[data-sys]').forEach(btn => {
      const sel = btn.dataset.sys === state.horizonSys;
      btn.classList.toggle('is-active', sel);
      btn.setAttribute('aria-checked', String(sel));
      btn.tabIndex = sel ? 0 : -1;
    });
    const sl = $('horizon-slider');
    if (sl) sl.value = String(Math.round(state.horizonNorm * 1000));
    renderHorizonSvg();
    onHorizon(state.horizonSys, state.horizonNorm);
    syncUrl();
  }

  // Public train.csv Gap Theatre selector
  function selectSampleTraj(key) {
    const t = KAGGLE.publicSampleTrajs[key];
    if (!t) return;
    const status = $('gap-theatre-status');
    if (status) status.textContent = `PUBLIC train.csv · ${key} · gap = ${t.gapLt} LT (steps ${t.gapSteps[0]}–${t.gapSteps[1]}, ${t.truePts.length} sampled pts · ZERO solution.csv)`;
    document.querySelectorAll('.theatre-btn').forEach(b => b.classList.toggle('is-active', b.dataset.traj === key));
    onFoley('tick', 1.05);
  }

  // Specimen & Errata Archive Drawer
  function renderArchive(tab = state.archiveTab) {
    state.archiveTab = tab;
    const body = $('drawer-body');
    if (!body) return;
    document.querySelectorAll('.drawer-tab').forEach(b => {
      const sel = b.dataset.tab === tab;
      b.classList.toggle('is-active', sel);
      b.setAttribute('aria-selected', String(sel));
    });
    if (tab === 'plates') {
      body.innerHTML = PLATES.map(p => {
        const cls = p.status === 'VERIFIED SIM' ? 'status-chip--verified'
          : p.status === 'NOISY SIM' ? 'status-chip--noisy'
          : p.status === 'CORRECTED' ? 'status-chip--corrected' : 'status-chip--disclosure';
        return `<article class="plate-card">
          <div class="specimen-head"><span class="specimen-code">${p.code}</span><span class="status-chip ${cls}">${p.status}</span></div>
          <h4>${p.title}</h4><p>${p.summary}</p>
          <div class="drawer-eq">${p.equation}</div>
          <p class="metric-note">${p.note}</p>
        </article>`;
      }).join('');
    } else if (tab === 'errata') {
      body.innerHTML = ERRATA.map(e => {
        const cls = e.severity === 'corrected' ? 'status-chip--corrected'
          : e.severity === 'retracted' ? 'status-chip--noisy' : 'status-chip--disclosure';
        return `<article class="errata-card">
          <div class="specimen-head"><span class="specimen-code">${e.id.toUpperCase()}</span><span class="status-chip ${cls}">${e.severity.toUpperCase()}</span></div>
          <h4>${e.title}</h4><p>${e.summary}</p>
        </article>`;
      }).join('') + `<div class="plate-card"><div class="specimen-head"><span class="specimen-code">KAGGLE ARENA</span><span class="status-chip status-chip--verified">PUBLIC · 38,058 GAP ROWS</span></div>
        <p>Linear Bridge Combined NRMSE: <strong>${KAGGLE.baselines.linearCombined.toFixed(6)}</strong> (Public ${KAGGLE.baselines.linearPublic.toFixed(6)}, Private ${KAGGLE.baselines.linearPrivate.toFixed(6)}). Stabilized Joseph EKS Baseline: <strong>${KAGGLE.baselines.eksCombined.toFixed(4)}</strong>. Private LB includes unseen ρ = 32 OOD Lorenz shift.</p></div>`;
    } else {
      body.innerHTML = `<article class="plate-card"><div class="specimen-head"><span class="specimen-code">MEDIUM SERIES</span><span class="status-chip status-chip--verified">PUBLISHED</span></div>
        <h4>Companion Essays</h4>
        <ul style="padding-left:18px;line-height:1.7;color:var(--ink-dim);font-size:.82rem;">${META.essays.map(es => `<li><a class="inline-link" href="${es.url}" target="_blank" rel="noopener">${es.part}: ${es.title} ↗</a></li>`).join('')}</ul>
        <p class="metric-note" style="margin-top:8px;">All essays: <a class="inline-link" href="${META.urls.mediumProfile}" target="_blank" rel="noopener">medium.com/@rayrrr ↗</a></p></article>
        <article class="plate-card"><h4>Primary Literature References</h4><ul style="padding-left:18px;line-height:1.65;color:var(--ink-dim);font-size:.82rem;">${CITATIONS.map(c => `<li>${c}</li>`).join('')}</ul></article>`;
    }
  }

  function setArchiveOpen(open) {
    state.archiveOpen = open;
    const dr = $('archive-drawer'), bd = $('archive-backdrop');
    if (dr) { dr.classList.toggle('is-open', open); dr.setAttribute('aria-hidden', String(!open)); }
    if (bd) bd.classList.toggle('is-open', open);
    if (open) {
      state.lastFocused = document.activeElement;
      renderArchive();
      dr?.querySelector('.drawer-close')?.focus();
      onFoley('latch', 1.1);
    } else {
      state.lastFocused?.focus?.();
    }
  }

  function setShortcutsOpen(open) {
    state.shortcutsOpen = open;
    const m = $('shortcuts-modal');
    if (m) { m.classList.toggle('is-open', open); m.setAttribute('aria-hidden', String(!open)); }
    if (open) { state.lastFocused = document.activeElement; m?.querySelector('.modal-close')?.focus(); }
    else state.lastFocused?.focus?.();
  }

  function setIntroOpen(open) {
    state.introOpen = open;
    document.body.classList.toggle('intro-active', open);
    const hud = $('intro-hud');
    if (hud) {
      hud.classList.toggle('hidden', !open);
      hud.classList.toggle('is-hidden', !open);
      hud.setAttribute('aria-hidden', String(!open));
      if ('inert' in hud) hud.inert = !open;
    }
    applyScrollEnvelope(state.chapter);
    if (!open) onEnterPortal();
  }

  async function copyBibtex() {
    try {
      await navigator.clipboard.writeText(BIBTEX);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = BIBTEX; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch {}
      document.body.removeChild(ta);
    }
    onFoley('latch', 1.2);
    toast('BibTeX citation copied (Zenodo DOI pending).');
  }

  // Contextual Physics Reticle (desktop fine pointers only)
  const reticle = document.querySelector('.reticle');
  const retLbl = document.querySelector('.reticle-label');
  const updateReticle = e => {
    if (!finePointer || !reticle) return;
    reticle.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    reticle.classList.add('is-visible');
    const hit = e.target.closest('button, a, input, [role="radio"]');
    reticle.classList.toggle('is-snap', Boolean(hit));
    if (retLbl) {
      if (state.introOpen) retLbl.textContent = 'CLICK TO RIPPLE';
      else if (state.chapter === 0) retLbl.textContent = `‖δx‖ ${state.divDist.toFixed(3)} · ρ=${state.rho.toFixed(0)}`;
      else if (state.chapter === 1) retLbl.textContent = `${OBS_META[state.station].code}`;
      else if (state.chapter === 2) retLbl.textContent = `${RP01.systems[state.horizonSys].shortLabel.toUpperCase()} · ${(state.horizonNorm * 100).toFixed(0)}%`;
      else if (state.chapter === 3) retLbl.textContent = `SNR ${state.receiptSnrN.toFixed(2)}σ`;
      else retLbl.textContent = 'AUDIT';
    }
  };

  // Bind Listeners
  const handlers = [];
  const bind = (el, ev, fn, opts) => { if (!el) return; el.addEventListener(ev, fn, opts); handlers.push([el, ev, fn, opts]); };

  document.querySelectorAll('.nav-links a, .rail-btn, [data-ch]').forEach(el => {
    bind(el, 'click', e => {
      if (el.dataset.ch === undefined) return;
      e.preventDefault();
      setChapter(Number(el.dataset.ch));
    });
  });
  document.querySelectorAll('.hw-switch, .lumen-wrap').forEach(el => {
    bind(el, 'click', () => setMode(state.mode === 'physicist' ? 'intuition' : 'physicist', el));
  });
  document.querySelectorAll('.sys-tab').forEach((btn, idx) => {
    bind(btn, 'click', () => setStation(idx));
    bind(btn, 'keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const next = (idx + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + 4) % 4;
      setStation(next);
      document.querySelectorAll('.sys-tab')[next]?.focus();
    });
  });
  document.querySelectorAll('.radio-btn[data-sys]').forEach((btn, idx, list) => {
    bind(btn, 'click', () => setHorizon(btn.dataset.sys));
    bind(btn, 'keydown', e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length;
      setHorizon(list[next].dataset.sys);
      list[next]?.focus();
    });
  });
  document.querySelectorAll('.rho-chip').forEach(ch => bind(ch, 'click', () => { setRho(Number(ch.dataset.rho)); onFoley('tick', 1.05); }));
  bind(document.querySelector('.rho-slider'), 'input', e => setRho(Number(e.target.value)));
  bind($('obs-cta-btn'), 'click', () => { onTriggerStation(); onFoley('pulse', state.station); });
  bind($('horizon-slider'), 'input', e => { setHorizon(state.horizonSys, Number(e.target.value) / 1000); });
  document.querySelectorAll('.theatre-btn').forEach(b => bind(b, 'click', () => selectSampleTraj(b.dataset.traj)));
  bind($('heat-slider'), 'input', e => { state.heat = Number(e.target.value) / 100; onHeat(state.heat); });
  bind($('btn-copy-bibtex'), 'click', copyBibtex);
  bind(document.querySelector('.archive-btn'), 'click', () => setArchiveOpen(true));
  bind(document.querySelector('.drawer-close'), 'click', () => setArchiveOpen(false));
  bind($('archive-backdrop'), 'click', () => setArchiveOpen(false));
  document.querySelectorAll('.drawer-tab').forEach(b => bind(b, 'click', () => renderArchive(b.dataset.tab)));
  bind(document.querySelector('.shortcut-btn'), 'click', () => setShortcutsOpen(true));
  bind(document.querySelector('.modal-close'), 'click', () => setShortcutsOpen(false));
  bind($('shortcuts-modal'), 'click', e => { if (e.target.id === 'shortcuts-modal') setShortcutsOpen(false); });
  bind(document.querySelector('.sfx-btn'), 'click', () => onToggleAudio());
  bind($('btn-replay-portal'), 'click', () => { setIntroOpen(true); onReplayPortal(); });

  // Vertical Depth Ruler drag scrubber
  const ruler = document.querySelector('.depth-ruler');
  if (ruler) {
    let rDrag = false;
    const scrubFromY = y => {
      const r = ruler.getBoundingClientRect();
      const norm = Math.max(0, Math.min(1, (y - r.top) / Math.max(1, r.height)));
      onChapter(norm * 4, { continuous: true });
    };
    bind(ruler, 'pointerdown', e => { rDrag = true; ruler.setPointerCapture?.(e.pointerId); scrubFromY(e.clientY); });
    bind(ruler, 'pointermove', e => { if (rDrag) scrubFromY(e.clientY); });
    bind(ruler, 'pointerup', () => { rDrag = false; });
    bind(ruler, 'pointercancel', () => { rDrag = false; });
  }

  // Global keyboard shortcuts + modal Escape / focus trap
  bind(window, 'keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (e.key === 'Escape') {
      if (state.archiveOpen) setArchiveOpen(false);
      else if (state.shortcutsOpen) setShortcutsOpen(false);
      else if (state.introOpen) setIntroOpen(false);
      return;
    }
    if (typing) return;
    if (state.introOpen && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault(); setIntroOpen(false); return;
    }
    if (e.key >= '1' && e.key <= '5') setChapter(Number(e.key) - 1);
    else if (e.key === 'p' || e.key === 'P') setMode(state.mode === 'physicist' ? 'intuition' : 'physicist');
    else if (e.key === 'm' || e.key === 'M') onToggleAudio();
    else if (e.key === 'a' || e.key === 'A') setArchiveOpen(!state.archiveOpen);
    else if (e.key === '?') setShortcutsOpen(!state.shortcutsOpen);
    else if (e.key === 'r' || e.key === 'R') { onReplayPortal(); setIntroOpen(true); }
    else if (e.key === 'ArrowRight' && state.chapter === 1) setStation((state.station + 1) % 4);
    else if (e.key === 'ArrowLeft' && state.chapter === 1) setStation((state.station + 3) % 4);
    else if (e.key === ' ') { e.preventDefault(); if (state.chapter === 1) { onTriggerStation(); onFoley('pulse', state.station); } }
  });

  bind(window, 'pointermove', updateReticle, { passive: true });
  bind(window, 'resize', () => {
    if (window.innerWidth <= 760) views.forEach(v => { v.style.transform = ''; });
  });

  // Initial state render
  setStation(0, { silent: true });
  setRho(28);
  setHorizon('lorenz63', 0.36);
  selectSampleTraj('train_lorenz63_0000');
  setChapter(0, { silent: true, skipCallback: true });
  applyScrollEnvelope(0);

  return {
    getState: () => ({ ...state }),
    setChapter,
    setMode,
    setStation,
    setRho,
    setHorizon,
    setIntroOpen,
    applyScrollEnvelope,
    updateDivergence(dist) {
      state.divDist = dist;
      const el = $('div-readout');
      if (el) el.textContent = dist.toFixed(3);
      const jit = $('jit-readout');
      if (jit) jit.textContent = state.mode === 'physicist' ? 'FULL LATTICE · 1.44×10⁻²⁵ J/BIT' : `FOVEAL PATCH · ‖δx‖ ${dist.toFixed(2)}`;
    },
    updatePins(pins) {
      pins.forEach(p => {
        const el = $(p.id);
        if (!el) return;
        el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
        el.classList.toggle('is-visible', p.visible && state.chapter === 0 && !state.introOpen && p.x > 460);
        const lbl = el.querySelector('.pin-lbl');
        if (lbl) lbl.textContent = p.label;
      });
    },
    updateAudioLabel(enabled) {
      const btn = document.querySelector('.sfx-btn');
      const lbl = $('global-sfx-lbl');
      const ibtn = $('intro-sound-btn');
      if (btn) { btn.classList.toggle('on', enabled); btn.setAttribute('aria-pressed', String(enabled)); }
      if (lbl) lbl.textContent = enabled ? 'Sound On' : 'Sound';
      if (ibtn) ibtn.setAttribute('aria-pressed', String(enabled));
    },
    updateReceiptTelemetry(stats) {
      state.receiptSnrN = stats.snrN;
      syncUrl();
    },
    toast,
    syncUrl,
    dispose() {
      clearTimeout(toastTimer);
      handlers.forEach(([el, ev, fn, opts]) => el.removeEventListener(ev, fn, opts));
    },
  };
}
