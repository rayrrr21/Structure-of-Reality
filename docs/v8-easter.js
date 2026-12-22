// v8-easter.js — "QUANTUM ROVER: INFINITE COSMOS" — Endless 3D Drive Through the Bouncing Fabric of Reality!
// Triggers: click the topbar gold .brand-dot 3×, type "DRIVE" / "RENDER", or Konami code (↑↑↓↓←→←→BA).
// Seamless scrolling 64×64 elastic spacetime fabric (NO walls!), distant planets & astrolabe arches,
// and an articulated 3D Cosmic Butterfly that flaps its wings sending live ripples in time across the mesh!

import * as THREE from './vendor/three.module.min.js';

export function initEasterEgg({
  onTrigger = () => {},
  onOverclock = () => {},
  onFoley = () => {},
} = {}) {
  let injected = false, open = false, rafId = 0;
  let dotClicks = 0, dotTimer = 0, keyBuf = [], wordBuf = '';
  const KONAMI = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
  let overlayEl = null;

  // Lazy 3D refs (built on open, fully disposed on exit!)
  let renderer = null, scene = null, camera = null, roverGrp = null, bodyTilt = null;
  let wheels = [], frontPivots = [], flameL = null, flameR = null;
  let fabGrp = null, fabGeo = null, fabPos = null, fabCol = null;
  let gridZ = null, gridV = null, gridHeat = null, tmpZ = null, tmpV = null, tmpH = null;
  let gridOX = 0, gridOZ = 0; // integer cell offsets for TRUE infinite seamless scroll!
  let starPoints = null, nebulaGrp = null;
  let bitMeshes = [], wellMeshes = [], holeMeshes = [], archMeshes = [], planetMeshes = [];
  let rippleRings = [], sparks = [], meteor = null;
  let sparkGeo = null, sparkPos = null, sparkCol = null;
  let trailPos = null, trailGeo = null, trailRing = 0;
  let bf = null; // Articulated 3D Cosmic Butterfly!
  let elBits = null, elTax = null, elDist = null, elRipples = null, elCombo = null, elToast = null;
  const keys = new Set();

  // Infinite cosmic fabric grid constants
  const N = 64, SPAN = 128, CELL = SPAN / (N - 1);
  const MAX_SPARKS = 320, TRAIL_N = 76;
  const rover = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, y: 1.4, vy: 0, spin: 0, air: false, steer: 0, warp: 0 };
  let bitsCollected = 0, combo = 0, comboTimer = 0, maxAir = 0, totalDist = 0, timeRipples = 0;
  let shake = 0, toastTimer = 0, lastMs = 0, elapsed = 0, overlocked = false, boostFov = 0;

  function ensureStyles() {
    if (injected) return;
    injected = true;
    const st = document.createElement('style');
    st.textContent = `
      .sor-rover-wrap {
        position: fixed; inset: 0; z-index: 2000; background: #020307;
        opacity: 0; pointer-events: none; overflow: hidden; touch-action: none; user-select: none;
        transition: opacity 420ms cubic-bezier(0.19, 1, 0.22, 1);
      }
      .sor-rover-wrap.is-open { opacity: 1; pointer-events: auto; }
      .sor-rover-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
      .sor-rover-hud {
        position: absolute; top: 16px; left: 18px; right: 18px;
        display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;
        pointer-events: none; font-family: "JetBrains Mono", monospace;
      }
      .sor-rover-brand {
        background: rgba(4, 6, 12, 0.72); border: 1px solid rgba(217,168,98,0.42);
        backdrop-filter: blur(12px); padding: 10px 15px; border-radius: 4px; pointer-events: auto;
        box-shadow: 0 12px 32px rgba(0,0,0,0.48);
      }
      .sor-rover-kicker { font-size: 10px; letter-spacing: 0.18em; color: #d9a862; }
      .sor-rover-title {
        font-family: "Instrument Serif", Georgia, serif; font-style: italic;
        font-size: 27px; line-height: 1.02; color: #f4efe2; margin-top: 2px;
      }
      .sor-rover-stats { display: flex; gap: 7px; flex-wrap: wrap; justify-content: flex-end; pointer-events: auto; }
      .sor-pill {
        background: rgba(4, 6, 12, 0.74); border: 1px solid rgba(240,234,220,0.16);
        backdrop-filter: blur(12px); padding: 7px 11px; border-radius: 4px;
        color: rgba(240,234,220,0.72); font-size: 11px; letter-spacing: 0.05em;
      }
      .sor-pill strong { color: #68d4c5; margin-left: 4px; }
      .sor-pill.gold strong { color: #d9a862; }
      .sor-pill.combo { border-color: rgba(217,168,98,0.65); display: none; }
      .sor-pill.combo.show { display: block; }
      .sor-btn {
        cursor: pointer; background: rgba(217,168,98,0.18); border: 1px solid #d9a862;
        color: #f4efe2; font-family: "JetBrains Mono", monospace; font-size: 10.5px;
        letter-spacing: 0.08em; padding: 7px 11px; border-radius: 4px; text-transform: uppercase;
        backdrop-filter: blur(8px); transition: background 180ms, color 180ms;
      }
      .sor-btn:hover { background: #d9a862; color: #040507; }
      .sor-btn.cyan { background: rgba(104,212,197,0.15); border-color: #68d4c5; color: #9efcf0; }
      .sor-btn.cyan:hover { background: #68d4c5; color: #040507; }
      .sor-btn.ghost { background: rgba(4,6,12,0.72); border-color: rgba(240,234,220,0.24); }
      .sor-btn.ghost:hover { border-color: #f4efe2; color: #f4efe2; }
      .sor-rover-toast {
        position: absolute; top: 94px; left: 50%; transform: translateX(-50%) scale(0.95);
        font-family: "JetBrains Mono", monospace; font-size: 12px; font-weight: 600;
        letter-spacing: 0.16em; color: #f4efe2;
        background: rgba(4,6,12,0.88); border: 1px solid rgba(217,168,98,0.68);
        padding: 7px 16px; border-radius: 3px; opacity: 0; pointer-events: none;
        box-shadow: 0 0 32px rgba(104,212,197,0.24), 0 0 22px rgba(217,168,98,0.24);
        transition: opacity 220ms, transform 220ms;
      }
      .sor-rover-toast.show { opacity: 1; transform: translateX(-50%) scale(1); }
      .sor-rover-bottom {
        position: absolute; bottom: 16px; left: 18px; right: 18px;
        display: flex; justify-content: space-between; align-items: flex-end; gap: 12px;
        pointer-events: none; font-family: "JetBrains Mono", monospace;
      }
      .sor-hint {
        background: rgba(4,6,12,0.68); border: 1px solid rgba(240,234,220,0.14);
        backdrop-filter: blur(10px); padding: 9px 14px; border-radius: 4px;
        color: rgba(240,234,220,0.78); font-size: 11px;
      }
      .sor-hint kbd {
        background: rgba(217,168,98,0.18); border: 1px solid rgba(217,168,98,0.38);
        padding: 1px 6px; border-radius: 3px; color: #d9a862; font-size: 10px;
      }
      .sor-touch-pad { display: none; gap: 8px; pointer-events: auto; align-items: center; }
      .sor-tbtn {
        width: 48px; height: 48px; border-radius: 50%;
        border: 1px solid rgba(104,212,197,0.58); background: rgba(4,6,12,0.84);
        color: #f4efe2; font-size: 16px; display: grid; place-items: center;
      }
      .sor-tbtn.gold { border-color: #d9a862; color: #d9a862; font-size: 10px; font-weight: 700; width: 56px; }
      @media (pointer: coarse), (max-width: 820px) {
        .sor-touch-pad { display: flex; }
        .sor-hint { display: none; }
        .sor-rover-title { font-size: 21px; }
      }
    `;
    document.head.appendChild(st);
  }

  function showToast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove('show'), 1600);
  }

  // Shift infinite 64×64 wave grid cleanly by integer cell deltas (dX, dZ)
  function shiftGrid(dx, dz) {
    if (dx === 0 && dz === 0) return;
    tmpZ.fill(0); tmpV.fill(0); tmpH.fill(0);
    for (let j = 0; j < N; j++) {
      const sj = j + dz;
      if (sj < 0 || sj >= N) continue;
      for (let i = 0; i < N; i++) {
        const si = i + dx;
        if (si < 0 || si >= N) continue;
        const dst = j * N + i, src = sj * N + si;
        tmpZ[dst] = gridZ[src];
        tmpV[dst] = gridV[src];
        tmpH[dst] = gridHeat[src];
      }
    }
    gridZ.set(tmpZ); gridV.set(tmpV); gridHeat.set(tmpH);
    gridOX += dx; gridOZ += dz;
    fabGrp.position.set(gridOX * CELL, 0, gridOZ * CELL);
  }

  function pokeFabric(wx, wz, strength, radius = 3.0) {
    const cx = (wx - gridOX * CELL) / CELL + (N - 1) * 0.5;
    const cz = (wz - gridOZ * CELL) / CELL + (N - 1) * 0.5;
    const r2 = radius * radius;
    const radCells = Math.ceil(radius * 2.2 / CELL) + 1;
    const i0 = Math.max(1, Math.floor(cx - radCells)), i1 = Math.min(N - 2, Math.ceil(cx + radCells));
    const j0 = Math.max(1, Math.floor(cz - radCells)), j1 = Math.min(N - 2, Math.ceil(cz + radCells));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = (i - cx) * CELL, dz = (j - cz) * CELL;
        const d2 = dx * dx + dz * dz;
        if (d2 < r2 * 3.0) {
          const w = Math.exp(-d2 / r2);
          const idx = j * N + i;
          gridV[idx] += strength * w;
          gridHeat[idx] = Math.min(1.8, gridHeat[idx] + Math.abs(strength) * w * 0.08);
        }
      }
    }
  }

  function sampleFabric(wx, wz) {
    const fx = Math.max(0, Math.min(N - 1.001, (wx - gridOX * CELL) / CELL + (N - 1) * 0.5));
    const fz = Math.max(0, Math.min(N - 1.001, (wz - gridOZ * CELL) / CELL + (N - 1) * 0.5));
    const i0 = Math.floor(fx), j0 = Math.floor(fz);
    const tx = fx - i0, tz = fz - j0;
    const h00 = gridZ[j0 * N + i0], h10 = gridZ[j0 * N + i0 + 1];
    const h01 = gridZ[(j0 + 1) * N + i0], h11 = gridZ[(j0 + 1) * N + i0 + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  // Spawn glowing concentric "Ripple in Time" ring across the spacetime mesh!
  function spawnTimeRipple(wx, wz, colorHex = 0x68d4c5, maxR = 24) {
    if (!scene) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.RingGeometry(0.76, 1.0, 48), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(wx, sampleFabric(wx, wz) + 0.18, wz);
    scene.add(m);
    rippleRings.push({ mesh: m, age: 0, maxAge: 2.3, maxR });
  }

  function spawnBurst(x, y, z, colorHex, count = 28, speed = 9.0) {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      if (sparks.length >= MAX_SPARKS) sparks.shift();
      const a = Math.random() * Math.PI * 2, elev = 0.2 + Math.random() * 0.95;
      const sp = speed * (0.4 + Math.random() * 0.85);
      sparks.push({ x, y, z, vx: Math.cos(a) * sp, vy: elev * sp, vz: Math.sin(a) * sp, r: col.r, g: col.g, b: col.b, life: 1.0 });
    }
  }

  // Scatter objects endlessly ahead in the rover's forward cone!
  function recycleAhead(obj, minR = 28, maxR = 66, spread = 2.6) {
    const ang = rover.yaw + (Math.random() - 0.5) * spread;
    const dist = minR + Math.random() * (maxR - minR);
    obj.position.x = rover.x - Math.sin(ang) * dist;
    obj.position.z = rover.z - Math.cos(ang) * dist;
  }

  function summonButterfly() {
    if (!bf) return;
    const fwdX = -Math.sin(rover.yaw), fwdZ = -Math.cos(rover.yaw);
    bf.x = rover.x + fwdX * 18 + (Math.random() - 0.5) * 14;
    bf.z = rover.z + fwdZ * 18 + (Math.random() - 0.5) * 14;
    bf.y = 7.5;
    bf.angle = rover.yaw + (Math.random() - 0.5) * 0.6;
    bf.orbitPhase = Math.random() * Math.PI * 2;
    bf.flapTime = 0;
    onFoley('lock');
    showToast('COSMIC BUTTERFLY · RIPPLING TIME!');
  }

  function dropMeteor() {
    if (meteor?.active) return;
    const fwdX = -Math.sin(rover.yaw), fwdZ = -Math.cos(rover.yaw);
    meteor.x = rover.x + fwdX * 18;
    meteor.z = rover.z + fwdZ * 18;
    meteor.y = 26; meteor.vy = -14; meteor.active = true;
    meteor.mesh.visible = true;
    onFoley('whoosh', 1.2);
    showToast('GRAVITY METEOR INCOMING!');
  }

  // Build articulated luminous 3D Cosmic Butterfly!
  function buildButterfly() {
    const grp = new THREE.Group();
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.bezierCurveTo(0.9, 1.5, 3.2, 2.2, 3.5, 0.8);
    wingShape.bezierCurveTo(3.7, -0.2, 2.3, -0.5, 1.6, -0.4);
    wingShape.bezierCurveTo(2.4, -0.8, 2.6, -2.0, 1.5, -2.2);
    wingShape.bezierCurveTo(0.5, -2.3, 0.1, -1.0, 0, -0.2);
    const wingGeo = new THREE.ShapeGeometry(wingShape, 20);
    wingGeo.rotateX(-Math.PI / 2);

    const wingMatR = new THREE.MeshStandardMaterial({
      color: 0xf4c46e, emissive: 0x58e2d0, emissiveIntensity: 0.72,
      side: THREE.DoubleSide, transparent: true, opacity: 0.9, metalness: 0.5, roughness: 0.2,
    });
    const wingEdgeMat = new THREE.MeshBasicMaterial({ color: 0xfff3d4, wireframe: true, transparent: true, opacity: 0.35 });

    const rPivot = new THREE.Group();
    const rWing = new THREE.Mesh(wingGeo, wingMatR);
    rWing.add(new THREE.Mesh(wingGeo, wingEdgeMat));
    rPivot.add(rWing);

    const lPivot = new THREE.Group();
    const lWing = new THREE.Mesh(wingGeo, wingMatR);
    lWing.scale.x = -1;
    lWing.add(new THREE.Mesh(wingGeo, wingEdgeMat));
    lPivot.add(lWing);

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.08, 2.1, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff2d2 })
    );
    body.rotation.x = Math.PI / 2;
    const aura = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x7efcf0, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending })
    );
    grp.add(rPivot, lPivot, body, aura);
    grp.scale.setScalar(1.35);
    scene.add(grp);
    return { grp, rPivot, lPivot, x: 0, y: 6.2, z: -22, angle: 0, orbitPhase: 0, flapPhase: 0, lastFlapDown: false, flapTime: 0 };
  }

  function init3D(canvasEl) {
    renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050a);
    scene.fog = new THREE.FogExp2(0x03050a, 0.0115);

    camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 460);
    camera.position.set(0, 14, 22);

    scene.add(new THREE.AmbientLight(0x223045, 0.85));
    scene.add(new THREE.HemisphereLight(0x7cc8d6, 0x2c170b, 0.72));
    const key = new THREE.DirectionalLight(0xffe0ad, 2.9); key.position.set(24, 40, 26); scene.add(key);
    const rim = new THREE.DirectionalLight(0x68d4c5, 2.3); rim.position.set(-28, 18, -24); scene.add(rim);

    // 1. Massive 3,000-star deep-space sphere anchored softly to rover (infinite parallax!)
    const sN = 3000, sArr = new Float32Array(sN * 3), sCol = new Float32Array(sN * 3);
    for (let i = 0; i < sN; i++) {
      const r = 95 + Math.random() * 210;
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      sArr[i * 3] = r * Math.sin(ph) * Math.cos(th);
      sArr[i * 3 + 1] = Math.abs(r * Math.cos(ph)) - 25;
      sArr[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      const t = i % 5;
      sCol[i * 3] = t === 0 ? 1.0 : t === 1 ? 0.56 : 0.90;
      sCol[i * 3 + 1] = t === 0 ? 0.82 : t === 1 ? 0.94 : 0.92;
      sCol[i * 3 + 2] = t === 0 ? 0.50 : t === 1 ? 0.98 : 1.0;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sArr, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
    starPoints = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.92, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
    scene.add(starPoints);

    // Distant Aurora Ribbons & Ringed Cosmic Planets (follow rover slowly for infinite horizon awe!)
    nebulaGrp = new THREE.Group();
    const auroraMatA = new THREE.MeshBasicMaterial({ color: 0x20848a, side: THREE.DoubleSide, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false });
    const auroraMatB = new THREE.MeshBasicMaterial({ color: 0xb87638, side: THREE.DoubleSide, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let k = 0; k < 2; k++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(135 + k * 28, 10 + k * 4, 8, 96, Math.PI), k === 0 ? auroraMatA : auroraMatB);
      arc.position.set(0, -10 + k * 22, -60 - k * 40);
      arc.rotation.set(0.32 + k * 0.18, k * 0.65, k * 0.25);
      nebulaGrp.add(arc);
    }
    planetMeshes = [];
    [
      { x: -120, y: 46, z: -175, r: 22, col: 0xd9a862, ring: true },
      { x: 145,  y: 34, z: -210, r: 16, col: 0x4fb8b2, ring: true },
      { x: -35,  y: 68, z: -250, r: 30, col: 0x1e2b42, ring: false },
    ].forEach(p => {
      const pg = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(p.r, 32, 24),
        new THREE.MeshStandardMaterial({ color: p.col, emissive: p.col, emissiveIntensity: 0.22, metalness: 0.25, roughness: 0.72 })
      );
      pg.add(sphere);
      if (p.ring) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(p.r * 1.38, p.r * 2.15, 64),
          new THREE.MeshBasicMaterial({ color: p.col, side: THREE.DoubleSide, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        ring.rotation.x = Math.PI * 0.42; ring.rotation.y = 0.25; pg.add(ring);
      }
      pg.position.set(p.x, p.y, p.z);
      nebulaGrp.add(pg); planetMeshes.push(pg);
    });
    scene.add(nebulaGrp);

    // 2. ENDLESS 64×64 ELASTIC SPACETIME FABRIC (ZERO walls, seamless cell-scroll!)
    gridZ = new Float32Array(N * N); gridV = new Float32Array(N * N); gridHeat = new Float32Array(N * N);
    tmpZ = new Float32Array(N * N); tmpV = new Float32Array(N * N); tmpH = new Float32Array(N * N);
    gridOX = 0; gridOZ = 0;
    fabGrp = new THREE.Group();
    fabGeo = new THREE.PlaneGeometry(SPAN, SPAN, N - 1, N - 1);
    fabGeo.rotateX(-Math.PI / 2);
    fabPos = fabGeo.attributes.position.array;
    fabCol = new Float32Array(N * N * 3);
    fabGeo.setAttribute('color', new THREE.BufferAttribute(fabCol, 3));
    const fabSurf = new THREE.Mesh(
      fabGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.84, roughness: 0.24, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
    );
    const fabWire = new THREE.Mesh(
      fabGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true, transparent: true, opacity: 0.56, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    fabWire.position.y = 0.04;
    fabGrp.add(fabSurf, fabWire);
    scene.add(fabGrp);

    // 3. SCULPTED 3D LORENTZ HYPER-ROVER
    roverGrp = new THREE.Group(); bodyTilt = new THREE.Group(); roverGrp.add(bodyTilt);
    const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xd9a862, metalness: 0.95, roughness: 0.17, clearcoat: 0.95, clearcoatRoughness: 0.06 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x10141c, metalness: 0.72, roughness: 0.34 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x68d4c5, emissive: 0x2ca396, emissiveIntensity: 0.72, metalness: 0.2, roughness: 0.08, clearcoat: 1.0 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 3.3), darkMat); deck.position.y = 0.42;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.46, 2.95), goldMat); body.position.set(0, 0.72, 0.05);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.46, 1.48), glassMat); cabin.position.set(0, 1.08, -0.05);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.10, 0.44), goldMat); spoiler.position.set(0, 1.24, 1.42);
    const stL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.42, 0.16), darkMat); stL.position.set(-0.66, 1.02, 1.38);
    const stR = stL.clone(); stR.position.x = 0.66;
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff3d4 });
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.12), hlMat); hlL.position.set(-0.56, 0.72, -1.46);
    const hlR = hlL.clone(); hlR.position.x = 0.56;
    const beamGeo = new THREE.ConeGeometry(2.2, 12.0, 20, 1, true); beamGeo.rotateX(Math.PI / 2); beamGeo.translate(0, 0, -6.0);
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffe4b5, transparent: true, opacity: 0.10, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.position.set(0, 0.66, -1.45);
    const fGeo = new THREE.ConeGeometry(0.26, 1.6, 14); fGeo.rotateX(Math.PI / 2); fGeo.translate(0, 0, 0.8);
    const fMat = new THREE.MeshBasicMaterial({ color: 0x7efcf0, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending });
    flameL = new THREE.Mesh(fGeo, fMat); flameL.position.set(-0.46, 0.62, 1.56);
    flameR = new THREE.Mesh(fGeo, fMat); flameR.position.set(0.46, 0.62, 1.56);
    bodyTilt.add(deck, body, cabin, spoiler, stL, stR, hlL, hlR, beam, flameL, flameR);

    wheels = []; frontPivots = [];
    const tireGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.38, 20); tireGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.TorusGeometry(0.32, 0.055, 8, 18); hubGeo.rotateY(Math.PI / 2);
    [[-1.08,0.48,-1.04,true],[1.08,0.48,-1.04,true],[-1.08,0.48,1.04,false],[1.08,0.48,1.04,false]].forEach(([wx,wy,wz,isF]) => {
      const piv = new THREE.Group(); piv.position.set(wx, wy, wz);
      const wm = new THREE.Mesh(tireGeo, darkMat);
      const hb = new THREE.Mesh(hubGeo, new THREE.MeshBasicMaterial({ color: isF ? 0x68d4c5 : 0xd9a862 }));
      hb.position.x = wx < 0 ? -0.2 : 0.2; wm.add(hb); piv.add(wm); bodyTilt.add(piv);
      wheels.push(wm); if (isF) frontPivots.push(piv);
    });
    scene.add(roverGrp);

    trailPos = new Float32Array(TRAIL_N * 3);
    trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    scene.add(new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xf2bd6b, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })));

    // 4. Recycling Cosmic Entities (endlessly spawn ahead of the rover!)
    bitMeshes = [];
    const bitGeo = new THREE.OctahedronGeometry(0.75, 0);
    const bitMat = new THREE.MeshStandardMaterial({ color: 0x68d4c5, emissive: 0x3ed9c4, emissiveIntensity: 1.6, metalness: 0.35, roughness: 0.1 });
    for (let i = 0; i < 22; i++) {
      const m = new THREE.Mesh(bitGeo, bitMat);
      m.position.set((Math.random() - 0.5) * 90, 1.4, (Math.random() - 0.5) * 90);
      m.userData.phase = Math.random() * Math.PI * 2;
      scene.add(m); bitMeshes.push(m);
    }

    wellMeshes = [];
    for (let i = 0; i < 6; i++) {
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.18, 12, 48), new THREE.MeshBasicMaterial({ color: 0xd9a862 }));
      const inner = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.10, 10, 40), new THREE.MeshBasicMaterial({ color: 0xfff0c4, transparent: true, opacity: 0.8 }));
      outer.rotation.x = Math.PI / 2; inner.rotation.x = Math.PI / 2; grp.add(outer, inner);
      const a = (i / 6) * Math.PI * 2, d = 22 + Math.random() * 28;
      grp.position.set(Math.cos(a) * d, 0.18, Math.sin(a) * d);
      scene.add(grp); wellMeshes.push(grp);
    }

    holeMeshes = [];
    for (let i = 0; i < 4; i++) {
      const grp = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.RingGeometry(0.45, 2.3, 40), new THREE.MeshBasicMaterial({ color: 0xc86452, side: THREE.DoubleSide, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.14, 10, 40), new THREE.MeshBasicMaterial({ color: 0xff7b63 }));
      disc.rotation.x = -Math.PI / 2; ring.rotation.x = Math.PI / 2; grp.add(disc, ring);
      const a = (i / 4) * Math.PI * 2 + 0.4, d = 26 + Math.random() * 24;
      grp.position.set(Math.cos(a) * d, 0.14, Math.sin(a) * d);
      scene.add(grp); holeMeshes.push(grp);
    }

    // Giant glowing Warp Astrolabe Arches scattered across the universe (drive through for HYPER-WARP!)
    archMeshes = [];
    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(6.8, 0.24, 12, 56, Math.PI),
        new THREE.MeshBasicMaterial({ color: 0x68d4c5, transparent: true, opacity: 0.82 })
      );
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(7.2, 0.10, 8, 56, Math.PI),
        new THREE.MeshBasicMaterial({ color: 0xd9a862, transparent: true, opacity: 0.55 })
      );
      grp.add(arch, halo);
      grp.position.set((i - 1) * 32, 0, -34 - i * 24);
      grp.rotation.y = (i - 1) * 0.4;
      grp.userData.cd = 0;
      scene.add(grp); archMeshes.push(grp);
    }

    // 5. THE COSMIC BUTTERFLY (flaps wings & sends glowing ripples in time!)
    bf = buildButterfly();
    rippleRings = [];

    // 6. Droppable Gravity Meteor
    const mMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.9, 2),
      new THREE.MeshStandardMaterial({ color: 0xffd088, emissive: 0xd98a38, emissiveIntensity: 1.9, metalness: 0.8, roughness: 0.15 })
    );
    mMesh.visible = false; scene.add(mMesh);
    meteor = { mesh: mMesh, active: false, x: 0, y: 24, z: 0, vy: 0 };

    // 7. Sparks particle pool
    sparkPos = new Float32Array(MAX_SPARKS * 3); sparkCol = new Float32Array(MAX_SPARKS * 3);
    sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
    scene.add(new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.62, vertexColors: true, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false })));

    // Reset stats + dramatic opening drop right in front of the butterfly!
    rover.x = 0; rover.z = 0; rover.vx = 0; rover.vz = 0; rover.yaw = 0; rover.y = 7.0; rover.vy = -2; rover.spin = 0; rover.warp = 0;
    bitsCollected = 0; combo = 0; maxAir = 0; totalDist = 0; timeRipples = 0; overlocked = false; sparks.length = 0;
    trailPos.fill(0);
    pokeFabric(0, 0, -28, 4.4);
    spawnTimeRipple(0, -18, 0xd9a862, 26);
  }

  function buildOverlay() {
    if (overlayEl) return overlayEl;
    ensureStyles();
    const wrap = document.createElement('div');
    wrap.className = 'sor-rover-wrap';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', 'Quantum Rover — Endless drive across the cosmic fabric of reality');
    wrap.innerHTML = `
      <canvas class="sor-rover-canvas"></canvas>
      <div class="sor-rover-hud">
        <div class="sor-rover-brand">
          <div class="sor-rover-kicker">SECRET LAB #404 · INFINITE COSMOS</div>
          <div class="sor-rover-title">Quantum Rover</div>
        </div>
        <div class="sor-rover-stats">
          <div class="sor-pill">DIST <strong id="qr-dist">0 m</strong></div>
          <div class="sor-pill">BITS <strong id="qr-bits">0</strong></div>
          <div class="sor-pill combo" id="qr-combo-pill">COMBO <strong id="qr-combo">×1</strong></div>
          <div class="sor-pill gold">RIPPLES <strong id="qr-rip">0</strong></div>
          <div class="sor-pill gold">TAX <strong id="qr-tax">0 J</strong></div>
          <button class="sor-btn cyan" type="button" id="qr-bf">Butterfly (B)</button>
          <button class="sor-btn" type="button" id="qr-meteor">Meteor (R)</button>
          <button class="sor-btn ghost" type="button" id="qr-share">Save Card</button>
          <button class="sor-btn ghost" type="button" id="qr-exit">Exit (Esc)</button>
        </div>
      </div>
      <div class="sor-rover-toast" id="qr-toast">ENDLESS FABRIC</div>
      <div class="sor-rover-bottom">
        <div class="sor-hint"><kbd>WASD</kbd>/<kbd>Arrows</kbd> Drive forever · <kbd>Shift</kbd> Boost · <kbd>Space</kbd> Hop · <kbd>B</kbd> Summon Butterfly · <kbd>R</kbd> Meteor Wave · Drive through cyan Warp Arches!</div>
        <div class="sor-touch-pad">
          <button class="sor-tbtn" data-k="ArrowLeft">◀</button>
          <button class="sor-tbtn" data-k="ArrowUp">▲</button>
          <button class="sor-tbtn" data-k="ArrowDown">▼</button>
          <button class="sor-tbtn" data-k="ArrowRight">▶</button>
          <button class="sor-tbtn gold" data-k=" ">HOP</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    elBits = wrap.querySelector('#qr-bits'); elTax = wrap.querySelector('#qr-tax');
    elDist = wrap.querySelector('#qr-dist'); elRipples = wrap.querySelector('#qr-rip');
    elCombo = wrap.querySelector('#qr-combo'); elToast = wrap.querySelector('#qr-toast');
    wrap.querySelector('#qr-exit').addEventListener('click', closeEgg);
    wrap.querySelector('#qr-meteor').addEventListener('click', dropMeteor);
    wrap.querySelector('#qr-bf').addEventListener('click', summonButterfly);
    wrap.querySelector('#qr-share').addEventListener('click', saveScoreCard);
    wrap.querySelectorAll('.sor-tbtn').forEach(btn => {
      const k = btn.dataset.k;
      btn.addEventListener('pointerdown', e => { e.preventDefault(); keys.add(k); });
      const clr = () => keys.delete(k);
      btn.addEventListener('pointerup', clr); btn.addEventListener('pointercancel', clr); btn.addEventListener('pointerleave', clr);
    });
    overlayEl = wrap;
    return wrap;
  }

  function saveScoreCard() {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 600;
    const g = c.getContext('2d');
    g.fillStyle = '#03050a'; g.fillRect(0, 0, 1080, 600);
    g.strokeStyle = 'rgba(217,168,98,0.5)'; g.lineWidth = 3; g.strokeRect(36, 36, 1008, 528);
    g.fillStyle = '#d9a862'; g.font = '600 20px "JetBrains Mono", monospace';
    g.fillText('SECRET LAB #404  ·  INFINITE COSMOS', 80, 108);
    g.fillStyle = '#f4efe2'; g.font = 'italic 400 72px "Instrument Serif", Georgia, serif';
    g.fillText('Quantum Rover Voyage', 80, 196);
    g.fillStyle = '#68d4c5'; g.font = '400 27px "JetBrains Mono", monospace';
    g.fillText(`DISTANCE DRIVEN: ${Math.round(totalDist).toLocaleString()} m`, 80, 290);
    g.fillStyle = '#f4efe2'; g.fillText(`LANDAUER BITS: ${bitsCollected}   ·   TIME RIPPLES: ${timeRipples}`, 80, 344);
    g.fillStyle = '#d9a862'; g.fillText(`RENDER TAX BILL: ${(bitsCollected * 1.44).toFixed(2)}×10⁻²⁵ J   ·   MAX AIR: ${(maxAir * 1.8).toFixed(1)} m`, 80, 398);
    g.fillStyle = 'rgba(240,234,220,0.52)'; g.font = '400 20px "JetBrains Mono", monospace';
    g.fillText('Find it: click the gold dot 3× at rayrrr21.github.io/Structure-of-Reality', 80, 508);
    const a = document.createElement('a'); a.download = 'quantum-rover-voyage.png'; a.href = c.toDataURL('image/png'); a.click();
    onFoley('lock'); showToast('VOYAGE CARD SAVED!');
  }

  function step(now) {
    if (!open || !renderer) return;
    rafId = requestAnimationFrame(step);
    const dt = Math.min(0.032, Math.max(0.004, (now - lastMs) * 0.001));
    lastMs = now; elapsed += dt;

    // 1. Shift endless fabric grid cleanly to stay centered on the rover (ZERO walls!)
    const dxCell = Math.round((rover.x - gridOX * CELL) / CELL);
    const dzCell = Math.round((rover.z - gridOZ * CELL) / CELL);
    if (Math.abs(dxCell) >= 1 || Math.abs(dzCell) >= 1) shiftGrid(dxCell, dzCell);

    // 2. Elastic wave PDE + horizon fade into deep space!
    const stiff = 22.0, wave = 128.0, damp = 0.976;
    for (let j = 1; j < N - 1; j++) {
      for (let i = 1; i < N - 1; i++) {
        const idx = j * N + i;
        const avg = (gridZ[idx - 1] + gridZ[idx + 1] + gridZ[idx - N] + gridZ[idx + N]) * 0.25;
        gridV[idx] = (gridV[idx] + (-stiff * gridZ[idx] + wave * (avg - gridZ[idx])) * dt) * damp;
        gridHeat[idx] *= 0.955;
      }
    }
    const halfSpan = SPAN * 0.5;
    for (let j = 0; j < N; j++) {
      const lz = (j / (N - 1) - 0.5) * SPAN;
      for (let i = 0; i < N; i++) {
        const lx = (i / (N - 1) - 0.5) * SPAN;
        const idx = j * N + i;
        const z = Math.max(-4.8, Math.min(4.8, gridZ[idx] + gridV[idx] * dt));
        gridZ[idx] = z; fabPos[idx * 3 + 1] = z;
        const edgeFade = Math.max(0, 1 - Math.max(0, (Math.hypot(lx, lz) - halfSpan * 0.58) / (halfSpan * 0.42)));
        const h = Math.min(1, gridHeat[idx] + Math.abs(z) * 0.24);
        if (h < 0.42) {
          const t = h / 0.42;
          fabCol[idx * 3] = (0.04 + t * 0.22) * edgeFade;
          fabCol[idx * 3 + 1] = (0.09 + t * 0.62) * edgeFade;
          fabCol[idx * 3 + 2] = (0.17 + t * 0.58) * edgeFade;
        } else if (h < 0.78) {
          const t = (h - 0.42) / 0.36;
          fabCol[idx * 3] = (0.26 + t * 0.66) * edgeFade;
          fabCol[idx * 3 + 1] = (0.71 - t * 0.04) * edgeFade;
          fabCol[idx * 3 + 2] = (0.75 - t * 0.44) * edgeFade;
        } else {
          const t = (h - 0.78) / 0.22;
          fabCol[idx * 3] = (0.92 + t * 0.08) * edgeFade;
          fabCol[idx * 3 + 1] = (0.67 + t * 0.28) * edgeFade;
          fabCol[idx * 3 + 2] = (0.31 + t * 0.58) * edgeFade;
        }
      }
    }
    fabGeo.attributes.position.needsUpdate = true;
    fabGeo.attributes.color.needsUpdate = true;
    fabGeo.computeVertexNormals();

    // 3. Drive 3D Lorentz Hyper-Rover anywhere across infinity!
    const up = keys.has('ArrowUp') || keys.has('w') || keys.has('W');
    const dn = keys.has('ArrowDown') || keys.has('s') || keys.has('S');
    const lf = keys.has('ArrowLeft') || keys.has('a') || keys.has('A');
    const rt = keys.has('ArrowRight') || keys.has('d') || keys.has('D');
    const boost = keys.has('Shift') || rover.warp > 0;
    const jump = keys.has(' ');
    if (rover.warp > 0) rover.warp = Math.max(0, rover.warp - dt);

    const speed = Math.hypot(rover.vx, rover.vz);
    const steerT = (lf ? 1 : 0) - (rt ? 1 : 0);
    rover.steer += (steerT - rover.steer) * Math.min(1, dt * 10);
    rover.yaw += rover.steer * 2.45 * dt * (up || dn || speed > 0.8 ? 1 : 0.45);
    const fwdX = -Math.sin(rover.yaw), fwdZ = -Math.cos(rover.yaw);
    const thrust = ((up ? 1 : 0) - (dn ? 0.65 : 0) + (rover.warp > 0 ? 0.85 : 0)) * (boost ? 56 : 33);
    rover.vx += fwdX * thrust * dt; rover.vz += fwdZ * thrust * dt;
    const hL = sampleFabric(rover.x - 0.9, rover.z), hR = sampleFabric(rover.x + 0.9, rover.z);
    const hD = sampleFabric(rover.x, rover.z - 0.9), hU = sampleFabric(rover.x, rover.z + 0.9);
    rover.vx -= (hR - hL) * 14 * dt; rover.vz -= (hU - hD) * 14 * dt;
    rover.vx *= Math.pow(0.28, dt); rover.vz *= Math.pow(0.28, dt);
    rover.x += rover.vx * dt; rover.z += rover.vz * dt;
    totalDist += speed * dt * 0.8;
    if (elDist) elDist.textContent = `${Math.round(totalDist).toLocaleString()} m`;

    // Stars & distant ringed planets follow rover position for infinite horizon depth!
    starPoints.position.set(rover.x, 0, rover.z);
    nebulaGrp.position.set(rover.x, 0, rover.z);
    planetMeshes.forEach((p, i) => { p.rotation.y += dt * (0.04 + i * 0.015); });

    const floorY = sampleFabric(rover.x, rover.z);
    if (jump && !rover.air) {
      rover.vy = 15.5; rover.air = true; pokeFabric(rover.x, rover.z, -24, 3.0);
      spawnBurst(rover.x, floorY + 0.4, rover.z, 0x68d4c5, 16, 6); onFoley('latch', 1.3);
    }
    rover.vy -= 27 * dt; rover.y += rover.vy * dt;
    if (rover.y <= floorY + 0.02) {
      if (rover.air && rover.vy < -6) {
        pokeFabric(rover.x, rover.z, -Math.min(38, Math.abs(rover.vy) * 2.2), 3.6);
        shake = Math.min(0.95, Math.abs(rover.vy) * 0.032);
        spawnTimeRipple(rover.x, rover.z, 0xd9a862, 18);
        spawnBurst(rover.x, floorY + 0.3, rover.z, 0xf0be70, 24, 8.5);
        onFoley('stamp');
      }
      rover.y = floorY + 0.02; rover.vy = 0; rover.air = false;
      pokeFabric(rover.x, rover.z, -(2.6 + speed * (boost ? 1.45 : 0.9)), 2.4);
      if (boost && speed > 5) spawnBurst(rover.x - fwdX * 1.6, rover.y + 0.5, rover.z - fwdZ * 1.6, 0x68d4c5, 2, 5.5);
    }

    if (rover.spin > 0) rover.spin = Math.max(0, rover.spin - dt * 5.2);
    const heightAbove = Math.max(0, rover.y - floorY);
    if (heightAbove > maxAir) maxAir = heightAbove;
    if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) { combo = 0; overlayEl?.querySelector('#qr-combo-pill')?.classList.remove('show'); } }

    roverGrp.position.set(rover.x, rover.y, rover.z);
    roverGrp.rotation.y = rover.yaw + (rover.spin > 0 ? rover.spin * 4.5 : 0);
    const pitch = Math.atan2(hU - hD, 1.8) * Math.cos(rover.yaw) - Math.atan2(hR - hL, 1.8) * Math.sin(rover.yaw);
    const roll = Math.atan2(hR - hL, 1.8) * Math.cos(rover.yaw) + Math.atan2(hU - hD, 1.8) * Math.sin(rover.yaw);
    bodyTilt.rotation.x += (Math.max(-0.5, Math.min(0.5, -pitch)) - bodyTilt.rotation.x) * Math.min(1, dt * 10);
    bodyTilt.rotation.z += (Math.max(-0.5, Math.min(0.5, -roll)) - bodyTilt.rotation.z) * Math.min(1, dt * 10);
    wheels.forEach(w => { w.rotation.x -= speed * dt * 1.6; });
    frontPivots.forEach(p => { p.rotation.y = rover.steer * 0.42; });
    const fScale = (boost && (up || rover.warp > 0)) ? (1.4 + Math.sin(elapsed * 42) * 0.4) : (up ? 0.55 : 0.14);
    flameL.scale.z = fScale; flameR.scale.z = fScale;

    trailPos[trailRing * 3] = rover.x - fwdX * 1.4;
    trailPos[trailRing * 3 + 1] = rover.y + 0.36;
    trailPos[trailRing * 3 + 2] = rover.z - fwdZ * 1.4;
    trailRing = (trailRing + 1) % TRAIL_N;
    trailGeo.attributes.position.needsUpdate = true;

    // 4. THE COSMIC BUTTERFLY — gracefully orbits ahead & flaps ripples in time!
    bf.orbitPhase += dt * 0.52;
    bf.flapPhase += dt * 4.6;
    const tgtX = rover.x + fwdX * 18 + Math.cos(bf.orbitPhase) * 16;
    const tgtZ = rover.z + fwdZ * 18 + Math.sin(bf.orbitPhase * 1.3) * 14;
    const dxB = tgtX - bf.x, dzB = tgtZ - bf.z;
    bf.x += dxB * Math.min(1, dt * 1.25);
    bf.z += dzB * Math.min(1, dt * 1.25);
    bf.y = 5.4 + Math.sin(bf.flapPhase) * 1.45 + Math.sin(elapsed * 1.4) * 0.6;
    bf.angle = Math.atan2(-dxB, -dzB);
    const wingAng = Math.sin(bf.flapPhase) * 0.92;
    bf.rPivot.rotation.z = wingAng;
    bf.lPivot.rotation.z = -wingAng;
    bf.grp.position.set(bf.x, bf.y, bf.z);
    bf.grp.rotation.y = bf.angle;
    // Detect exact downstroke bottom -> strike the fabric of time!
    const isDown = Math.sin(bf.flapPhase) < -0.78;
    if (isDown && !bf.lastFlapDown) {
      timeRipples++;
      pokeFabric(bf.x, bf.z, -20, 4.6);
      spawnTimeRipple(bf.x, bf.z, timeRipples % 2 ? 0x68d4c5 : 0xd9a862, 28);
      spawnBurst(bf.x, bf.y - 0.5, bf.z, 0xf2c879, 8, 4.5);
      if (elRipples) elRipples.textContent = String(timeRipples);
    }
    bf.lastFlapDown = isDown;

    // Update expanding glowing Ripple-in-Time rings!
    for (let i = rippleRings.length - 1; i >= 0; i--) {
      const rr = rippleRings[i];
      rr.age += dt;
      const p = rr.age / rr.maxAge;
      if (p >= 1) {
        scene.remove(rr.mesh); rr.mesh.geometry.dispose(); rr.mesh.material.dispose();
        rippleRings.splice(i, 1);
      } else {
        const s = 1 + (1 - Math.pow(1 - p, 2.2)) * rr.maxR;
        rr.mesh.scale.set(s, s, 1);
        rr.mesh.material.opacity = (1 - p) * 0.72;
      }
    }

    // Meteor drop
    if (meteor.active) {
      meteor.vy -= 30 * dt; meteor.y += meteor.vy * dt;
      meteor.mesh.position.set(meteor.x, meteor.y, meteor.z); meteor.mesh.rotation.y += dt * 3;
      const mf = sampleFabric(meteor.x, meteor.z);
      if (meteor.y <= mf + 0.8) {
        meteor.active = false; meteor.mesh.visible = false;
        pokeFabric(meteor.x, meteor.z, -52, 5.2);
        spawnTimeRipple(meteor.x, meteor.z, 0xffd088, 36);
        shake = 1.2; spawnBurst(meteor.x, mf + 1, meteor.z, 0xffd088, 54, 14);
        onFoley('stamp'); onFoley('lock'); showToast('TSUNAMI WAVE! SURF IT!');
      }
    }

    // Recycle & collect Landauer Bits across the infinite universe
    bitMeshes.forEach(bm => {
      if (Math.hypot(bm.position.x - rover.x, bm.position.z - rover.z) > 76) recycleAhead(bm, 24, 62, 2.8);
      bm.position.y = sampleFabric(bm.position.x, bm.position.z) + 1.4 + Math.sin(elapsed * 3.4 + bm.userData.phase) * 0.4;
      bm.rotation.y += dt * 2.1; bm.rotation.x += dt * 0.9;
      if (Math.hypot(rover.x - bm.position.x, rover.z - bm.position.z) < 2.4 && heightAbove < 5.0) {
        bitsCollected++; combo++; comboTimer = 3.6;
        spawnBurst(bm.position.x, bm.position.y, bm.position.z, 0x68d4c5, 28, 9);
        pokeFabric(bm.position.x, bm.position.z, -24, 3.0);
        recycleAhead(bm, 20, 58, 2.2);
        onFoley('geiger', Math.min(1, bitsCollected / 18));
        if (elBits) elBits.textContent = String(bitsCollected);
        if (elTax) elTax.textContent = `${(bitsCollected * 1.44).toFixed(2)}×10⁻²⁵ J`;
        if (combo >= 2 && elCombo) { elCombo.textContent = `×${combo}`; overlayEl?.querySelector('#qr-combo-pill')?.classList.add('show'); }
        if (bitsCollected === 10 && !overlocked) { overlocked = true; onOverclock(); showToast('10 BITS! ρ=32 LAB OVERCLOCKED!'); }
      }
    });

    // Trampoline gravity portals
    wellMeshes.forEach((wm, i) => {
      if (Math.hypot(wm.position.x - rover.x, wm.position.z - rover.z) > 78) recycleAhead(wm, 28, 66, 2.6);
      wm.position.y = sampleFabric(wm.position.x, wm.position.z) + 0.18;
      wm.children[0].scale.setScalar(1 + Math.sin(elapsed * 4.5 + i) * 0.09);
      wm.children[1].rotation.z -= dt * 2.4;
      if (Math.hypot(rover.x - wm.position.x, rover.z - wm.position.z) < 2.75 && !rover.air) {
        rover.vy = 24.5; rover.air = true; shake = 0.65;
        pokeFabric(wm.position.x, wm.position.z, -44, 4.2);
        spawnTimeRipple(wm.position.x, wm.position.z, 0xd9a862, 24);
        spawnBurst(wm.position.x, wm.position.y + 0.6, wm.position.z, 0xd9a862, 36, 12);
        onFoley('lock'); showToast('GRAVITY TRAMPOLINE! HUGE AIR!');
      }
    });

    // Red >5.43 LT entropy vortexes
    holeMeshes.forEach(hm => {
      if (Math.hypot(hm.position.x - rover.x, hm.position.z - rover.z) > 78) recycleAhead(hm, 26, 66, 2.8);
      hm.position.y = sampleFabric(hm.position.x, hm.position.z) + 0.14;
      hm.rotation.y += dt * 1.9;
      if (Math.hypot(rover.x - hm.position.x, rover.z - hm.position.z) < 2.25 && !rover.air && rover.spin <= 0) {
        rover.spin = 4.6; rover.vy = 11.5; rover.air = true; rover.vx *= -0.7; rover.vz *= -0.7;
        pokeFabric(hm.position.x, hm.position.z, 36, 3.4);
        spawnTimeRipple(hm.position.x, hm.position.z, 0xc86452, 18);
        spawnBurst(hm.position.x, hm.position.y + 0.5, hm.position.z, 0xc86452, 26, 9);
        onFoley('tear'); showToast('>5.43 LT VORTEX · CACHE FLUSHED!');
      }
    });

    // Giant Warp Astrolabe Arches!
    archMeshes.forEach(am => {
      if (am.userData.cd > 0) am.userData.cd -= dt;
      if (Math.hypot(am.position.x - rover.x, am.position.z - rover.z) > 95) {
        recycleAhead(am, 42, 82, 1.4);
        am.rotation.y = rover.yaw + (Math.random() - 0.5) * 0.5;
      }
      am.position.y = sampleFabric(am.position.x, am.position.z) - 0.2;
      if (am.userData.cd <= 0 && Math.hypot(rover.x - am.position.x, rover.z - am.position.z) < 5.5 && heightAbove < 6.5) {
        am.userData.cd = 3.0; rover.warp = 2.6;
        spawnTimeRipple(am.position.x, am.position.z, 0x7efcf0, 34);
        spawnBurst(rover.x, rover.y + 1.5, rover.z, 0x7efcf0, 34, 13);
        onFoley('enter'); showToast('WARP ARCH · HYPER-BOOST!');
      }
    });

    // Sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.vy -= 18 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.life -= dt * 1.35;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = 0; i < MAX_SPARKS; i++) {
      if (i < sparks.length) {
        const s = sparks[i];
        sparkPos[i * 3] = s.x; sparkPos[i * 3 + 1] = s.y; sparkPos[i * 3 + 2] = s.z;
        sparkCol[i * 3] = s.r * s.life; sparkCol[i * 3 + 1] = s.g * s.life; sparkCol[i * 3 + 2] = s.b * s.life;
      } else { sparkPos[i * 3 + 1] = -999; }
    }
    sparkGeo.attributes.position.needsUpdate = true; sparkGeo.attributes.color.needsUpdate = true;

    // Silky dynamic chase cam with hyper-boost FOV stretch!
    shake *= 0.88;
    boostFov += (((boost && (up || rover.warp > 0)) ? 14 : 0) - boostFov) * Math.min(1, dt * 4.5);
    camera.fov = 52 + boostFov + Math.min(5, heightAbove * 0.3);
    camera.updateProjectionMatrix();
    const zoom = 1.0 + Math.min(0.65, heightAbove * 0.04) + Math.min(0.24, speed * 0.006);
    const camTx = rover.x - fwdX * 15.2 * zoom + (Math.random() - 0.5) * shake;
    const camTy = rover.y + 9.8 * zoom + (Math.random() - 0.5) * shake;
    const camTz = rover.z - fwdZ * 15.2 * zoom;
    camera.position.x += (camTx - camera.position.x) * Math.min(1, dt * 4.8);
    camera.position.y += (camTy - camera.position.y) * Math.min(1, dt * 4.8);
    camera.position.z += (camTz - camera.position.z) * Math.min(1, dt * 4.8);
    camera.lookAt(rover.x + fwdX * 6.5, rover.y * 0.35 + 1.4, rover.z + fwdZ * 6.5);

    renderer.render(scene, camera);
  }

  function dispose3D() {
    if (rafId) cancelAnimationFrame(rafId); rafId = 0;
    if (scene) {
      scene.traverse(o => {
        o.geometry?.dispose?.();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose?.());
      });
    }
    renderer?.dispose?.();
    renderer = null; scene = null; camera = null; bf = null; rippleRings = [];
  }

  const onResize = () => {
    if (!open || !renderer || !camera) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };

  function openEgg(source) {
    if (open) return;
    open = true;
    const el = buildOverlay();
    init3D(el.querySelector('.sor-rover-canvas'));
    el.style.display = 'block';
    el.classList.add('is-open');
    lastMs = performance.now();
    rafId = requestAnimationFrame(step);
    onFoley('enter');
    showToast('ENDLESS COSMOS · WATCH THE BUTTERFLY!');
    onTrigger(source);
  }

  function closeEgg() {
    if (!open) return;
    open = false; keys.clear();
    overlayEl?.classList.remove('is-open');
    if (overlayEl) overlayEl.style.display = 'none';
    dispose3D();
  }

  const onKeyDown = e => {
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (open) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeEgg(); return; }
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); }
      if (e.key === 'r' || e.key === 'R') { e.stopImmediatePropagation(); dropMeteor(); }
      if (e.key === 'b' || e.key === 'B') { e.stopImmediatePropagation(); summonButterfly(); }
      keys.add(e.key); return;
    }
    keyBuf.push(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    if (keyBuf.length > KONAMI.length) keyBuf.shift();
    if (KONAMI.every((k, i) => keyBuf[i] === k)) { keyBuf = []; openEgg('konami'); return; }
    if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
      wordBuf = (wordBuf + e.key.toUpperCase()).slice(-6);
      if (wordBuf.endsWith('DRIVE') || wordBuf === 'RENDER') { wordBuf = ''; openEgg('typed'); }
    }
  };
  const onKeyUp = e => keys.delete(e.key);
  const dot = document.querySelector('.brand-dot');
  const onDotClick = e => {
    e.preventDefault(); e.stopPropagation();
    dotClicks++; clearTimeout(dotTimer);
    onFoley('tick', 0.9 + dotClicks * 0.14);
    if (dotClicks >= 3) { dotClicks = 0; openEgg('gold-dot'); }
    else dotTimer = setTimeout(() => { dotClicks = 0; }, 1600);
  };

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', onResize);
  dot?.addEventListener('click', onDotClick);

  return {
    open: () => openEgg('manual'),
    close: closeEgg,
    dispose() {
      closeEgg(); clearTimeout(dotTimer); clearTimeout(toastTimer);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      dot?.removeEventListener('click', onDotClick);
      overlayEl?.remove();
    },
  };
}
