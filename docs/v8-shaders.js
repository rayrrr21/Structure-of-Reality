/**
 * The Structure of Reality — v8 Procedural PBR, Studio HDR & GLSL Shader Library
 * Three.js r170 · GLSL 1.00 compatible (no GLSL3 syntax) · Zero external dependencies
 *
 * Exports:
 *  1. Textures & HDR: makeSoftDotSprite, makeCylindricalBrushedMaps,
 *     makePlanarBrushedMaps, makeChipWaferMap, makeCurvedPlateLabelTex, makeStudioEnvRT
 *  2. Hero & Morph Shaders: createPortalMat, createPortalMorphMat,
 *     createHeroAttractorMat, createFovealHUDUniforms, createEchoConeMat,
 *     createGeodesicShellMat, createDataPulseTubeMat
 *  3. WebGL2 Wave Calorimeter FBO: createWaveSimShaders
 *  4. Topographic Horizon & Braid: createHorizonCliffMat, createGhostBraidMat
 *  5. 3-Level Dual-Kawase / Mip-Pyramid HDR Bloom: createBloomShaders
 */
import * as THREE from './vendor/three.module.min.js';

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Deterministic fast PRNG for reproducible procedural textures (zero flicker across reloads)
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Shared GLSL snippet: aspect-cover UV mapping matching a 16:9 poster/video source
const COVER_UV_GLSL = /* glsl */ `
  vec2 coverUv16x9(vec2 uv, float aspect) {
    float ta = 16.0 / 9.0;
    vec2 outUv = uv;
    if (aspect > ta) {
      float s = ta / max(aspect, 0.01);
      float off = 0.5 + min(0.05, 0.5 * (1.0 - s));
      outUv.y = (uv.y - 0.5) * s + off;
    } else {
      outUv.x = (uv.x - 0.5) * (aspect / ta) + 0.5;
    }
    return outUv;
  }
`;

// Shared GLSL snippet: sculpted cliff elevation field (0=Lorenz, 1=Rössler, 2=DHO Control)
const CLIFF_HEIGHT_GLSL = /* glsl */ `
  float evalModeHeight(float u, float v, float mode, float t) {
    float uc = clamp(u, 0.0, 1.0);
    float vc = clamp(v, 0.0, 1.0);
    float ridgeEnv = 0.52 + 0.48 * sin(vc * 3.14159265);
    float sideTaper = smoothstep(0.0, 0.09, vc) * smoothstep(1.0, 0.91, vc);

    // 0 = Lorenz: steep chaotic Lyapunov cliff past onset u = 0.33
    float lOnset = 0.33;
    float lRamp = max(0.0, (uc - lOnset) / (1.0 - lOnset));
    float lCliff = pow(lRamp, 1.55) * 9.0 * ridgeEnv;
    float lStrata = sin(uc * 22.0 + vc * 5.2 + t * 0.42) * 0.36
                  + cos(uc * 11.5 - vc * 9.4 + t * 0.25) * 0.28;
    float lFloor = 0.18 + 0.08 * sin(uc * 14.0 + t * 0.35) * sideTaper;
    float hLorenz = lFloor + (lCliff + max(0.0, lRamp * 2.2) * lStrata) * sideTaper;

    // 1 = Rössler: gentler spiral-folded shelf past u = 0.38
    float rOnset = 0.38;
    float rRamp = max(0.0, (uc - rOnset) / (1.0 - rOnset));
    float rShelf = pow(rRamp, 1.32) * 5.8 * (0.62 + 0.38 * sin(vc * 3.14159265));
    float rFolds = sin(uc * 16.0 + vc * 6.5 - t * 0.36) * 0.34
                 + sin(uc * 31.0 + vc * 3.0) * 0.10;
    float rFloor = 0.14 + 0.06 * cos(uc * 12.0 + t * 0.3) * sideTaper;
    float hRossler = rFloor + (rShelf + rRamp * rFolds) * sideTaper;

    // 2 = DHO Control: calm laminar basin with minimal coherent oscillation
    float hDho = 0.12 + (0.20 * sin(uc * 10.0 + t * 0.65) * cos((vc - 0.5) * 3.2)) * sideTaper;

    if (mode < 0.5) return hLorenz;
    if (mode < 1.5) return hRossler;
    return hDho;
  }

  float cliffHeight(float u, float v, float fromMode, float toMode, float morph, float t) {
    float m = smoothstep(0.0, 1.0, clamp(morph, 0.0, 1.0));
    float hA = evalModeHeight(u, v, fromMode, t);
    float hB = evalModeHeight(u, v, toMode, t);
    return mix(hA, hB, m);
  }
`;

/* ============================================================================
 * 1. PROCEDURAL PBR TEXTURES & HDR STUDIO ENVIRONMENT
 * ============================================================================ */

/**
 * Crisp 64×64 radial Gaussian particle sprite (SRGBColorSpace) with zero square edge.
 * @returns {THREE.CanvasTexture}
 */
export function makeSoftDotSprite() {
  const size = 64;
  const c = makeCanvas(size, size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const data = img.data;
  const half = (size - 1) * 0.5;
  const invR = 1.0 / half;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) * invR;
      const dy = (y - half) * invR;
      const r = Math.sqrt(dx * dx + dy * dy);
      // Tight glowing Gaussian core + smooth taper forced strictly to 0 before border
      const core = Math.exp(-r * r * 11.5);
      const halo = Math.exp(-r * r * 3.2) * 0.34;
      const edgeT = Math.max(0, Math.min(1, (0.96 - r) / 0.24));
      const edge = edgeT * edgeT * (3 - 2 * edgeT);
      const a = Math.max(0, Math.min(1, (core + halo) * edge));
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * True horizontal lathe-turned circumferential grain along constant `v`.
 * Designed specifically for Three.js `LatheGeometry` (where `u` wraps circumferentially
 * and `v` runs along the profile) so highlights stretch vertically without zebra arcs.
 * @param {number} [size=512]
 * @returns {{ roughnessMap: THREE.CanvasTexture, bumpMap: THREE.CanvasTexture }}
 */
export function makeCylindricalBrushedMaps(size = 512) {
  const rng = mulberry32(0x4c415448);
  const roughC = makeCanvas(size, size);
  const bumpC = makeCanvas(size, size);
  const rImg = roughC.getContext('2d').createImageData(size, size);
  const bImg = bumpC.getContext('2d').createImageData(size, size);
  const rD = rImg.data;
  const bD = bImg.data;

  // Seamless periodic base bands along constant v (row y)
  const rowRough = new Float32Array(size);
  const rowBump = new Float32Array(size);
  const rowFreq = new Float32Array(size);
  const rowPhase = new Float32Array(size);
  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2;
    const fineBand = Math.sin(v * 64.0) * 0.28 + Math.sin(v * 142.0 + 1.3) * 0.18;
    const micro = (rng() - 0.5) * 0.85;
    rowRough[y] = 0.28 + fineBand * 0.05 + micro * 0.11;
    rowBump[y] = 0.50 + fineBand * 0.07 + micro * 0.16;
    rowFreq[y] = 1 + Math.floor(rng() * 5);
    rowPhase[y] = rng() * Math.PI * 2;
  }

  for (let y = 0; y < size; y++) {
    const baseR = rowRough[y];
    const baseB = rowBump[y];
    const f = rowFreq[y];
    const p = rowPhase[y];
    for (let x = 0; x < size; x++) {
      // Strictly periodic in x so wrapped LatheGeometry seam at u=0/1 is invisible
      const ang = (x / size) * Math.PI * 2;
      const chatter = Math.sin(ang * f + p) * 0.032 + Math.sin(ang * (f * 3 + 2) - p * 1.7) * 0.018;
      const rv = Math.round(Math.max(26, Math.min(132, (baseR + chatter) * 255)));
      const bv = Math.round(Math.max(72, Math.min(184, (baseB + chatter * 1.35) * 255)));
      const idx = (y * size + x) * 4;
      rD[idx] = rD[idx + 1] = rD[idx + 2] = rv;
      rD[idx + 3] = 255;
      bD[idx] = bD[idx + 1] = bD[idx + 2] = bv;
      bD[idx + 3] = 255;
    }
  }

  const rctx = roughC.getContext('2d');
  const bctx = bumpC.getContext('2d');
  rctx.putImageData(rImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  // Add crisp horizontal wrapped diamond-turn scoring streaks
  const streakCount = Math.floor(size * 1.5);
  for (let i = 0; i < streakCount; i++) {
    const y = rng() * size;
    const len = size * (0.28 + rng() * 0.72);
    const x0 = rng() * size;
    const lw = 0.5 + rng() * 0.9;
    const rv = 38 + Math.floor(rng() * 64);
    const bv = 100 + Math.floor(rng() * 58);
    rctx.strokeStyle = `rgba(${rv},${rv},${rv},0.28)`;
    rctx.lineWidth = lw;
    bctx.strokeStyle = `rgba(${bv},${bv},${bv},0.34)`;
    bctx.lineWidth = lw;

    for (const shift of [-size, 0, size]) {
      const sx = x0 + shift;
      if (sx + len < 0 || sx > size) continue;
      rctx.beginPath();
      rctx.moveTo(sx, y);
      rctx.lineTo(sx + len, y);
      rctx.stroke();

      bctx.beginPath();
      bctx.moveTo(sx, y);
      bctx.lineTo(sx + len, y);
      bctx.stroke();
    }
  }

  const roughnessMap = new THREE.CanvasTexture(roughC);
  const bumpMap = new THREE.CanvasTexture(bumpC);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = bumpMap.anisotropy = 8;
  roughnessMap.needsUpdate = bumpMap.needsUpdate = true;
  return { roughnessMap, bumpMap };
}

/**
 * Clean planar satin brushed metal maps for flat plate tops, carrier faces, and plinths.
 * Supports seamless `'linear'` grain (default, tiles cleanly on extruded faces) or
 * subtle concentric `'radial'` polish (for circular disks/caps).
 * @param {number} [size=512]
 * @param {'linear'|'radial'} [mode='linear']
 * @returns {{ roughnessMap: THREE.CanvasTexture, bumpMap: THREE.CanvasTexture }}
 */
export function makePlanarBrushedMaps(size = 512, mode = 'linear') {
  const rng = mulberry32(mode === 'radial' ? 0x52414431 : 0x504c414e);
  const roughC = makeCanvas(size, size);
  const bumpC = makeCanvas(size, size);
  const rctx = roughC.getContext('2d');
  const bctx = bumpC.getContext('2d');

  rctx.fillStyle = '#404040';
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  if (mode === 'radial') {
    const cx = size * 0.5;
    const cy = size * 0.5;
    const rings = Math.floor(size * 1.15);
    for (let i = 0; i < rings; i++) {
      const rad = 2 + (i / rings) * (size * 0.495);
      const rv = 48 + Math.floor(rng() * 44);
      const bv = 112 + Math.floor(rng() * 32);
      const lw = 0.5 + rng() * 0.7;
      rctx.strokeStyle = `rgba(${rv},${rv},${rv},0.34)`;
      rctx.lineWidth = lw;
      rctx.beginPath();
      rctx.arc(cx, cy, rad, 0, Math.PI * 2);
      rctx.stroke();

      bctx.strokeStyle = `rgba(${bv},${bv},${bv},0.32)`;
      bctx.lineWidth = lw;
      bctx.beginPath();
      bctx.arc(cx, cy, rad, 0, Math.PI * 2);
      bctx.stroke();
    }
    const rim = rctx.createRadialGradient(cx, cy, size * 0.34, cx, cy, size * 0.5);
    rim.addColorStop(0, 'rgba(0,0,0,0)');
    rim.addColorStop(1, 'rgba(18,18,18,0.28)');
    rctx.fillStyle = rim;
    rctx.fillRect(0, 0, size, size);
  } else {
    // Seamless tileable fine linear satin brushing + whisper of cross-grain variation
    const count = Math.floor(size * 3.2);
    for (let i = 0; i < count; i++) {
      const y = rng() * size;
      const x0 = rng() * size;
      const len = size * (0.22 + rng() * 0.65);
      const dy = (rng() - 0.5) * 1.4;
      const rv = 42 + Math.floor(rng() * 54);
      const bv = 108 + Math.floor(rng() * 40);
      const lw = 0.45 + rng() * 0.8;
      rctx.strokeStyle = `rgba(${rv},${rv},${rv},0.28)`;
      rctx.lineWidth = lw;
      bctx.strokeStyle = `rgba(${bv},${bv},${bv},0.28)`;
      bctx.lineWidth = lw;

      for (const sx of [-size, 0, size]) {
        const px = x0 + sx;
        if (px + len < 0 || px > size) continue;
        rctx.beginPath();
        rctx.moveTo(px, y);
        rctx.lineTo(px + len, y + dy);
        rctx.stroke();

        bctx.beginPath();
        bctx.moveTo(px, y);
        bctx.lineTo(px + len, y + dy);
        bctx.stroke();
      }
    }
    // Soft broad sheen variation (periodic) so large flat surfaces feel machined, never flat
    const rBand = rctx.createLinearGradient(0, 0, 0, size);
    rBand.addColorStop(0.0, 'rgba(12,12,12,0.12)');
    rBand.addColorStop(0.5, 'rgba(92,92,92,0.06)');
    rBand.addColorStop(1.0, 'rgba(12,12,12,0.12)');
    rctx.fillStyle = rBand;
    rctx.fillRect(0, 0, size, size);
  }

  const roughnessMap = new THREE.CanvasTexture(roughC);
  const bumpMap = new THREE.CanvasTexture(bumpC);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = bumpMap.anisotropy = 8;
  roughnessMap.needsUpdate = bumpMap.needsUpdate = true;
  return { roughnessMap, bumpMap };
}

/**
 * 1024×512 dark sapphire / NbTiN superconducting wafer map aligned EXACTLY to
 * 4 Xmon crosses at world x = -4.2, -1.4, +1.4, +4.2 on a 13.8 × 6.4 die
 * (`u = 0.5 + x / 13.8`).
 * - `-Z` SMA edge (canvas top, y = 0 under Three.js default flipY=true):
 *   meandering CPW readout resonators + horizontal feedline bus + launch pads.
 * - `+Z` wirebond edge (canvas bottom, y = 512):
 *   chamfered XY control & Z flux feedlines terminating in paired gold wirebond pads.
 * @returns {THREE.CanvasTexture}
 */
export function makeChipWaferMap() {
  const W = 1024;
  const H = 512;
  const DIE_W = 13.8;
  const DIE_D = 6.4;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');

  // Deep sapphire / NbTiN groundplane substrate with subtle studio sheen
  const bg = g.createRadialGradient(W * 0.5, H * 0.48, 30, W * 0.5, H * 0.5, W * 0.62);
  bg.addColorStop(0, '#121b2b');
  bg.addColorStop(0.55, '#0b101b');
  bg.addColorStop(1, '#06090f');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  // Fine lithographic scribe grid & groundplane flux-trap vortex holes
  g.strokeStyle = 'rgba(116, 148, 178, 0.11)';
  g.lineWidth = 1;
  for (let x = 32; x < W; x += 32) {
    g.beginPath(); g.moveTo(x + 0.5, 16); g.lineTo(x + 0.5, H - 16); g.stroke();
  }
  for (let y = 32; y < H; y += 32) {
    g.beginPath(); g.moveTo(16, y + 0.5); g.lineTo(W - 16, y + 0.5); g.stroke();
  }
  g.fillStyle = 'rgba(104, 212, 197, 0.08)';
  for (let y = 24; y < H - 16; y += 16) {
    for (let x = 24; x < W - 16; x += 16) {
      g.fillRect(x - 1, y - 1, 2, 2);
    }
  }

  // Helper: draw CPW trace (etched dark sapphire dielectric gap + metallic NbTiN/gold center)
  const strokeCPW = (drawPath, outerW = 7, innerW = 2.6, innerCol = '#d9a862') => {
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#04060a';
    g.lineWidth = outerW;
    g.beginPath();
    drawPath();
    g.stroke();

    g.strokeStyle = innerCol;
    g.lineWidth = innerW;
    g.beginPath();
    drawPath();
    g.stroke();
  };

  // Horizontal superconducting readout feedline bus (y = 92) connecting left/right SMA test ports
  strokeCPW(() => {
    g.moveTo(34, 92);
    g.lineTo(990, 92);
  }, 11, 3.8, 'rgba(128, 214, 204, 0.72)');

  // Side feedline launch pads on left/right borders
  for (const px of [14, W - 40]) {
    g.fillStyle = '#04060a';
    g.fillRect(px - 4, 78, 34, 28);
    g.fillStyle = '#c89b5a';
    g.fillRect(px, 82, 26, 20);
  }

  // Exact world-aligned Xmon coordinates
  const qubitXs = [-4.2, -1.4, 1.4, 4.2];
  const crossPxW = (1.24 / DIE_W) * W; // ~92.0 px
  const crossPxH = (1.24 / DIE_D) * H; // ~99.2 px
  const armPxW = (0.24 / DIE_W) * W;   // ~17.8 px
  const armPxH = (0.24 / DIE_D) * H;   // ~19.2 px
  const midY = H * 0.5;                // z = 0

  const qPixels = qubitXs.map(x => (0.5 + x / DIE_W) * W);

  // Capacitive coupling traces between adjacent qubits (Q0↔Q1↔Q2↔Q3)
  for (let i = 0; i < qPixels.length - 1; i++) {
    const xL = qPixels[i] + crossPxW * 0.5 + 8;
    const xR = qPixels[i + 1] - crossPxW * 0.5 - 8;
    strokeCPW(() => {
      g.moveTo(xL, midY);
      g.lineTo(xR, midY);
    }, 8, 2.2, 'rgba(104, 212, 197, 0.62)');
    // Small coupling capacitor T-bars
    g.strokeStyle = 'rgba(104, 212, 197, 0.72)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(xL, midY - 11); g.lineTo(xL, midY + 11);
    g.moveTo(xR, midY - 11); g.lineTo(xR, midY + 11);
    g.stroke();
  }

  // Per-qubit SMA readout (-Z, top y=0), etched Xmon pocket (y=256), and XY/Z wirebond (+Z, bottom y=512)
  qPixels.forEach((qx, i) => {
    // --- -Z SMA Launch Pad (canvas top y = 0..52) ---
    g.fillStyle = '#04060a';
    g.fillRect(qx - 24, 6, 48, 48);
    g.fillStyle = '#d9a862';
    g.fillRect(qx - 18, 10, 36, 38);
    g.fillStyle = '#8b6838';
    g.fillRect(qx - 14, 14, 28, 10);

    // Tapered CPW neck from SMA pad toward meandering readout resonator
    strokeCPW(() => {
      g.moveTo(qx, 48);
      g.lineTo(qx, 66);
      g.lineTo(qx + 32, 66);
      g.lineTo(qx + 32, 82);
    }, 7, 2.5, 'rgba(217, 168, 98, 0.78)');

    // Meandering λ/4 CPW readout resonator hanging beneath the readout bus toward -Z arm of Xmon
    const amp = 24 + (i % 2) * 5;
    strokeCPW(() => {
      g.moveTo(qx, 102);
      g.lineTo(qx, 114);
      const turns = 5;
      for (let s = 0; s < turns; s++) {
        const yy = 122 + s * 14.5;
        const dir = s % 2 === 0 ? 1 : -1;
        g.lineTo(qx + dir * amp, yy);
        g.lineTo(qx + dir * amp, yy + 7.2);
      }
      g.lineTo(qx, 198);
    }, 7, 2.4, 'rgba(217, 168, 98, 0.72)');

    // Capacitive readout claw flanking the upper Xmon arm
    g.strokeStyle = 'rgba(217, 168, 98, 0.78)';
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(qx - 20, 196);
    g.lineTo(qx - 20, 204);
    g.lineTo(qx + 20, 204);
    g.lineTo(qx + 20, 196);
    g.stroke();

    // --- Etched Sapphire Xmon Cross Keepout Pocket centered at (qx, midY) ---
    const pad = 9;
    g.fillStyle = '#030509';
    g.fillRect(qx - (armPxW * 0.5 + pad), midY - (crossPxH * 0.5 + pad), armPxW + pad * 2, crossPxH + pad * 2);
    g.fillRect(qx - (crossPxW * 0.5 + pad), midY - (armPxH * 0.5 + pad), crossPxW + pad * 2, armPxH + pad * 2);

    g.strokeStyle = 'rgba(104, 212, 197, 0.48)';
    g.lineWidth = 1.6;
    g.strokeRect(qx - (armPxW * 0.5 + pad), midY - (crossPxH * 0.5 + pad), armPxW + pad * 2, crossPxH + pad * 2);
    g.strokeRect(qx - (crossPxW * 0.5 + pad), midY - (armPxH * 0.5 + pad), crossPxW + pad * 2, armPxH + pad * 2);

    // Subtle Al/AlOx Josephson SQUID bridge hint at bottom arm
    g.strokeStyle = 'rgba(240, 234, 220, 0.52)';
    g.lineWidth = 1.4;
    g.strokeRect(qx - 4, midY + crossPxH * 0.5 + 1, 8, 8);

    // --- +Z Wirebond Edge: XY Control (left) & Z Flux (right) feedlines ---
    const xyPadX = qx - 24;
    const zPadX = qx + 24;

    // XY drive trace (capacitively coupled with chamfered 45° miters)
    strokeCPW(() => {
      g.moveTo(qx - 10, midY + crossPxH * 0.5 + 15);
      g.lineTo(xyPadX, midY + crossPxH * 0.5 + 29);
      g.lineTo(xyPadX, 444);
    }, 6.5, 2.2, 'rgba(104, 212, 197, 0.78)');

    // Z flux bias trace (inductively looped near SQUID)
    strokeCPW(() => {
      g.moveTo(qx + 10, midY + crossPxH * 0.5 + 14);
      g.lineTo(zPadX, midY + crossPxH * 0.5 + 28);
      g.lineTo(zPadX, 444);
    }, 6.5, 2.2, 'rgba(217, 168, 98, 0.80)');

    // Paired +Z gold wirebond launch pads (matching bond tubes around z = +2.7..+3.58)
    for (const bx of [xyPadX, zPadX]) {
      g.fillStyle = '#04060a';
      g.fillRect(bx - 16, 446, 32, 50);
      g.fillStyle = '#d9a862';
      g.fillRect(bx - 12, 450, 24, 42);
      g.fillStyle = '#f0eadc';
      g.globalAlpha = 0.25;
      g.fillRect(bx - 9, 454, 18, 6);
      g.globalAlpha = 1.0;
    }

    // Center tie pad right under qx for center bond landing
    g.fillStyle = '#b98648';
    g.fillRect(qx - 4, 470, 8, 22);

    // Subtle micro qubit identifier tag
    g.fillStyle = 'rgba(240, 234, 220, 0.58)';
    g.font = '600 12px monospace';
    g.textAlign = 'center';
    g.fillText(`Q${i}`, qx - 42, midY - 24);
  });

  // 4 Optical alignment fiducial crosses in corners
  const fiducials = [
    [42, 42], [W - 42, 42], [42, H - 42], [W - 42, H - 42],
  ];
  g.strokeStyle = 'rgba(217, 168, 98, 0.72)';
  g.lineWidth = 2;
  fiducials.forEach(([fx, fy]) => {
    g.beginPath();
    g.moveTo(fx - 13, fy); g.lineTo(fx + 13, fy);
    g.moveTo(fx, fy - 13); g.lineTo(fx, fy + 13);
    g.stroke();
    g.strokeRect(fx - 7, fy - 7, 14, 14);
  });

  // Clean dark perimeter seal border + inner cryo accent rule
  g.strokeStyle = '#04060a';
  g.lineWidth = 14;
  g.strokeRect(7, 7, W - 14, H - 14);
  g.strokeStyle = 'rgba(217, 168, 98, 0.56)';
  g.lineWidth = 3.5;
  g.strokeRect(11, 11, W - 22, H - 22);
  g.strokeStyle = 'rgba(104, 212, 197, 0.28)';
  g.lineWidth = 1.2;
  g.strokeRect(17, 17, W - 34, H - 34);

  // Recessed silkscreen micro-label plaque (crisp legibility without obscuring bond pads)
  const label = 'SOR · RP02 · 4Q XMON · QISKIT-AER SIM';
  g.font = '600 13px monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const tw = g.measureText(label).width;
  const bw = tw + 34;
  const bx = (W - bw) * 0.5;
  const by = 382;
  g.fillStyle = 'rgba(7, 10, 17, 0.94)';
  g.fillRect(bx, by, bw, 28);
  g.strokeStyle = 'rgba(217, 168, 98, 0.52)';
  g.lineWidth = 1.2;
  g.strokeRect(bx, by, bw, 28);
  g.fillStyle = '#f0eadc';
  g.fillText(label, W * 0.5, by + 14.5);

  // Subtle edge direction micro-marks matching physical chip connectors
  g.font = '600 10px monospace';
  g.fillStyle = 'rgba(104, 212, 197, 0.55)';
  g.textAlign = 'left';
  g.fillText('READOUT · -Z SMA', 72, 34);
  g.textAlign = 'right';
  g.fillText('XY / Z · +Z WIREBOND', W - 72, H - 28);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 512×128 laser-etched gold-on-obsidian curved collar band texture with vernier ticks.
 * Designed to wrap around a cylinder outer wall (open-ended CylinderGeometry).
 * @param {string} [text='15.0 mK · MIXING STAGE']
 * @returns {THREE.CanvasTexture}
 */
export function makeCurvedPlateLabelTex(text = '15.0 mK · MIXING STAGE') {
  const W = 512;
  const H = 128;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');

  // Deep obsidian brushed enamel backing
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.0, '#12141a');
  bg.addColorStop(0.5, '#07080b');
  bg.addColorStop(1.0, '#101218');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  // Subtle horizontal brushed micro-lines across obsidian collar
  const rng = mulberry32(0x4c41424c);
  for (let i = 0; i < 120; i++) {
    const y = rng() * H;
    const a = 0.03 + rng() * 0.05;
    g.strokeStyle = `rgba(217,168,98,${a.toFixed(3)})`;
    g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
  }

  // Gold chamfer double rules
  g.strokeStyle = 'rgba(217, 168, 98, 0.85)';
  g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(0, 10); g.lineTo(W, 10); g.moveTo(0, H - 10); g.lineTo(W, H - 10); g.stroke();
  g.strokeStyle = 'rgba(217, 168, 98, 0.36)';
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, 16); g.lineTo(W, 16); g.moveTo(0, H - 16); g.lineTo(W, H - 16); g.stroke();

  // Continuous precision vernier tick marks across top & bottom
  for (let x = 0; x <= W; x += 8) {
    const major = x % 32 === 0;
    const tickH = major ? 12 : 6;
    g.strokeStyle = major ? 'rgba(217,168,98,0.88)' : 'rgba(217,168,98,0.36)';
    g.lineWidth = major ? 1.5 : 1;
    g.beginPath();
    g.moveTo(x + 0.5, 16); g.lineTo(x + 0.5, 16 + tickH);
    g.moveTo(x + 0.5, H - 16); g.lineTo(x + 0.5, H - 16 - tickH);
    g.stroke();
  }

  // Small end registration diamonds framing centered engraved label
  for (const dx of [32, W - 32]) {
    g.fillStyle = 'rgba(217, 168, 98, 0.82)';
    g.beginPath();
    g.moveTo(dx, H * 0.5 - 6);
    g.lineTo(dx + 6, H * 0.5);
    g.lineTo(dx, H * 0.5 + 6);
    g.lineTo(dx - 6, H * 0.5);
    g.closePath();
    g.fill();
  }

  // Crisp engraved gold-ivory typography
  g.fillStyle = '#f3e5c5';
  g.font = '600 28px monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W * 0.5, H * 0.5 + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Museum-horology HDR studio environment via PMREMGenerator.
 * Combines warm tungsten strip key, cool cryo rim, overhead skylight softbox,
 * and dark negative-fill walls so gold, copper, titanium, and sapphire gleam sharply.
 * @param {THREE.WebGLRenderer} renderer
 * @returns {{ envMap: THREE.Texture, envRT: THREE.WebGLRenderTarget }}
 */
export function makeStudioEnvRT(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x020305);

  const tempGeos = [];
  const tempMats = [];
  const addBoxCard = (pos, w, h, rgb) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const col = new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    tempGeos.push(geo);
    tempMats.push(mat);
  };

  // Warm tungsten razor strip key
  addBoxCard([15, 7, 11], 28, 3.6, [7.5, 6.2, 4.4]);
  // Cool cryo rim strip
  addBoxCard([-16, 3.5, -8], 26, 3.2, [3.2, 7.2, 7.4]);
  // Overhead skylight softbox
  addBoxCard([0, 17, 1], 26, 8.5, [5.8, 5.9, 6.4]);
  // Secondary narrow gold specular kicker
  addBoxCard([8, -4, -15], 18, 2.2, [4.2, 3.0, 1.6]);
  // Subtle dark warm bounce floor
  addBoxCard([0, -15, 0], 38, 38, [0.12, 0.08, 0.05]);
  // Dark negative-fill walls for deep liquid contrast on polished metal chamfers
  addBoxCard([-18, 0, 12], 24, 24, [0.02, 0.025, 0.035]);
  addBoxCard([18, 0, -12], 24, 24, [0.018, 0.02, 0.028]);
  addBoxCard([0, 2, -20], 36, 22, [0.015, 0.02, 0.03]);

  const envRT = pmrem.fromScene(envScene, 0.032);
  tempGeos.forEach(g => g.dispose());
  tempMats.forEach(m => m.dispose());
  pmrem.dispose();
  return { envMap: envRT.texture, envRT };
}

/* ============================================================================
 * 2. SIGNATURE PARTICLE, PORTAL MORPH & CHAMBER SHADERS
 * ============================================================================ */

/**
 * Clamped, ultrawide-safe flat portal shader for smooth crossfade / reduced-motion fallback.
 * @param {{ posterTex?: THREE.Texture|null, uAspect?: number }} [opts]
 * @returns {THREE.ShaderMaterial}
 */
export function createPortalMat({ posterTex = null, uAspect = 16 / 9 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uTex:          { value: posterTex },
      uTime:         { value: 0.0 },
      uPortal:       { value: 0.0 },
      uOpacity:      { value: 1.0 },
      uMouse:        { value: new THREE.Vector2(0.5, 0.5) },
      uAspect:       { value: uAspect },
      uRippleCenter: { value: new THREE.Vector2(0.5, 0.44) },
      uRippleAge:    { value: 10.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex;
      uniform float uTime;
      uniform float uPortal;
      uniform float uOpacity;
      uniform vec2 uMouse;
      uniform float uAspect;
      uniform vec2 uRippleCenter;
      uniform float uRippleAge;
      varying vec2 vUv;

      ${COVER_UV_GLSL}

      void main() {
        vec2 uv = coverUv16x9(vUv, uAspect);

        // Tactile screen-space cursor lens ripple
        vec2 dM = vUv - uMouse;
        dM.x *= uAspect;
        float dm = length(dM);
        uv += normalize(dM + vec2(1e-4, 0.0)) * sin(dm * 26.0 - uTime * 3.0) * exp(-dm * 6.0) * 0.0042;

        // Click shockwave ripple
        vec2 dR = vUv - uRippleCenter;
        dR.x *= uAspect;
        float rd = length(dR);
        float wv = sin((rd - uRippleAge * 0.42) * 34.0) * exp(-abs(rd - uRippleAge * 0.42) * 14.0) * exp(-uRippleAge * 0.9);
        uv += normalize(dR + vec2(1e-4, 0.0)) * wv * 0.014;

        vec2 pUv = clamp(0.5 + (uv - 0.5) * (1.0 - uPortal * 0.34), 0.001, 0.999);
        float cd = length(vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5));
        float maxR = length(vec2(0.5 * uAspect, 0.5)) + 0.16;
        float ca = min(0.008, uPortal * 0.008 + abs(wv) * 0.006);

        vec3 col = vec3(
          texture2D(uTex, clamp(pUv + vec2(ca, 0.0), 0.001, 0.999)).r,
          texture2D(uTex, pUv).g,
          texture2D(uTex, clamp(pUv - vec2(ca, 0.0), 0.001, 0.999)).b
        );

        float hole = smoothstep(uPortal * maxR - 0.14, uPortal * maxR + 0.02, cd);
        float rimFade = 1.0 - smoothstep(0.75, 0.96, uPortal);
        float rim = smoothstep(0.14, 0.0, abs(cd - uPortal * maxR * 0.94)) * step(0.01, uPortal) * rimFade;
        col += vec3(0.95, 0.66, 0.36) * rim * 1.05;
        col *= 0.44 + 0.56 * smoothstep(0.98, 0.30, length(vec2((vUv.x - 0.5) * 1.05, (vUv.y - 0.5) * 1.25)));
        col *= 0.28 + 0.72 * smoothstep(0.0, 0.28, vUv.y);

        float a = (1.0 - smoothstep(0.84, 1.0, uPortal)) * hole * uOpacity;
        if (a < 0.004) discard;
        gl_FragColor = vec4(max(col, 0.0), a);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Butterfly-to-Lorenz particle morph shader.
 * Expects geometry attributes:
 *  - `position` (vec3): launch position in the mesh's local space
 *  - `aLaunchUv` (vec2): particle UV [0..1] on the butterfly poster/video
 *  - `aTarget` (vec3): destination position on the Lorenz attractor C+/C- lobes
 *  - `aSeed` (float): per-particle random seed [0..1]
 *  - `aSize` (float): per-particle base size (falls back to 1.0 if unbound/0)
 * Note: Uses NormalBlending so dense uMorph=0 butterfly RGB stays crisp without additive whiteout.
 * @param {{ posterTex?: THREE.Texture|null, uAspect?: number, dpr?: number, fallback?: boolean }} [opts]
 * @returns {THREE.ShaderMaterial}
 */
export function createPortalMorphMat({ posterTex = null, uAspect = 16 / 9, dpr = 1.0, fallback = false } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    toneMapped: true,
    uniforms: {
      uTex:        { value: posterTex },
      uMorph:      { value: 0.0 },
      uTime:       { value: 0.0 },
      uAspect:     { value: uAspect },
      uMouse:      { value: new THREE.Vector2(0.5, 0.5) },
      uDpr:        { value: dpr },
      uOpacity:    { value: 1.0 },
      uPointScale: { value: 1.0 },
      uFallback:   { value: fallback ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aLaunchUv;
      attribute vec3 aTarget;
      attribute float aSeed;
      attribute float aSize;

      uniform sampler2D uTex;
      uniform float uMorph;
      uniform float uTime;
      uniform float uAspect;
      uniform vec2 uMouse;
      uniform float uDpr;
      uniform float uPointScale;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vMorphLocal;

      ${COVER_UV_GLSL}

      void main() {
        vec2 tUv = clamp(coverUv16x9(aLaunchUv, uAspect), 0.001, 0.999);
        vec3 texCol = texture2D(uTex, tUv).rgb;
        float lum = dot(texCol, vec3(0.2126, 0.7152, 0.0722));

        // Entropy wavefront radiates outward from the butterfly core + luminance scatter
        vec2 dCore = vec2((aLaunchUv.x - 0.5) * uAspect, aLaunchUv.y - 0.46);
        float delay = clamp(length(dCore) * 0.42 + (1.0 - lum) * 0.14 + aSeed * 0.22, 0.0, 0.62);
        float localT = smoothstep(delay, delay + 0.38, clamp(uMorph, 0.0, 1.0));
        float eased = localT * localT * (3.0 - 2.0 * localT);
        float arc = sin(localT * 3.14159265);

        // Subtle tactile cursor ripple on launch surface before fracture
        vec2 dM = aLaunchUv - uMouse;
        dM.x *= uAspect;
        float dm = length(dM);
        float ripple = sin(dm * 22.0 - uTime * 3.2) * exp(-dm * 5.0) * (1.0 - localT);
        vec3 startPos = position + vec3(normalize(dM + vec2(1e-4, 0.0)) * ripple * 0.32, ripple * 0.45);

        // Divergence-free-inspired sinusoidal curl orbital dispersion mid-flight
        float ph = aSeed * 6.2831853 + uTime * 1.4;
        vec3 curl = vec3(
          sin(aLaunchUv.y * 11.0 + ph) * cos(aTarget.z * 0.38 + ph * 0.6),
          cos(aLaunchUv.x * 10.0 - ph * 0.8) * sin(aTarget.y * 0.34 + ph),
          sin((aLaunchUv.x - aLaunchUv.y) * 9.0 + ph * 1.1)
        );
        float swirlAmp = arc * (2.6 + aSeed * 4.4);
        vec3 pos = mix(startPos, aTarget, eased) + curl * swirlAmp;

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;

        float baseSz = aSize > 0.01 ? aSize : 1.0;
        float ptSize = baseSz * uDpr * uPointScale * mix(56.0, 44.0, eased) * (1.0 + arc * 0.42) / max(-mv.z, 4.0);
        gl_PointSize = clamp(ptSize, 1.5, 16.0);

        // Gold rim glow right on the active fracture wavefront → Lorenz C+/C- lobe palette
        float frontGlow = exp(-pow((localT - 0.18) / 0.16, 2.0)) * step(0.004, uMorph) * (1.0 - smoothstep(0.86, 1.0, uMorph));
        float lobe = clamp((aTarget.x + 5.0) / 10.0, 0.0, 1.0);
        vec3 lobeCol = mix(vec3(0.41, 0.83, 0.77), vec3(0.85, 0.66, 0.38), lobe);
        vec3 goldRim = vec3(1.18, 0.78, 0.36);

        vec3 col = mix(texCol * 1.08, lobeCol * 1.18, smoothstep(0.28, 0.96, localT));
        col += goldRim * frontGlow * (0.45 + lum * 0.65);
        // Safe linear HDR cap to prevent bloom whiteout during dense overlapping departure
        vColor = min(max(col, vec3(0.0)), vec3(2.2));
        vAlpha = mix(0.88 + lum * 0.12, 0.72, eased) * (0.78 + frontGlow * 0.22);
        vMorphLocal = localT;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform float uFallback;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vMorphLocal;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float r = length(uv);
        if (r > 0.5) discard;
        float soft = pow(max(0.0, 1.0 - r * 2.0), mix(1.5, 2.2, vMorphLocal));
        float a = soft * vAlpha * uOpacity;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vColor, a);
        if (uFallback > 0.5) {
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      }
    `,
  });
}

/**
 * Shared foveal lens uniform bag so the overview cloud and HUD overlays stay synced.
 * @returns {{ uMouseWorld: {value: THREE.Vector3}, uFoveaRadius: {value: number}, uFoveaStrength: {value: number}, uTime: {value: number}, uLens: {value: number}, uAudio: {value: number} }}
 */
export function createFovealHUDUniforms() {
  return {
    uMouseWorld:    { value: new THREE.Vector3(8.8, -0.2, -1.8) },
    uFoveaRadius:   { value: 9.0 },
    uFoveaStrength: { value: 0.65 },
    uTime:          { value: 0.0 },
    uLens:          { value: 0.0 },
    uAudio:         { value: 0.0 },
  };
}

/**
 * Overview 24k/6.5k GPU Lorenz attractor cloud shader featuring:
 *  - Exact equilibrium scaling around invariant saddle (0,0,0) -> y = -9.0 + Hopf collapse
 *  - Continuous orbital shimmer + tangential phase drift (no vertical sin bob)
 *  - Just-In-Time foveal pixel-budget lens driven by world-space `uMouseWorld`
 *  - 100% crisp crystalline lattice snap at `uLens -> 1.0` (Physicist mode)
 *  - Safe linear HDR cap + conditional `uFallback` tonemapping/colorspace chunks
 * @param {{ dpr?: number, fallback?: boolean, fovealUniforms?: object|null }} [opts]
 * @returns {THREE.ShaderMaterial}
 */
export function createHeroAttractorMat({ dpr = 1.0, fallback = false, fovealUniforms = null } = {}) {
  const shared = fovealUniforms || createFovealHUDUniforms();
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: true,
    uniforms: {
      uTime:          shared.uTime,
      uLens:          shared.uLens,
      uAudio:         shared.uAudio,
      uMouseWorld:    shared.uMouseWorld,
      uFoveaRadius:   shared.uFoveaRadius,
      uFoveaStrength: shared.uFoveaStrength,
      uDpr:           { value: dpr },
      uRho:           { value: 28.0 },
      uFallback:      { value: fallback ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aGrid;
      attribute vec3 aColor;
      attribute float aPhase;
      attribute float aSize;

      uniform float uTime;
      uniform float uLens;
      uniform float uDpr;
      uniform float uRho;
      uniform float uAudio;
      uniform vec3 uMouseWorld;
      uniform float uFoveaRadius;
      uniform float uFoveaStrength;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vSharpness;

      void main() {
        // Exact Lorenz equilibrium scaling around invariant saddle (0, 0, 0) -> y = -25 * 0.36 = -9.0
        float rhoRatio = max(uRho - 1.0, 0.0) / 27.0;
        float xyScale = sqrt(rhoRatio);
        float zTrue = position.y / 0.36 + 25.0;
        vec3 morphed = vec3(
          position.x * xyScale,
          (zTrue * rhoRatio - 25.0) * 0.36,
          position.z * xyScale
        );

        // Smooth Hopf bifurcation contraction toward C± when rho < 24.74
        float hopf = smoothstep(24.74, 20.0, uRho);
        float side = position.x >= 0.0 ? 1.0 : -1.0;
        float eqXY = side * sqrt(2.6667 * max(uRho - 1.0, 0.0)) * 0.36;
        float eqY  = (uRho - 1.0 - 25.0) * 0.36;
        vec3 lobeCenter = vec3(eqXY, eqY, eqXY);
        morphed = mix(morphed, lobeCenter, hopf * 0.72);

        // Continuous tangential orbital shimmer & phase drift around the local lobe axis
        float lensSnap = smoothstep(0.0, 1.0, clamp(uLens, 0.0, 1.0));
        vec3 rel = morphed - lobeCenter;
        float relLen = max(length(rel), 0.25);
        vec3 orbTan = normalize(vec3(-rel.z, rel.x * 0.32 - rel.z * 0.14, rel.x) + vec3(1e-4, 0.0, 1e-4));
        vec3 orbRad = rel / relLen;
        float driftPhase = aPhase + uTime * (0.48 + uAudio * 0.25);
        vec3 drifted = morphed
                     + orbTan * sin(driftPhase) * (0.16 + uAudio * 0.22) * (1.0 - lensSnap)
                     + orbRad * cos(driftPhase * 0.73 + aPhase * 0.5) * (0.09 + uAudio * 0.14) * (1.0 - lensSnap);

        // 100% crisp crystalline lattice snap when uLens -> 1.0 (Physicist mode)
        vec3 gridScaled = vec3(
          aGrid.x * xyScale,
          ((aGrid.y / 0.36 + 25.0) * rhoRatio - 25.0) * 0.36,
          aGrid.z * xyScale
        );
        vec3 base = mix(drifted, gridScaled, lensSnap);

        // Just-In-Time foveal pixel-budget lens evaluated in world space
        vec3 worldPos = (modelMatrix * vec4(base, 1.0)).xyz;
        vec3 dWorld = worldPos - uMouseWorld;
        float fd = length(dWorld);
        float focus = 1.0 - smoothstep(uFoveaRadius * 0.32, max(uFoveaRadius * 1.48, 0.5), fd);
        float mist = (1.0 - focus) * clamp(uFoveaStrength, 0.0, 1.0) * (1.0 - lensSnap * 0.80);

        // Far peripheral particles softly relax into thermal mist; gazed particles stay pin-sharp
        vec3 mistDir = normalize(dWorld + vec3(sin(aPhase), cos(aPhase * 1.7), sin(aPhase * 0.6)) * 0.6 + vec3(1e-4));
        base += mistDir * mist * (0.35 + 0.28 * sin(uTime * 0.65 + aPhase * 2.1));

        // Gentle close-range tactile deflection around cursor gaze
        base.xy += normalize(dWorld.xy + vec2(1e-4, 0.0)) * smoothstep(2.4, 0.0, length(dWorld.xy)) * 0.32 * (1.0 - lensSnap * 0.7);

        vec4 mv = modelViewMatrix * vec4(base, 1.0);
        gl_Position = projectionMatrix * mv;

        float sizeFocus = mix(1.0, 0.82, lensSnap) * mix(0.86, 1.24, mist);
        gl_PointSize = clamp(aSize * uDpr * sizeFocus * (60.0 + uAudio * 20.0) / max(-mv.z, 6.0), 1.3, 13.0);

        // Sculpted palette with muted terracotta shift at high rho + crystalline gold lens tint
        vec3 shiftTint = vec3(0.78, 0.39, 0.32);
        vec3 col = mix(aColor, shiftTint, clamp((uRho - 28.0) / 6.0, 0.0, 1.0) * 0.45);
        col = mix(col, mix(col, vec3(0.90, 0.70, 0.40), 0.68), lensSnap);
        // Subtle foveal cooling in thermal mist vs rich HDR crystallization in gaze
        col *= mix(1.18, 0.56, mist);
        float twinkle = 0.62 + 0.38 * sin(uTime * 1.45 + aPhase * 1.7);
        vColor = min(max(col * (0.95 + twinkle * 0.32 + uAudio * 0.22), vec3(0.0)), vec3(2.2));
        vSharpness = mix(2.7, 1.45, mist);
        vAlpha = mix(0.36, 0.14, mist) * (0.72 + 0.28 * twinkle) * (1.0 + lensSnap * 0.28) * (1.0 + uAudio * 0.38);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uFallback;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vSharpness;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float r = length(uv);
        if (r > 0.5) discard;
        float g = pow(max(0.0, 1.0 - r * 2.0), vSharpness);
        vec3 col = min(vColor * (0.85 + g * 0.65), vec3(2.2));
        gl_FragColor = vec4(col, g * vAlpha);
        if (uFallback > 0.5) {
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      }
    `,
  });
}

/**
 * Outward-propagating (`+ uTime * 5.2`) AND surface-clamped (`vWorldY >= uFloorY`)
 * Fresnel OTOC causal light-cone shader for RP02 Q0 -> Q3 scrambling visualization.
 * Assumes `ConeGeometry(r, len, segs, 1, true)` rotated `rotateZ(Math.PI / 2)`
 * and translated `(len/2, 0, 0)` so apex (vUv.y = 1) sits at Q0 and base (vUv.y = 0) at Q3.
 * @param {{ floorY?: number, localFloorY?: number }} [opts]
 * @returns {THREE.ShaderMaterial}
 */
export function createEchoConeMat({ floorY = -100.0, localFloorY = -100.0 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uTime:        { value: 0.0 },
      uEnergy:      { value: 0.9 },
      uAudio:       { value: 0.0 },
      uFloorY:      { value: floorY },
      uLocalFloorY: { value: localFloorY },
      uColorCore:   { value: new THREE.Color(0x68d4c5) },
      uColorHeat:   { value: new THREE.Color(0xe89b4c) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      varying float vWorldY;
      varying float vLocalY;

      void main() {
        vUv = uv;
        vLocalY = position.y;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldY = worldPos.y;
        vec4 mv = viewMatrix * worldPos;
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
      uniform float uAudio;
      uniform float uFloorY;
      uniform float uLocalFloorY;
      uniform vec3 uColorCore;
      uniform vec3 uColorHeat;

      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      varying float vWorldY;
      varying float vLocalY;

      void main() {
        // Strict surface clamp so the causal cone never slices through the silicon die
        if (vWorldY < uFloorY || vLocalY < uLocalFloorY) discard;

        float floorFade = smoothstep(uFloorY, uFloorY + 0.14, vWorldY)
                        * smoothstep(uLocalFloorY, uLocalFloorY + 0.12, vLocalY);
        float floorEnabled = step(-90.0, uFloorY);
        float contact = exp(-max(0.0, vWorldY - uFloorY) * 12.0) * floorEnabled;
        float fres = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(vV)))), 1.65);

        // FIXED sign (+ uTime * 5.2): ConeGeometry apex sits at vUv.y=1 (Q0), base at vUv.y=0 (Q3)
        float rings = 0.52 + 0.48 * sin(vUv.y * 28.0 + uTime * 5.2);
        // Sweeping causal packet from apex (1.0) outward to base (0.0)
        float distFromQ0 = 1.0 - vUv.y;
        float front = fract(uTime * 0.48);
        float packet = exp(-pow((distFromQ0 - front) / 0.12, 2.0));

        float fade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
        float alpha = (0.12 + 0.46 * fres) * (rings * 0.85 + packet * 0.65) * fade * floorFade * uEnergy * (1.0 + uAudio * 0.40);
        alpha += contact * 0.16 * fres * fade * uEnergy;

        vec3 col = mix(uColorHeat, uColorCore, clamp(packet * 0.85 + (1.0 - distFromQ0) * 0.25, 0.0, 1.0));
        gl_FragColor = vec4(min(col * 1.45, vec3(2.4)), clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Volumetric Fresnel glass / wavefront shell shader for RP03 Quantum Darwinism spheres.
 * Remains luminous from every orbit angle (never flattens to 1px edge-on).
 * @param {{ color?: number, accent?: number, opacity?: number }} [opts]
 * @returns {THREE.ShaderMaterial}
 */
export function createGeodesicShellMat({ color = 0x68d4c5, accent = 0xd9a862, opacity = 0.42 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uTime:    { value: 0.0 },
      uOpacity: { value: opacity },
      uBurst:   { value: 0.0 },
      uAudio:   { value: 0.0 },
      uColor:   { value: new THREE.Color(color) },
      uAccent:  { value: new THREE.Color(accent) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vObj;
      void main() {
        vObj = normalize(position + vec3(1e-5));
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uBurst;
      uniform float uAudio;
      uniform vec3 uColor;
      uniform vec3 uAccent;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vObj;

      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(vV);
        float ndv = abs(dot(n, v));
        float fres = pow(max(0.0, 1.0 - ndv), 2.15);
        float core = pow(max(0.0, ndv), 3.4) * 0.14;

        // Subtle geodesic latitude/harmonic interference bands sweeping over the shell
        float lat = 0.5 + 0.5 * sin(vObj.y * 18.0 - uTime * 1.45);
        float lon = 0.5 + 0.5 * sin(atan(vObj.z, vObj.x) * 6.0 + uTime * 0.65);
        float meshLine = smoothstep(0.90, 0.99, max(lat, lon)) * 0.22;

        float lum = 0.12 + fres * 0.96 + core + meshLine * (0.45 + 0.55 * fres);
        vec3 col = mix(uColor, uAccent, clamp(fres * 0.42 + uBurst * 0.48, 0.0, 1.0));
        float alpha = lum * uOpacity * (1.0 + uBurst * 0.55 + uAudio * 0.28);
        gl_FragColor = vec4(min(col * (1.05 + uBurst * 0.4), vec3(2.2)), clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

/**
 * Animated glowing data-packet shader running along `uv.x` of Audit Panorama constellation filaments.
 * @param {{ colorA?: number, colorB?: number, speed?: number, opacity?: number, packetFreq?: number }} [opts]
 * @returns {THREE.ShaderMaterial}
 */
export function createDataPulseTubeMat({
  colorA = 0x68d4c5,
  colorB = 0xd9a862,
  speed = 0.28,
  opacity = 0.72,
  packetFreq = 3.0,
} = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uTime:       { value: 0.0 },
      uSpeed:      { value: speed },
      uOpacity:    { value: opacity },
      uAudio:      { value: 0.0 },
      uPacketFreq: { value: packetFreq },
      uColorA:     { value: new THREE.Color(colorA) },
      uColorB:     { value: new THREE.Color(colorB) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSpeed;
      uniform float uOpacity;
      uniform float uAudio;
      uniform float uPacketFreq;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;

      void main() {
        // Directional comet-tail packet traveling along uv.x
        float p1 = fract(vUv.x * uPacketFreq - uTime * uSpeed);
        float head1 = exp(-pow((p1 - 0.88) / 0.06, 2.0));
        float tail1 = smoothstep(0.18, 0.88, p1) * step(p1, 0.90) * 0.65;

        float p2 = fract(vUv.x * (uPacketFreq * 0.5) - uTime * (uSpeed * 0.62) + 0.41);
        float head2 = exp(-pow((p2 - 0.86) / 0.08, 2.0)) * 0.72;

        float pulse = clamp(head1 + tail1 + head2, 0.0, 1.4);
        float cyl = 0.55 + 0.45 * abs(dot(normalize(vN), normalize(vV)));
        float endFade = smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.96, vUv.x);

        vec3 col = mix(uColorA, uColorB, clamp(head1 * 0.92 + head2 * 0.65, 0.0, 1.0));
        float alpha = (0.14 + pulse * 0.82) * cyl * endFade * uOpacity * (1.0 + uAudio * 0.32);
        gl_FragColor = vec4(min(col * (1.0 + pulse * 0.95), vec3(2.4)), clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

/* ============================================================================
 * 3. WEBGL2 PING-PONG LIQUID-METAL WAVE CALORIMETER (160×96 HalfFloat FBO)
 * ============================================================================ */

/**
 * Creates the damped 2D Verlet wave PDE ping-pong solver (`stepMat`) and the
 * analytical-normal liquid-gallium calorimeter surface shader (`renderMat`).
 *
 * `stepMat` RT layout: `.r = height`, `.g = prevHeight`, `.b = thermalEnergy`.
 * `renderMat` expects `PlaneGeometry(planeWidth, planeHeight, segX, segY)` rotated
 * `rotateX(-Math.PI / 2)` into the XZ plane. Set `uStaticRing` to `1.0` when
 * HalfFloat FBOs are unavailable or `reducedMotion` is enabled so pulse clicks
 * still render a crisp concentric thermal wave ring.
 *
 * @param {{ width?: number, height?: number, planeWidth?: number, planeHeight?: number }} [opts]
 * @returns {{ stepMat: THREE.ShaderMaterial, renderMat: THREE.ShaderMaterial }}
 */
export function createWaveSimShaders({
  width = 160,
  height = 96,
  planeWidth = 18.5,
  planeHeight = 11.2,
} = {}) {
  const stepMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      tPrev:      { value: null },
      uRes:       { value: new THREE.Vector2(width, height) },
      uDamping:   { value: 0.988 },
      uCfl:       { value: 0.24 },
      uHeatDecay: { value: 0.968 },
      uDrop:      { value: new THREE.Vector4(0.5, 0.5, 0.0, 0.038) },
      uAmbient:   { value: 0.0 },
      uTime:      { value: 0.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tPrev;
      uniform vec2 uRes;
      uniform float uDamping;
      uniform float uCfl;
      uniform float uHeatDecay;
      uniform vec4 uDrop;
      uniform float uAmbient;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vec2 tx = 1.0 / max(uRes, vec2(1.0));
        vec4 c = clamp(texture2D(tPrev, vUv), vec4(-2.5, -2.5, 0.0, 0.0), vec4(2.5, 2.5, 2.5, 1.0));
        float hL = clamp(texture2D(tPrev, vUv - vec2(tx.x, 0.0)).r, -2.5, 2.5);
        float hR = clamp(texture2D(tPrev, vUv + vec2(tx.x, 0.0)).r, -2.5, 2.5);
        float hD = clamp(texture2D(tPrev, vUv - vec2(0.0, tx.y)).r, -2.5, 2.5);
        float hU = clamp(texture2D(tPrev, vUv + vec2(0.0, tx.y)).r, -2.5, 2.5);

        float hC = c.r;
        float hP = c.g;
        float lap = (hL + hR + hD + hU) - 4.0 * hC;

        // Verlet damped 2D wave PDE (CFL stable for uCfl <= 0.45)
        float nextH = (2.0 * hC - hP + lap * clamp(uCfl, 0.02, 0.40)) * uDamping;

        // Optional live cursor / erasure pulse heat drop (aspect-corrected circle!)
        float heatInject = 0.0;
        if (abs(uDrop.z) > 1e-4) {
          float asp = uRes.x / max(uRes.y, 1.0);
          vec2 d = (vUv - uDrop.xy) * vec2(asp, 1.0);
          float rad = max(uDrop.w, 0.008);
          float g = exp(-dot(d, d) / (2.0 * rad * rad));
          nextH += uDrop.z * g;
          heatInject = abs(uDrop.z) * g * 1.15;
        }

        // Ultra-subtle ambient quantum membrane breathing
        if (uAmbient > 1e-4) {
          nextH += sin(vUv.x * 23.0 + uTime * 2.1) * cos(vUv.y * 19.0 - uTime * 1.6) * uAmbient * 0.004;
        }

        // Clean Dirichlet zero boundary pinned along copper calorimeter walls
        float bMask = step(tx.x * 1.5, vUv.x) * step(vUv.x, 1.0 - tx.x * 1.5)
                    * step(tx.y * 1.5, vUv.y) * step(vUv.y, 1.0 - tx.y * 1.5);
        nextH = clamp(nextH, -2.5, 2.5) * bMask;

        float kinetic = abs(nextH - hC) * 3.8 + abs(nextH) * 0.42;
        float nextHeat = clamp(max(c.b * uHeatDecay, max(kinetic, heatInject)), 0.0, 2.2) * bMask;
        gl_FragColor = vec4(nextH, hC * bMask, nextHeat, 1.0);
      }
    `,
  });

  const renderMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    toneMapped: true,
    uniforms: {
      tHeight:      { value: null },
      uRes:         { value: new THREE.Vector2(width, height) },
      uPlaneSize:   { value: new THREE.Vector2(planeWidth, planeHeight) },
      uHeightScale: { value: 1.45 },
      uHeatGain:    { value: 1.35 },
      uAudio:       { value: 0.0 },
      uTime:        { value: 0.0 },
      uStaticRing:  { value: 0.0 },
      uRingOrigin:  { value: new THREE.Vector2(0.5, 0.5) },
      uRingTime:    { value: 0.0 },
      uRingEnergy:  { value: 0.0 },
      uGridAlpha:   { value: 0.08 },
      uFallback:    { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform sampler2D tHeight;
      uniform vec2 uPlaneSize;
      uniform float uHeightScale;
      uniform float uStaticRing;
      uniform vec2 uRingOrigin;
      uniform float uRingTime;
      uniform float uRingEnergy;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldT;
      varying vec3 vWorldB;
      varying vec3 vWorldN;

      vec2 evalStaticRing(vec2 uv) {
        float asp = uPlaneSize.x / max(uPlaneSize.y, 0.1);
        vec2 d = (uv - uRingOrigin) * vec2(asp, 1.0);
        float r = length(d);
        float front = uRingTime * 0.42;
        float env = exp(-pow((r - front) / 0.11, 2.0)) * exp(-uRingTime * 0.55) * uRingEnergy;
        float wave = cos((r - front) * 34.0) * env;
        float idle = sin(uv.x * 16.0 + uRingTime * 0.8) * cos(uv.y * 12.0 - uRingTime * 0.6) * 0.04;
        float edge = smoothstep(0.0, 0.08, uv.x) * smoothstep(1.0, 0.92, uv.x)
                   * smoothstep(0.0, 0.08, uv.y) * smoothstep(1.0, 0.92, uv.y);
        float h = (wave + idle) * edge;
        float heat = clamp(env * 1.45 + abs(wave) * 0.65, 0.0, 1.8) * edge;
        return vec2(h, heat);
      }

      void main() {
        vUv = uv;
        vec2 fbo = texture2D(tHeight, uv).rb;
        vec2 st = evalStaticRing(uv);
        float h = mix(fbo.x, st.x, clamp(uStaticRing, 0.0, 1.0));

        vec3 displaced = position + normal * (h * uHeightScale);
        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
        vWorldPos = worldPos.xyz;

        // PlaneGeometry rotated -PI/2 around X: +u maps to local +X, +v maps to local -Z
        mat3 m3 = mat3(modelMatrix);
        vWorldN = normalize(m3 * normal);
        vWorldT = normalize(m3 * vec3(1.0, 0.0, 0.0));
        vWorldB = normalize(cross(vWorldN, vWorldT));

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tHeight;
      uniform vec2 uRes;
      uniform vec2 uPlaneSize;
      uniform float uHeightScale;
      uniform float uHeatGain;
      uniform float uAudio;
      uniform float uTime;
      uniform float uStaticRing;
      uniform vec2 uRingOrigin;
      uniform float uRingTime;
      uniform float uRingEnergy;
      uniform float uGridAlpha;
      uniform float uFallback;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldT;
      varying vec3 vWorldB;
      varying vec3 vWorldN;

      vec2 sampleWave(vec2 uv) {
        vec2 uvc = clamp(uv, 0.002, 0.998);
        vec2 fbo = texture2D(tHeight, uvc).rb;
        if (uStaticRing <= 0.001) return fbo;
        float asp = uPlaneSize.x / max(uPlaneSize.y, 0.1);
        vec2 d = (uvc - uRingOrigin) * vec2(asp, 1.0);
        float r = length(d);
        float front = uRingTime * 0.42;
        float env = exp(-pow((r - front) / 0.11, 2.0)) * exp(-uRingTime * 0.55) * uRingEnergy;
        float wave = cos((r - front) * 34.0) * env;
        float idle = sin(uvc.x * 16.0 + uRingTime * 0.8) * cos(uvc.y * 12.0 - uRingTime * 0.6) * 0.04;
        float edge = smoothstep(0.0, 0.08, uvc.x) * smoothstep(1.0, 0.92, uvc.x)
                   * smoothstep(0.0, 0.08, uvc.y) * smoothstep(1.0, 0.92, uvc.y);
        vec2 st = vec2((wave + idle) * edge, clamp(env * 1.45 + abs(wave) * 0.65, 0.0, 1.8) * edge);
        return mix(fbo, st, clamp(uStaticRing, 0.0, 1.0));
      }

      void main() {
        vec2 tx = 1.0 / max(uRes, vec2(1.0));
        vec2 c = sampleWave(vUv);
        float hL = sampleWave(vUv - vec2(tx.x, 0.0)).x;
        float hR = sampleWave(vUv + vec2(tx.x, 0.0)).x;
        float hD = sampleWave(vUv - vec2(0.0, tx.y)).x;
        float hU = sampleWave(vUv + vec2(0.0, tx.y)).x;

        // Analytical world-space finite-difference normal (zero headlamp artifact!)
        float dHdu = (hR - hL) * uHeightScale / max(2.0 * tx.x * uPlaneSize.x, 1e-4);
        float dHdv = (hU - hD) * uHeightScale / max(2.0 * tx.y * uPlaneSize.y, 1e-4);
        vec3 n = normalize(vWorldN - vWorldT * dHdu - vWorldB * dHdv);
        if (!gl_FrontFacing) n = -n;

        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(0.0, dot(n, V));
        float fres = pow(max(0.0, 1.0 - ndv), 3.4);

        // World-space museum softbox lights (matches studio HDR rig)
        vec3 Lkey = normalize(vec3(0.55, 0.78, 0.48));
        vec3 Lrim = normalize(vec3(-0.74, 0.28, -0.58));
        vec3 Hkey = normalize(Lkey + V);
        vec3 Hrim = normalize(Lrim + V);

        float diffKey = max(0.0, dot(n, Lkey));
        float diffRim = max(0.0, dot(n, Lrim));
        float specKey = pow(max(0.0, dot(n, Hkey)), 68.0);
        float specBroad = pow(max(0.0, dot(n, Hkey)), 14.0);
        float specRim = pow(max(0.0, dot(n, Hrim)), 36.0);

        // Liquid gallium metallic base + studio environment approximation
        vec3 R = reflect(-V, n);
        float skyGrad = smoothstep(-0.25, 0.85, R.y);
        vec3 envRefl = mix(vec3(0.03, 0.04, 0.06), vec3(0.24, 0.34, 0.38), skyGrad);
        envRefl += smoothstep(0.55, 0.96, dot(R, Lkey)) * vec3(1.15, 0.90, 0.62) * 0.42;
        envRefl += smoothstep(0.45, 0.94, dot(R, Lrim)) * vec3(0.32, 0.78, 0.76) * 0.32;

        vec3 baseMetal = vec3(0.06, 0.075, 0.095) + envRefl * (0.35 + fres * 0.95);
        baseMetal += diffKey * vec3(0.20, 0.17, 0.13) + diffRim * vec3(0.08, 0.18, 0.19);

        // Copper → Molten Gold → Incandescent Landauer Ivory blackbody heat ramp
        float heat = clamp(max(c.y, abs(c.x) * 0.72) * uHeatGain, 0.0, 1.35);
        vec3 colCopper = vec3(0.77, 0.40, 0.21);
        vec3 colGold   = vec3(0.95, 0.68, 0.30);
        vec3 colIvory  = vec3(1.38, 1.24, 0.98);
        vec3 blackbody = heat < 0.48
          ? mix(baseMetal, colCopper, smoothstep(0.04, 0.48, heat))
          : (heat < 0.92
            ? mix(colCopper, colGold, (heat - 0.48) / 0.44)
            : mix(colGold, colIvory, clamp((heat - 0.92) / 0.43, 0.0, 1.0)));

        // Subtle etched reticle embedded cleanly into the surface (no clipping wire mesh!)
        vec2 gUv = abs(fract(vUv * vec2(20.0, 12.0) - 0.5) - 0.5);
        float gLine = 1.0 - smoothstep(0.0, 0.032, min(gUv.x, gUv.y));
        vec3 col = blackbody + vec3(0.41, 0.83, 0.77) * gLine * uGridAlpha;

        // Crisp liquid-metal specular + cryo sheen modulated by audio energy
        col += specKey * vec3(1.32, 1.18, 0.96) * 1.15
             + specBroad * vec3(0.62, 0.48, 0.32) * 0.26
             + specRim * vec3(0.48, 0.92, 0.88) * (0.48 + uAudio * 0.35)
             + fres * vec3(0.32, 0.76, 0.74) * (0.14 + uAudio * 0.22);

        // Edge pinning shadow right against copper calorimeter bezel
        float edgeBevel = smoothstep(0.0, 0.035, vUv.x) * smoothstep(1.0, 0.965, vUv.x)
                        * smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.95, vUv.y);
        col *= 0.62 + 0.38 * edgeBevel;

        gl_FragColor = vec4(max(col, 0.0), 0.97);
        if (uFallback > 0.5) {
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      }
    `,
  });

  return { stepMat, renderMat };
}

/* ============================================================================
 * 4. SCULPTED TOPOGRAPHIC HORIZON CLIFF (128×48) + GHOST BRAID
 * ============================================================================ */

/**
 * Smooth morphable topographic horizon cliff shader (driven strictly by `uv`).
 * Blends smoothly between modes `0=Lorenz`, `1=Rössler`, `2=DHO Control` via `uMorph`.
 * Renders analytical normals, obsidian→terracotta→ivory elevation contours,
 * specular crest rim, and a razor-thin laser slice plane along `uPos` (`uCaliper`).
 * @param {{ width?: number, depth?: number, fallback?: boolean }} [opts]
 * @returns {THREE.ShaderMaterial}
 */
export function createHorizonCliffMat({ width = 38.0, depth = 16.0, fallback = false } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    toneMapped: true,
    uniforms: {
      uTime:      { value: 0.0 },
      uPos:       { value: 0.6 },
      uCaliper:   { value: 1.0 },
      uFromMode:  { value: 0.0 },
      uToMode:    { value: 0.0 },
      uMorph:     { value: 1.0 },
      uAudio:     { value: 0.0 },
      uPlaneSize: { value: new THREE.Vector2(width, depth) },
      uFallback:  { value: fallback ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uFromMode;
      uniform float uToMode;
      uniform float uMorph;

      varying vec2 vUv;
      varying float vH;
      varying vec3 vWorldPos;
      varying vec3 vWorldT;
      varying vec3 vWorldB;
      varying vec3 vWorldN;

      ${CLIFF_HEIGHT_GLSL}

      void main() {
        vUv = uv;
        float h = cliffHeight(uv.x, uv.y, uFromMode, uToMode, uMorph, uTime);
        vec3 displaced = position + normal * (h - 1.2);
        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
        vH = h;
        vWorldPos = worldPos.xyz;

        // Exact tangent basis for PlaneGeometry under any rigid rotation
        mat3 m3 = mat3(modelMatrix);
        vWorldN = normalize(m3 * normal);
        vWorldT = normalize(m3 * vec3(1.0, 0.0, 0.0));
        vWorldB = normalize(cross(vWorldN, vWorldT));

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPos;
      uniform float uCaliper;
      uniform float uFromMode;
      uniform float uToMode;
      uniform float uMorph;
      uniform float uAudio;
      uniform vec2 uPlaneSize;
      uniform float uFallback;

      varying vec2 vUv;
      varying float vH;
      varying vec3 vWorldPos;
      varying vec3 vWorldT;
      varying vec3 vWorldB;
      varying vec3 vWorldN;

      ${CLIFF_HEIGHT_GLSL}

      void main() {
        float du = 0.0065;
        float dv = 0.011;
        float hL = cliffHeight(vUv.x - du, vUv.y, uFromMode, uToMode, uMorph, uTime);
        float hR = cliffHeight(vUv.x + du, vUv.y, uFromMode, uToMode, uMorph, uTime);
        float hD = cliffHeight(vUv.x, vUv.y - dv, uFromMode, uToMode, uMorph, uTime);
        float hU = cliffHeight(vUv.x, vUv.y + dv, uFromMode, uToMode, uMorph, uTime);

        float dHdu = (hR - hL) / max(2.0 * du * uPlaneSize.x, 1e-4);
        float dHdv = (hU - hD) / max(2.0 * dv * uPlaneSize.y, 1e-4);
        vec3 n = normalize(vWorldN - vWorldT * dHdu - vWorldB * dHdv);
        if (!gl_FrontFacing) n = -n;

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 Lkey = normalize(vec3(0.58, 0.66, 0.48));
        vec3 Lrim = normalize(vec3(-0.72, 0.35, -0.45));
        vec3 Hkey = normalize(Lkey + V);

        float diff = max(0.0, dot(n, Lkey));
        float rimDiff = max(0.0, dot(n, Lrim));
        float spec = pow(max(0.0, dot(n, Hkey)), 38.0);
        float fres = pow(max(0.0, 1.0 - max(0.0, dot(n, V))), 2.8);

        // Obsidian → slate → terracotta → champagne-ivory elevation ramp
        float t = clamp(vH / 8.8, 0.0, 1.0);
        vec3 cObsidian = vec3(0.032, 0.042, 0.058);
        vec3 cSlate    = vec3(0.085, 0.145, 0.165);
        vec3 cTerra    = vec3(0.76, 0.34, 0.24);
        vec3 cIvory    = vec3(0.96, 0.90, 0.78);

        vec3 albedo = t < 0.22
          ? mix(cObsidian, cSlate, t / 0.22)
          : (t < 0.68
            ? mix(cSlate, cTerra, (t - 0.22) / 0.46)
            : mix(cTerra, cIvory, (t - 0.68) / 0.32));

        vec3 col = albedo * (0.28 + diff * 0.88 + rimDiff * 0.24);

        // Topographic contour isolines (slope-compensated, GLSL1 safe without fwidth)
        float slope = length(vec2(dHdu, dHdv));
        float cFreq = 1.45;
        float distMinor = abs(fract(vH * cFreq - 0.5) - 0.5);
        float distMajor = abs(fract(vH * cFreq * 0.25 - 0.5) - 0.5);
        float wMinor = clamp(0.028 + slope * 0.016, 0.026, 0.11);
        float wMajor = clamp(0.016 + slope * 0.010, 0.014, 0.065);
        float minorLine = 1.0 - smoothstep(0.0, wMinor, distMinor);
        float majorLine = 1.0 - smoothstep(0.0, wMajor, distMajor);

        vec3 contourCol = mix(vec3(0.41, 0.83, 0.77), vec3(0.96, 0.86, 0.68), smoothstep(0.10, 0.55, t));
        col += contourCol * (minorLine * 0.24 + majorLine * 0.52);

        // Subtle PCRB predictability threshold baseline ribbon along morphed onset
        float onsetA = uFromMode < 0.5 ? 0.33 : (uFromMode < 1.5 ? 0.38 : -1.0);
        float onsetB = uToMode < 0.5 ? 0.33 : (uToMode < 1.5 ? 0.38 : -1.0);
        float onset = mix(onsetA, onsetB, smoothstep(0.0, 1.0, clamp(uMorph, 0.0, 1.0)));
        if (onset > 0.0) {
          float pcrb = smoothstep(0.012, 0.0, abs(vUv.x - onset));
          col += vec3(0.41, 0.83, 0.77) * pcrb * 0.58;
        }

        // Crisp specular crest rim & warm Fresnel contour highlight
        col += spec * vec3(1.18, 0.96, 0.72) * (0.25 + t * 0.75)
             + fres * mix(vec3(0.28, 0.68, 0.66), vec3(0.95, 0.74, 0.46), t) * (0.34 + uAudio * 0.22);

        // Razor-thin laser slice plane along hovered LT (uPos, gated by uCaliper)
        float dPos = abs(vUv.x - uPos);
        float razor = smoothstep(0.0055, 0.0, dPos) * uCaliper;
        float halo = smoothstep(0.032, 0.0, dPos) * 0.32 * uCaliper;
        col += vec3(1.55, 1.32, 0.92) * razor + vec3(0.92, 0.66, 0.36) * halo;

        // Soft obsidian vignette taper at far cliff perimeter so slab floats in space
        float edgeAlpha = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x)
                        * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
        float alpha = edgeAlpha * (0.94 + razor * 0.06);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(max(col, 0.0), alpha);
        if (uFallback > 0.5) {
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      }
    `,
  });
}

/**
 * Translucent silky shader for 16 braided "ghost histories" fading in past the horizon cliff.
 * Expects geometry `uv.x` running `0 -> 1` along strand length (e.g. TubeGeometry or ribbon)
 * and optional `aSeed` float attribute (defaults safely to 0.0 if unbound).
 * @param {{ opacity?: number, colorNear?: number, colorFar?: number }} [opts]
 * @returns {THREE.ShaderMaterial}
 */
export function createGhostBraidMat({ opacity = 0.38, colorNear = 0x68d4c5, colorFar = 0xe3a878 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uTime:      { value: 0.0 },
      uOpacity:   { value: opacity },
      uPos:       { value: 0.6 },
      uCaliper:   { value: 1.0 },
      uAudio:     { value: 0.0 },
      uColorNear: { value: new THREE.Color(colorNear) },
      uColorFar:  { value: new THREE.Color(colorFar) },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying vec2 vUv;
      varying float vSeed;
      void main() {
        vUv = uv;
        vSeed = aSeed;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uPos;
      uniform float uCaliper;
      uniform float uAudio;
      uniform vec3 uColorNear;
      uniform vec3 uColorFar;
      varying vec2 vUv;
      varying float vSeed;

      void main() {
        float t = vUv.x;
        float fadeIn = smoothstep(0.0, 0.24, t);
        float fadeOut = smoothstep(1.0, 0.68, t);
        float silk = 0.58 + 0.42 * sin(t * 18.0 - uTime * 2.1 + vSeed * 6.2831853);
        float glint = exp(-pow((fract(t - uTime * 0.16 + vSeed) - 0.5) / 0.10, 2.0)) * 0.65;

        // Subtle slice-plane illumination as hovered LT crosses ghost strands
        float cal = smoothstep(0.045, 0.0, abs(t - uPos)) * uCaliper;
        vec3 col = mix(uColorNear, uColorFar, smoothstep(0.18, 0.92, t)) * (0.95 + glint)
                 + vec3(1.25, 1.05, 0.72) * cal * 0.9;
        float alpha = fadeIn * fadeOut * silk * (uOpacity + cal * 0.32) * (1.0 + uAudio * 0.28);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(min(col, vec3(2.0)), clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

/* ============================================================================
 * 5. 3-LEVEL DUAL-KAWASE / MIP-PYRAMID HDR BLOOM + ACES COMPOSITE
 * ============================================================================ */

/**
 * 3-level HDR mip-pyramid bloom suite:
 *  - `brightMat`: Karis-weighted soft-knee prefilter + HDR cap (`min(c, 8.0)`)
 *  - `downMat`:   13-tap Jimenez tent downsample (zero ringing / block artifacts)
 *  - `upMat`:     9-tap silky tent upsample + optional residual base combine
 *  - `compMat`:   aspect-safe anamorphic flare, clamped micro-CA (<= 0.0018),
 *                 shockwave lens ring, ACESFilmic + linear->sRGB, 24fps midtone grain
 * @param {{ aspect?: number }} [opts]
 * @returns {{ brightMat: THREE.ShaderMaterial, downMat: THREE.ShaderMaterial, upMat: THREE.ShaderMaterial, compMat: THREE.ShaderMaterial }}
 */
export function createBloomShaders({ aspect = 16 / 9 } = {}) {
  const brightMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      tSrc:    { value: null },
      uTexel:  { value: new THREE.Vector2(1 / 640, 1 / 360) },
      uThresh: { value: 1.05 },
      uKnee:   { value: 0.42 },
      uCap:    { value: 8.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tSrc;
      uniform vec2 uTexel;
      uniform float uThresh;
      uniform float uKnee;
      uniform float uCap;
      varying vec2 vUv;

      vec3 karisSample(vec2 uv) {
        vec3 c = clamp(texture2D(tSrc, clamp(uv, 0.0005, 0.9995)).rgb, vec3(0.0), vec3(uCap));
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        return c / (1.0 + lum * 0.25);
      }

      void main() {
        vec2 o = uTexel * 0.5;
        vec3 c = (karisSample(vUv + vec2(-o.x, -o.y))
                + karisSample(vUv + vec2( o.x, -o.y))
                + karisSample(vUv + vec2(-o.x,  o.y))
                + karisSample(vUv + vec2( o.x,  o.y))) * 0.25;
        c = min(max(c, vec3(0.0)), vec3(uCap));

        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float knee = max(uKnee, 1e-4);
        float soft = clamp(lum - uThresh + knee, 0.0, 2.0 * knee);
        soft = (soft * soft) / (4.0 * knee);
        float contrib = max(soft, lum - uThresh) / max(lum, 1e-4);
        gl_FragColor = vec4(c * clamp(contrib, 0.0, 2.5), 1.0);
      }
    `,
  });

  // 13-tap Jimenez anti-aliased tent downsample (weights sum identically to 1.0)
  const downMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      tSrc:    { value: null },
      uTexel:  { value: new THREE.Vector2(1 / 320, 1 / 180) },
      uOffset: { value: 1.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tSrc;
      uniform vec2 uTexel;
      uniform float uOffset;
      varying vec2 vUv;

      vec3 safeTap(vec2 uv) {
        return clamp(texture2D(tSrc, clamp(uv, 0.0005, 0.9995)).rgb, vec3(0.0), vec3(12.0));
      }

      void main() {
        vec2 t = uTexel * uOffset;
        vec3 e = safeTap(vUv);

        vec3 a = safeTap(vUv + vec2(-2.0, -2.0) * t);
        vec3 b = safeTap(vUv + vec2( 0.0, -2.0) * t);
        vec3 c = safeTap(vUv + vec2( 2.0, -2.0) * t);
        vec3 f = safeTap(vUv + vec2(-2.0,  0.0) * t);
        vec3 h = safeTap(vUv + vec2( 2.0,  0.0) * t);
        vec3 k = safeTap(vUv + vec2(-2.0,  2.0) * t);
        vec3 l = safeTap(vUv + vec2( 0.0,  2.0) * t);
        vec3 m = safeTap(vUv + vec2( 2.0,  2.0) * t);

        vec3 d1 = safeTap(vUv + vec2(-1.0, -1.0) * t);
        vec3 d2 = safeTap(vUv + vec2( 1.0, -1.0) * t);
        vec3 d3 = safeTap(vUv + vec2(-1.0,  1.0) * t);
        vec3 d4 = safeTap(vUv + vec2( 1.0,  1.0) * t);

        vec3 outCol = e * 0.125
                    + (d1 + d2 + d3 + d4) * 0.125
                    + (b + f + h + l) * 0.0625
                    + (a + c + k + m) * 0.03125;
        gl_FragColor = vec4(max(outCol, 0.0), 1.0);
      }
    `,
  });

  // 9-tap silky tent upsample + optional base pyramid combine (weights sum identically to 1.0)
  const upMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      tSrc:       { value: null },
      tBase:      { value: null },
      uTexel:     { value: new THREE.Vector2(1 / 160, 1 / 90) },
      uRadius:    { value: 1.0 },
      uIntensity: { value: 0.72 },
      uUseBase:   { value: 1.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tSrc;
      uniform sampler2D tBase;
      uniform vec2 uTexel;
      uniform float uRadius;
      uniform float uIntensity;
      uniform float uUseBase;
      varying vec2 vUv;

      vec3 tap(vec2 uv) {
        return clamp(texture2D(tSrc, clamp(uv, 0.0005, 0.9995)).rgb, vec3(0.0), vec3(12.0));
      }

      void main() {
        vec2 t = uTexel * uRadius;
        vec3 up = tap(vUv + vec2(-t.x, -t.y)) * 1.0
                + tap(vUv + vec2( 0.0, -t.y)) * 2.0
                + tap(vUv + vec2( t.x, -t.y)) * 1.0
                + tap(vUv + vec2(-t.x,  0.0)) * 2.0
                + tap(vUv)                    * 4.0
                + tap(vUv + vec2( t.x,  0.0)) * 2.0
                + tap(vUv + vec2(-t.x,  t.y)) * 1.0
                + tap(vUv + vec2( 0.0,  t.y)) * 2.0
                + tap(vUv + vec2( t.x,  t.y)) * 1.0;
        up *= (1.0 / 16.0) * uIntensity;

        vec3 base = uUseBase > 0.5
          ? clamp(texture2D(tBase, vUv).rgb, vec3(0.0), vec3(12.0))
          : vec3(0.0);
        gl_FragColor = vec4(max(base + up, 0.0), 1.0);
      }
    `,
  });

  // Final ACESFilmic + Linear->sRGB Composite (toneMapped MUST stay true!)
  const compMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: true,
    uniforms: {
      tScene:         { value: null },
      tBloom:         { value: null },
      uTime:          { value: 0.0 },
      uVel:           { value: 0.0 },
      uBloomStrength: { value: 0.42 },
      uFlareStrength: { value: 0.09 },
      uShockT:        { value: 2.0 },
      uShockOrigin:   { value: new THREE.Vector2(0.88, 0.94) },
      uShockCol:      { value: new THREE.Color(0xd9a862) },
      uAspect:        { value: aspect },
      uGrainStrength: { value: 2.2 / 255.0 },
      uVignette:      { value: 0.28 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tScene;
      uniform sampler2D tBloom;
      uniform float uTime;
      uniform float uVel;
      uniform float uBloomStrength;
      uniform float uFlareStrength;
      uniform float uShockT;
      uniform vec2 uShockOrigin;
      uniform vec3 uShockCol;
      uniform float uAspect;
      uniform float uGrainStrength;
      uniform float uVignette;
      varying vec2 vUv;

      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        vec2 cOff = vUv - 0.5;
        float shockCa = uShockT < 1.0 ? (1.0 - uShockT) * 0.0014 : 0.0;
        // Clamped micro-chromatic aberration strictly <= 0.0018
        float ca = clamp(abs(uVel) * 0.022 + shockCa, 0.0, 0.0018);

        vec3 col = vec3(
          texture2D(tScene, clamp(vUv + cOff * ca, 0.0005, 0.9995)).r,
          texture2D(tScene, vUv).g,
          texture2D(tScene, clamp(vUv - cOff * ca, 0.0005, 0.9995)).b
        );

        vec3 bloom = max(texture2D(tBloom, vUv).rgb, vec3(0.0));
        // Aspect-safe subtle horizontal anamorphic lens flare
        float invAsp = 1.0 / max(uAspect, 0.5);
        vec2 ao1 = vec2(0.018 * invAsp, 0.0);
        vec2 ao2 = vec2(0.042 * invAsp, 0.0);
        vec3 anam = (texture2D(tBloom, clamp(vUv + ao1, 0.0005, 0.9995)).rgb
                   + texture2D(tBloom, clamp(vUv - ao1, 0.0005, 0.9995)).rgb) * 0.35
                  + (texture2D(tBloom, clamp(vUv + ao2, 0.0005, 0.9995)).rgb
                   + texture2D(tBloom, clamp(vUv - ao2, 0.0005, 0.9995)).rgb) * 0.15;

        col += bloom * uBloomStrength + anam * vec3(1.0, 0.90, 0.78) * uFlareStrength;

        // Mode-switch shockwave lens ring
        if (uShockT < 1.0) {
          float eased = 1.0 - pow(max(0.0, 1.0 - uShockT), 3.0);
          vec2 d = vUv - uShockOrigin;
          d.x *= uAspect;
          float ring = smoothstep(0.075, 0.0, abs(length(d) - eased * 1.9)) * (1.0 - uShockT);
          col += uShockCol * ring * 0.88;
        }

        // Restrained museum vignette
        col *= 1.0 - smoothstep(0.62, 1.26, length(cOff * vec2(1.02, 1.20))) * uVignette;
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(32.0)), 1.0);

        #include <tonemapping_fragment>
        #include <colorspace_fragment>

        // Post-sRGB midtone-weighted 24fps film grain
        float l = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
        float gt = floor(uTime * 24.0);
        float noise = (hash12(gl_FragCoord.xy + gt * 19.7) - 0.5) * uGrainStrength;
        gl_FragColor.rgb = clamp(gl_FragColor.rgb + noise * (l * (1.0 - l) * 4.0 + 0.18), 0.0, 1.0);
      }
    `,
  });

  return { brightMat, downMat, upMat, compMat };
}
