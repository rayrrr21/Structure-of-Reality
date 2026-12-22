// v8-easter.js — "QUANTUM ROVER" — 3D WebGL2 Toybox on the Bouncing Fabric of Reality!
// Powered by standalone Three.js r170 (zero extra bytes). Triggers: click gold .brand-dot 5×,
// type "DRIVE" / "RENDER", or Konami code (↑↑↓↓←→←→BA). Mobile touch-pad + PNG score card included!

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

  // Lazy 3D engine refs (created only when easter egg opens; cleanly disposed on exit!)
  let renderer = null, scene = null, camera = null, roverGrp = null, bodyTilt = null;
  let wheels = [], frontPivots = [], flameL = null, flameR = null;
  let fabGeo = null, fabPos = null, fabCol = null, gridZ = null, gridV = null, gridHeat = null;
  let bitMeshes = [], wellMeshes = [], holeMeshes = [], sparks = [], meteor = null;
  let sparkGeo = null, sparkPos = null, sparkCol = null;
  let trailPos = null, trailGeo = null, trailRing = 0;
  let elBits = null, elTax = null, elAir = null, elCombo = null, elToast = null, elScoreBtn = null;
  const keys = new Set();

  const GX = 56, GY = 38, FW = 44, FD = 30, HALF_X = FW * 0.5 - 1.8, HALF_Z = FD * 0.5 - 1.8;
  const MAX_SPARKS = 260, TRAIL_N = 64;
  const rover = { x: 0, z: 4, vx: 0, vz: 0, yaw: -0.55, y: 1.2, vy: 0, spin: 0, air: false, steer: 0 };
  let bitsCollected = 0, combo = 0, comboTimer = 0, maxAir = 0, shake = 0, toastTimer = 0, lastMs = 0, elapsed = 0;
  let boostEnergy = 1.0, overlocked = false;

  function ensureStyles() {
    if (injected) return;
    injected = true;
    const st = document.createElement('style');
    st.textContent = `
      .sor-rover-wrap {
        position: fixed; inset: 0; z-index: 2000; background: #030406;
        opacity: 0; pointer-events: none; overflow: hidden; touch-action: none; user-select: none;
        transition: opacity 380ms cubic-bezier(0.19, 1, 0.22, 1);
      }
      .sor-rover-wrap.is-open { opacity: 1; pointer-events: auto; }
      .sor-rover-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
      .sor-rover-hud {
        position: absolute; top: 18px; left: 20px; right: 20px;
        display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;
        pointer-events: none; font-family: "JetBrains Mono", monospace;
      }
      .sor-rover-brand {
        background: rgba(5, 7, 11, 0.72); border: 1px solid rgba(217,168,98,0.40);
        backdrop-filter: blur(12px); padding: 10px 16px; border-radius: 4px; pointer-events: auto;
        box-shadow: 0 12px 32px rgba(0,0,0,0.45);
      }
      .sor-rover-kicker { font-size: 10px; letter-spacing: 0.18em; color: #d9a862; }
      .sor-rover-title {
        font-family: "Instrument Serif", Georgia, serif; font-style: italic;
        font-size: 28px; line-height: 1.02; color: #f4efe2; margin-top: 2px;
      }
      .sor-rover-stats { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; pointer-events: auto; }
      .sor-pill {
        background: rgba(5, 7, 11, 0.76); border: 1px solid rgba(240,234,220,0.16);
        backdrop-filter: blur(12px); padding: 8px 12px; border-radius: 4px;
        color: rgba(240,234,220,0.72); font-size: 11px; letter-spacing: 0.06em;
      }
      .sor-pill strong { color: #68d4c5; margin-left: 4px; }
      .sor-pill.gold strong { color: #d9a862; }
      .sor-pill.combo { border-color: rgba(217,168,98,0.55); display: none; }
      .sor-pill.combo.show { display: block; }
      .sor-btn {
        cursor: pointer; background: rgba(217,168,98,0.18); border: 1px solid #d9a862;
        color: #f4efe2; font-family: "JetBrains Mono", monospace; font-size: 11px;
        letter-spacing: 0.08em; padding: 8px 13px; border-radius: 4px; text-transform: uppercase;
        backdrop-filter: blur(8px); transition: background 180ms, color 180ms;
      }
      .sor-btn:hover { background: #d9a862; color: #040507; }
      .sor-btn.ghost { background: rgba(5,7,11,0.7); border-color: rgba(240,234,220,0.24); }
      .sor-btn.ghost:hover { border-color: #68d4c5; color: #68d4c5; background: rgba(104,212,197,0.1); }
      .sor-rover-toast {
        position: absolute; top: 92px; left: 50%; transform: translateX(-50%) scale(0.95);
        font-family: "JetBrains Mono", monospace; font-size: 12px; font-weight: 600;
        letter-spacing: 0.16em; color: #f4efe2;
        background: rgba(5,7,11,0.86); border: 1px solid rgba(217,168,98,0.65);
        padding: 7px 16px; border-radius: 3px; opacity: 0; pointer-events: none;
        box-shadow: 0 0 28px rgba(217,168,98,0.28);
        transition: opacity 220ms, transform 220ms;
      }
      .sor-rover-toast.show { opacity: 1; transform: translateX(-50%) scale(1); }
      .sor-rover-bottom {
        position: absolute; bottom: 18px; left: 20px; right: 20px;
        display: flex; justify-content: space-between; align-items: flex-end; gap: 12px;
        pointer-events: none; font-family: "JetBrains Mono", monospace;
      }
      .sor-hint {
        background: rgba(5,7,11,0.68); border: 1px solid rgba(240,234,220,0.14);
        backdrop-filter: blur(10px); padding: 9px 14px; border-radius: 4px;
        color: rgba(240,234,220,0.76); font-size: 11px;
      }
      .sor-hint kbd {
        background: rgba(217,168,98,0.18); border: 1px solid rgba(217,168,98,0.35);
        padding: 1px 6px; border-radius: 3px; color: #d9a862; font-size: 10px;
      }
      .sor-touch-pad { display: none; gap: 8px; pointer-events: auto; align-items: center; }
      .sor-tbtn {
        width: 50px; height: 50px; border-radius: 50%;
        border: 1px solid rgba(104,212,197,0.55); background: rgba(5,7,11,0.82);
        color: #f4efe2; font-size: 16px; display: grid; place-items: center;
      }
      .sor-tbtn.gold { border-color: #d9a862; color: #d9a862; font-size: 10px; font-weight: 700; width: 58px; }
      @media (pointer: coarse), (max-width: 780px) {
        .sor-touch-pad { display: flex; }
        .sor-hint { display: none; }
        .sor-rover-title { font-size: 22px; }
      }
    `;
    document.head.appendChild(st);
  }

  function showToast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove('show'), 1450);
  }

  function pokeFabric(wx, wz, strength, radius = 2.6) {
    const cx = (wx / FW + 0.5) * (GX - 1);
    const cz = (wz / FD + 0.5) * (GY - 1);
    const r2 = radius * radius;
    const stepX = FW / (GX - 1), stepZ = FD / (GY - 1);
    const rGridX = Math.ceil(radius * 2 / stepX) + 1;
    const rGridZ = Math.ceil(radius * 2 / stepZ) + 1;
    const i0 = Math.max(1, Math.floor(cx - rGridX)), i1 = Math.min(GX - 2, Math.ceil(cx + rGridX));
    const j0 = Math.max(1, Math.floor(cz - rGridZ)), j1 = Math.min(GY - 2, Math.ceil(cz + rGridZ));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = (i - cx) * stepX, dz = (j - cz) * stepZ;
        const d2 = dx * dx + dz * dz;
        if (d2 < r2 * 3.0) {
          const w = Math.exp(-d2 / r2);
          const idx = j * GX + i;
          gridV[idx] += strength * w;
          gridHeat[idx] = Math.min(1.6, gridHeat[idx] + Math.abs(strength) * w * 0.085);
        }
      }
    }
  }

  function sampleFabric(wx, wz) {
    const fx = Math.max(0, Math.min(GX - 1.001, (wx / FW + 0.5) * (GX - 1)));
    const fz = Math.max(0, Math.min(GY - 1.001, (wz / FD + 0.5) * (GY - 1)));
    const i0 = Math.floor(fx), j0 = Math.floor(fz);
    const tx = fx - i0, tz = fz - j0;
    const h00 = gridZ[j0 * GX + i0], h10 = gridZ[j0 * GX + i0 + 1];
    const h01 = gridZ[(j0 + 1) * GX + i0], h11 = gridZ[(j0 + 1) * GX + i0 + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  function spawnBurst(x, y, z, colorHex, count = 28, speed = 8.5) {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      if (sparks.length >= MAX_SPARKS) sparks.shift();
      const a = Math.random() * Math.PI * 2;
      const elev = 0.25 + Math.random() * 0.95;
      const sp = speed * (0.4 + Math.random() * 0.85);
      sparks.push({
        x, y, z,
        vx: Math.cos(a) * sp, vy: elev * sp, vz: Math.sin(a) * sp,
        r: col.r, g: col.g, b: col.b, life: 1.0,
      });
    }
  }

  function dropMeteor() {
    if (meteor?.active) return;
    const tx = (Math.random() - 0.5) * 20;
    const tz = (Math.random() - 0.5) * 12;
    meteor.x = tx; meteor.z = tz; meteor.y = 22; meteor.vy = -12; meteor.active = true;
    meteor.mesh.visible = true;
    onFoley('whoosh', 1.2);
    showToast('INCOMING GRAVITY METEOR!');
  }

  function init3D(canvasEl) {
    renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04060b);
    scene.fog = new THREE.FogExp2(0x04060b, 0.0145);

    camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 260);
    camera.position.set(0, 18, 28);

    // Rich dramatic studio + cosmic aurora lighting
    scene.add(new THREE.AmbientLight(0x1f2b3a, 0.75));
    scene.add(new THREE.HemisphereLight(0x7cc8d6, 0x26150a, 0.65));
    const key = new THREE.DirectionalLight(0xffe0ad, 2.8);
    key.position.set(18, 32, 20);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x68d4c5, 2.1);
    rim.position.set(-22, 14, -20);
    scene.add(rim);

    // Parallax starfield + glowing horizon nebula backdrop
    const sN = 1200, sArr = new Float32Array(sN * 3), sCol = new Float32Array(sN * 3);
    for (let i = 0; i < sN; i++) {
      const r = 60 + Math.random() * 110;
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      sArr[i * 3] = r * Math.sin(ph) * Math.cos(th);
      sArr[i * 3 + 1] = Math.abs(r * Math.cos(ph)) - 12;
      sArr[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      const warm = i % 3 === 0;
      sCol[i * 3] = warm ? 0.96 : 0.62; sCol[i * 3 + 1] = warm ? 0.82 : 0.92; sCol[i * 3 + 2] = warm ? 0.58 : 0.95;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sArr, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.72, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false })));

    // Soft aurora halo ring far underneath the floating spacetime sheet
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(24, 34, 72),
      new THREE.MeshBasicMaterial({ color: 0x16464f, side: THREE.DoubleSide, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    halo.rotation.x = Math.PI / 2; halo.position.y = -7.5;
    scene.add(halo);

    // 1. TRUE 3D BOUNCING SPACETIME FABRIC (56×38 elastic sheet + glowing contour lattice!)
    gridZ = new Float32Array(GX * GY);
    gridV = new Float32Array(GX * GY);
    gridHeat = new Float32Array(GX * GY);
    fabGeo = new THREE.PlaneGeometry(FW, FD, GX - 1, GY - 1);
    fabGeo.rotateX(-Math.PI / 2);
    fabPos = fabGeo.attributes.position.array;
    fabCol = new Float32Array(GX * GY * 3);
    fabGeo.setAttribute('color', new THREE.BufferAttribute(fabCol, 3));

    const fabSurf = new THREE.Mesh(
      fabGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true, metalness: 0.82, roughness: 0.22, side: THREE.DoubleSide,
        transparent: true, opacity: 0.86,
      })
    );
    const fabWire = new THREE.Mesh(
      fabGeo,
      new THREE.MeshBasicMaterial({
        vertexColors: true, wireframe: true, transparent: true, opacity: 0.58,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    fabWire.position.y = 0.03;
    scene.add(fabSurf, fabWire);

    // Sleek glowing perimeter frame bumpers (bounce the rover back!)
    const rimMat = new THREE.MeshBasicMaterial({ color: 0xd9a862, transparent: true, opacity: 0.65 });
    const mkBar = (w, d, x, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26, d), rimMat);
      m.position.set(x, 0.14, z); scene.add(m);
    };
    mkBar(FW, 0.24, 0, -FD / 2); mkBar(FW, 0.24, 0, FD / 2);
    mkBar(0.24, FD, -FW / 2, 0); mkBar(0.24, FD, FW / 2, 0);

    // 2. SCULPTED 3D LORENTZ HYPER-ROVER (Beveled gold body, cryo canopy, steering wheels, thrusters, headlights!)
    roverGrp = new THREE.Group();
    bodyTilt = new THREE.Group();
    roverGrp.add(bodyTilt);
    const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xd9a862, metalness: 0.94, roughness: 0.18, clearcoat: 0.9, clearcoatRoughness: 0.08 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x10141b, metalness: 0.72, roughness: 0.35 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x68d4c5, emissive: 0x26857b, emissiveIntensity: 0.65, metalness: 0.2, roughness: 0.08, clearcoat: 1.0 });
    const glowWhite = new THREE.MeshBasicMaterial({ color: 0xfff0d4 });
    const glowCyan = new THREE.MeshBasicMaterial({ color: 0x7efcf0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending });

    // Lower deck + sculpted hood + cabin + rear aero wing
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 3.3), darkMat);
    deck.position.y = 0.42;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.46, 2.95), goldMat);
    body.position.set(0, 0.72, 0.05);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.46, 1.48), glassMat);
    cabin.position.set(0, 1.08, -0.05);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.10, 0.42), goldMat);
    spoiler.position.set(0, 1.24, 1.42);
    const stL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.42, 0.16), darkMat); stL.position.set(-0.66, 1.02, 1.38);
    const stR = stL.clone(); stR.position.x = 0.66;
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.12), glowWhite); hlL.position.set(-0.56, 0.72, -1.46);
    const hlR = hlL.clone(); hlR.position.x = 0.56;
    // Headlight beam cones extending forward (-Z)
    const beamGeo = new THREE.ConeGeometry(1.4, 7.5, 20, 1, true);
    beamGeo.rotateX(Math.PI / 2); beamGeo.translate(0, 0, -3.75);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe4b5, transparent: true, opacity: 0.10, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(0, 0.66, -1.45);
    // Twin boost thruster flames (+Z)
    const fGeo = new THREE.ConeGeometry(0.24, 1.4, 14);
    fGeo.rotateX(Math.PI / 2); fGeo.translate(0, 0, 0.7);
    flameL = new THREE.Mesh(fGeo, glowCyan); flameL.position.set(-0.46, 0.62, 1.56);
    flameR = new THREE.Mesh(fGeo, glowCyan); flameR.position.set(0.46, 0.62, 1.56);
    bodyTilt.add(deck, body, cabin, spoiler, stL, stR, hlL, hlR, beam, flameL, flameR);

    // 4 chunky rotating wheels with glowing gold rims (front pair steers!)
    wheels = []; frontPivots = [];
    const tireGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.38, 22);
    tireGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.TorusGeometry(0.32, 0.055, 8, 20);
    hubGeo.rotateY(Math.PI / 2);
    [[-1.08, 0.48, -1.04, true], [1.08, 0.48, -1.04, true], [-1.08, 0.48, 1.04, false], [1.08, 0.48, 1.04, false]].forEach(([wx, wy, wz, isFront]) => {
      const piv = new THREE.Group(); piv.position.set(wx, wy, wz);
      const wMesh = new THREE.Mesh(tireGeo, darkMat);
      const hub = new THREE.Mesh(hubGeo, new THREE.MeshBasicMaterial({ color: isFront ? 0x68d4c5 : 0xd9a862 }));
      hub.position.x = wx < 0 ? -0.2 : 0.2;
      wMesh.add(hub); piv.add(wMesh); bodyTilt.add(piv);
      wheels.push(wMesh);
      if (isFront) frontPivots.push(piv);
    });
    scene.add(roverGrp);

    // Golden drift trail ribbon
    trailPos = new Float32Array(TRAIL_N * 3);
    trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    scene.add(new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xf2bd6b, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })));

    // 3. Collectibles: 14 glowing crystal octahedron Landauer Bits
    bitMeshes = [];
    const bitGeo = new THREE.OctahedronGeometry(0.68, 0);
    const bitMat = new THREE.MeshStandardMaterial({ color: 0x68d4c5, emissive: 0x3ed9c4, emissiveIntensity: 1.5, metalness: 0.4, roughness: 0.1 });
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(bitGeo, bitMat);
      m.position.set((Math.random() - 0.5) * (FW - 8), 1.4, (Math.random() - 0.5) * (FD - 8));
      m.userData.phase = Math.random() * Math.PI * 2;
      scene.add(m); bitMeshes.push(m);
    }

    // 4. 3 pulsing golden Gravity Trampoline Portals
    wellMeshes = [];
    [[-10.5, -6.5], [11.0, 5.5], [-0.8, 9.2]].forEach(([x, z]) => {
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.16, 12, 48), new THREE.MeshBasicMaterial({ color: 0xd9a862 }));
      const inner = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.09, 10, 40), new THREE.MeshBasicMaterial({ color: 0xfff0c4, transparent: true, opacity: 0.75 }));
      outer.rotation.x = Math.PI / 2; inner.rotation.x = Math.PI / 2;
      grp.add(outer, inner); grp.position.set(x, 0.16, z);
      scene.add(grp); wellMeshes.push(grp);
    });

    // 5. 2 swirling terracotta >5.43 LT Entropy Potholes
    holeMeshes = [];
    [[-9.5, 7.0], [9.5, -7.2]].forEach(([x, z]) => {
      const grp = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.RingGeometry(0.4, 2.0, 40), new THREE.MeshBasicMaterial({ color: 0xc86452, side: THREE.DoubleSide, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.12, 10, 40), new THREE.MeshBasicMaterial({ color: 0xff7b63 }));
      disc.rotation.x = -Math.PI / 2; ring.rotation.x = Math.PI / 2;
      grp.add(disc, ring); grp.position.set(x, 0.12, z);
      scene.add(grp); holeMeshes.push(grp);
    });

    // 6. Droppable Cosmic Meteor Sphere (press R or Drop Wave!)
    const mMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.65, 2),
      new THREE.MeshStandardMaterial({ color: 0xffd088, emissive: 0xd98a38, emissiveIntensity: 1.8, metalness: 0.8, roughness: 0.15 })
    );
    mMesh.visible = false; scene.add(mMesh);
    meteor = { mesh: mMesh, active: false, x: 0, y: 20, z: 0, vy: 0 };

    // 7. Sparks particle pool
    sparkPos = new Float32Array(MAX_SPARKS * 3); sparkCol = new Float32Array(MAX_SPARKS * 3);
    sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
    scene.add(new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.55, vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })));

    // Initial dramatic landing splash!
    rover.x = 0; rover.z = 2; rover.vx = 0; rover.vz = 0; rover.yaw = -0.45; rover.y = 6.2; rover.vy = -2; rover.spin = 0;
    bitsCollected = 0; combo = 0; maxAir = 0; overlocked = false; sparks.length = 0;
    trailPos.fill(0);
    pokeFabric(0, 0, -24, 3.8);
  }

  function buildOverlay() {
    if (overlayEl) return overlayEl;
    ensureStyles();
    const wrap = document.createElement('div');
    wrap.className = 'sor-rover-wrap';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', 'Quantum Rover 3D — Drive on the bouncing fabric of reality');
    wrap.innerHTML = `
      <canvas class="sor-rover-canvas"></canvas>
      <div class="sor-rover-hud">
        <div class="sor-rover-brand">
          <div class="sor-rover-kicker">SECRET LAB #404 · 3D PLAYABLE</div>
          <div class="sor-rover-title">Quantum Rover</div>
        </div>
        <div class="sor-rover-stats">
          <div class="sor-pill">BITS <strong id="qr-bits">0</strong></div>
          <div class="sor-pill combo" id="qr-combo-pill">COMBO <strong id="qr-combo">×1</strong></div>
          <div class="sor-pill gold">TAX BILL <strong id="qr-tax">0 J</strong></div>
          <div class="sor-pill">MAX AIR <strong id="qr-air">0.0 m</strong></div>
          <button class="sor-btn" type="button" id="qr-meteor">Drop Meteor (R)</button>
          <button class="sor-btn ghost" type="button" id="qr-share">Save Card</button>
          <button class="sor-btn ghost" type="button" id="qr-exit">Exit (Esc)</button>
        </div>
      </div>
      <div class="sor-rover-toast" id="qr-toast">BOUNCE!</div>
      <div class="sor-rover-bottom">
        <div class="sor-hint"><kbd>WASD</kbd>/<kbd>Arrows</kbd> Drive · <kbd>Shift</kbd> Hyper-Boost · <kbd>Space</kbd> Hop · <kbd>R</kbd> Meteor Wave · Hit gold trampolines, dodge red &gt;5.43 LT holes!</div>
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
    elBits = wrap.querySelector('#qr-bits');
    elTax = wrap.querySelector('#qr-tax');
    elAir = wrap.querySelector('#qr-air');
    elCombo = wrap.querySelector('#qr-combo');
    elToast = wrap.querySelector('#qr-toast');
    elScoreBtn = wrap.querySelector('#qr-share');
    wrap.querySelector('#qr-exit').addEventListener('click', closeEgg);
    wrap.querySelector('#qr-meteor').addEventListener('click', dropMeteor);
    elScoreBtn.addEventListener('click', saveScoreCard);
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
    g.fillStyle = '#040507'; g.fillRect(0, 0, 1080, 600);
    g.strokeStyle = 'rgba(217,168,98,0.45)'; g.lineWidth = 3; g.strokeRect(36, 36, 1008, 528);
    g.fillStyle = '#d9a862'; g.font = '600 20px "JetBrains Mono", monospace';
    g.fillText('SECRET LAB #404  ·  THE STRUCTURE OF REALITY', 80, 108);
    g.fillStyle = '#f4efe2'; g.font = 'italic 400 74px "Instrument Serif", Georgia, serif';
    g.fillText('Quantum Rover Joyride', 80, 198);
    g.fillStyle = 'rgba(240,234,220,0.72)'; g.font = '400 28px "JetBrains Mono", monospace';
    g.fillText(`LANDAUER BITS: ${bitsCollected}`, 80, 300);
    g.fillStyle = '#d9a862'; g.fillText(`TAX BILL PAID: ${(bitsCollected * 1.44).toFixed(2)}×10⁻²⁵ J`, 80, 354);
    g.fillStyle = '#68d4c5'; g.fillText(`PEAK FABRIC AIR: ${(maxAir * 1.8).toFixed(1)} m`, 80, 408);
    g.fillStyle = 'rgba(240,234,220,0.52)'; g.font = '400 20px "JetBrains Mono", monospace';
    g.fillText('Find the secret: click the gold dot 3× at rayrrr21.github.io/Structure-of-Reality', 80, 508);
    const a = document.createElement('a'); a.download = 'quantum-rover-score.png'; a.href = c.toDataURL('image/png'); a.click();
    onFoley('lock'); showToast('SCORE CARD SAVED!');
  }

  function step(now) {
    if (!open || !renderer) return;
    rafId = requestAnimationFrame(step);
    const dt = Math.min(0.032, Math.max(0.004, (now - lastMs) * 0.001));
    lastMs = now; elapsed += dt;

    // 1. Update live 3D spring-mass bouncing spacetime fabric!
    const stiff = 26.0, wave = 135.0, damp = 0.974;
    for (let j = 1; j < GY - 1; j++) {
      for (let i = 1; i < GX - 1; i++) {
        const idx = j * GX + i;
        const avg = (gridZ[idx - 1] + gridZ[idx + 1] + gridZ[idx - GX] + gridZ[idx + GX]) * 0.25;
        gridV[idx] = (gridV[idx] + (-stiff * gridZ[idx] + wave * (avg - gridZ[idx])) * dt) * damp;
        gridHeat[idx] *= 0.955;
      }
    }
    for (let i = 0; i < GX * GY; i++) {
      const z = Math.max(-4.2, Math.min(4.2, gridZ[i] + gridV[i] * dt));
      gridZ[i] = z;
      fabPos[i * 3 + 1] = z;
      const h = Math.min(1, gridHeat[i] + Math.abs(z) * 0.24);
      // Obsidian sapphire → Cryo teal → Molten gold → Ivory blackbody crest!
      if (h < 0.42) {
        const t = h / 0.42;
        fabCol[i * 3] = 0.04 + t * 0.24; fabCol[i * 3 + 1] = 0.09 + t * 0.62; fabCol[i * 3 + 2] = 0.16 + t * 0.56;
      } else if (h < 0.78) {
        const t = (h - 0.42) / 0.36;
        fabCol[i * 3] = 0.28 + t * 0.62; fabCol[i * 3 + 1] = 0.71 - t * 0.04; fabCol[i * 3 + 2] = 0.72 - t * 0.42;
      } else {
        const t = (h - 0.78) / 0.22;
        fabCol[i * 3] = 0.90 + t * 0.10; fabCol[i * 3 + 1] = 0.67 + t * 0.28; fabCol[i * 3 + 2] = 0.30 + t * 0.56;
      }
    }
    fabGeo.attributes.position.needsUpdate = true;
    fabGeo.attributes.color.needsUpdate = true;
    fabGeo.computeVertexNormals();

    // 2. Drive 3D Lorentz Hyper-Rover!
    const up = keys.has('ArrowUp') || keys.has('w') || keys.has('W');
    const dn = keys.has('ArrowDown') || keys.has('s') || keys.has('S');
    const lf = keys.has('ArrowLeft') || keys.has('a') || keys.has('A');
    const rt = keys.has('ArrowRight') || keys.has('d') || keys.has('D');
    const boost = keys.has('Shift');
    const jump = keys.has(' ');
    const speed = Math.hypot(rover.vx, rover.vz);
    const steerTarget = (lf ? 1 : 0) - (rt ? 1 : 0);
    rover.steer += (steerTarget - rover.steer) * Math.min(1, dt * 10);
    rover.yaw += rover.steer * 2.55 * dt * (up || dn || speed > 0.8 ? 1 : 0.45);
    const fwdX = -Math.sin(rover.yaw), fwdZ = -Math.cos(rover.yaw);
    const thrust = ((up ? 1 : 0) - (dn ? 0.68 : 0)) * (boost ? 48 : 29);
    rover.vx += fwdX * thrust * dt; rover.vz += fwdZ * thrust * dt;

    // Elastic slope slide + grip
    const hL = sampleFabric(rover.x - 0.9, rover.z), hR = sampleFabric(rover.x + 0.9, rover.z);
    const hD = sampleFabric(rover.x, rover.z - 0.9), hU = sampleFabric(rover.x, rover.z + 0.9);
    rover.vx -= (hR - hL) * 14 * dt; rover.vz -= (hU - hD) * 14 * dt;
    rover.vx *= Math.pow(0.26, dt); rover.vz *= Math.pow(0.26, dt);
    rover.x += rover.vx * dt; rover.z += rover.vz * dt;

    // Elastic bumper walls slingshot you back!
    if (Math.abs(rover.x) > HALF_X) {
      rover.x = Math.sign(rover.x) * HALF_X; rover.vx *= -0.82;
      pokeFabric(rover.x, rover.z, -16, 2.5); spawnBurst(rover.x, rover.y, rover.z, 0xd9a862, 14, 7); onFoley('tick', 0.9);
    }
    if (Math.abs(rover.z) > HALF_Z) {
      rover.z = Math.sign(rover.z) * HALF_Z; rover.vz *= -0.82;
      pokeFabric(rover.x, rover.z, -16, 2.5); spawnBurst(rover.x, rover.y, rover.z, 0xd9a862, 14, 7); onFoley('tick', 0.9);
    }

    const floorY = sampleFabric(rover.x, rover.z);
    if (jump && !rover.air) {
      rover.vy = 14.5; rover.air = true; pokeFabric(rover.x, rover.z, -24, 2.8);
      spawnBurst(rover.x, floorY + 0.4, rover.z, 0x68d4c5, 16, 6); onFoley('latch', 1.3);
    }
    rover.vy -= 28 * dt; rover.y += rover.vy * dt;
    if (rover.y <= floorY + 0.02) {
      if (rover.air && rover.vy < -6) {
        const imp = Math.min(36, Math.abs(rover.vy) * 2.1);
        pokeFabric(rover.x, rover.z, -imp, 3.3);
        shake = Math.min(0.9, Math.abs(rover.vy) * 0.032);
        spawnBurst(rover.x, floorY + 0.3, rover.z, 0xf0be70, 22, 8);
        onFoley('stamp');
      }
      rover.y = floorY + 0.02; rover.vy = 0; rover.air = false;
      pokeFabric(rover.x, rover.z, -(2.4 + speed * (boost ? 1.55 : 0.95)), 2.2);
      if (boost && speed > 4) spawnBurst(rover.x - fwdX * 1.6, rover.y + 0.5, rover.z - fwdZ * 1.6, 0x68d4c5, 2, 5);
    }

    if (rover.spin > 0) rover.spin = Math.max(0, rover.spin - dt * 5.2);
    const heightAbove = Math.max(0, rover.y - floorY);
    if (heightAbove > maxAir) { maxAir = heightAbove; if (elAir) elAir.textContent = `${(maxAir * 1.8).toFixed(1)} m`; }
    if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) { combo = 0; overlayEl?.querySelector('#qr-combo-pill')?.classList.remove('show'); } }

    // Update 3D rover transform, wheel spin, front steer & slope pitch/roll!
    roverGrp.position.set(rover.x, rover.y, rover.z);
    roverGrp.rotation.y = rover.yaw + (rover.spin > 0 ? rover.spin * 4.5 : 0);
    const pitch = Math.atan2(hU - hD, 1.8) * Math.cos(rover.yaw) - Math.atan2(hR - hL, 1.8) * Math.sin(rover.yaw);
    const roll = Math.atan2(hR - hL, 1.8) * Math.cos(rover.yaw) + Math.atan2(hU - hD, 1.8) * Math.sin(rover.yaw);
    bodyTilt.rotation.x += (Math.max(-0.5, Math.min(0.5, -pitch)) - bodyTilt.rotation.x) * Math.min(1, dt * 10);
    bodyTilt.rotation.z += (Math.max(-0.5, Math.min(0.5, -roll)) - bodyTilt.rotation.z) * Math.min(1, dt * 10);
    wheels.forEach(w => { w.rotation.x -= speed * dt * 1.6; });
    frontPivots.forEach(p => { p.rotation.y = rover.steer * 0.42; });
    const fScale = (boost && up) ? (1.2 + Math.sin(elapsed * 40) * 0.35) : (up ? 0.48 : 0.14);
    flameL.scale.z = fScale; flameR.scale.z = fScale;

    // Golden drift trail
    trailPos[trailRing * 3] = rover.x - fwdX * 1.4;
    trailPos[trailRing * 3 + 1] = rover.y + 0.36;
    trailPos[trailRing * 3 + 2] = rover.z - fwdZ * 1.4;
    trailRing = (trailRing + 1) % TRAIL_N;
    trailGeo.attributes.position.needsUpdate = true;

    // Meteor drop!
    if (meteor.active) {
      meteor.vy -= 30 * dt; meteor.y += meteor.vy * dt;
      meteor.mesh.position.set(meteor.x, meteor.y, meteor.z);
      meteor.mesh.rotation.y += dt * 3;
      const mf = sampleFabric(meteor.x, meteor.z);
      if (meteor.y <= mf + 0.8) {
        meteor.active = false; meteor.mesh.visible = false;
        pokeFabric(meteor.x, meteor.z, -48, 4.4);
        shake = 1.1; spawnBurst(meteor.x, mf + 1, meteor.z, 0xffd088, 48, 13);
        onFoley('stamp'); onFoley('lock'); showToast('TSUNAMI WAVE! SURF IT!');
      }
    }

    // Collect Landauer Bits!
    bitMeshes.forEach(bm => {
      const bz = sampleFabric(bm.position.x, bm.position.z);
      bm.position.y = bz + 1.35 + Math.sin(elapsed * 3.4 + bm.userData.phase) * 0.38;
      bm.rotation.y += dt * 2.1; bm.rotation.x += dt * 0.9;
      if (Math.hypot(rover.x - bm.position.x, rover.z - bm.position.z) < 2.25 && heightAbove < 4.5) {
        bitsCollected++; combo++; comboTimer = 3.5;
        spawnBurst(bm.position.x, bm.position.y, bm.position.z, 0x68d4c5, 28, 9);
        pokeFabric(bm.position.x, bm.position.z, -24, 2.9);
        bm.position.x = (Math.random() - 0.5) * (FW - 8);
        bm.position.z = (Math.random() - 0.5) * (FD - 8);
        onFoley('geiger', Math.min(1, bitsCollected / 18));
        if (elBits) elBits.textContent = String(bitsCollected);
        if (elTax) elTax.textContent = `${(bitsCollected * 1.44).toFixed(2)}×10⁻²⁵ J`;
        if (combo >= 2 && elCombo) { elCombo.textContent = `×${combo}`; overlayEl?.querySelector('#qr-combo-pill')?.classList.add('show'); }
        if (bitsCollected === 10 && !overlocked) { overlocked = true; onOverclock(); showToast('10 BITS! ρ=32 LAB OVERCLOCKED!'); }
      }
    });

    // Trampoline portals
    wellMeshes.forEach((wm, i) => {
      wm.position.y = sampleFabric(wm.position.x, wm.position.z) + 0.16;
      wm.children[0].scale.setScalar(1 + Math.sin(elapsed * 4.5 + i) * 0.08);
      wm.children[1].rotation.z -= dt * 2.2;
      if (Math.hypot(rover.x - wm.position.x, rover.z - wm.position.z) < 2.4 && !rover.air) {
        rover.vy = 23.0; rover.air = true; shake = 0.6;
        pokeFabric(wm.position.x, wm.position.z, -42, 3.8);
        spawnBurst(wm.position.x, wm.position.y + 0.6, wm.position.z, 0xd9a862, 36, 12);
        onFoley('lock'); showToast('GRAVITY TRAMPOLINE! HUGE AIR!');
      }
    });

    // Entropy >5.43 LT potholes
    holeMeshes.forEach(hm => {
      hm.position.y = sampleFabric(hm.position.x, hm.position.z) + 0.12;
      hm.rotation.y += dt * 1.8;
      if (Math.hypot(rover.x - hm.position.x, rover.z - hm.position.z) < 2.0 && !rover.air && rover.spin <= 0) {
        rover.spin = 4.6; rover.vy = 11; rover.air = true; rover.vx *= -0.75; rover.vz *= -0.75;
        pokeFabric(hm.position.x, hm.position.z, 34, 3.1);
        spawnBurst(hm.position.x, hm.position.y + 0.5, hm.position.z, 0xc86452, 26, 9);
        onFoley('tear'); showToast('>5.43 LT HOLE · CACHE FLUSHED!');
      }
    });

    // Sparks physics
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.vy -= 18 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.life -= dt * 1.4;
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

    // Silky dynamic 3/4 chase camera (pulls back automatically on huge trampoline jumps!)
    shake *= 0.88;
    const zoom = 1.0 + Math.min(0.65, heightAbove * 0.042) + Math.min(0.22, speed * 0.008);
    const camTx = rover.x - fwdX * 14.5 * zoom + (Math.random() - 0.5) * shake;
    const camTy = rover.y + 10.5 * zoom + (Math.random() - 0.5) * shake;
    const camTz = rover.z - fwdZ * 14.5 * zoom;
    camera.position.x += (camTx - camera.position.x) * Math.min(1, dt * 4.5);
    camera.position.y += (camTy - camera.position.y) * Math.min(1, dt * 4.5);
    camera.position.z += (camTz - camera.position.z) * Math.min(1, dt * 4.5);
    camera.lookAt(rover.x + fwdX * 3.0, rover.y * 0.45 + 0.8, rover.z + fwdZ * 3.0);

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
    renderer = null; scene = null; camera = null;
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
    showToast('WELCOME TO THE 3D FABRIC OF REALITY');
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
