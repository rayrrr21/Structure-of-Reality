// v8-world.js — Structure of Reality WebGL2 Engine (Three.js r170)
// Consumes v8-shaders.js + science-data.js. Fixes every v7 camera, trail, UV, cone, wave, bloom & context bug.

import * as THREE from './vendor/three.module.min.js';
import { KAGGLE } from './science-data.js';
import {
  makeSoftDotSprite,
  makeCylindricalBrushedMaps,
  makePlanarBrushedMaps,
  makeChipWaferMap,
  makeCurvedPlateLabelTex,
  makeStudioEnvRT,
  createPortalMat,
  createPortalMorphMat,
  createFovealHUDUniforms,
  createHeroAttractorMat,
  createEchoConeMat,
  createGeodesicShellMat,
  createDataPulseTubeMat,
  createWaveSimShaders,
  createHorizonCliffMat,
  createGhostBraidMat,
  createBloomShaders,
} from './v8-shaders.js';

const SIGMA = 10, BETA = 8 / 3, SCALE = 0.44;
const rk4Step = (s, dt, rho) => {
  const f = (x, y, z) => [SIGMA * (y - x), x * (rho - z) - y, x * y - BETA * z];
  const [x, y, z] = s;
  const k1 = f(x, y, z);
  const k2 = f(x + k1[0] * dt * 0.5, y + k1[1] * dt * 0.5, z + k1[2] * dt * 0.5);
  const k3 = f(x + k2[0] * dt * 0.5, y + k2[1] * dt * 0.5, z + k2[2] * dt * 0.5);
  const k4 = f(x + k3[0] * dt, y + k3[1] * dt, z + k3[2] * dt);
  s[0] += (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) * (dt / 6);
  s[1] += (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) * (dt / 6);
  s[2] += (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]) * (dt / 6);
};

const makeRoundedRectShape = (w, h, r) => {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
};

const makeXmonCrossGeo = (arm = 1.24, w = 0.24, depth = 0.12) => {
  const a = arm / 2, hw = w / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw, a); s.lineTo(hw, a); s.lineTo(hw, hw); s.lineTo(a, hw);
  s.lineTo(a, -hw); s.lineTo(hw, -hw); s.lineTo(hw, -a); s.lineTo(-hw, -a);
  s.lineTo(-hw, -hw); s.lineTo(-a, -hw); s.lineTo(-a, hw); s.lineTo(-hw, hw); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
  g.rotateX(-Math.PI / 2);
  return g;
};

export async function createQuantumWorld({
  canvas,
  videoEl = null,
  posterUrl = './intro_butterfly.jpg',
  onProgress = () => {},
  onDivergence = () => {},
  onPinUpdate = () => {},
  onScrollChapter = () => {},
  onTelemetry = () => {},
  onContextLost = () => {},
  onContextRestored = () => {},
} = {}) {
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 760;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
  let dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);

  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false,
  });
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = !isMobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x040507, 1);

  const gl = renderer.getContext();
  const hasFloatRT = renderer.capabilities.isWebGL2
    ? (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))
    : renderer.extensions.has('OES_texture_half_float_linear');

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x040507, 0.0024);
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 340);

  // Studio HDR softbox rig
  const { envMap, envRT } = makeStudioEnvRT(renderer);
  scene.environment = envMap;
  onProgress(16);

  // Procedural PBR textures (cylindrical for lathes, planar for flat plates!)
  const dotSprite = makeSoftDotSprite();
  const cylMaps = makeCylindricalBrushedMaps(512);
  const planeMaps = makePlanarBrushedMaps(512, 'radial');
  const waferMap = makeChipWaferMap();
  const plateLabel = makeCurvedPlateLabelTex('15.0 mK · MIXING STAGE');

  const goldCylMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9a862, metalness: 0.96, roughness: 0.24, roughnessMap: cylMaps.roughnessMap, bumpMap: cylMaps.bumpMap, bumpScale: 0.012, clearcoat: 0.22,
  });
  const goldPlateMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9a862, metalness: 0.96, roughness: 0.22, roughnessMap: planeMaps.roughnessMap, bumpMap: planeMaps.bumpMap, bumpScale: 0.014, clearcoat: 0.26,
  });
  const copperMat = new THREE.MeshPhysicalMaterial({
    color: 0xb86f42, metalness: 0.93, roughness: 0.28, roughnessMap: planeMaps.roughnessMap, bumpMap: planeMaps.bumpMap, bumpScale: 0.014,
  });
  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0x9aa4ad, metalness: 0.88, roughness: 0.30, roughnessMap: cylMaps.roughnessMap, bumpMap: cylMaps.bumpMap, bumpScale: 0.01,
  });
  const obsidianMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0e14, metalness: 0.35, roughness: 0.38,
  });
  const sapphireMat = new THREE.MeshPhysicalMaterial({
    color: 0x79b8c4, metalness: 0.08, roughness: 0.08, transparent: true, opacity: 0.30, depthWrite: false, clearcoat: 1.0, clearcoatRoughness: 0.04,
  });
  // Per-face BoxGeometry silicon materials so waferMap sits on TOP (+Y) ONLY!
  const chipTopMat = new THREE.MeshPhysicalMaterial({ map: waferMap, metalness: 0.65, roughness: 0.20, clearcoat: 0.45, clearcoatRoughness: 0.1 });
  const chipMaterials = [obsidianMat, obsidianMat, chipTopMat, obsidianMat, obsidianMat, obsidianMat];

  // Lighting + dynamic retargeted shadow keyLight!
  scene.add(new THREE.AmbientLight(0x161b24, 0.24));
  scene.add(new THREE.HemisphereLight(0x6e8599, 0x1e150e, 0.36));
  const keyLight = new THREE.DirectionalLight(0xffdfb0, 2.8);
  keyLight.position.set(16, 22, 18);
  keyLight.castShadow = !isMobile;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2; keyLight.shadow.camera.far = 75;
  keyLight.shadow.camera.left = -14; keyLight.shadow.camera.right = 14;
  keyLight.shadow.camera.top = 14; keyLight.shadow.camera.bottom = -14;
  keyLight.shadow.bias = -0.0006;
  scene.add(keyLight);
  scene.add(keyLight.target);
  const rimLight = new THREE.DirectionalLight(0x68d4c5, 1.35);
  rimLight.position.set(-22, 8, -18);
  scene.add(rimLight);
  onProgress(28);

  // ========================================================================
  // EXACT PER-CHAPTER KNOT POSES (ZERO ARC-LENGTH DRIFT!)
  // ========================================================================
  const CHAPTER_POSES = [
    { pos: new THREE.Vector3(0.0,   1.8,  34.0), look: new THREE.Vector3(0.0,  -0.4,  0.0), fov: 50 }, // 01 Overview
    { pos: new THREE.Vector3(0.0, -24.5,  28.2), look: new THREE.Vector3(0.0, -27.8,  0.0), fov: 48 }, // 02 Observatory
    { pos: new THREE.Vector3(-24.0,-46.8, 29.8), look: new THREE.Vector3(-24.0,-55.4, 0.0), fov: 46 }, // 03 Horizon
    { pos: new THREE.Vector3(41.5,-62.2,  26.0), look: new THREE.Vector3(40.2,-65.2,  0.0), fov: 46 }, // 04 Receipt (chandelier in right window!)
    { pos: new THREE.Vector3(5.0, -30.5,  88.0), look: new THREE.Vector3(5.0, -34.0,  0.0), fov: 52 }, // 05 Audit Panorama
  ];
  const smoothK = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const _camPos = new THREE.Vector3(), _camLook = new THREE.Vector3();
  const sampleChapterPose = (s) => {
    const c = Math.max(0, Math.min(4, s));
    const i0 = Math.floor(c), i1 = Math.min(4, i0 + 1);
    const f = smoothK(c - i0);
    _camPos.lerpVectors(CHAPTER_POSES[i0].pos, CHAPTER_POSES[i1].pos, f);
    _camLook.lerpVectors(CHAPTER_POSES[i0].look, CHAPTER_POSES[i1].look, f);
    return CHAPTER_POSES[i0].fov + (CHAPTER_POSES[i1].fov - CHAPTER_POSES[i0].fov) * f;
  };

  // Global Ambient Stars
  const starN = isMobile ? 600 : 1400;
  const stPos = new Float32Array(starN * 3);
  for (let i = 0; i < starN; i++) {
    stPos[i * 3] = (Math.random() - 0.5) * 240;
    stPos[i * 3 + 1] = -30 + (Math.random() - 0.5) * 180;
    stPos[i * 3 + 2] = -40 - Math.random() * 110;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(stPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xf0eadc, size: 0.55, map: dotSprite, transparent: true, opacity: 0.28, depthWrite: false })));

  // ========================================================================
  // 01 · OVERVIEW — HERO LORENZ ATTRACTOR + JIT FOVEAL LENS + FIXED TRAILS
  // ========================================================================
  const heroGroup = new THREE.Group();
  heroGroup.position.set(isMobile ? 0.0 : 8.6, isMobile ? 2.2 : -0.4, 0.0);
  heroGroup.scale.setScalar(isMobile ? 0.68 : 1.0);
  scene.add(heroGroup);

  const P_COUNT = isMobile ? 6500 : 20000;
  const hPos = new Float32Array(P_COUNT * 3), hGrid = new Float32Array(P_COUNT * 3);
  const hCol = new Float32Array(P_COUNT * 3), hPhase = new Float32Array(P_COUNT), hSize = new Float32Array(P_COUNT);
  const hs = [1, 1, 20];
  for (let k = 0; k < 250; k++) rk4Step(hs, 0.009, 28);
  const cols = Math.ceil(Math.sqrt(P_COUNT * 1.4));
  const rows = Math.ceil(P_COUNT / cols);
  for (let i = 0; i < P_COUNT; i++) {
    rk4Step(hs, 0.006, 28);
    const jx = (Math.random() - 0.5) * 0.65, jy = (Math.random() - 0.5) * 0.65, jz = (Math.random() - 0.5) * 0.65;
    hPos[i * 3] = (hs[0] + jx) * SCALE;
    hPos[i * 3 + 1] = (hs[2] - 25 + jz) * SCALE;
    hPos[i * 3 + 2] = (hs[1] + jy) * SCALE;
    const gx = ((i % cols) / Math.max(1, cols - 1) - 0.5) * 20;
    const gy = (Math.floor(i / cols) / Math.max(1, rows - 1) - 0.5) * 14;
    hGrid[i * 3] = gx; hGrid[i * 3 + 1] = gy; hGrid[i * 3 + 2] = ((i * 7) % 11 - 5) * 0.5;
    const isPos = hs[0] >= 0;
    hCol[i * 3] = isPos ? 0.86 : 0.36;
    hCol[i * 3 + 1] = isPos ? 0.64 : 0.80;
    hCol[i * 3 + 2] = isPos ? 0.34 : 0.76;
    hPhase[i] = Math.random() * Math.PI * 2;
    hSize[i] = 0.7 + Math.random() * 1.1;
  }
  const heroGeo = new THREE.BufferGeometry();
  heroGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3));
  heroGeo.setAttribute('aGrid', new THREE.BufferAttribute(hGrid, 3));
  heroGeo.setAttribute('aColor', new THREE.BufferAttribute(hCol, 3));
  heroGeo.setAttribute('aPhase', new THREE.BufferAttribute(hPhase, 1));
  heroGeo.setAttribute('aSize', new THREE.BufferAttribute(hSize, 1));
  heroGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 26); // Prevent ρ=34 frustum pop!

  const fovealUniforms = createFovealHUDUniforms();
  fovealUniforms.uFoveaRadius.value = 6.8;
  fovealUniforms.uFoveaStrength.value = 0.72;
  const heroMat = createHeroAttractorMat({ dpr, fallback: false, fovealUniforms });
  const heroPoints = new THREE.Points(heroGeo, heroMat);
  heroGroup.add(heroPoints);

  // Twin divergence ribbon ring-buffer (FIXED: zero chord-snap!)
  const TRAIL_H = 380;
  const tPosA = new Float32Array(TRAIL_H * 2 * 3), tPosB = new Float32Array(TRAIL_H * 2 * 3);
  const tGeoA = new THREE.BufferGeometry(), tGeoB = new THREE.BufferGeometry();
  tGeoA.setAttribute('position', new THREE.BufferAttribute(tPosA, 3));
  tGeoB.setAttribute('position', new THREE.BufferAttribute(tPosB, 3));
  const trailA = new THREE.Line(tGeoA, new THREE.LineBasicMaterial({ color: 0xf0c078, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending }));
  const trailB = new THREE.Line(tGeoB, new THREE.LineBasicMaterial({ color: 0x68d4c5, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending }));
  heroGroup.add(trailA, trailB);

  let hA = [-0.5, 0.5, 24], hB = [-0.5005, 0.5, 24], hRing = 0, hCount = 0;
  let rhoCurrent = 28, rhoTarget = 28;
  const setTrailPt = (arr, idx, s) => {
    const x = s[0] * SCALE, y = (s[2] - 25) * SCALE, z = s[1] * SCALE;
    arr[idx * 3] = x; arr[idx * 3 + 1] = y; arr[idx * 3 + 2] = z;
  };
  function fillHeroTrail(steps = 120) {
    hA = [-0.5, 0.5, 24]; hB = [-0.5005, 0.5, 24];
    hRing = 0; hCount = 0;
    const initA = [...hA], initB = [...hB];
    for (let i = 0; i < TRAIL_H; i++) {
      setTrailPt(tPosA, i, initA); setTrailPt(tPosB, i, initB);
      setTrailPt(tPosA, i + TRAIL_H, initA); setTrailPt(tPosB, i + TRAIL_H, initB);
    }
    for (let k = 0; k < steps; k++) pushHeroTrail();
  }
  function pushHeroTrail() {
    rk4Step(hA, 0.009, rhoCurrent); rk4Step(hB, 0.009, rhoCurrent);
    setTrailPt(tPosA, hRing, hA); setTrailPt(tPosA, hRing + TRAIL_H, hA);
    setTrailPt(tPosB, hRing, hB); setTrailPt(tPosB, hRing + TRAIL_H, hB);
    hRing = (hRing + 1) % TRAIL_H;
    hCount = Math.min(TRAIL_H, hCount + 1);
    const start = hCount < TRAIL_H ? 0 : hRing;
    tGeoA.setDrawRange(start, hCount); tGeoB.setDrawRange(start, hCount);
    tGeoA.attributes.position.needsUpdate = true; tGeoB.attributes.position.needsUpdate = true;
  }
  fillHeroTrail(120);

  // Delicate Physicist Poincaré hairline reference ring (fades in with uLens!)
  const poincareMat = new THREE.MeshBasicMaterial({ color: 0xd9a862, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false, wireframe: true });
  const poincarePlane = new THREE.Mesh(new THREE.RingGeometry(10.6, 11.1, 64), poincareMat);
  poincarePlane.rotation.x = Math.PI / 2;
  poincarePlane.position.y = (27 - 25) * SCALE;
  heroGroup.add(poincarePlane);

  onProgress(42);

  // ========================================================================
  // 02 · OBSERVATORY (4 ALIVE CHAMBERS + REAL train.csv RIBBON!)
  // ========================================================================
  const obsGroup = new THREE.Group();
  obsGroup.position.set(0, -28, 0);
  scene.add(obsGroup);

  // Station 0: RP01 Lorenz RK4 + real public train_lorenz63_0000 (4.5 LT carved gap!)
  const st0 = new THREE.Group();
  obsGroup.add(st0);
  const cBezel = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.07, 14, 96), goldCylMat);
  cBezel.rotation.x = Math.PI / 2; cBezel.position.y = -4.2;
  st0.add(cBezel);

  // Real public train.csv trajectory (`train_lorenz63_0000`, gap steps [326..574] carved out!)
  const lorTraj = KAGGLE.publicSampleTrajs.train_lorenz63_0000;
  const pubObsPts = [], pubGapPts = [];
  lorTraj.truePts.forEach((p, idx) => {
    const step = idx * lorTraj.stride;
    const v = new THREE.Vector3(p[0] * 0.36, (p[2] - 25) * 0.36, p[1] * 0.36);
    if (step >= lorTraj.gapSteps[0] && step <= lorTraj.gapSteps[1]) pubGapPts.push(v);
    else pubObsPts.push(v);
  });
  if (pubObsPts.length > 2) {
    const pubCurve = new THREE.CatmullRomCurve3(pubObsPts.slice(0, Math.min(80, pubObsPts.length)));
    st0.add(new THREE.Mesh(new THREE.TubeGeometry(pubCurve, 120, 0.08, 6, false), goldPlateMat));
  }
  if (pubGapPts.length > 2) {
    const gapCurve = new THREE.CatmullRomCurve3(pubGapPts);
    st0.add(new THREE.Mesh(new THREE.TubeGeometry(gapCurve, 72, 0.095, 6, false), new THREE.MeshBasicMaterial({ color: 0xc86452, transparent: true, opacity: 0.72, wireframe: true })));
  }

  const C_COUNT = isMobile ? 220 : 420;
  const cStates = [], cPos = new Float32Array(C_COUNT * 3), cCol = new Float32Array(C_COUNT * 3);
  const cGeo = new THREE.BufferGeometry();
  cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  cGeo.setAttribute('color', new THREE.BufferAttribute(cCol, 3));
  const reseedObsCloud = (prewarm = 135) => {
    cStates.length = 0;
    for (let i = 0; i < C_COUNT; i++) {
      const s = [-2 + (Math.random() - 0.5) * 0.6, 2 + (Math.random() - 0.5) * 0.6, 22 + (Math.random() - 0.5) * 0.6];
      for (let k = 0; k < prewarm; k++) rk4Step(s, 0.009, rhoCurrent);
      cStates.push(s);
      const c = i % 2 === 0;
      cCol[i * 3] = c ? 0.41 : 0.85; cCol[i * 3 + 1] = c ? 0.83 : 0.66; cCol[i * 3 + 2] = c ? 0.77 : 0.38;
    }
    cGeo.attributes.color.needsUpdate = true;
  };
  reseedObsCloud(135);
  st0.add(new THREE.Points(cGeo, new THREE.PointsMaterial({ size: 0.68, map: dotSprite, vertexColors: true, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false })));

  // Station 1: RP02 Aligned 4Q Xmon Die + Outward Clipped Fresnel OTOC Cone
  const st1 = new THREE.Group();
  st1.position.set(0.0, 0.2, 0.0); st1.rotation.set(0.46, -0.22, 0.0);
  obsGroup.add(st1);
  const carrierGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(15.2, 7.6, 0.45), { depth: 0.42, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 4 });
  carrierGeo.rotateX(-Math.PI / 2);
  const chipFrame = new THREE.Mesh(carrierGeo, goldPlateMat);
  chipFrame.position.y = -0.22; chipFrame.receiveShadow = true; chipFrame.castShadow = !isMobile;
  const chipDie = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.26, 6.4), chipMaterials);
  chipDie.position.y = 0.35; chipDie.receiveShadow = true;
  const crossGeo = makeXmonCrossGeo(1.24, 0.24, 0.12);
  const qubitRings = [];
  for (let i = 0; i < 4; i++) {
    const qx = -4.2 + i * 2.8;
    const cross = new THREE.Mesh(crossGeo, goldPlateMat);
    cross.position.set(qx, 0.48, 0);
    const bond = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(qx, 0.48, 2.7), new THREE.Vector3(qx, 1.02, 3.15), new THREE.Vector3(qx, 0.35, 3.60)]), 14, 0.026, 6, false),
      goldCylMat
    );
    const sma = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.36, 12), titaniumMat);
    sma.rotation.x = Math.PI / 2; sma.position.set(qx, 0.06, -3.92);
    const qRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.84, 32), new THREE.MeshBasicMaterial({ color: 0x68d4c5, side: THREE.DoubleSide, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending }));
    qRing.rotation.x = -Math.PI / 2; qRing.position.set(qx, 0.50, 0);
    qubitRings.push(qRing);
    st1.add(cross, bond, sma, qRing);
  }
  const coneGeo = new THREE.ConeGeometry(3.6, 10.6, 36, 1, true);
  coneGeo.rotateZ(Math.PI / 2); coneGeo.translate(5.3, 0, 0);
  const echoConeMat = createEchoConeMat({ floorY: -100, localFloorY: 0.48 }); // Clipped cleanly above chip surface!
  const echoCone = new THREE.Mesh(coneGeo, echoConeMat);
  echoCone.position.set(-4.2, 0.62, 0);
  st1.add(chipFrame, chipDie, echoCone);
  let echoPulseEnergy = 0.95;

  // Station 2: RP03 Volumetric Geodesic Darwinism Vault + Quanta ON curves!
  const st2 = new THREE.Group();
  st2.position.set(0.0, 0.2, 0.0); st2.scale.setScalar(0.86);
  obsGroup.add(st2);
  const coreHeart = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.95, 3),
    new THREE.MeshPhysicalMaterial({ color: 0xd9a862, emissive: 0xb87638, emissiveIntensity: 1.5, metalness: 0.94, roughness: 0.18 })
  );
  const glassOrb = new THREE.Mesh(new THREE.SphereGeometry(1.78, 36, 36), sapphireMat);
  const eqBezel = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.06, 14, 64), titaniumMat);
  eqBezel.rotation.x = Math.PI / 2;
  st2.add(coreHeart, glassOrb, eqBezel);
  const darwinShellMat = createGeodesicShellMat({ color: 0x68d4c5, accent: 0xd9a862, opacity: 0.42 });
  const darwinShells = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1.0, 28, 20), darwinShellMat);
    st2.add(m); return m;
  });
  const envTargets = [
    new THREE.Vector3(-6.2, 2.2, 0.4), new THREE.Vector3(6.2, 2.2, -0.4),
    new THREE.Vector3(-6.2, -2.0, -0.4), new THREE.Vector3(6.2, -2.0, 0.4),
  ];
  const envCurves = [];
  const envNodes = envTargets.map((pos, idx) => {
    const grp = new THREE.Group();
    grp.position.copy(pos);
    grp.lookAt(0, 0, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.10, 16, 48), idx === 0 ? goldCylMat : titaniumMat);
    const inner = new THREE.Mesh(new THREE.RingGeometry(0.88, 0.96, 48), new THREE.MeshBasicMaterial({ color: idx === 0 ? 0xd9a862 : 0x68d4c5, side: THREE.DoubleSide }));
    grp.add(ring, inner);
    st2.add(grp);
    const armCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(pos.x * 0.5, pos.y * 0.5 + 0.55, pos.z + 0.7), pos]);
    envCurves.push(armCurve);
    st2.add(new THREE.Mesh(new THREE.TubeGeometry(armCurve, 32, 0.038, 6, false), createDataPulseTubeMat({ colorA: 0x68d4c5, colorB: 0xd9a862, speed: 0.7 })));
    return grp;
  });
  const darwinQuanta = Array.from({ length: 120 }, (_, i) => ({ arm: i % 4, t: Math.random(), sp: 0.34 + Math.random() * 0.32 }));
  const dqPos = new Float32Array(120 * 3), dqGeo = new THREE.BufferGeometry();
  dqGeo.setAttribute('position', new THREE.BufferAttribute(dqPos, 3));
  st2.add(new THREE.Points(dqGeo, new THREE.PointsMaterial({ color: 0x9efcf0, size: 0.50, map: dotSprite, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })));
  const _dqTmp = new THREE.Vector3();
  let darwinBurst = 0;

  // Station 3: RP04 Coplanar XZ Beveled Frame + WebGL2 160×96 Ping-Pong Liquid-Metal Wave FBO!
  const st3 = new THREE.Group();
  st3.position.set(0, 0.4, 0); st3.scale.setScalar(0.86);
  obsGroup.add(st3);
  const frameGrp = new THREE.Group();
  frameGrp.rotation.x = Math.PI * 0.18;
  st3.add(frameGrp);
  const fOuter = makeRoundedRectShape(20.0, 12.6, 0.4);
  const fHole = new THREE.Path(); // Clockwise winding matching ExtrudeGeometry hole spec
  fHole.moveTo(-9.25, -5.6); fHole.lineTo(-9.25, 5.6); fHole.lineTo(9.25, 5.6); fHole.lineTo(9.25, -5.6); fHole.closePath();
  fOuter.holes.push(fHole);
  const fGeo = new THREE.ExtrudeGeometry(fOuter, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3 });
  fGeo.rotateX(-Math.PI / 2);
  const holderMesh = new THREE.Mesh(fGeo, copperMat);
  holderMesh.position.y = -0.22; holderMesh.receiveShadow = true;
  frameGrp.add(holderMesh);

  const WAVE_W = 160, WAVE_H = 96;
  const { stepMat: waveStepMat, renderMat: waveRenderMat } = createWaveSimShaders({ width: WAVE_W, height: WAVE_H, planeWidth: 18.5, planeHeight: 11.2 });
  const memGeo = new THREE.PlaneGeometry(18.5, 11.2, isMobile ? 48 : 80, isMobile ? 30 : 48);
  memGeo.rotateX(-Math.PI / 2);
  const memMesh = new THREE.Mesh(memGeo, waveRenderMat);
  frameGrp.add(memMesh);
  const waveScene = new THREE.Scene(), waveCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  waveScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), waveStepMat));
  let rtWaveA = null, rtWaveB = null, useWaveFBO = hasFloatRT && !reducedMotion;
  if (useWaveFBO) {
    try {
      const wOpts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false };
      rtWaveA = new THREE.WebGLRenderTarget(WAVE_W, WAVE_H, wOpts);
      rtWaveB = new THREE.WebGLRenderTarget(WAVE_W, WAVE_H, wOpts);
      renderer.setRenderTarget(rtWaveA);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) useWaveFBO = false;
      renderer.setRenderTarget(null);
    } catch { useWaveFBO = false; }
  }
  waveRenderMat.uniforms.uStaticRing.value = useWaveFBO ? 0.0 : 1.0;
  let pendingDrop = [0.5, 0.5, 0.85, 0.055];
  let staticRingTime = 0.0, staticRingEnergy = 1.0;
  const fireWavePulse = (nx = 0.5, ny = 0.5, str = 0.95) => {
    pendingDrop = [nx, ny, str, 0.052];
    waveRenderMat.uniforms.uRingOrigin.value.set(nx, ny);
    staticRingTime = 0.0; staticRingEnergy = 1.25;
  };

  const stationGroups = [st0, st1, st2, st3];
  let activeStation = 0;
  stationGroups.forEach((g, i) => { g.visible = i === 0; });

  onProgress(58);

  // ========================================================================
  // 03 · HORIZON — SCULPTED 128×48 TOPOGRAPHIC CLIFF + 16 GHOST TRAJECTORIES
  // ========================================================================
  const horizonGroup = new THREE.Group();
  horizonGroup.position.set(-24, -56, 0);
  scene.add(horizonGroup);

  const cliffGeo = new THREE.PlaneGeometry(38, 16, 128, 48);
  cliffGeo.rotateX(-Math.PI * 0.44);
  cliffGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 32);
  const hMat = createHorizonCliffMat({ width: 38.0, depth: 16.0, fallback: false });
  horizonGroup.add(new THREE.Mesh(cliffGeo, hMat));

  // 16 braided "ghost histories" fanning violently past the Lyapunov horizon!
  const braidMat = createGhostBraidMat({ opacity: 0.42 });
  const braidGrp = new THREE.Group();
  braidGrp.position.set(0, 1.4, 0);
  for (let i = 0; i < 16; i++) {
    const pts = [];
    const spread = (i - 7.5) / 7.5;
    for (let k = 0; k <= 36; k++) {
      const u = k / 36;
      const x = -17 + u * 34;
      const div = Math.max(0, u - 0.34);
      const y = 0.6 + div * div * 12.5 * Math.abs(spread) + Math.sin(u * 10 + i * 0.7) * div * 2.2;
      const z = spread * div * 11.5 + Math.cos(u * 7 - i * 0.5) * div * 1.4;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const lg = new THREE.BufferGeometry().setFromPoints(pts);
    braidGrp.add(new THREE.Line(lg, braidMat));
  }
  horizonGroup.add(braidGrp);

  let horizonFrom = 0, horizonTo = 0, horizonMorph = 1.0, horizonSliderNorm = 0.36;

  // ========================================================================
  // 04/05 · CRYO CHANDELIER — PEDESTAL, CURVED DECAL & CYLINDRICAL GRAIN!
  // ========================================================================
  const cryoGroup = new THREE.Group();
  cryoGroup.position.set(49.5, -65.0, 0);
  scene.add(cryoGroup);

  // Grounding plinth + machined dark pedestal connecting seamlessly to mixBot (ZERO 1.09u air gap!)
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.6, 0.55, 64), obsidianMat);
  plinth.position.y = -8.25; plinth.receiveShadow = true;
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.25, 1.35, 48), titaniumMat);
  pedestal.position.y = -7.45; pedestal.castShadow = !isMobile; pedestal.receiveShadow = true;
  cryoGroup.add(plinth, pedestal);

  // Beveled stepped gold plates with planar brushed maps + hex collar bolts
  const plateY = [5.2, 2.7, 0.3, -2.0, -4.1];
  const plateR = [5.6, 4.9, 4.2, 3.6, 3.0];
  plateY.forEach((y, i) => {
    const prof = [
      new THREE.Vector2(0.01, -0.16), new THREE.Vector2(plateR[i] - 0.14, -0.16),
      new THREE.Vector2(plateR[i], -0.06), new THREE.Vector2(plateR[i], 0.06),
      new THREE.Vector2(plateR[i] - 0.14, 0.16), new THREE.Vector2(0.01, 0.16),
    ];
    const pl = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), goldPlateMat);
    pl.position.y = y; pl.castShadow = !isMobile; pl.receiveShadow = true;
    cryoGroup.add(pl);
    if (i < plateY.length - 1) {
      const len = y - plateY[i + 1];
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const rr = plateR[i + 1] * 0.78;
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, len, 12), titaniumMat);
        rod.position.set(Math.cos(a) * rr, (y + plateY[i + 1]) / 2, Math.sin(a) * rr);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.10, 6), goldCylMat);
        cap.position.set(rod.position.x, y + 0.19, rod.position.z);
        cryoGroup.add(rod, cap);
      }
    }
  });
  // Clean vertical coax bundle with SMA bulkhead collars entering plates straight (no angled piercing!)
  for (let c = 0; c < 4; c++) {
    const ang = c * Math.PI * 0.5 + 0.4;
    const coax = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 9.6, 10), copperMat);
    coax.position.set(Math.cos(ang) * 1.9, 0.5, Math.sin(ang) * 1.9);
    cryoGroup.add(coax);
    plateY.forEach(y => {
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 6), titaniumMat);
      nut.position.set(coax.position.x, y, coax.position.z);
      cryoGroup.add(nut);
    });
  }
  // Cylindrical Mixing Chamber with TRUE horizontal lathe grain + curved laser-etched 15.0 mK band!
  const mixTop = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.78, 1.56, 48), goldCylMat);
  mixTop.position.y = -4.96; mixTop.castShadow = !isMobile;
  const mixSlit = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.16, 48), new THREE.MeshBasicMaterial({ color: 0x68d4c5 }));
  mixSlit.position.y = -5.80;
  const mixBot = new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.52, 1.06, 48), goldCylMat);
  mixBot.position.y = -6.38; mixBot.castShadow = !isMobile;
  // Curved band matching cylinder radius cleanly (zero floating flat plane corners!)
  const decal = new THREE.Mesh(
    new THREE.CylinderGeometry(1.795, 1.795, 0.46, 32, 1, true, -0.78, 1.56),
    new THREE.MeshBasicMaterial({ map: plateLabel, transparent: true, depthWrite: false })
  );
  decal.position.y = -4.96;
  cryoGroup.add(mixTop, mixSlit, mixBot, decal);

  // Brownian thermal phonon mist
  const phCount = 340, phPos = new Float32Array(phCount * 3), phBase = new Float32Array(phCount * 3), phSeed = new Float32Array(phCount);
  for (let i = 0; i < phCount; i++) {
    const a = Math.random() * Math.PI * 2, rad = 2.4 + Math.random() * 7.8;
    phPos[i * 3] = phBase[i * 3] = Math.cos(a) * rad;
    phPos[i * 3 + 1] = phBase[i * 3 + 1] = (Math.random() - 0.5) * 13.0;
    phPos[i * 3 + 2] = phBase[i * 3 + 2] = Math.sin(a) * rad;
    phSeed[i] = Math.random() * Math.PI * 2;
  }
  const phGeo = new THREE.BufferGeometry(); phGeo.setAttribute('position', new THREE.BufferAttribute(phPos, 3));
  const phMat = new THREE.PointsMaterial({ color: 0xffd092, size: 0.46, map: dotSprite, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false });
  cryoGroup.add(new THREE.Points(phGeo, phMat));

  // Audit Panorama Constellation Filaments linking ALL 4 chambers!
  const filamentMat = createDataPulseTubeMat({ colorA: 0xd9a862, colorB: 0x68d4c5, speed: 0.55, opacity: 0.45 });
  const linkPairs = [
    [heroGroup.position, obsGroup.position],
    [obsGroup.position, horizonGroup.position],
    [horizonGroup.position, cryoGroup.position],
    [obsGroup.position, cryoGroup.position],
  ];
  const filaments = linkPairs.map(([a, b]) => {
    const mid = new THREE.Vector3().lerpVectors(a, b, 0.5);
    mid.z -= 8;
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, mid, b]), 48, 0.14, 6, false), filamentMat);
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });

  onProgress(74);

  // ========================================================================
  // 00 · PORTAL — FLAT VIDEO/POSTER + BUTTERFLY-TO-LORENZ PARTICLE MORPH!
  // ========================================================================
  const portalScene = new THREE.Scene(), portalCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const posterTex = new THREE.TextureLoader().load(posterUrl, undefined, undefined, () => console.warn('Poster failed to load'));
  posterTex.colorSpace = THREE.SRGBColorSpace;
  const videoTex = videoEl ? new THREE.VideoTexture(videoEl) : posterTex;
  videoTex.colorSpace = THREE.SRGBColorSpace;
  const attachVideo = () => { portalMat.uniforms.uTex.value = videoTex; morphMat.uniforms.uTex.value = videoTex; };
  if (videoEl) { if (videoEl.readyState >= 2) attachVideo(); else videoEl.addEventListener('loadeddata', attachVideo, { once: true }); }

  const portalMat = createPortalMat({ posterTex, uAspect: window.innerWidth / window.innerHeight });
  const portalQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), portalMat);
  portalScene.add(portalQuad);

  // Particle Morph Layer (samples video/poster RGB and explodes cleanly into Lorenz lobes!)
  const M_N = isMobile ? 4800 : 14000;
  const mPos = new Float32Array(M_N * 3), mUv = new Float32Array(M_N * 2), mTgt = new Float32Array(M_N * 3);
  const mSeed = new Float32Array(M_N), mSize = new Float32Array(M_N);
  for (let i = 0; i < M_N; i++) {
    const u = Math.random(), v = Math.random();
    mUv[i * 2] = u; mUv[i * 2 + 1] = v;
    mPos[i * 3] = (u - 0.5) * 2.0; mPos[i * 3 + 1] = (v - 0.5) * 2.0; mPos[i * 3 + 2] = 0;
    const hi = (i % P_COUNT) * 3;
    // Map target loosely to screen-projected hero right side!
    mTgt[i * 3] = (hPos[hi] + (isMobile ? 0 : 8.6)) * 0.062;
    mTgt[i * 3 + 1] = hPos[hi + 1] * 0.072;
    mTgt[i * 3 + 2] = hPos[hi + 2] * 0.04;
    mSeed[i] = Math.random(); mSize[i] = 1.6 + Math.random() * 2.8;
  }
  const mGeo = new THREE.BufferGeometry();
  mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  mGeo.setAttribute('aLaunchUv', new THREE.BufferAttribute(mUv, 2));
  mGeo.setAttribute('aTarget', new THREE.BufferAttribute(mTgt, 3));
  mGeo.setAttribute('aSeed', new THREE.BufferAttribute(mSeed, 1));
  mGeo.setAttribute('aSize', new THREE.BufferAttribute(mSize, 1));
  const morphMat = createPortalMorphMat({ posterTex, uAspect: window.innerWidth / window.innerHeight, dpr, fallback: false });
  const morphPts = new THREE.Points(mGeo, morphMat);
  morphPts.visible = false;
  portalScene.add(morphPts);

  // ========================================================================
  // 3-LEVEL JIMENEZ / DUAL-KAWASE HDR BLOOM PYRAMID + ACES + sRGB!
  // ========================================================================
  const { brightMat, downMat, upMat, compMat } = createBloomShaders({ aspect: window.innerWidth / window.innerHeight });
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const sBright = new THREE.Scene(); sBright.add(new THREE.Mesh(quadGeo, brightMat));
  const sDown = new THREE.Scene(); sDown.add(new THREE.Mesh(quadGeo, downMat));
  const sUp = new THREE.Scene(); sUp.add(new THREE.Mesh(quadGeo, upMat));
  const sComp = new THREE.Scene(); sComp.add(new THREE.Mesh(quadGeo, compMat));

  let usePost = hasFloatRT;
  let rtScene, rtBright, rtDown = [], rtUp = [];
  function buildRenderTargets() {
    [rtScene, rtBright, ...rtDown, ...rtUp].forEach(rt => rt?.dispose());
    rtDown = []; rtUp = [];
    if (!hasFloatRT) { usePost = false; return; }
    try {
      const pw = Math.max(1, Math.floor(window.innerWidth * dpr));
      const ph = Math.max(1, Math.floor(window.innerHeight * dpr));
      const maxS = renderer.capabilities.isWebGL2 ? renderer.capabilities.maxSamples : 0;
      const opts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false };
      rtScene = new THREE.WebGLRenderTarget(pw, ph, { ...opts, depthBuffer: true, samples: isMobile ? 0 : Math.min(4, maxS) });
      rtBright = new THREE.WebGLRenderTarget(Math.max(1, pw >> 1), Math.max(1, ph >> 1), { ...opts, depthBuffer: false });
      for (let i = 1; i <= 3; i++) {
        rtDown.push(new THREE.WebGLRenderTarget(Math.max(1, pw >> (i + 1)), Math.max(1, ph >> (i + 1)), { ...opts, depthBuffer: false }));
        rtUp.push(new THREE.WebGLRenderTarget(Math.max(1, pw >> i), Math.max(1, ph >> i), { ...opts, depthBuffer: false }));
      }
      renderer.setRenderTarget(rtScene);
      usePost = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      renderer.setRenderTarget(null);
    } catch { usePost = false; }
  }
  buildRenderTargets();

  // State & Input
  let currentScroll = 0, targetScroll = 0, prevScroll = 0, lastChapterEmit = 0;
  let lensVal = 0, lensTarget = 0, audioEnergy = 0, heatLevel = 0.25;
  let portalOpen = true, portalAnimating = false, portalProgress = 0;
  let shockT = 2.0, rafId = 0, lastTime = performance.now(), elapsed = 0;
  let paused = false, contextLost = false, navSnapTimer = 0, resizeTimer = 0;
  let dragging = false, dragX = 0, dragY = 0;
  const orbits = {
    hero: { yaw: 0, pitch: 0 }, obs: { yaw: 0, pitch: 0 },
    horizon: { yaw: 0, pitch: 0 }, cryo: { yaw: 0, pitch: 0 },
  };
  const orbitKey = () => {
    const ch = Math.round(currentScroll);
    return ch === 0 ? 'hero' : ch === 1 ? 'obs' : ch === 2 ? 'horizon' : 'cryo';
  };
  const ndc = new THREE.Vector2(0, 0), smoothNDC = new THREE.Vector2(0, 0);
  const raycaster = new THREE.Raycaster(), hitPlane = new THREE.Plane(), hitPt = new THREE.Vector3();
  const _proj = new THREE.Vector3(), _nDir = new THREE.Vector3();

  const onMove = e => {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    portalMat.uniforms.uMouse.value.set(e.clientX / window.innerWidth, 1 - e.clientY / window.innerHeight);
    morphMat.uniforms.uMouse.value.copy(portalMat.uniforms.uMouse.value);
    if (dragging) {
      const k = orbitKey();
      orbits[k].yaw += (e.clientX - dragX) * 0.0055;
      orbits[k].pitch = Math.max(-0.55, Math.min(0.55, orbits[k].pitch + (e.clientY - dragY) * 0.0045));
      dragX = e.clientX; dragY = e.clientY;
    }
  };
  const onDown = e => {
    if (portalOpen) {
      portalMat.uniforms.uRippleCenter.value.set(e.clientX / window.innerWidth, 1 - e.clientY / window.innerHeight);
      portalMat.uniforms.uRippleAge.value = 0; return;
    }
    if (Math.round(currentScroll) === 1 && activeStation === 3) {
      const r = canvas.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hits = raycaster.intersectObject(memMesh);
      if (hits.length && hits[0].uv) { fireWavePulse(hits[0].uv.x, hits[0].uv.y, 1.15); return; }
    }
    dragging = true; dragX = e.clientX; dragY = e.clientY;
  };
  const onUp = () => { dragging = false; };
  const onDbl = () => { const k = orbitKey(); orbits[k].yaw = 0; orbits[k].pitch = 0; };
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const w = window.innerWidth, h = window.innerHeight, asp = w / Math.max(1, h);
      dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
      renderer.setPixelRatio(dpr); renderer.setSize(w, h);
      camera.aspect = asp; camera.updateProjectionMatrix();
      portalMat.uniforms.uAspect.value = asp; morphMat.uniforms.uAspect.value = asp;
      compMat.uniforms.uAspect.value = asp; heroMat.uniforms.uDpr.value = dpr; morphMat.uniforms.uDpr.value = dpr;
      buildRenderTargets();
    }, 100);
  };
  const onVis = () => { paused = document.hidden; lastTime = performance.now(); };
  const onCtxLost = e => { e.preventDefault(); contextLost = true; onContextLost(); };
  const onCtxRestored = () => { contextLost = false; buildRenderTargets(); lastTime = performance.now(); onContextRestored(); };

  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onUp, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  document.addEventListener('visibilitychange', onVis);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('dblclick', onDbl);
  canvas.addEventListener('webglcontextlost', onCtxLost);
  canvas.addEventListener('webglcontextrestored', onCtxRestored);

  onProgress(100);

  // Main Animation Loop
  let accHero = 0, accObs = 0, divEmitT = 0;
  function tick(now) {
    rafId = requestAnimationFrame(tick);
    if (paused || contextLost) return;
    const dt = Math.min(0.05, (now - lastTime) * 0.001);
    lastTime = now;
    elapsed += dt;

    // Smooth camera glide + velocity for Doppler audio & subtle CA
    currentScroll += (targetScroll - currentScroll) * (1 - Math.exp(-dt * 5.8));
    const vel = (currentScroll - prevScroll) / Math.max(dt, 0.001);
    prevScroll = currentScroll;
    const chNow = Math.round(currentScroll);
    if (chNow !== lastChapterEmit) { lastChapterEmit = chNow; onScrollChapter(chNow); }

    const fovBase = sampleChapterPose(currentScroll);
    camera.position.copy(_camPos);
    camera.lookAt(_camLook);
    const portalZoom = portalAnimating ? smoothK(portalProgress) * 6 : 0;
    const targetFov = fovBase - portalZoom;
    if (Math.abs(camera.fov - targetFov) > 0.02) { camera.fov = targetFov; camera.updateProjectionMatrix(); }

    // Dynamic shadow camera retargeting to active chamber!
    if (!isMobile && chNow !== 2) {
      const tgt = chNow === 0 ? heroGroup.position : chNow === 1 ? obsGroup.position : cryoGroup.position;
      keyLight.target.position.copy(tgt);
      keyLight.position.set(tgt.x + 14, tgt.y + 18, tgt.z + 18);
    }

    // Panorama shows ALL 4 chambers + glowing data-packet filaments!
    const isPano = currentScroll > 3.35;
    filaments.forEach(f => { f.visible = isPano; });
    filamentMat.uniforms.uTime.value = elapsed;
    filamentMat.uniforms.uAudio.value = audioEnergy;
    if (isPano) stationGroups.forEach((g, i) => { g.visible = i === activeStation; });

    // Rho & lens smooth interpolation
    rhoCurrent += (rhoTarget - rhoCurrent) * (1 - Math.exp(-dt * 4.5));
    lensVal += (lensTarget - lensVal) * (1 - Math.exp(-dt * 4.2));
    smoothNDC.lerp(ndc, 0.12);

    // Ray-plane uMouseWorld mapped EXACTLY into heroGroup local space!
    camera.getWorldDirection(_nDir);
    hitPlane.setFromNormalAndCoplanarPoint(_nDir.negate(), heroGroup.position);
    raycaster.setFromCamera(smoothNDC, camera);
    if (raycaster.ray.intersectPlane(hitPlane, hitPt)) {
      heroGroup.worldToLocal(hitPt);
      fovealUniforms.uMouseWorld.value.copy(hitPt);
    }
    fovealUniforms.uTime.value = elapsed;
    fovealUniforms.uLens.value = lensVal;
    fovealUniforms.uAudio.value = audioEnergy;
    heroMat.uniforms.uRho.value = rhoCurrent;
    heroMat.uniforms.uFallback.value = usePost ? 0.0 : 1.0;
    poincareMat.opacity = lensVal * 0.18;

    // Hero Lorenz motion & fixed-dt divergence integration
    heroGroup.rotation.y = orbits.hero.yaw + (reducedMotion ? 0 : Math.sin(elapsed * 0.16) * 0.10);
    heroGroup.rotation.x = orbits.hero.pitch;
    if (!reducedMotion && (currentScroll < 1.2 || isPano)) {
      accHero += dt;
      while (accHero >= 0.025) { pushHeroTrail(); accHero -= 0.025; }
    }
    divEmitT += dt;
    if (divEmitT > 0.12) {
      divEmitT = 0;
      const dist = Math.hypot(hA[0] - hB[0], hA[1] - hB[1], hA[2] - hB[2]);
      onDivergence(dist);
      onTelemetry({ scroll: currentScroll, vel, rho: rhoCurrent, dist, station: activeStation, ch: chNow });
    }

    // Observatory active updates
    obsGroup.rotation.y = orbits.obs.yaw * 0.55;
    obsGroup.rotation.x = orbits.obs.pitch * 0.25;
    if (currentScroll > 0.55 && currentScroll < 1.55 || isPano) {
      if (activeStation === 0) {
        if (!reducedMotion) {
          accObs += dt;
          while (accObs >= 0.03) { for (let i = 0; i < C_COUNT; i++) rk4Step(cStates[i], 0.008, rhoCurrent); accObs -= 0.03; }
        }
        for (let i = 0; i < C_COUNT; i++) {
          cPos[i * 3] = cStates[i][0] * 0.31; cPos[i * 3 + 1] = (cStates[i][2] - 25) * 0.31; cPos[i * 3 + 2] = cStates[i][1] * 0.31;
        }
        cGeo.attributes.position.needsUpdate = true;
      } else if (activeStation === 1) {
        echoPulseEnergy = Math.max(0.55, echoPulseEnergy - dt * 0.45);
        echoConeMat.uniforms.uTime.value = elapsed;
        echoConeMat.uniforms.uEnergy.value = echoPulseEnergy;
        echoConeMat.uniforms.uAudio.value = audioEnergy;
        qubitRings.forEach((r, i) => {
          const w = 0.5 + 0.5 * Math.sin(elapsed * 4.2 - i * 1.15);
          r.material.opacity = (0.14 + w * 0.65) * Math.min(1, echoPulseEnergy);
          r.scale.setScalar(0.95 + w * 0.28);
        });
      } else if (activeStation === 2) {
        darwinBurst = Math.max(0, darwinBurst - dt * 0.7);
        darwinShellMat.uniforms.uTime.value = elapsed;
        darwinShellMat.uniforms.uBurst.value = darwinBurst;
        darwinShellMat.uniforms.uAudio.value = audioEnergy;
        darwinShells.forEach((sh, i) => {
          const ph = (elapsed * 0.34 + i / 3) % 1;
          sh.scale.setScalar(1.8 + ph * 6.8);
        });
        for (let i = 0; i < darwinQuanta.length; i++) {
          const q = darwinQuanta[i];
          q.t = (q.t + dt * q.sp * (1 + darwinBurst * 0.8)) % 1;
          envCurves[q.arm].getPointAt(q.t, _dqTmp);
          dqPos[i * 3] = _dqTmp.x; dqPos[i * 3 + 1] = _dqTmp.y; dqPos[i * 3 + 2] = _dqTmp.z;
        }
        dqGeo.attributes.position.needsUpdate = true;
        envNodes.forEach((n, i) => { n.rotation.z = elapsed * (i % 2 ? 0.35 : -0.35); });
      } else if (activeStation === 3) {
        waveRenderMat.uniforms.uAudio.value = audioEnergy;
        waveRenderMat.uniforms.uTime.value = elapsed;
        waveRenderMat.uniforms.uFallback.value = usePost ? 0.0 : 1.0;
        if (useWaveFBO) {
          waveStepMat.uniforms.tPrev.value = rtWaveA.texture;
          waveStepMat.uniforms.uTime.value = elapsed;
          waveStepMat.uniforms.uAmbient.value = 0.012 + heatLevel * 0.025;
          waveStepMat.uniforms.uDrop.value.set(pendingDrop[0], pendingDrop[1], pendingDrop[2], pendingDrop[3]);
          pendingDrop[2] = 0.0;
          renderer.setRenderTarget(rtWaveB);
          renderer.render(waveScene, waveCam);
          renderer.setRenderTarget(null);
          const tmp = rtWaveA; rtWaveA = rtWaveB; rtWaveB = tmp;
          waveRenderMat.uniforms.tHeight.value = rtWaveA.texture;
        } else {
          staticRingTime += dt;
          waveRenderMat.uniforms.uRingTime.value = staticRingTime;
          waveRenderMat.uniforms.uRingEnergy.value = staticRingEnergy;
        }
      }
    }

    // Horizon topographic cliff smooth 600ms morph
    if (horizonMorph < 1.0) {
      horizonMorph = Math.min(1.0, horizonMorph + dt / 0.6);
      hMat.uniforms.uMorph.value = smoothK(horizonMorph);
    }
    hMat.uniforms.uTime.value = elapsed;
    hMat.uniforms.uPos.value = horizonSliderNorm;
    hMat.uniforms.uCaliper.value = horizonSliderNorm;
    hMat.uniforms.uAudio.value = audioEnergy;
    hMat.uniforms.uFallback.value = usePost ? 0.0 : 1.0;
    braidMat.uniforms.uTime.value = elapsed;
    braidMat.uniforms.uPos.value = horizonSliderNorm;
    braidMat.uniforms.uAudio.value = audioEnergy;
    horizonGroup.rotation.y = orbits.horizon.yaw * 0.45;
    horizonGroup.rotation.x = orbits.horizon.pitch * 0.25;

    // Cryo chandelier + Brownian phonons
    cryoGroup.rotation.y = orbits.cryo.yaw + (reducedMotion ? 0 : elapsed * 0.09);
    cryoGroup.rotation.x = orbits.cryo.pitch * 0.22;
    phMat.opacity = 0.18 + heatLevel * 0.56 + audioEnergy * 0.20;
    if (!reducedMotion && (currentScroll > 2.3 || isPano)) {
      const jit = 0.04 + heatLevel * 0.26;
      for (let i = 0; i < phCount; i++) {
        const s = phSeed[i];
        phPos[i * 3] = phBase[i * 3] + Math.sin(elapsed * (1.2 + heatLevel) + s) * jit;
        phPos[i * 3 + 1] = phBase[i * 3 + 1] + Math.cos(elapsed * (1.4 + heatLevel) + s * 1.2) * jit * 1.3;
      }
      phGeo.attributes.position.needsUpdate = true;
    }

    // EXACT Lorenz C± equilibrium pins (ZERO 1.65 / 0.7 fudge!)
    if (currentScroll < 0.45 && !portalOpen) {
      const eqXY = Math.sqrt(BETA * Math.max(rhoCurrent - 1, 0)) * SCALE;
      const eqY = (rhoCurrent - 1 - 25) * SCALE;
      const pins = [
        { id: 'pin-lobe-pos', local: new THREE.Vector3(eqXY, eqY, eqXY), label: `C+ (+${(eqXY / SCALE).toFixed(1)}, ${(rhoCurrent - 1).toFixed(0)})` },
        { id: 'pin-lobe-neg', local: new THREE.Vector3(-eqXY, eqY, -eqXY), label: `C− (−${(eqXY / SCALE).toFixed(1)}, ${(rhoCurrent - 1).toFixed(0)})` },
        { id: 'pin-saddle',   local: new THREE.Vector3(0, -25 * SCALE, 0), label: 'SADDLE (0, 0, 0)' },
      ];
      heroGroup.updateMatrixWorld();
      onPinUpdate(pins.map(p => {
        _proj.copy(p.local).applyMatrix4(heroGroup.matrixWorld).project(camera);
        return { id: p.id, label: p.label, x: (_proj.x * 0.5 + 0.5) * window.innerWidth, y: (-_proj.y * 0.5 + 0.5) * window.innerHeight, visible: _proj.z < 1 && _proj.z > -1 };
      }));
    }

    // Portal butterfly→Lorenz particle morph!
    if (portalAnimating) {
      portalProgress += dt * 0.88;
      const m = Math.min(1, portalProgress);
      morphPts.visible = true;
      morphMat.uniforms.uMorph.value = m;
      morphMat.uniforms.uOpacity.value = 1 - Math.max(0, (m - 0.65) / 0.35);
      portalMat.uniforms.uPortal.value = Math.min(1, m * 1.35);
      portalMat.uniforms.uOpacity.value = Math.max(0, 1 - m * 2.1);
      if (portalProgress >= 1.0) { portalAnimating = false; portalOpen = false; morphPts.visible = false; }
    }
    if (portalOpen) {
      portalMat.uniforms.uTime.value = elapsed; portalMat.uniforms.uRippleAge.value += dt;
      morphMat.uniforms.uTime.value = elapsed;
    }
    if (shockT < 1.0) { shockT += dt * 1.45; compMat.uniforms.uShockT.value = shockT; }

    // Skip 3D render while portal is fully opaque
    if (!portalOpen || portalProgress > 0.001) {
      if (usePost && rtScene) {
        renderer.setRenderTarget(rtScene);
        renderer.autoClear = true;
        renderer.render(scene, camera);

        // Bright pass -> 3-level downsample -> 3-level tent upsample
        renderer.setRenderTarget(rtBright);
        brightMat.uniforms.tSrc.value = rtScene.texture;
        brightMat.uniforms.uTexel.value.set(1 / rtScene.width, 1 / rtScene.height);
        renderer.render(sBright, postCam);

        let src = rtBright;
        for (let i = 0; i < 3; i++) {
          downMat.uniforms.tSrc.value = src.texture;
          downMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
          renderer.setRenderTarget(rtDown[i]);
          renderer.render(sDown, postCam);
          src = rtDown[i];
        }
        for (let i = 2; i >= 0; i--) {
          upMat.uniforms.tSrc.value = src.texture;
          upMat.uniforms.tBase.value = i === 0 ? rtBright.texture : rtDown[i - 1].texture;
          upMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
          upMat.uniforms.uUseBase.value = 1.0;
          renderer.setRenderTarget(rtUp[i]);
          renderer.render(sUp, postCam);
          src = rtUp[i];
        }

        compMat.uniforms.tScene.value = rtScene.texture;
        compMat.uniforms.tBloom.value = rtUp[0].texture;
        compMat.uniforms.uTime.value = elapsed;
        compMat.uniforms.uVel.value = vel;
        renderer.setRenderTarget(null);
        renderer.render(sComp, postCam);
      } else {
        renderer.autoClear = true;
        renderer.render(scene, camera);
      }
    }
    if (portalOpen) {
      renderer.setRenderTarget(null);
      renderer.autoClear = portalProgress <= 0.001;
      renderer.render(portalScene, portalCam);
    }
  }
  rafId = requestAnimationFrame(tick);

  return {
    particleCount: P_COUNT,
    setChapter(idx, { immediate = false } = {}) {
      clearTimeout(navSnapTimer);
      targetScroll = Math.max(0, Math.min(4, idx));
      if (immediate) { currentScroll = prevScroll = targetScroll; lastChapterEmit = Math.round(targetScroll); }
    },
    scrubBy(delta) {
      targetScroll = Math.max(0, Math.min(4, targetScroll + delta));
      clearTimeout(navSnapTimer);
      navSnapTimer = setTimeout(() => { targetScroll = Math.round(targetScroll); }, 165);
    },
    setScroll(val) { clearTimeout(navSnapTimer); targetScroll = Math.max(0, Math.min(4, val)); },
    setRho(val) { rhoTarget = Math.max(20, Math.min(34, val)); },
    setAudioEnergy(e) { audioEnergy = Math.max(0, Math.min(1, e)); },
    setMode(mode, originPx = null) {
      lensTarget = mode === 'physicist' ? 1 : 0;
      if (originPx) compMat.uniforms.uShockOrigin.value.set(originPx.x / window.innerWidth, 1 - originPx.y / window.innerHeight);
      compMat.uniforms.uShockCol.value.set(mode === 'physicist' ? 0xd9a862 : 0x68d4c5);
      if (!reducedMotion) shockT = 0.0;
    },
    enterPortal() {
      if (!portalOpen) return;
      if (reducedMotion) { portalOpen = false; portalProgress = 1; morphPts.visible = false; return; }
      portalAnimating = true; portalProgress = 0.001; morphPts.visible = true;
    },
    replayPortal() {
      portalOpen = true; portalAnimating = false; portalProgress = 0;
      portalMat.uniforms.uPortal.value = 0; portalMat.uniforms.uOpacity.value = 1;
      portalMat.uniforms.uRippleAge.value = 0; morphPts.visible = false;
    },
    replayHeroSplit() { fillHeroTrail(12); },
    setStation(idx) {
      activeStation = Math.max(0, Math.min(3, idx | 0));
      stationGroups.forEach((g, i) => { g.visible = i === activeStation; });
    },
    triggerStationAction() {
      if (activeStation === 0) reseedObsCloud(0);
      else if (activeStation === 1) echoPulseEnergy = 1.25;
      else if (activeStation === 2) { darwinBurst = 1.0; darwinQuanta.forEach(q => { q.t = Math.random() * 0.12; }); }
      else fireWavePulse(0.5, 0.5, 1.2);
    },
    setHorizon(sysKey, norm) {
      const mode = sysKey === 'lorenz63' || sysKey === 'lorenz' ? 0 : (sysKey === 'rossler' ? 1 : 2);
      if (mode !== horizonTo) {
        horizonFrom = horizonTo;
        horizonTo = mode;
        horizonMorph = reducedMotion ? 1.0 : 0.0;
        hMat.uniforms.uFromMode.value = horizonFrom;
        hMat.uniforms.uToMode.value = horizonTo;
        hMat.uniforms.uMorph.value = horizonMorph;
      }
      horizonSliderNorm = Math.max(0, Math.min(1, norm));
    },
    setHeatLevel(level) { heatLevel = Math.max(0, Math.min(1, level)); },
    dispose() {
      cancelAnimationFrame(rafId); clearTimeout(navSnapTimer); clearTimeout(resizeTimer);
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp); window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('dblclick', onDbl);
      canvas.removeEventListener('webglcontextlost', onCtxLost); canvas.removeEventListener('webglcontextrestored', onCtxRestored);
      if (videoEl) videoEl.removeEventListener('loadeddata', attachVideo);
      [rtScene, rtBright, ...rtDown, ...rtUp, rtWaveA, rtWaveB, envRT].forEach(rt => rt?.dispose());
      [dotSprite, cylMaps.roughnessMap, cylMaps.bumpMap, planeMaps.roughnessMap, planeMaps.bumpMap, waferMap, plateLabel, posterTex].forEach(t => t?.dispose());
      if (videoTex && videoTex !== posterTex) videoTex.dispose();
      const sG = new Set(), sM = new Set();
      [scene, portalScene, waveScene, sBright, sDown, sUp, sComp].forEach(sc => sc.traverse(o => {
        if (o.geometry && !sG.has(o.geometry)) { sG.add(o.geometry); o.geometry.dispose(); }
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (!sM.has(m)) { sM.add(m); m.dispose(); } });
      }));
      renderer.dispose();
    },
  };
}
