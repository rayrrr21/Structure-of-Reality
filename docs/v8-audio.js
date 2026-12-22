/**
 * Boltzmann Cryo-Lab Audio Engine
 * ---------------------------------------------------------------------------
 * Museum-grade, zero-dependency Web Audio API generative soundscape and foley
 * synthesizer for "The Structure of Reality: Quantum Chaos and the
 * Just-In-Time Universe".
 *
 * Signal flow:
 *   pulseTube  ─┐
 *   harmonicBed ─┼─> ambientDuck ─┐
 *   thermalNoise┘                 ├─> masterBus
 *   foleyBus ─────────────────────┘     -> DynamicsCompressor (-16 dB, 4:1)
 *                                       -> AnalyserNode (fftSize 1024, 0.82)
 *                                       -> masterGain
 *                                       -> ctx.destination
 */

const RHO_MIN = 20;
const RHO_MAX = 34;
const RHO_HOPF = 24.74;
const RHO_CLUSTER_CEIL = 32.5;

const MASTER_TARGET_GAIN = 0.78;
const VIDEO_TARGET_VOL = 0.72;
const INTRO_DUCK_WITH_VIDEO = 0.18;
const INTRO_DUCK_NO_VIDEO = 0.62;

const PULSE_FUND_HZ = 46;
const PULSE_LFO_HZ = 1.4;

const ROOT_HZ = 55.0;        // A1 (1:1)
const FIFTH_HZ = 82.5;       // E2 (3:2)
const OCTAVE_HZ = 110.0;     // A2 (2:1)
const NINTH_HZ = 123.75;     // B2 (9:4)
const TENTH_HZ = 137.5;      // C#3 (5:2) — subtle tension partial above Hopf
const SHIMMER_A_HZ = 165.0;  // E3 (3:1)
const SHIMMER_B_HZ = 247.5;  // B3 (9:2)
const GLASS_HZ = 330.0;      // E4 (6:1) — crisp physicist-mode glass overtone

const STATION_PING_HZ = [165.0, 220.0, 247.5, 330.0];
const LOCK_CHORD_HZ = [440.0, 550.0, 660.0, 880.0]; // JI A major triad + octave
const ENTER_CHORD_HZ = [55.0, 82.5, 110.0, 165.0, 220.0, 275.0];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function finiteOr(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function centsToRatio(cents) {
  return Math.pow(2, cents / 1200);
}

function holdParam(param, now) {
  if (!param) return;
  try {
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    }
  } catch (_) {
    // Ignore automation errors on detached/closing contexts.
  }
}

function rampLinear(param, target, durationSec, now) {
  if (!param) return;
  holdParam(param, now);
  try {
    param.linearRampToValueAtTime(target, now + Math.max(0.005, durationSec));
  } catch (_) {}
}

function smoothTo(param, target, tauSec, now) {
  if (!param) return;
  try {
    param.setTargetAtTime(target, now, Math.max(0.005, tauSec));
  } catch (_) {}
}

/**
 * Pre-build reusable mono noise buffers once per AudioContext so triggers and
 * Poisson thermal crackles never allocate AudioBuffers at runtime.
 */
function buildNoiseBuffers(ctx) {
  const sr = ctx.sampleRate || 48000;

  // 2.5 s white noise
  const whiteLen = Math.floor(sr * 2.5);
  const white = ctx.createBuffer(1, whiteLen, sr);
  const wData = white.getChannelData(0);
  for (let i = 0; i < whiteLen; i++) {
    wData[i] = Math.random() * 2 - 1;
  }

  // 4.0 s pink (1/f) noise via Paul Kellet refined filter, normalized cleanly
  const pinkLen = Math.floor(sr * 4.0);
  const pink = ctx.createBuffer(1, pinkLen, sr);
  const pData = pink.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let maxAbs = 0.001;
  for (let i = 0; i < pinkLen; i++) {
    const x = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + x * 0.0555179;
    b1 = 0.99332 * b1 + x * 0.0750759;
    b2 = 0.96900 * b2 + x * 0.1538520;
    b3 = 0.86650 * b3 + x * 0.3104856;
    b4 = 0.55000 * b4 + x * 0.5329522;
    b5 = -0.7616 * b5 - x * 0.0168980;
    const sample = b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362;
    b6 = x * 0.115926;
    pData[i] = sample;
    const a = sample < 0 ? -sample : sample;
    if (a > maxAbs) maxAbs = a;
  }
  const norm = 0.82 / maxAbs;
  for (let i = 0; i < pinkLen; i++) {
    pData[i] *= norm;
  }

  return { white, pink };
}

function randomOffset(buffer, durSec) {
  const maxStart = Math.max(0, buffer.duration - durSec - 0.02);
  return maxStart > 0 ? Math.random() * maxStart : 0;
}

function connectPanned(ctx, node, dest, panValue) {
  if (panValue !== 0 && typeof ctx.createStereoPanner === 'function') {
    const pan = ctx.createStereoPanner();
    pan.pan.value = clamp(panValue, -1, 1);
    node.connect(pan);
    pan.connect(dest);
    return pan;
  }
  node.connect(dest);
  return null;
}

function cleanupOnEnded(source, nodes) {
  source.onended = () => {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!n) continue;
      try {
        n.disconnect();
      } catch (_) {}
    }
  };
}

export function createCryoAudio(videoEl = null) {
  let ctx = null;
  let masterBus = null;
  let compressor = null;
  let analyser = null;
  let masterGain = null;
  let ambientDuck = null;
  let foleyBus = null;
  let buffers = null;
  let fftBins = null;

  // Continuous voice handles & stoppable sources
  let liveSources = [];
  let trackedNodes = [];
  let bed = null;
  let drift = null;

  // Lifecycle & state
  let enabled = false;
  let disposed = false;
  let docVisible = typeof document !== 'undefined' ? !document.hidden : true;
  let crackleTimer = null;
  let videoFadeRaf = null;
  let videoVolCurrent = 0;
  let lastVelAbs = 0;
  let lastWhooshMs = 0;
  let smoothedEnergy = 0;
  let masterFadeActive = false;
  let visListenerAttached = false;

  const state = {
    mode: 'intuition',
    rho: 22.0,
    heat: 0.25,
    cdsOn: false,
    driftOn: false,
    vel: 0,
    visible: true,
    chapter: 0,
    introOpen: false,
  };

  function isEffectivelyVisible() {
    return state.visible && docVisible;
  }

  function safeSetVideoMuted(muted) {
    if (!videoEl) return;
    try {
      videoEl.muted = Boolean(muted);
    } catch (_) {}
  }

  function safeSetVideoVolume(vol) {
    if (!videoEl) return;
    try {
      videoEl.volume = clamp(vol, 0, 1);
    } catch (_) {}
  }

  function cancelVideoFade() {
    if (videoFadeRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(videoFadeRaf);
    }
    videoFadeRaf = null;
  }

  function fadeVideoTo(targetVol, durationMs, muteAtEnd) {
    cancelVideoFade();
    if (!videoEl) return;

    const clampedTarget = clamp(targetVol, 0, 1);
    const readVol = () => {
      try {
        if (Number.isFinite(videoEl.volume)) return clamp(videoEl.volume, 0, 1);
      } catch (_) {}
      return videoVolCurrent;
    };

    const startVol = readVol();
    videoVolCurrent = startVol;

    if (typeof requestAnimationFrame !== 'function' || durationMs <= 16) {
      videoVolCurrent = clampedTarget;
      safeSetVideoVolume(clampedTarget);
      if (muteAtEnd) safeSetVideoMuted(true);
      return;
    }

    const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const step = () => {
      if (disposed) {
        videoFadeRaf = null;
        return;
      }
      const now = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
      const u = clamp((now - t0) / durationMs, 0, 1);
      const eased = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const v = lerp(startVol, clampedTarget, eased);
      videoVolCurrent = v;
      safeSetVideoVolume(v);
      if (u < 1) {
        videoFadeRaf = requestAnimationFrame(step);
      } else {
        videoFadeRaf = null;
        if (muteAtEnd) safeSetVideoMuted(true);
      }
    };
    videoFadeRaf = requestAnimationFrame(step);
  }

  function syncVideoAndDuck(immediate = false) {
    const active = enabled && isEffectivelyVisible() && !disposed;

    if (!active) {
      cancelVideoFade();
      videoVolCurrent = 0;
      safeSetVideoVolume(0);
      safeSetVideoMuted(true);
      return;
    }

    const now = ctx ? ctx.currentTime : 0;

    if (state.introOpen) {
      const duckTarget = videoEl ? INTRO_DUCK_WITH_VIDEO : INTRO_DUCK_NO_VIDEO;
      if (ambientDuck && ctx) {
        if (immediate) {
          holdParam(ambientDuck.gain, now);
          ambientDuck.gain.setValueAtTime(duckTarget, now);
        } else {
          smoothTo(ambientDuck.gain, duckTarget, 0.14, now);
        }
      }
      if (videoEl) {
        let wasMuted = false;
        try {
          wasMuted = Boolean(videoEl.muted);
        } catch (_) {}
        if (wasMuted && !immediate) {
          videoVolCurrent = 0;
          safeSetVideoVolume(0);
        }
        safeSetVideoMuted(false);
        if (immediate) {
          cancelVideoFade();
          videoVolCurrent = VIDEO_TARGET_VOL;
          safeSetVideoVolume(VIDEO_TARGET_VOL);
        } else {
          fadeVideoTo(VIDEO_TARGET_VOL, 260, false);
        }
      }
    } else {
      if (ambientDuck && ctx) {
        if (immediate) {
          holdParam(ambientDuck.gain, now);
          ambientDuck.gain.setValueAtTime(1.0, now);
        } else {
          smoothTo(ambientDuck.gain, 1.0, 0.22, now);
        }
      }
      if (videoEl) {
        if (immediate) {
          cancelVideoFade();
          videoVolCurrent = 0;
          safeSetVideoVolume(0);
          safeSetVideoMuted(true);
        } else {
          fadeVideoTo(0, 320, true);
        }
      }
    }
  }

  function stopCrackle() {
    if (crackleTimer !== null) {
      clearTimeout(crackleTimer);
      crackleTimer = null;
    }
  }

  function fireBoltzmannPop() {
    if (!ctx || !buffers || !ambientDuck || !enabled || !isEffectivelyVisible() || disposed) {
      return;
    }
    if (ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const heat = clamp(state.heat, 0, 1);
    const cdsFactor = state.cdsOn ? 0.38 : 1.0;
    const dur = 0.004 + Math.random() * 0.0075;

    const src = ctx.createBufferSource();
    src.buffer = buffers.white;

    const filter = ctx.createBiquadFilter();
    filter.type = Math.random() < 0.55 ? 'highpass' : 'bandpass';
    filter.frequency.value = 3000 + Math.random() * 4800;
    filter.Q.value = 1.6 + Math.random() * 3.0;

    const gain = ctx.createGain();
    const peak = (0.004 + 0.024 * Math.pow(heat, 1.15) + (state.driftOn ? 0.003 : 0))
      * cdsFactor
      * (0.45 + Math.random() * 0.8);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.0007);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    const pan = connectPanned(ctx, gain, ambientDuck, (Math.random() * 2 - 1) * 0.58);

    cleanupOnEnded(src, [src, filter, gain, pan]);
    src.start(now, randomOffset(buffers.white, dur + 0.01), dur + 0.01);
  }

  function scheduleNextCrackle() {
    stopCrackle();
    if (!ctx || !enabled || !isEffectivelyVisible() || disposed) return;

    const heat = clamp(state.heat, 0, 1);
    const cdsFactor = state.cdsOn ? 0.40 : 1.0;
    const rawRate = heat * 1.55 + heat * heat * 7.1 + (state.driftOn ? 0.55 : 0);
    const lambda = rawRate * cdsFactor;
    if (lambda < 0.02) return;

    const u = Math.max(1e-6, 1 - Math.random());
    const dtMs = clamp((-Math.log(u) / lambda) * 1000, 28, 3800);

    crackleTimer = setTimeout(() => {
      crackleTimer = null;
      fireBoltzmannPop();
      scheduleNextCrackle();
    }, dtMs);
  }

  function applySynthesisParams(immediate = false) {
    if (!ctx || !bed || !drift) return;

    const now = ctx.currentTime;
    const rho = clamp(state.rho, RHO_MIN, RHO_MAX);
    const rhoNorm = (rho - RHO_MIN) / (RHO_MAX - RHO_MIN);
    const chaos = clamp((rho - RHO_HOPF) / (RHO_CLUSTER_CEIL - RHO_HOPF), 0, 1);
    const chaosCurve = chaos * chaos * (3 - 2 * chaos);
    const heat = clamp(state.heat, 0, 1);
    const isPhysicist = state.mode === 'physicist';
    const cdsAtten = state.cdsOn ? 0.42 : 1.0;
    const tau = immediate ? 0.015 : 0.28;

    // Harmonic bed timbre crossfade (soft velvet ↔ crisp lab glass)
    const cutoffTarget = isPhysicist
      ? lerp(1180, 2200, chaosCurve)
      : lerp(350, 560, chaosCurve);
    const qTarget = isPhysicist ? lerp(0.95, 1.32, chaosCurve) : lerp(0.62, 0.85, chaosCurve);
    const shelfDb = isPhysicist ? lerp(2.2, 3.8, chaosCurve) : lerp(-5.0, -3.5, chaosCurve);

    smoothTo(bed.filter.frequency, cutoffTarget, tau, now);
    smoothTo(bed.filter.Q, qTarget, tau, now);
    smoothTo(bed.shelf.gain, shelfDb, tau, now);

    // Just-intonation voices: pure fifth below Hopf -> luminous tension -> cluster
    smoothTo(bed.root.gain, lerp(0.095, 0.088, chaosCurve), tau, now);
    smoothTo(bed.fifth.gain, lerp(0.072, 0.064, chaosCurve), tau, now);
    smoothTo(bed.octave.gain, lerp(0.036, 0.044, rhoNorm), tau, now);

    // Ninth (9:4) stays serene and pure below Hopf, opens and drifts sharp above 24.74
    const ninthDetune = chaosCurve * 26.0;
    const ninthGain = lerp(0.012, 0.042, chaosCurve) * (isPhysicist ? 1.15 : 0.88);
    smoothTo(bed.ninth.osc.frequency, NINTH_HZ * centsToRatio(ninthDetune), tau, now);
    smoothTo(bed.ninth.gain, ninthGain, tau, now);

    // Upper fifth shimmer (3:1) counter-drifts gently flat for delicate chorus tension
    const shimADetune = -chaosCurve * 19.0;
    const shimAGain = lerp(0.006, 0.028, Math.pow(chaos, 0.85)) * (isPhysicist ? 1.35 : 0.72);
    smoothTo(bed.shimmerA.osc.frequency, SHIMMER_A_HZ * centsToRatio(shimADetune), tau, now);
    smoothTo(bed.shimmerA.gain, shimAGain, tau, now);

    // High ninth shimmer (9:2) adds luminous beating cluster near rho = 32
    const shimBDetune = chaosCurve * 35.0;
    const shimBGain = lerp(0.002, 0.020, chaosCurve) * (isPhysicist ? 1.5 : 0.55);
    smoothTo(bed.shimmerB.osc.frequency, SHIMMER_B_HZ * centsToRatio(shimBDetune), tau, now);
    smoothTo(bed.shimmerB.gain, shimBGain, tau, now);

    // Subtle tension partial (5:2 drifting into microtonal edge above Hopf)
    const clusterDetune = lerp(4.0, 44.0, chaosCurve);
    const clusterGain = lerp(0.0, 0.026, chaosCurve) * (isPhysicist ? 1.15 : 0.82);
    smoothTo(bed.cluster.osc.frequency, TENTH_HZ * centsToRatio(clusterDetune), tau, now);
    smoothTo(bed.cluster.gain, clusterGain, tau, now);

    // Crisp physicist-mode glass overtone (6:1)
    const glassDetune = chaosCurve * 14.0;
    const glassGain = (isPhysicist ? lerp(0.015, 0.026, rhoNorm) : lerp(0.002, 0.006, chaosCurve));
    smoothTo(bed.glass.osc.frequency, GLASS_HZ * centsToRatio(glassDetune), tau, now);
    smoothTo(bed.glass.gain, glassGain, tau, now);

    // Slow resonator filter drift grows subtly livelier with rho
    smoothTo(bed.lfoDepth.gain, lerp(28, 76, chaosCurve) * (isPhysicist ? 1.5 : 0.8), tau, now);

    // 1/f drift low-end pink noise murmur
    const driftTarget = state.driftOn
      ? (0.044 + 0.030 * heat) * cdsAtten
      : (0.005 * heat) * cdsAtten;
    const driftCutoff = state.driftOn ? lerp(150, 235, heat) : 130;
    smoothTo(drift.gain.gain, driftTarget, immediate ? 0.02 : 0.34, now);
    smoothTo(drift.filter.frequency, driftCutoff, immediate ? 0.02 : 0.36, now);
  }

  function applyMasterGain(durationSec) {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const shouldPlay = enabled && isEffectivelyVisible() && !disposed;
    const target = shouldPlay ? MASTER_TARGET_GAIN : 0;
    masterFadeActive = shouldPlay;
    rampLinear(masterGain.gain, target, durationSec, now);
  }

  function ensureContext() {
    if (disposed) return false;
    if (ctx) {
      if (ctx.state === 'suspended' && enabled) {
        try {
          const p = ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) {}
      }
      return true;
    }

    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
    } catch (_) {
      ctx = null;
      return false;
    }

    buffers = buildNoiseBuffers(ctx);

    // Master chain: masterBus -> DynamicsCompressor(-16, 4) -> AnalyserNode(1024, 0.82) -> masterGain -> destination
    masterBus = ctx.createGain();
    masterBus.gain.value = 1.0;

    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.012;
    compressor.release.value = 0.18;

    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.82;
    fftBins = new Uint8Array(analyser.frequencyBinCount);

    masterGain = ctx.createGain();
    masterGain.gain.value = 0;

    masterBus.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(masterGain);
    masterGain.connect(ctx.destination);

    ambientDuck = ctx.createGain();
    ambientDuck.gain.value = state.introOpen
      ? (videoEl ? INTRO_DUCK_WITH_VIDEO : INTRO_DUCK_NO_VIDEO)
      : 1.0;
    ambientDuck.connect(masterBus);

    foleyBus = ctx.createGain();
    foleyBus.gain.value = 0.9;
    foleyBus.connect(masterBus);

    trackedNodes.push(masterBus, compressor, analyser, masterGain, ambientDuck, foleyBus);

    // 1. 1.4 Hz Dilution-Fridge Pulse-Tube Breath (~46 Hz fundamental + soft 1.4 Hz AM LFO)
    const pulseFilter = ctx.createBiquadFilter();
    pulseFilter.type = 'lowpass';
    pulseFilter.frequency.value = 112;
    pulseFilter.Q.value = 0.72;

    const pulseVca = ctx.createGain();
    pulseVca.gain.value = 0.048;

    const pulseOsc = ctx.createOscillator();
    pulseOsc.type = 'sine';
    pulseOsc.frequency.value = PULSE_FUND_HZ;
    const pulseOscGain = ctx.createGain();
    pulseOscGain.gain.value = 0.72;
    pulseOsc.connect(pulseOscGain);
    pulseOscGain.connect(pulseFilter);

    const pulseOver = ctx.createOscillator();
    pulseOver.type = 'triangle';
    pulseOver.frequency.value = PULSE_FUND_HZ * 2;
    const pulseOverGain = ctx.createGain();
    pulseOverGain.gain.value = 0.12;
    pulseOver.connect(pulseOverGain);
    pulseOverGain.connect(pulseFilter);

    // Very soft closed-cycle helium whisper locked to the same 1.4 Hz breath VCA
    const pulseAir = ctx.createBufferSource();
    pulseAir.buffer = buffers.pink;
    pulseAir.loop = true;
    const pulseAirLp = ctx.createBiquadFilter();
    pulseAirLp.type = 'lowpass';
    pulseAirLp.frequency.value = 138;
    pulseAirLp.Q.value = 0.85;
    const pulseAirGain = ctx.createGain();
    pulseAirGain.gain.value = 0.048;
    pulseAir.connect(pulseAirLp);
    pulseAirLp.connect(pulseAirGain);
    pulseAirGain.connect(pulseFilter);

    pulseFilter.connect(pulseVca);
    pulseVca.connect(ambientDuck);

    const pulseLfo = ctx.createOscillator();
    pulseLfo.type = 'sine';
    pulseLfo.frequency.value = PULSE_LFO_HZ;
    const pulseLfoDepth = ctx.createGain();
    pulseLfoDepth.gain.value = 0.030;
    pulseLfo.connect(pulseLfoDepth);
    pulseLfoDepth.connect(pulseVca.gain);

    pulseOsc.start();
    pulseOver.start();
    pulseAir.start();
    pulseLfo.start();
    liveSources.push(pulseOsc, pulseOver, pulseAir, pulseLfo);
    trackedNodes.push(
      pulseFilter, pulseVca, pulseOscGain, pulseOverGain,
      pulseAirLp, pulseAirGain, pulseLfoDepth
    );

    // 2. Just-Intonation Harmonic Bed mapped to rho
    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'lowpass';
    bedFilter.frequency.value = 420;
    bedFilter.Q.value = 0.72;

    const bedShelf = ctx.createBiquadFilter();
    bedShelf.type = 'highshelf';
    bedShelf.frequency.value = 1550;
    bedShelf.gain.value = -4.2;

    const bedOut = ctx.createGain();
    bedOut.gain.value = 1.0;

    bedFilter.connect(bedShelf);
    bedShelf.connect(bedOut);
    bedOut.connect(ambientDuck);

    const bedLfo = ctx.createOscillator();
    bedLfo.type = 'sine';
    bedLfo.frequency.value = 0.085;
    const bedLfoDepth = ctx.createGain();
    bedLfoDepth.gain.value = 34;
    bedLfo.connect(bedLfoDepth);
    bedLfoDepth.connect(bedFilter.frequency);
    bedLfo.start();
    liveSources.push(bedLfo);
    trackedNodes.push(bedFilter, bedShelf, bedOut, bedLfoDepth);

    const createVoice = (freq, type, initialGain, panVal) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = initialGain;
      osc.connect(g);
      const pan = connectPanned(ctx, g, bedFilter, panVal);
      osc.start();
      liveSources.push(osc);
      trackedNodes.push(g);
      if (pan) trackedNodes.push(pan);
      return { osc, gain: g.gain };
    };

    bed = {
      filter: bedFilter,
      shelf: bedShelf,
      out: bedOut,
      lfoDepth: bedLfoDepth,
      root: createVoice(ROOT_HZ, 'sine', 0.094, 0),
      fifth: createVoice(FIFTH_HZ, 'sine', 0.070, 0.10),
      octave: createVoice(OCTAVE_HZ, 'triangle', 0.036, -0.10),
      ninth: createVoice(NINTH_HZ, 'triangle', 0.012, -0.24),
      shimmerA: createVoice(SHIMMER_A_HZ, 'sine', 0.006, 0.28),
      shimmerB: createVoice(SHIMMER_B_HZ, 'sine', 0.002, -0.34),
      cluster: createVoice(TENTH_HZ, 'sine', 0.0, 0.18),
      glass: createVoice(GLASS_HZ, 'sine', 0.003, 0.0),
    };

    // 3. 1/f Low-End Drift Murmur (cached pink noise)
    const driftSrc = ctx.createBufferSource();
    driftSrc.buffer = buffers.pink;
    driftSrc.loop = true;

    const driftFilter = ctx.createBiquadFilter();
    driftFilter.type = 'lowpass';
    driftFilter.frequency.value = 165;
    driftFilter.Q.value = 0.78;

    const driftLfo = ctx.createOscillator();
    driftLfo.type = 'sine';
    driftLfo.frequency.value = 0.16;
    const driftLfoDepth = ctx.createGain();
    driftLfoDepth.gain.value = 34;
    driftLfo.connect(driftLfoDepth);
    driftLfoDepth.connect(driftFilter.frequency);

    const driftGain = ctx.createGain();
    driftGain.gain.value = 0;

    driftSrc.connect(driftFilter);
    driftFilter.connect(driftGain);
    driftGain.connect(ambientDuck);
    driftSrc.start();
    driftLfo.start();
    liveSources.push(driftSrc, driftLfo);
    trackedNodes.push(driftFilter, driftLfoDepth, driftGain);

    drift = { filter: driftFilter, gain: driftGain };

    applySynthesisParams(true);
    try {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}

    return true;
  }

  // ---- Foley synthesizers (zero per-click AudioBuffer allocation) ----------

  function playTick(param) {
    const now = ctx.currentTime;
    const mult = clamp(finiteOr(param, 1), 0.35, 3.2);

    const src = ctx.createBufferSource();
    src.buffer = buffers.white;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3400 * mult;
    bp.Q.value = 5.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.11, now + 0.0012);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(foleyBus);
    cleanupOnEnded(src, [src, bp, ng]);
    src.start(now, randomOffset(buffers.white, 0.02), 0.02);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1750 * mult, now);
    osc.frequency.exponentialRampToValueAtTime(880 * mult, now + 0.013);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(0.085, now + 0.0008);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
    osc.connect(og);
    og.connect(foleyBus);
    cleanupOnEnded(osc, [osc, og]);
    osc.start(now);
    osc.stop(now + 0.02);
  }

  function playLatch(param) {
    const now = ctx.currentTime;
    const tone = clamp(finiteOr(param, 1), 0.65, 1.5);

    // Primary brass detent body + subtle metallic ping
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(620 * tone, now);
    body.frequency.exponentialRampToValueAtTime(295 * tone, now + 0.032);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.linearRampToValueAtTime(0.14, now + 0.0015);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.044);
    body.connect(bg);
    bg.connect(foleyBus);
    cleanupOnEnded(body, [body, bg]);
    body.start(now);
    body.stop(now + 0.05);

    const ping = ctx.createOscillator();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(1480 * tone, now);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0001, now);
    pg.gain.linearRampToValueAtTime(0.055, now + 0.001);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);
    ping.connect(pg);
    pg.connect(foleyBus);
    cleanupOnEnded(ping, [ping, pg]);
    ping.start(now);
    ping.stop(now + 0.06);

    // Secondary magnetic seat snap (+19 ms)
    const t2 = now + 0.019;
    const seat = ctx.createOscillator();
    seat.type = 'sine';
    seat.frequency.setValueAtTime(420 * tone, t2);
    seat.frequency.exponentialRampToValueAtTime(165 * tone, t2 + 0.024);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t2);
    sg.gain.linearRampToValueAtTime(0.09, t2 + 0.001);
    sg.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.030);
    seat.connect(sg);
    sg.connect(foleyBus);
    cleanupOnEnded(seat, [seat, sg]);
    seat.start(t2);
    seat.stop(t2 + 0.035);
  }

  function playShutter() {
    const now = ctx.currentTime;
    const hits = [
      { dt: 0, freq: 2400, q: 2.2, dur: 0.018, amp: 0.14 },
      { dt: 0.028, freq: 1850, q: 2.8, dur: 0.016, amp: 0.10 },
    ];
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const t = now + h.dt;
      const src = ctx.createBufferSource();
      src.buffer = buffers.white;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(h.freq, t);
      bp.frequency.exponentialRampToValueAtTime(h.freq * 0.55, t + h.dur);
      bp.Q.value = h.q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(h.amp, t + 0.0012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + h.dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(foleyBus);
      cleanupOnEnded(src, [src, bp, g]);
      src.start(t, randomOffset(buffers.white, h.dur + 0.01), h.dur + 0.01);
    }

    // Subtle CRT relay ping
    const crt = ctx.createOscillator();
    crt.type = 'sine';
    crt.frequency.setValueAtTime(5200, now);
    crt.frequency.exponentialRampToValueAtTime(3400, now + 0.022);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.linearRampToValueAtTime(0.020, now + 0.001);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    crt.connect(cg);
    cg.connect(foleyBus);
    cleanupOnEnded(crt, [crt, cg]);
    crt.start(now);
    crt.stop(now + 0.036);
  }

  function playPulse(param) {
    const now = ctx.currentTime;
    const raw = finiteOr(param, 1);
    const isStationIndex = Number.isInteger(raw) && raw >= 0 && raw < STATION_PING_HZ.length;
    const freq = isStationIndex ? STATION_PING_HZ[raw] : 220.0 * clamp(raw, 0.35, 3.5);

    const fund = ctx.createOscillator();
    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, now);

    const fg = ctx.createGain();
    fg.gain.setValueAtTime(0.0001, now);
    fg.gain.linearRampToValueAtTime(0.18, now + 0.008);
    fg.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
    fund.connect(fg);
    fg.connect(foleyBus);
    cleanupOnEnded(fund, [fund, fg]);
    fund.start(now);
    fund.stop(now + 1.5);

    // Superconducting 3rd-harmonic halo
    const over = ctx.createOscillator();
    over.type = 'sine';
    over.frequency.setValueAtTime(freq * 3.0, now);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(0.038, now + 0.006);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    over.connect(og);
    og.connect(foleyBus);
    cleanupOnEnded(over, [over, og]);
    over.start(now);
    over.stop(now + 0.76);

    // Deep subtle magnetic impulse
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq * 0.5, now);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.085, now + 0.012);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    sub.connect(sg);
    sg.connect(foleyBus);
    cleanupOnEnded(sub, [sub, sg]);
    sub.start(now);
    sub.stop(now + 0.9);
  }

  function playGeiger(param) {
    const now = ctx.currentTime;
    const progress = clamp(finiteOr(param, 0.5), 0, 1);
    const pitch = 1380 * Math.pow(2.45, progress);

    const src = ctx.createBufferSource();
    src.buffer = buffers.white;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = pitch;
    bp.Q.value = 6.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.095 + 0.035 * progress, now + 0.0008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.013);
    src.connect(bp);
    bp.connect(g);
    g.connect(foleyBus);
    cleanupOnEnded(src, [src, bp, g]);
    src.start(now, randomOffset(buffers.white, 0.018), 0.018);

    const ping = ctx.createOscillator();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(pitch * 0.82, now);
    ping.frequency.exponentialRampToValueAtTime(pitch * 0.52, now + 0.011);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0001, now);
    pg.gain.linearRampToValueAtTime(0.042 + 0.018 * progress, now + 0.0006);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);
    ping.connect(pg);
    pg.connect(foleyBus);
    cleanupOnEnded(ping, [ping, pg]);
    ping.start(now);
    ping.stop(now + 0.018);
  }

  function playPrint(param) {
    const now = ctx.currentTime;
    const scale = clamp(finiteOr(param, 1), 0.5, 1.8);
    const totalDur = 0.145 * scale;
    const pulses = Math.max(4, Math.round(6 * scale));

    const src = ctx.createBufferSource();
    src.buffer = buffers.white;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2450, now);
    bp.frequency.linearRampToValueAtTime(2950, now + totalDur);
    bp.Q.value = 3.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    const step = totalDur / pulses;
    for (let i = 0; i < pulses; i++) {
      const t = now + i * step;
      const peak = 0.085 + (i % 2 === 0 ? 0.025 : 0.0);
      g.gain.linearRampToValueAtTime(peak, t + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.008, t + step * 0.72);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, now + totalDur + 0.01);

    src.connect(bp);
    bp.connect(g);
    g.connect(foleyBus);
    cleanupOnEnded(src, [src, bp, g]);
    src.start(now, randomOffset(buffers.white, totalDur + 0.02), totalDur + 0.02);

    // Subtle stepper-motor carriage buzz
    const motor = ctx.createOscillator();
    motor.type = 'sawtooth';
    motor.frequency.setValueAtTime(148, now);
    motor.frequency.linearRampToValueAtTime(162, now + totalDur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 460;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.0001, now);
    mg.gain.linearRampToValueAtTime(0.028, now + 0.012);
    mg.gain.setValueAtTime(0.024, now + totalDur * 0.8);
    mg.gain.exponentialRampToValueAtTime(0.0001, now + totalDur + 0.012);
    motor.connect(lp);
    lp.connect(mg);
    mg.connect(foleyBus);
    cleanupOnEnded(motor, [motor, lp, mg]);
    motor.start(now);
    motor.stop(now + totalDur + 0.02);
  }

  function playTear(param) {
    const now = ctx.currentTime;
    const dur = 0.22 * clamp(finiteOr(param, 1), 0.7, 1.5);

    // Granular swept pink noise (paper fiber tear)
    const src = ctx.createBufferSource();
    src.buffer = buffers.pink;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.frequency.exponentialRampToValueAtTime(3600, now + dur * 0.72);
    bp.frequency.exponentialRampToValueAtTime(2150, now + dur);
    bp.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    const grains = 11;
    const step = (dur * 0.88) / grains;
    for (let i = 0; i < grains; i++) {
      const t = now + i * step;
      const peak = 0.11 + Math.random() * 0.12;
      g.gain.linearRampToValueAtTime(peak, t + step * 0.28);
      g.gain.exponentialRampToValueAtTime(0.022, t + step * 0.85);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(foleyBus);
    cleanupOnEnded(src, [src, bp, g]);
    src.start(now, randomOffset(buffers.pink, dur + 0.02), dur + 0.02);

    // Final crisp separation snap
    const snapT = now + dur * 0.86;
    const snap = ctx.createBufferSource();
    snap.buffer = buffers.white;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2800;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, snapT);
    sg.gain.linearRampToValueAtTime(0.18, snapT + 0.0012);
    sg.gain.exponentialRampToValueAtTime(0.0001, snapT + 0.024);
    snap.connect(hp);
    hp.connect(sg);
    sg.connect(foleyBus);
    cleanupOnEnded(snap, [snap, hp, sg]);
    snap.start(snapT, randomOffset(buffers.white, 0.03), 0.03);
  }

  function playCds() {
    const now = ctx.currentTime;
    // Double-sampling correlated transient pair (+0 ms, +11 ms)
    const pairs = [
      { dt: 0.0, f: 4200, amp: 0.15, dur: 0.014 },
      { dt: 0.011, f: 6100, amp: 0.12, dur: 0.012 },
    ];
    for (let i = 0; i < pairs.length; i++) {
      const p = pairs[i];
      const t = now + p.dt;
      const src = ctx.createBufferSource();
      src.buffer = buffers.white;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = p.f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(p.amp, t + 0.0009);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);
      src.connect(hp);
      hp.connect(g);
      g.connect(foleyBus);
      cleanupOnEnded(src, [src, hp, g]);
      src.start(t, randomOffset(buffers.white, p.dur + 0.01), p.dur + 0.01);
    }

    // Audible "quiet clamp" downward sweep
    const clampNoise = ctx.createBufferSource();
    clampNoise.buffer = buffers.pink;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(5400, now + 0.008);
    lp.frequency.exponentialRampToValueAtTime(190, now + 0.115);
    lp.Q.value = 1.8;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now + 0.008);
    cg.gain.linearRampToValueAtTime(0.085, now + 0.016);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);
    clampNoise.connect(lp);
    lp.connect(cg);
    cg.connect(foleyBus);
    cleanupOnEnded(clampNoise, [clampNoise, lp, cg]);
    clampNoise.start(now + 0.008, randomOffset(buffers.pink, 0.13), 0.13);
  }

  function playStamp() {
    const now = ctx.currentTime;

    // Heavy wooden/ink-pad body drop
    const body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(148, now);
    body.frequency.exponentialRampToValueAtTime(42, now + 0.095);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.linearRampToValueAtTime(0.30, now + 0.003);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.155);
    body.connect(bg);
    bg.connect(foleyBus);
    cleanupOnEnded(body, [body, bg]);
    body.start(now);
    body.stop(now + 0.17);

    // Subtle low-passed pink thud weight
    const thud = ctx.createBufferSource();
    thud.buffer = buffers.pink;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(460, now);
    lp.frequency.exponentialRampToValueAtTime(110, now + 0.09);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.linearRampToValueAtTime(0.18, now + 0.002);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    thud.connect(lp);
    lp.connect(tg);
    tg.connect(foleyBus);
    cleanupOnEnded(thud, [thud, lp, tg]);
    thud.start(now, randomOffset(buffers.pink, 0.11), 0.11);

    // Crisp paper slap transient
    const paper = ctx.createBufferSource();
    paper.buffer = buffers.white;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2150;
    bp.Q.value = 1.4;
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0001, now);
    pg.gain.linearRampToValueAtTime(0.11, now + 0.0012);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
    paper.connect(bp);
    bp.connect(pg);
    pg.connect(foleyBus);
    cleanupOnEnded(paper, [paper, bp, pg]);
    paper.start(now, randomOffset(buffers.white, 0.03), 0.03);
  }

  function playLock() {
    const now = ctx.currentTime;
    const pans = [-0.28, 0.0, 0.28, 0.08];
    const amps = [0.095, 0.082, 0.088, 0.042];
    for (let i = 0; i < LOCK_CHORD_HZ.length; i++) {
      const t = now + i * 0.038;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(LOCK_CHORD_HZ[i], t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amps[i], t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.35 - i * 0.15);

      osc.connect(g);
      const pan = connectPanned(ctx, g, foleyBus, pans[i]);
      cleanupOnEnded(osc, [osc, g, pan]);
      osc.start(t);
      osc.stop(t + 2.45);
    }
  }

  function playWhoosh(param) {
    const now = ctx.currentTime;
    const intensity = clamp(finiteOr(param, 1), 0.2, 2.0);
    const dur = lerp(0.32, 0.62, clamp((intensity - 0.2) / 1.4, 0, 1));

    const src = ctx.createBufferSource();
    src.buffer = buffers.pink;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(190, now);
    bp.frequency.exponentialRampToValueAtTime(980 * lerp(0.75, 1.35, clamp(intensity, 0, 1.2)), now + dur * 0.42);
    bp.frequency.exponentialRampToValueAtTime(220, now + dur);
    bp.Q.value = 1.45;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11 * clamp(intensity, 0.25, 1.3), now + dur * 0.36);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(foleyBus);
    cleanupOnEnded(src, [src, bp, g]);
    src.start(now, randomOffset(buffers.pink, dur + 0.03), dur + 0.03);

    // Subtle Doppler harmonic glide
    const glide = ctx.createOscillator();
    glide.type = 'sine';
    glide.frequency.setValueAtTime(132, now);
    glide.frequency.exponentialRampToValueAtTime(220 * lerp(0.88, 1.2, clamp(intensity, 0, 1.2)), now + dur * 0.38);
    glide.frequency.exponentialRampToValueAtTime(96, now + dur);
    const gg = ctx.createGain();
    gg.gain.setValueAtTime(0.0001, now);
    gg.gain.linearRampToValueAtTime(0.030 * clamp(intensity, 0.25, 1.2), now + dur * 0.35);
    gg.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    glide.connect(gg);
    gg.connect(foleyBus);
    cleanupOnEnded(glide, [glide, gg]);
    glide.start(now);
    glide.stop(now + dur + 0.03);
  }

  function playEnter() {
    const now = ctx.currentTime;

    // Sweeping sub-bass aperture
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(36, now);
    sub.frequency.exponentialRampToValueAtTime(55, now + 0.85);
    sub.frequency.exponentialRampToValueAtTime(54.8, now + 2.5);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.24, now + 0.22);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 2.65);
    sub.connect(sg);
    sg.connect(foleyBus);
    cleanupOnEnded(sub, [sub, sg]);
    sub.start(now);
    sub.stop(now + 2.7);

    // Filtered pink portal rush
    const air = ctx.createBufferSource();
    air.buffer = buffers.pink;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(160, now);
    bp.frequency.exponentialRampToValueAtTime(1650, now + 0.65);
    bp.frequency.exponentialRampToValueAtTime(480, now + 1.85);
    bp.Q.value = 1.1;
    const ag = ctx.createGain();
    ag.gain.setValueAtTime(0.0001, now);
    ag.gain.linearRampToValueAtTime(0.14, now + 0.42);
    ag.gain.exponentialRampToValueAtTime(0.0001, now + 1.95);
    air.connect(bp);
    bp.connect(ag);
    ag.connect(foleyBus);
    cleanupOnEnded(air, [air, bp, ag]);
    air.start(now, randomOffset(buffers.pink, 2.05), 2.05);

    // Just-intonation harmonic bloom
    for (let i = 0; i < ENTER_CHORD_HZ.length; i++) {
      const t = now + 0.05 + i * 0.045;
      const osc = ctx.createOscillator();
      osc.type = i < 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(ENTER_CHORD_HZ[i], t);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(320, t);
      lp.frequency.exponentialRampToValueAtTime(2200, t + 0.65);
      lp.frequency.exponentialRampToValueAtTime(840, t + 2.6);

      const g = ctx.createGain();
      const peak = 0.052 - i * 0.006;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.018, peak), t + 0.36);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.75);

      osc.connect(lp);
      lp.connect(g);
      const pan = connectPanned(ctx, g, foleyBus, ((i % 2 === 0 ? -1 : 1) * (i * 0.11)));
      cleanupOnEnded(osc, [osc, lp, g, pan]);
      osc.start(t);
      osc.stop(t + 2.8);
    }
  }

  // ---- Visibility handling -------------------------------------------------

  function onVisibilityChange() {
    if (disposed) return;
    docVisible = typeof document !== 'undefined' ? !document.hidden : true;
    if (!enabled) {
      syncVideoAndDuck(true);
      return;
    }

    if (isEffectivelyVisible()) {
      ensureContext();
      applyMasterGain(0.28);
      applySynthesisParams(false);
      syncVideoAndDuck(false);
      scheduleNextCrackle();
    } else {
      stopCrackle();
      applyMasterGain(0.18);
      syncVideoAndDuck(true);
    }
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', onVisibilityChange);
    visListenerAttached = true;
  }

  // Ensure raw video audio starts silenced until visitor enables sound.
  safeSetVideoMuted(true);

  // ---- Public API ----------------------------------------------------------

  function setEnabled(on) {
    if (disposed) return false;
    const next = Boolean(on);
    const changed = next !== enabled;
    enabled = next;

    if (enabled) {
      if (!ensureContext()) {
        enabled = false;
        syncVideoAndDuck(true);
        return false;
      }
      applySynthesisParams(changed);
      if (isEffectivelyVisible()) {
        applyMasterGain(0.36);
        syncVideoAndDuck(false);
        scheduleNextCrackle();
      } else {
        applyMasterGain(0.18);
        syncVideoAndDuck(true);
      }
    } else {
      stopCrackle();
      if (ctx && masterGain) {
        applyMasterGain(0.22);
      }
      syncVideoAndDuck(true);
    }
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function isEnabled() {
    return enabled;
  }

  function setState(partial = {}) {
    if (disposed || !partial || typeof partial !== 'object') return;

    const prevVisible = isEffectivelyVisible();
    const prevIntroOpen = state.introOpen;
    let crackleDirty = false;
    let synthDirty = false;

    if (partial.mode !== undefined) {
      const m = partial.mode === 'physicist' ? 'physicist' : 'intuition';
      if (m !== state.mode) {
        state.mode = m;
        synthDirty = true;
      }
    }
    if (partial.rho !== undefined) {
      const r = clamp(finiteOr(partial.rho, state.rho), RHO_MIN, RHO_MAX);
      if (r !== state.rho) {
        state.rho = r;
        synthDirty = true;
      }
    }
    if (partial.heat !== undefined) {
      const h = clamp(finiteOr(partial.heat, state.heat), 0, 1);
      if (h !== state.heat) {
        state.heat = h;
        synthDirty = true;
        crackleDirty = true;
      }
    }
    if (partial.cdsOn !== undefined) {
      const c = Boolean(partial.cdsOn);
      if (c !== state.cdsOn) {
        state.cdsOn = c;
        synthDirty = true;
        crackleDirty = true;
      }
    }
    if (partial.driftOn !== undefined) {
      const d = Boolean(partial.driftOn);
      if (d !== state.driftOn) {
        state.driftOn = d;
        synthDirty = true;
        crackleDirty = true;
      }
    }
    if (partial.chapter !== undefined) {
      state.chapter = finiteOr(partial.chapter, state.chapter);
    }
    if (partial.visible !== undefined) {
      state.visible = Boolean(partial.visible);
    }
    if (partial.introOpen !== undefined) {
      state.introOpen = Boolean(partial.introOpen);
    }

    if (partial.vel !== undefined) {
      const v = finiteOr(partial.vel, 0);
      state.vel = v;
      const vAbs = Math.abs(v);
      const nowMs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
      const crossedFast = (lastVelAbs < 0.58 && vAbs >= 0.72) || (vAbs >= 1.35 && nowMs - lastWhooshMs > 680);
      if (
        crossedFast &&
        nowMs - lastWhooshMs > 480 &&
        enabled &&
        isEffectivelyVisible() &&
        !state.introOpen &&
        ctx &&
        ctx.state === 'running'
      ) {
        lastWhooshMs = nowMs;
        playWhoosh(clamp(vAbs / 2.4, 0.28, 0.95));
      }
      lastVelAbs = vAbs;
    }

    if (synthDirty && ctx) {
      applySynthesisParams(false);
    }

    const nowVisible = isEffectivelyVisible();
    if (nowVisible !== prevVisible) {
      if (!nowVisible) {
        stopCrackle();
        if (enabled && ctx) applyMasterGain(0.18);
        syncVideoAndDuck(true);
      } else if (enabled) {
        ensureContext();
        applyMasterGain(0.28);
        syncVideoAndDuck(false);
        scheduleNextCrackle();
      }
    } else if (state.introOpen !== prevIntroOpen) {
      syncVideoAndDuck(false);
    }

    if (crackleDirty && enabled && nowVisible) {
      scheduleNextCrackle();
    }
  }

  function play(kind, param = 1) {
    if (disposed || !enabled || !isEffectivelyVisible()) return;
    if (!ensureContext() || !buffers || !foleyBus) return;

    switch (kind) {
      case 'tick':
        playTick(param);
        break;
      case 'latch':
        playLatch(param);
        break;
      case 'shutter':
        playShutter();
        break;
      case 'pulse':
        playPulse(param);
        break;
      case 'geiger':
        playGeiger(param);
        break;
      case 'print':
        playPrint(param);
        break;
      case 'tear':
        playTear(param);
        break;
      case 'cds':
        playCds();
        break;
      case 'stamp':
        playStamp();
        break;
      case 'lock':
        playLock();
        break;
      case 'whoosh':
        playWhoosh(param);
        break;
      case 'enter':
        playEnter();
        break;
      default:
        break;
    }
  }

  function getEnergy() {
    if (disposed || !enabled || !isEffectivelyVisible() || !analyser || !fftBins || !masterFadeActive) {
      smoothedEnergy *= 0.86;
      if (smoothedEnergy < 0.001) smoothedEnergy = 0;
      return smoothedEnergy;
    }

    try {
      analyser.getByteFrequencyData(fftBins);
    } catch (_) {
      smoothedEnergy *= 0.86;
      return smoothedEnergy;
    }

    // Weight sub/fundamental/mid bins where cryostat + harmonic bed energy sits
    let weightedSum = 0;
    let weightTotal = 0;
    const nBins = Math.min(112, fftBins.length);
    for (let i = 1; i < nBins; i++) {
      const w = i < 20 ? 1.45 : i < 56 ? 1.0 : 0.45;
      weightedSum += (fftBins[i] / 255) * w;
      weightTotal += w;
    }
    const raw = weightTotal > 0 ? clamp((weightedSum / weightTotal) * 2.1, 0, 1) : 0;
    const coeff = raw > smoothedEnergy ? 0.30 : 0.11;
    smoothedEnergy += (raw - smoothedEnergy) * coeff;
    return clamp(smoothedEnergy, 0, 1);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    enabled = false;
    masterFadeActive = false;

    stopCrackle();
    cancelVideoFade();
    safeSetVideoVolume(0);
    safeSetVideoMuted(true);

    if (visListenerAttached && typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      visListenerAttached = false;
    }

    for (let i = 0; i < liveSources.length; i++) {
      const s = liveSources[i];
      try {
        s.stop();
      } catch (_) {}
      try {
        s.disconnect();
      } catch (_) {}
    }
    liveSources = [];

    for (let i = 0; i < trackedNodes.length; i++) {
      try {
        trackedNodes[i].disconnect();
      } catch (_) {}
    }
    trackedNodes = [];

    if (ctx) {
      try {
        const p = ctx.close();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
      ctx = null;
    }

    masterBus = null;
    compressor = null;
    analyser = null;
    masterGain = null;
    ambientDuck = null;
    foleyBus = null;
    buffers = null;
    fftBins = null;
    bed = null;
    drift = null;
    smoothedEnergy = 0;
  }

  return {
    toggle,
    setEnabled,
    isEnabled,
    setState,
    play,
    getEnergy,
    dispose,
  };
}
