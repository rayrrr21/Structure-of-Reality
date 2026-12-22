// science-data.js — Single source of truth for Structure of Reality (v8+)
// Author: Rahman R. Richardson | Verified against structure-of-reality-compute & competition CSVs.
// ZERO private Kaggle solution.csv data. Embedded sample trajectories come strictly from public train.csv.

export const META = {
  version: '2.0.0',
  project: 'The Structure of Reality: Quantum Chaos and the Just-In-Time Universe',
  shortTitle: 'Structure of Reality',
  subtitle: 'Why the universe actively encrypts the past, and how reality operates as a thermodynamic rendering engine.',
  author: 'Rahman R. Richardson',
  authorBio: 'U.S. Air Force Retired Veteran, published author, founder of HiFly Aerial, Editor-in-Chief of The Drone Pilot Brief (DPB), and architect of The Structure of Reality Project.',
  date: '2026-12',
  doi: null,
  doiStatus: 'pending_zenodo',
  urls: {
    site: 'https://rayrrr21.github.io/Structure-of-Reality/',
    github: 'https://github.com/rayrrr21/Structure-of-Reality',
    orgSite: 'https://www.structureofreality.org/',
    kaggleArena: 'https://www.kaggle.com/competitions/beyond-the-lyapunov-horizon',
    arenaCloseDate: '2027-02-19',
    nbEks: 'https://www.kaggle.com/code/rayrrrrrr/beyond-the-lyapunov-horizon-eks-baseline',
    nbRp01: 'https://www.kaggle.com/code/rayrrrrrr/rp01-chaos-retrodiction-benchmark',
    nbRp04: 'https://www.kaggle.com/code/rayrrrrrr/rp04-nanobolometer-thermal-ode',
    nbRp0203: 'https://www.kaggle.com/code/rayrrrrrr/rp02-rp03-ibm-quantum-decoherence-and-otoc',
    mediumProfile: 'https://medium.com/@rayrrr',
    mediumPart1: 'https://medium.com/@rayrrr/the-structure-of-reality-quantum-chaos-and-the-just-in-time-universe-091585c61459',
    mediumPart2: 'https://medium.com/@rayrrr/the-cosmological-engine-holographic-bounds-and-the-jit-multiverse-f8d0c2d4e822',
    mediumPart3: 'https://medium.com/@rayrrr/the-experimental-blueprint-measuring-the-universes-render-engine-how-to-crash-a-physics-9611ee1be0b4',
  },
  essays: [
    {
      part: 'Part I',
      title: 'The Structure of Reality: Quantum Chaos and the Just-In-Time Universe',
      url: 'https://medium.com/@rayrrr/the-structure-of-reality-quantum-chaos-and-the-just-in-time-universe-091585c61459',
    },
    {
      part: 'Part II',
      title: 'The Cosmological Engine: Holographic Bounds and the JIT Multiverse',
      url: 'https://medium.com/@rayrrr/the-cosmological-engine-holographic-bounds-and-the-jit-multiverse-f8d0c2d4e822',
    },
    {
      part: 'Part III',
      title: 'The Experimental Blueprint: Measuring the Universe’s Render Engine',
      url: 'https://medium.com/@rayrrr/the-experimental-blueprint-measuring-the-universes-render-engine-how-to-crash-a-physics-9611ee1be0b4',
    },
  ],
};

export const VIEWS = [
  { id: 'overview',    idx: 0, code: '01', label: 'Overview',    shortLabel: 'Overview',    hash: '#overview',    subtitle: 'Chaos & the Just-In-Time thesis' },
  { id: 'observatory', idx: 1, code: '02', label: 'Observatory', shortLabel: 'Observatory', hash: '#observatory', subtitle: 'Four experimental stations · RP01–RP04' },
  { id: 'horizon',     idx: 2, code: '03', label: 'Horizon',     shortLabel: 'Horizon',     hash: '#horizon',     subtitle: 'The folding cliff & public train.csv theatre' },
  { id: 'receipt',     idx: 3, code: '04', label: 'Receipt',     shortLabel: 'Receipt',     hash: '#receipt',     subtitle: '15 mK Landauer Cryo-Till & shot integrator' },
  { id: 'cryolab',     idx: 4, code: '05', label: 'Audit',       shortLabel: 'Audit',       hash: '#audit',       subtitle: 'Full panorama, errata, BibTeX & open arena' },
];

export const OBS_META = [
  {
    id: 'st0', idx: 0, code: 'RP01', tag: 'CLASSICAL CHAOS',
    title: "Lorenz '63 Retrodiction & Bifurcation",
    intuition: 'Twin trajectories start practically identical inside sensor noise. Beyond 3.6–5.4 Lyapunov Times, running time backward explodes like un-shredding paper—the past folds behind an information horizon.',
    equation: 'dx/dt = σ(y − x) · dy/dt = x(ρ − z) − y · dz/dt = xy − βz  |  λ₁ = 0.9056 s⁻¹ · τ_L = 1.1042 s',
    honestyBadge: 'VERIFIED 15-SEED BENCHMARK · LIVE RK4 ILLUSTRATION',
    ctaLabel: 'Reseed Twin Cloud',
    metrics: [
      { k: '3.62 → 5.43 LT', v: '46.7× EKS cliff' },
      { k: '10.87 LT EnKS', v: '4.53× tighter than EKS' },
      { k: 'min eig(P)', v: '> 0 everywhere (Joseph RK4)' },
    ],
  },
  {
    id: 'st1', idx: 1, code: 'RP02', tag: 'QISKIT-AER NOISY SIM',
    title: '4-Qubit Loschmidt Echo / OTOC Proxy',
    intuition: 'Poke one qubit with Z₀, run the scrambling circuit backward, and measure whether the state remembers home. At depth 3, a finite-size echo revival briefly gleams before hitting the Haar floor (1/16 = 0.0625).',
    equation: 'F(d) = P_pert(|0000⟩) / P_unpert(|0000⟩)  |  d = 1..4 → 0.542 · 0.089 · 0.205 · 0.064',
    honestyBadge: 'QISKIT-AER NOISY SIM · 1,024 SHOTS · LIGHT-CONE ILLUSTRATIVE',
    ctaLabel: 'Fire Z₀ Echo Pulse',
    metrics: [
      { k: 'Depth 3 revival', v: 'F(3) = 0.205' },
      { k: 'Depth 4 floor', v: 'F(4) = 0.064 (Haar 0.0625)' },
      { k: 'Gate noise', v: '1Q p=0.001 · 2Q p=0.01' },
    ],
  },
  {
    id: 'st2', idx: 2, code: 'RP03', tag: 'QISKIT-AER NOISY SIM',
    title: '5-Qubit Quantum Darwinism Plateau',
    intuition: 'Reality broadcasts copies of a classical bit across the environment. Grabbing just one of four environment qubits already hands you 91.8% of the classical answer—while the quantum phase stays locked until you own all four.',
    equation: 'I_Z(S : F₁) = 0.916 / 0.998 bits (91.8%)  |  ⟨X⊗⁵⟩ = +0.949  |  I_vN(S : E) = 2.000 bits',
    honestyBadge: 'QISKIT-AER NOISY SIM · 5Q CNOT-FANOUT GHZ · 1,024 SHOTS',
    ctaLabel: 'Broadcast GHZ Copies',
    metrics: [
      { k: '1 / 4 env qubits', v: '91.8% classical info' },
      { k: '4 / 4 env qubits', v: '95.0% Z · 2.0 b quantum' },
      { k: 'GHZ parity', v: '⟨X⊗⁵⟩ = +0.949' },
    ],
  },
  {
    id: 'st3', idx: 3, code: 'RP04', tag: 'STOCHASTIC THERMAL ODE',
    title: '15 mK Nanobolometer Membrane',
    intuition: 'Instead of hammering a qubit with a microwave pulse, connect a silent 15 millikelvin thermometer and wait. Each single bit reset pays a Landauer toll of 1.44×10⁻²⁵ Joules—buried beneath natural jitter until averaged over thousands of cycles.',
    equation: 'Q_min = k_B T₀ ln 2 = 1.4355×10⁻²⁵ J  |  C dT/dt = −G(T − T₀) + P_th(t) + Q_min δ(t)',
    honestyBadge: 'VERIFIED ODE MODEL · WHITE-PHONON FLOOR (NO AMP NOISE)',
    ctaLabel: 'Fire Erasure Pulse',
    metrics: [
      { k: '15 mK vs CMB', v: '181.7× colder' },
      { k: 'C = 10⁻²¹ J/K', v: 'SNR₁ = 0.081 · N₅σ = 3,769' },
      { k: 'CDS vs 1/f drift', v: '9.66× noise reduction' },
    ],
  },
];

export const RP01 = {
  status: 'verified_simulation',
  provenance: 'Kaggle CPU notebook; joint RK4 STM, Joseph-form EKS, EnKS M=64, oracle two-filter PCRB',
  config: { seed: 42, nSeeds: 15, obsNoiseStd: 0.5, processQ: 1e-4, enksM: 64 },
  unitNote: 'EKS/EnKS Mid MSE are per-coordinate; Oracle PCRB tr(J⁻¹) is the trace summed over d coordinates (divide by 3 for per-coord comparison in 3D).',
  systems: {
    lorenz63: {
      key: 'lorenz63',
      label: "Lorenz '63",
      shortLabel: 'Lorenz',
      params: { sigma: 10, rho: 28, beta: 8 / 3 },
      dt: 0.01, tMax: 20, warmup: 30, lambda1: 0.9056, tauL: 1.1042, cliffLt: [3.62, 5.43],
      // [gapFrac, gapLt, eksMse, enksMse, pcrbTr, minEigP]
      rows: [
        [0.02, 0.36, 0.000, 0.000, 5.71e-4, 2.71e-6],
        [0.05, 0.91, 0.000, 0.000, 8.00e-4, 2.73e-6],
        [0.10, 1.81, 0.002, 0.001, 1.47e-3, 2.70e-6],
        [0.15, 2.72, 0.005, 0.001, 1.82e-3, 2.64e-6],
        [0.20, 3.62, 0.007, 0.004, 2.04e-3, 2.46e-6],
        [0.30, 5.43, 0.327, 0.530, 2.20e-3, 2.52e-6],
        [0.40, 7.24, 4.235, 1.444, 2.88e-3, 2.88e-6],
        [0.50, 9.06, 21.834, 9.977, 3.55e-3, 2.76e-6],
        [0.60, 10.87, 67.677, 14.938, 3.83e-3, 1.99e-6],
      ],
    },
    rossler: {
      key: 'rossler',
      label: 'Rössler',
      shortLabel: 'Rössler',
      params: { a: 0.2, b: 0.2, c: 5.7 },
      dt: 0.05, tMax: 200, warmup: 50, lambda1: 0.0714, tauL: 14.0056, cliffLt: [2.86, 4.28],
      rows: [
        [0.02, 0.29, 0.000, 0.000, 1.13e-3, 6.49e-6],
        [0.05, 0.71, 0.001, 0.001, 4.23e-3, 6.49e-6],
        [0.10, 1.43, 0.004, 0.002, 9.23e-3, 6.49e-6],
        [0.20, 2.86, 0.013, 0.029, 1.97e-2, 6.49e-6],
        [0.30, 4.28, 0.407, 0.183, 3.16e-2, 6.49e-6],
        [0.40, 5.71, 0.632, 0.597, 4.03e-2, 6.49e-6],
        [0.50, 7.14, 1.499, 1.166, 4.86e-2, 6.49e-6],
      ],
    },
    dho: {
      key: 'dho',
      label: 'DHO Control (Linear)',
      shortLabel: 'DHO',
      params: { damping: 0.2, k: 1.0 },
      dt: 0.02, tMax: 20, warmup: 0, lambda1: null, tauL: 1.0, cliffLt: null,
      // Verified Part3_Formal_Mathematical_Framework_v2.md rows only
      rows: [
        [0.02, 0.40, 0.000, 0.000, 6.71e-4, 3.01e-4],
        [0.10, 2.00, 0.000, 0.000, 7.38e-4, 3.19e-4],
        [0.30, 6.00, 0.000, 0.000, 8.99e-4, 3.49e-4],
        [0.60, 12.00, 0.000, 0.000, 1.18e-3, 3.86e-4],
      ],
    },
  },
};

export const KAGGLE = {
  masterSeed: 20261221,
  obsNoiseStd: 0.5,
  processQ: 1e-4,
  rows: { train: 216000, test: 135000, scoredGap: 38058, publicGap: 16014, privateGap: 22044 },
  baselines: {
    linearCombined: 1.267988,
    linearPublic: 1.248782,
    linearPrivate: 1.281760,
    eksCombined: 1.1462,
  },
  splits: [
    ['Public',  'lorenz63',       30, 9432, 24.78, 1.236049],
    ['Public',  'rossler',        30, 6582, 17.29, 1.266804],
    ['Private', 'lorenz63',       30, 6730, 17.68, 1.224635],
    ['Private', 'lorenz63_rho32', 30, 7388, 19.41, 1.213082],
    ['Private', 'rossler',        30, 7926, 20.83, 1.387152],
  ],
  normStats: {
    lorenz63: { mean: [-0.143611, -0.147439, 23.500854], std: [7.909264, 9.017757, 8.656694] },
    rossler:  { mean: [0.144707, -0.854498, 0.861535],   std: [5.088642, 4.796302, 2.888744] },
  },
  linearByGap: {
    lorenz63:       [[1.5, 12, 1.2921], [3.0, 13, 1.1460], [4.5, 9, 1.2500], [6.0, 10, 1.1643], [8.0, 13, 1.2342], [10.5, 3, 1.3788]],
    lorenz63_rho32: [[2.0, 12, 1.3052], [4.0, 4, 1.3338], [6.0, 7, 1.0885], [8.5, 7, 1.2235]],
    rossler:        [[1.5, 17, 1.1474], [3.0, 10, 1.4763], [4.5, 8, 1.2846], [6.0, 14, 1.2702], [7.5, 11, 1.4153]],
  },
  // Public train.csv trajectories ONLY (zero private solution.csv leakage)
  publicSampleTrajs: {
  "train_lorenz63_0000": { "source": "train.csv", "gapLt": 4.5, "dt": 0.02, "stride": 5, "gapSteps": [326,574], "truePts": [[-11.96,-15.07,27.7],[-11.98,-8.61,34.87],[-7.25,-2.55,31.02],[-4,-2.27,24.74],[-3.48,-4.01,19.9],[-4.96,-7.41,17.29],[-8.5,-13.06,19.34],[-12.85,-15.66,29.5],[-11.72,-6.86,35.87],[-6.16,-1.35,30.2],[-3.07,-1.58,23.59],[-2.69,-3.24,18.63],[-4.09,-6.4,15.65],[-7.6,-12.4,16.8],[-12.9,-17.38,27.35],[-12.98,-8.11,37.43],[-6.45,-0.33,31.66],[-2.37,-0.17,24.26],[-1.34,-1.18,18.67],[-1.74,-2.67,14.54],[-3.38,-5.91,12.07],[-7.33,-12.96,13.64],[-13.97,-19.89,27.21],[-13.81,-6.81,40.14],[-5.23,2.15,31.91],[-0.47,2.15,23.96],[1.2,2.35,18.46],[2.49,4.17,14.65],[5.04,8.73,13.32],[10.23,16.71,18.92],[15.07,15.66,35.38],[9.93,1.5,36.71],[3.04,-1.52,27.83],[0.34,-1.02,21.16],[-0.5,-1.09,16.22],[-1.18,-2.08,12.54],[-2.62,-4.8,10.16],[-6.16,-11.43,10.84],[-13.23,-20.98,22.96],[-15.51,-9.69,41.53],[-6.02,3.15,33.9],[0.07,3.53,25.23],[2.34,4.03,19.77],[4.29,6.8,16.7],[7.81,12.42,17.9],[12.68,16.58,27.8],[12.56,8.05,36.6],[6.6,1.02,31.3],[2.86,0.88,24.24],[2.06,2.21,18.86],[2.93,4.55,15.16],[5.59,9.47,14.18],[10.85,17.07,20.76],[14.75,13.98,36.21],[9.12,1.2,35.54],[2.94,-1,27.04],[0.68,-0.38,20.61],[0.15,-0.04,15.78],[0.09,0.11,12.09],[0.16,0.29,9.26],[0.39,0.76,7.1],[1.04,2.08,5.53],[2.88,5.84,4.88],[7.95,15.69,8.75],[17.1,24.03,31.8],[12.98,-0.3,43.23],[1.24,-6.7,30.67],[-3.62,-6.44,24.46],[-5.95,-8.25,21.85],[-8.59,-11.49,23.14],[-11.05,-12.45,28.64],[-10.52,-8.14,32.17],[-7.51,-4.6,29.43],[-5.54,-4.62,24.96],[-5.63,-6.67,21.77],[-7.51,-10.15,21.49],[-10.41,-13.05,25.97],[-11.44,-10.38,31.95],[-8.74,-5.23,31.31],[-5.85,-3.94,26.64],[-5.06,-5.34,22.49],[-6.28,-8.39,20.56],[-9.11,-12.41,22.89],[-11.72,-12.81,29.9],[-10.39,-7.03,32.97],[-6.76,-3.63,28.93],[-4.82,-4.1,23.94],[-5.15,-6.45,20.54],[-7.37,-10.46,20.34],[-10.81,-13.99,25.8],[-11.96,-10.46,33.07],[-8.54,-4.29,31.81],[-5.18,-3.07,26.3],[-4.31,-4.57,21.62],[-5.54,-7.74,19.15],[-8.66,-12.53,21.06],[-12.16,-14.25,29.33],[-11.19,-7.35,34.35],[-6.7,-2.68,29.84],[-4.1,-2.9,24.01],[-4.02,-4.97,19.7],[-5.93,-8.86,18.05],[-9.78,-14.23,22],[-12.99,-13.61,32.25],[-10.14,-4.87,34.41],[-5.29,-1.7,28.2],[-3.25,-2.57,22.29],[-3.57,-4.81,18.11],[-5.8,-9.09,16.68],[-10.17,-15.24,21.55],[-13.65,-13.86,33.64],[-9.85,-3.58,34.94],[-4.47,-0.72,27.76],[-2.37,-1.62,21.54],[-2.5,-3.42,17],[-4.26,-6.99,14.52],[-8.31,-13.75,16.86],[-13.84,-17.67,29.81],[-12.32,-5.76,37.96],[-5.21,0.6,30.47],[-1.54,0.35,23.17],[-0.61,-0.33,17.75],[-0.66,-0.99,13.62],[-1.3,-2.32,10.57],[-3.02,-5.7,8.83],[-7.37,-13.79,11.14],[-15.14,-22,28.11],[-14,-4.49,42.13],[-3.74,4.28,31.6],[1.29,4.13,23.94],[3.41,5.34,19.35],[5.87,9.11,17.74],[9.98,14.61,22.09],[13.17,13.51,32.83],[9.94,4.37,34.46],[4.99,1.44,27.92],[3.01,2.37,21.96],[3.33,4.55,17.72],[5.51,8.78,16.11],[9.94,15.24,20.69],[13.86,14.58,33.41],[10.18,3.62,35.53],[4.42,0.35,28.1],[2.08,1.14,21.68],[2,2.64,16.92],[3.36,5.55,13.88],[6.78,11.65,14.42],[12.76,18.7,24.96],[14.17,9.54,38.78],[6.73,-0.7,33.03],[1.66,-1.2,24.9],[0.04,-0.76,19.02],[-0.52,-0.99,14.59],[-1.16,-2.09,11.28],[-2.68,-5.01,9.22],[-6.49,-12.2,10.45],[-13.98,-21.79,24.44],[-15.22,-7.78,42.32],[-5.08,3.91,33.13],[0.73,4,24.81],[2.99,4.83,19.77],[5.23,8.13,17.45],[9.08,13.76,20.36],[13.07,14.95,30.97],[11.02,5.74,35.42],[5.64,1.34,29.26],[3.02,1.88,22.91],[2.93,3.74,18.23],[4.63,7.31,15.74],[8.54,13.65,18.16],[13.5,16.65,30.08],[11.9,5.96,36.96],[5.5,0.24,30.13],[2.19,0.56,23.14],[1.57,1.74,17.89],[2.34,3.74,14.15],[4.66,8.15,12.62],[9.75,16.33,17.53],[15.25,16.93,34.52],[10.58,1.8,37.64]], "obsPts": [[-11.8,-14.74,28.53],[-11.93,-8.5,35.49],[-8,-3.53,31.49],[-4.14,-1.65,24.17],[-3.57,-4.17,19.96],[-3.91,-8.11,17.58],[-8.69,-13.64,19.02],[-13.03,-16.59,30.21],[-10.72,-6.74,35.62],[-6.38,-1.13,30.1],[-3.16,-0.49,22.9],[-3.31,-2.61,18.52],[-4.01,-6.04,14.6],[-6.66,-11.98,16.71],[-12.51,-17.43,27.95],[-12.96,-7.16,38.5],[-5.62,-0.89,30.91],[-1.96,-0.37,24.02],[-0.76,-1.32,18.38],[-1.68,-2.31,14.33],[-3.3,-5.64,11.42],[-7.06,-11.87,13.66],[-14.53,-19.85,26.48],[-13.11,-6.39,40.71],[-4.61,2.11,32.63],[-0.32,2.94,23.4],[1.6,2.36,18.71],[2.18,4.48,14.21],[5.1,8.52,12.98],[9.24,17.18,18.51],[15.11,15.43,35.43],[10.53,2.65,36.11],[2.71,-1.63,28.24],[0.13,-1.46,20.55],[-0.27,-1.41,15.71],[-0.83,-2.32,12.1],[-3.19,-5.1,10.45],[-6.77,-11.55,10.27],[-13.57,-21.48,22.78],[-15.45,-9.79,41.74],[-5.12,2.44,32.83],[0.24,4.45,24.63],[1.83,4.15,19.42],[4.2,7.3,16.63],[7.35,12.79,18.47],[13.36,17.38,28.6],[12.17,8.07,37.11],[6.31,1.95,31.49],[2.78,0.58,24.69],[2.64,3.17,19.4],[3.37,4.45,14.47],[5.52,9.17,14.55],[10.54,16.34,20.75],[14.45,14.76,36.17],[8.93,1.85,35.3],[2.86,-1.82,27.15],[0.76,0.47,20.11],[-0.46,-0.56,15.61],[-0.18,0.61,11.69],[-0.48,-0.14,8.46],[-0.24,0.36,7.51],[0.91,2.84,5.62],[2.46,6.47,4.67],[6.71,15.27,9.16],[18.03,24.78,31.32],[12.57,-1.51,43.57],[1.22,-6.5,31.26],[-4.04,-6.75,23.86],[-5.52,-7.91,21.93],[-7.57,-11.01,23.21],[-11.35,-12.67,28.65],[-10.71,-8.61,31.82],[-7.91,-5.3,28.99],[-4.68,-4.06,25.13],[-5.06,-6.72,21.99],[-8.18,-9.82,21.96],[-10.69,-13.11,24.99],[-11.19,-10.18,32.45],[-8.83,-4.75,31.2],[-6.34,-5.01,26.54],[-4.79,-5.45,22.4],[-6.16,-8.5,21.13],[-9.11,-12.44,21.85],[-11.81,-12.87,29.48],[-10.75,-6.83,32.24],[-6.71,-3.99,28.78],[-4.19,-3.9,24.82],[-5.12,-7.01,20.85],[-7.06,-9.98,19.4],[-10.97,-13.35,25.2],[-12.3,-10.77,32.75],[-8,-3.75,32.63],[-5.95,-3.55,26.21],[-4.56,-4.67,22.12],[-5.58,-8.34,18.49],[-8.89,-11.84,21.8],[-12.27,-14.95,29.06],[-11.76,-6.88,33.91],[-7.07,-2.34,29.61],[-3.84,-3.09,23.92],[-3.6,-5.49,19.6],[-6.84,-9.43,18.32],[-10.28,-13.65,22.64],[-12.89,-14.08,31.77],[-9.92,-4.69,33.93],[-5.43,-1.58,27.66],[-3.15,-2.47,21.4],[-4.21,-4.6,16.75],[-5.74,-8.86,17.29],[-10.16,-15.78,21.93],[-12.97,-14.61,33.78],[-9.63,-2.87,35.56],[-5.06,-0.49,28.71],[-3.18,-2.6,21.31],[-2.16,-4,16.85],[-3.79,-7.04,14.79],[-8.28,-13.82,16.38],[-14.45,-17.75,30.05],[-11.76,-6.47,37.88],[-4.9,0.57,30.51],[-0.8,0.52,24.15],[-0.62,-0.88,18.67],[0.02,0.12,12.66],[-1.4,-1.87,10.5],[-3.31,-5.72,8.98],[-7.2,-13.79,11.38],[-15.11,-21.66,27.93],[-13.84,-4.68,42.75],[-3.77,5.28,31.59],[1.35,3.97,23.51],[3.23,5.32,20.41],[5.86,9.17,17.84],[9.4,14.58,22.68],[13.71,13.68,33.16],[10.56,4.74,33.48],[4.94,1.63,27.67],[2.82,1.86,22.18],[1.91,4.07,17.39],[6.54,8.63,15.81],[10.05,15.9,20.98],[14.1,14.46,33.05],[10.41,3.6,35.74],[3.93,-0.01,28.81],[1.26,1.14,22.26],[1.23,2.21,17.46],[3.8,5.07,13.54],[7.01,11.61,13.93],[12.87,18.33,24.42],[14.25,9.56,38.63],[7.27,-0.74,33.02],[0.87,-2.34,24],[-0.02,-0.2,19.42],[-0.07,-0.99,14.83],[-1.48,-2.71,11.14],[-2.15,-3.98,10.33],[-6.36,-12.36,9.78],[-14.02,-22.58,24.86],[-15.08,-7.56,42.14],[-4.61,3.11,34.03],[0.89,3.8,25.02],[3.61,4.41,19.94],[4.88,8.36,17.07],[9.16,14.48,19.8],[12.93,15.79,31.55],[11.37,4.89,36.2],[5.65,2.11,28.96],[3.18,2.23,23.83],[3.08,3.82,18.44],[4.88,8.05,15.88],[8.94,13.32,17.75],[14.18,16.86,29.69],[11.15,7.12,37.07],[6.42,0.38,30.06],[1.91,1.95,22.92],[1.63,1.18,18.63],[3.15,3.81,14.29],[5.3,7.49,12.04],[9.3,16.26,18.25],[15.31,17.63,35.17],[10.39,1.99,37.92]] },
  "train_lorenz63_0003": { "source": "train.csv", "gapLt": 8, "dt": 0.02, "stride": 10, "gapSteps": [230,670], "truePts": [[-15.59,-22.6,28.79],[-3.15,4.93,31.38],[4.1,6.21,19.83],[10.71,14.64,24.55],[8.88,3.91,32.82],[3.61,3.54,21.42],[7.41,11.38,18.49],[12.64,9.64,35.37],[3.78,1.59,25.25],[3.94,5.91,16.57],[12.03,16.86,25.36],[7.53,1.24,32.74],[1.8,1.59,19.57],[4.25,7.25,13.29],[14.56,18.04,31.42],[4.29,-1.48,29.82],[-0.35,-0.99,17.28],[-2.12,-3.85,10.57],[-11.2,-19.16,18.04],[-8.53,1.86,36.77],[1.91,3.74,20.95],[6.74,10.8,17],[13.42,10.99,35.89],[3.48,0.7,25.85],[2.62,3.87,15.94],[9.43,15.41,18.21],[10.94,3.25,37.24],[1.01,-0.46,21.93],[0.2,0.28,12.86],[0.92,1.78,7.63],[6.4,12.58,8.07],[15.61,6.04,44.27],[-2.21,-5.61,25.17],[-7.29,-10.4,20.81],[-11.78,-10.49,32.64],[-5.45,-3.37,26.47],[-5.8,-7.97,19.65],[-12.01,-13.73,29.56],[-6.73,-3.03,29.53],[-4.43,-5.51,19.97],[-10.26,-14.33,23.49],[-9.46,-4.49,33.43],[-3.6,-3.29,21.93],[-6.94,-10.66,18.08],[-12.97,-10.91,34.94],[-4.06,-1.47,26.02],[-3.69,-5.4,16.83],[-11.38,-16.57,23.6],[-8.37,-1.77,33.76],[-1.81,-1.37,20.21],[-3.79,-6.42,13.31],[-13.93,-18.85,28.53],[-5.23,1.37,31.22],[0.31,1.05,18.03],[2.09,3.77,10.99],[10.87,18.65,17.59],[8.99,-1.34,37.15],[-1.66,-3.47,21.09],[-6.19,-10.04,16.32],[-13.82,-12.46,35.44],[-3.63,-0.36,26.63],[-2.1,-2.98,16.11],[-7.66,-13.1,15.17],[-13.24,-6.76,39.02],[-1.14,1.19,23.75],[0.79,1.41,13.96],[3.98,7.42,9.65],[16.26,19.33,34.7],[2.16,-3.83,29.02],[-3.35,-5.27,18],[-10.51,-15.58,22.27],[-9.4,-3.09,34.52],[-2.31,-1.7,21.16],[-4.43,-7.32,14.44],[-14.08,-17.37,30.86],[-4.84,0.69,29.94],[-0.57,-0.33,17.44],[-1.28,-2.31,10.4],[-7.39,-13.85,11.04],[-13.98,-4.32,42.21],[1.39,4.22,23.94],[6.03,9.31,17.94],[13.11,13.16,33.04],[4.94,1.55,27.7],[3.5,4.83,17.73],[10.32,15.52,21.6],[9.68,3.21,34.95],[2.16,1.41,21.33],[3.87,6.41,14.07],[13.59,18.39,28.11]], "obsPts": [[-15.64,-21.89,28.75],[-3.79,5.23,31.15],[4.67,6.78,19.38],[10.27,15.43,24.79],[9.12,3.1,33.22],[3.65,3.34,21.66],[6.55,11.22,18.69],[12.6,10.48,35.18],[3.34,1.97,25.56],[4.06,5.38,17.03],[12.48,16.36,25.19],[7.33,1.01,32.61],[2.04,1.44,19.85],[3.64,6.99,13.13],[15.48,17.76,32.17],[4.67,-0.73,29.22],[-0.07,-0.2,17.22],[-2.34,-4.54,10.29],[-10.88,-19.77,17.72],[-9.64,2.51,37.11],[1.92,3.73,20.51],[7.21,9.98,17.43],[13.75,10.78,36.37],[3.38,0.48,25.87],[3.07,3.56,16.45],[9.05,15.16,18.94],[11.03,2.77,37.23],[0.61,-0.18,21.7],[0,0.26,11.94],[1.74,1.16,6.66],[6.22,11.92,8.44],[15.75,6.4,43.29],[-3.08,-5.44,24.57],[-7.54,-9.58,20.98],[-12,-10.44,32.03],[-5.79,-3.16,27.11],[-6.39,-7.74,20.3],[-12.25,-12.9,29.52],[-6.67,-2.92,30.12],[-4.31,-4.82,19.94],[-10.23,-13.67,22.35],[-10.5,-3.95,33.67],[-3.4,-2.26,21.97],[-7.2,-9.89,18.34],[-12.8,-10.63,34.49],[-4.33,-1.56,25.62],[-3.1,-5.59,17.16],[-11.66,-15.99,22.92],[-8.17,-1.58,33.47],[-1.17,-1.79,20.25],[-3.85,-5.88,13.45],[-14.11,-18.96,29.42],[-5.82,1.52,31.65],[0.11,0.54,18.4],[1.89,3.69,10.44],[11.22,18.31,16.58],[9.02,-1.06,37.2],[-2.46,-3.74,21.65],[-6.24,-9.46,16.2],[-13.58,-12.24,35.36],[-3.8,0.26,27.51],[-2.02,-2.33,15.79],[-6.28,-13.11,15.01],[-13.23,-6.86,39.04],[-0.47,0.86,23.87],[-0.04,1.18,14.43],[4.93,6.94,9.2],[16.8,18.86,34.56],[1.81,-4.55,28.65],[-3.39,-4.83,17.15],[-9.63,-15.38,21.85],[-9.09,-2.51,34.14],[-2.03,-1.55,20.52],[-4.77,-7.5,14.48],[-14.64,-18.07,32.01],[-5.15,0.74,29.03],[-0.38,0.41,17.8],[-1.59,-2.51,9.49],[-6.64,-13.71,10.54],[-14.11,-5.02,42.56],[1.91,3.65,24.17],[5.81,9.03,17.21],[13.49,13.02,33.69],[4.3,1.99,27.76],[4.82,4.26,17.99],[10.34,15.54,22.39],[9.55,3.17,36.03],[1.4,1.28,21.82],[5.13,6.68,14.08],[13.41,17.85,28.7]] },
  "train_rossler_0000": { "source": "train.csv", "gapLt": 1.5, "dt": 0.25, "stride": 5, "gapSteps": [408,492], "truePts": [[-3.12,3.14,0.05],[-4.18,-1.91,0.02],[0.97,-5.41,0.04],[6.01,-1.56,0.17],[2.95,5.54,0.24],[-5.28,5.72,0.02],[-7.53,-2.99,0.01],[1.26,-9.55,0.04],[10.28,-3.23,1.45],[-0.92,4.19,1.32],[-4.85,0.79,0.02],[-2.12,-4.88,0.03],[4.68,-4.62,0.08],[5.91,2.74,0.53],[-1.69,7.34,0.04],[-8.36,1.63,0.01],[-3.92,-8.26,0.02],[7.86,-8.14,0.16],[3.71,2.6,15.89],[-3.45,1.65,0.03],[-2.67,-2.94,0.02],[2.44,-4.29,0.05],[5.13,0.56,0.17],[0.58,5.66,0.06],[-5.96,3.25,0.02],[-5.04,-4.91,0.02],[3.99,-7.78,0.05],[8.86,0.48,2.03],[-1.07,7.02,0.38],[-7.89,2.1,0.01],[-4.31,-7.54,0.02],[6.99,-8.21,0.12],[6.25,2.53,14.36],[-3.62,3.1,0.03],[-4.33,-2.47,0.02],[1.53,-5.86,0.04],[6.61,-1.15,0.25],[2.51,6.27,0.3],[-6.17,5.56,0.02],[-7.59,-4.03,0.02],[2.37,-10.09,0.03],[10.88,-2.35,3.13],[-1.98,3.16,0.42],[-3.96,-0.7,0.02],[-0.32,-4.61,0.03],[4.83,-2.53,0.1],[3.81,3.91,0.2],[-3.28,5.88,0.03],[-7.23,-0.75,0.02],[-1.09,-8.15,0.02],[8.43,-5.06,0.3],[3.35,4.96,6.23],[-5.18,4.48,0.02],[-6.2,-3.47,0.01],[2.14,-8.33,0.03],[9.24,-1.74,1.08],[0.39,6.35,1.39],[-6.85,3.17,0.02],[-5.18,-5.92,0.02],[5.03,-8.39,0.08],[8.86,1.08,6.07],[-2.54,5.02,0.12],[-6.1,-0.39,0.02],[-1.14,-6.79,0.03],[6.96,-4.48,0.17],[5.37,4.87,2.39],[-4.4,7.19,0.03],[-8.91,-1.37,0.01],[-0.82,-10.28,0.03],[10.68,-5.81,0.86],[-1.35,2.05,2.13],[-2.7,-0.78,0.02],[0.12,-3.3,0.04],[3.54,-1.46,0.07],[2.43,3.06,0.08],[-2.7,4.02,0.03],[-5.05,-1.04,0.02],[-0.17,-5.97,0.04],[6.33,-3.03,0.16],[4.4,5.13,0.63],[-4.53,6.94,0.02],[-8.66,-1.6,0.01],[-0.52,-10.12,0.02],[10.59,-5.39,0.93],[-1.19,2.45,2.08],[-3.06,-0.43,0.02],[-0.37,-3.54,0.03],[3.67,-2.08,0.06],[3.1,2.9,0.1],[-2.37,4.66,0.02],[-5.65,-0.36,0.02],[-1.09,-6.28,0.03],[6.44,-4.18,0.16],[5.36,4.59,1.42],[-3.94,7.36,0.03],[-8.98,-0.8,0.01],[-1.42,-10.09,0.03],[10.35,-6.36,0.67],[-1.07,2.01,3.07],[-2.63,-0.66,0.03],[0.01,-3.18,0.03],[3.36,-1.53,0.07],[2.43,2.85,0.07],[-2.48,3.92,0.02],[-4.87,-0.85,0.02],[-0.36,-5.67,0.03],[5.96,-3.09,0.13],[4.47,4.74,0.51],[-4.1,6.9,0.02],[-8.49,-1.19,0.01],[-0.91,-9.72,0.03],[10.1,-5.63,0.67],[-0.52,3.06,3.45],[-3.63,0.34,0.02],[-1.33,-3.76,0.03],[3.68,-3.24,0.07],[4.31,2.36,0.16],[-1.53,5.68,0.04],[-6.53,1.02,0.02],[-2.78,-6.56,0.02],[6.3,-6.13,0.11],[6.93,3.45,3.64],[-3.27,7.09,0.05],[-8.52,-0.19,0.01],[-1.99,-9.29,0.03],[9.41,-6.58,0.38],[0.55,3.14,7.04],[-3.74,0.95,0.02],[-2,-3.6,0.02],[3.32,-3.88,0.06],[4.91,1.67,0.19],[-0.66,5.99,0.04],[-6.68,2.11,0.02],[-4,-6.21,0.02],[5.63,-7.26,0.08],[8.04,2.29,4.27],[-2.7,6.63,0.1],[-7.86,0.19,0.01],[-2.25,-8.38,0.03],[8.38,-6.42,0.26],[3.2,3.9,9.7],[-4.39,3.12,0.02],[-4.53,-3.26,0.02],[2.32,-6.42,0.04],[7.33,-0.58,0.44],[1.75,7.05,0.4],[-7.2,5.13,0.02],[-7.39,-5.38,0.01],[3.88,-10.51,0.05],[10.58,-1.13,9.71],[-2.45,1.45,0.09],[-2.2,-1.97,0.03],[1.52,-3.31,0.04],[3.9,0.03,0.1],[0.9,4.17,0.05],[-4.29,2.89,0.02],[-4.24,-3.28,0.02],[2.43,-6.13,0.04],[7.09,-0.32,0.36],[1.61,7.06,0.28],[-7.24,5.01,0.02],[-7.28,-5.47,0.01],[3.99,-10.45,0.05],[10.39,-1.01,10.48],[-2.42,1.41,0.09],[-2.15,-1.98,0.03],[1.56,-3.27,0.04],[3.86,0.1,0.1],[0.79,4.14,0.05],[-4.28,2.78,0.03],[-4.12,-3.33,0.02],[2.5,-6.04,0.05],[7.01,-0.24,0.34],[1.55,7.07,0.25],[-7.25,4.96,0.01],[-7.19,-5.49,0.01],[4.05,-10.36,0.05],[10.41,-0.9,9.83],[-2.48,1.67,0.09],[-2.45,-1.9,0.03]], "obsPts": [[-3.85,3.71,0.44],[-4.69,-1.91,-0.01],[1.55,-5.44,-0.23],[6.14,-0.81,0],[3.15,6.1,-0.53],[-4.89,5.45,0.13],[-7.7,-2.71,-0.43],[1.52,-8.77,0.08],[10.8,-2.96,1.35],[-0.6,3.7,2.08],[-5.2,0.62,-0.17],[-1.83,-5.13,-0.81],[4.93,-4.54,-0.62],[5.43,3,0.2],[-1.29,7.45,-0.2],[-8.91,1.41,-0.08],[-4.07,-8.93,-0.23],[7.68,-8.37,-0.17],[4.14,3.27,16.2],[-4.01,2.03,0.33],[-3.82,-2.66,-0.02],[2.46,-3.69,-0.88],[6.06,0.04,-0.05],[0.32,5.9,0.59],[-6.04,3.97,0.13],[-5.35,-5.13,0.09],[3.38,-7.9,-0.49],[8.59,0.27,1.8],[-2.19,7.59,0.34],[-7.87,2.5,-0.27],[-4.47,-8.03,0.28],[7.42,-8.19,1.26],[5.7,2.53,14.69],[-3.67,2.88,-0.08],[-3.49,-2.65,-0.46],[1.38,-5.29,0.15],[7.12,-1.03,0.67],[2.41,5.86,0.59],[-6,5.52,0.25],[-7.73,-4.1,0.42],[1.86,-9.29,0.99],[10.56,-2.73,3.76],[-2.2,3.48,-0.75],[-3.71,-1.73,-0.19],[0.19,-4.84,0.04],[5.09,-3.08,0.02],[3.62,4.47,0.51],[-3.77,6.51,-0.06],[-8.14,-0.34,0.58],[-2.22,-7.82,0.02],[8.62,-5.36,0.8],[3.45,4.83,6.25],[-6.1,4.69,0.35],[-6.35,-3.52,-0.16],[2.22,-8.92,-0.29],[9.89,-2.31,0.99],[1.21,6.97,0.83],[-6.88,2.9,-0.16],[-5.33,-5.91,0.18],[5.08,-7.71,0.03],[9.07,0.61,5.49],[-2.84,4.66,0.2],[-6.28,-0.53,0.11],[-1.06,-6.86,-0.43],[6.66,-3.42,-0.25],[5.03,4.27,2.13],[-4.26,7.13,0.16],[-9.31,-1,0.84],[-1.73,-10.15,-0.07],[10.52,-5.48,1.06],[-1.68,2.37,2.35],[-2.17,-1.13,-0.44],[0.04,-2.91,-0.01],[3.26,-1.82,-0.25],[2.58,2.4,0.77],[-3.72,3.69,-0.22],[-4.33,-0.35,0.13],[-0.06,-5.72,-0.57],[6.28,-3.22,1.37],[3.73,5.08,0.4],[-4.39,6.49,0.62],[-8.64,-1.69,0.83],[-0.37,-10.67,0.45],[10.61,-4.8,0.79],[-1.6,3.23,2.5],[-4.18,-0.6,-0.4],[0.02,-3.8,-0.29],[3.89,-2.11,-0.72],[3.15,3.04,0.49],[-2.44,4.64,0.39],[-5.21,-0.57,0.39],[-1,-5.89,-0.41],[7.02,-4.39,-0.53],[5.24,5.48,2.07],[-3.82,7.33,0.5],[-9.03,-0.7,-0.71],[-1.7,-9.74,-0.44],[10.81,-5.85,0.39],[-1.69,2.53,3.92],[-1.85,-0.85,-0.42],[0.27,-3.38,0.37],[3.07,-1.78,0.34],[1.4,3.23,-0.48],[-2.87,2.97,0.36],[-5.22,-1.76,0.22],[-1.42,-5.2,0.48],[7.26,-2.62,-0.43],[4,5.61,0.66],[-3.56,6.29,-0.16],[-7.36,-1.98,0.23],[-1.48,-9.2,-0.11],[9.3,-5.68,0.65],[-0.88,3.7,2.45],[-3.76,0.16,0.43],[-0.85,-3.88,-0.25],[2.95,-3.11,0.08],[5.14,2.89,0.19],[-0.82,5.24,0.33],[-6.11,0.6,0.1],[-2.12,-7.57,-0.78],[6.23,-5.62,0.61],[6.54,3.49,3.21],[-2.88,6.94,-0.21],[-8.82,-0.67,1.14],[-3.36,-8.83,-0.87],[9.66,-6.73,-0.35],[0.28,3.08,7.47],[-3.4,-0.08,0.26],[-1.91,-3.07,-0.23],[3.93,-3.53,-0.45],[4.27,1.79,0.49],[-0.92,6.76,-0.32],[-6.75,3.03,0.45],[-3.5,-7.06,0.19],[6.38,-7.22,-0.39],[8.09,1.66,3.88],[-2.4,5.99,-0.18],[-8.69,0.07,0.24],[-1.6,-8.73,-0.07],[7.81,-5.58,-0.01],[3.37,4.44,10.41],[-3.88,3.53,0.64],[-4.21,-3.37,-0.26],[2.75,-5.91,-0.19],[8.05,0.32,-0.29],[2.89,7.17,-0.31],[-7.31,5.05,-0.97],[-8.28,-5.34,0.74],[3.95,-10.75,-0.14],[9.68,-1.75,8.73],[-2.57,1.59,0.39],[-2.17,-1.25,0.85],[1.44,-2.78,0.09],[4.22,-0.39,0.48],[0.92,4.52,0.45],[-3.5,2.91,-0.35],[-4.82,-3.29,-0.61],[2.58,-6.67,-0.33],[6.37,0.46,-0.58],[1.48,7.26,0.47],[-7.59,5,0.48],[-7.19,-4.54,1.26],[3.93,-10.8,0.56],[11.09,-1.1,10.24],[-2.38,1.14,-0.16],[-1.63,-2.36,0.15],[2.62,-3.59,-0.03],[4.3,0.04,0.4],[1.35,4.23,-0.27],[-4.46,2.01,-0.28],[-4.66,-3.46,-0.28],[2.78,-6.4,-0.17],[7.48,1.01,0.26],[1.42,7.97,0.44],[-7.3,4.36,-0.21],[-7.14,-5.39,1.01],[3.77,-9.89,-0.62],[10,-0.68,9.29],[-2.46,1.62,0.42],[-2.83,-1.42,-0.09]] }
},
};

export const RP02 = {
  status: 'qiskit_aer_noisy_sim',
  hardwareNote: 'Executed with USE_REAL_IBM_HARDWARE = false on qiskit-aer (1,024 shots, seed = 42). Real IBM QPU validation pending.',
  noiseModel: { depol1q: 0.001, depol2q: 0.01, nominalT1us: 120, nominalT2us: 90, delayErrorAttached: false },
  perturbation: 'Z_0',
  haarFloor4q: 1 / 16,
  // [depth, pUnpert0000, pPert0000, normEchoF]
  echoRows: [
    [1, 0.938, 0.509, 0.542],
    [2, 0.887, 0.079, 0.089],
    [3, 0.822, 0.169, 0.205],
    [4, 0.778, 0.050, 0.064],
  ],
  caveat: 'Normalized echo F(d) is a single-site return probability proxy; multi-qubit light-cone geometry is an illustrative visualization.',
};

export const RP03 = {
  status: 'qiskit_aer_noisy_sim',
  circuit: '1 system + 4 environment CNOT-fanout GHZ, 1,024 shots',
  hSBits: 0.998,
  ghzX5Parity: 0.949,
  // [fragSize, envFrac, iZ_empiricalBits, iVN_idealBits]
  rows: [
    [0, 0.00, 0.000, 0.000],
    [1, 0.25, 0.916, 1.000],
    [2, 0.50, 0.938, 1.000],
    [3, 0.75, 0.945, 1.000],
    [4, 1.00, 0.948, 2.000],
  ],
  caveat: 'Classical Z-basis mutual information plateau is empirical (qiskit-aer, 1,024 shots); the 2.0-bit curve shows ideal von Neumann theory.',
};

export const RP04 = {
  status: 'verified_stochastic_ode',
  constants: {
    kB: 1.380649e-23,
    T0_K: 0.015,
    tauTh_s: 1e-5,
    dt_s: 1e-7,
    nTrials: 8000,
    qMin_J: 1.435489e-25,
    kBT0_J: 2.070974e-25,
    cmbRatio: 181.7,
    cForSnr1_J_per_K: 6.6334e-24,
  },
  emBiasNote: 'Analytical Euler–Maruyama std bias at dt/τ_th = 0.01 is +0.25%; uniform +2.21%..+2.24% excess across all C values arises from reusing seed=42 (N=8,000, SE ≈ ±0.79%). White-phonon floor omits amplifier and cable back-action.',
  // [C_J_per_K, C_in_kB, G_W_per_K, dE_theory_J, dE_sim_J, dT_jump_K, snr1, n3sigma, n5sigma, label, shortLabel, context]
  sweep: [
    [1.00e-22, 7.2,    1.0e-17, 5.5736e-25, 5.697e-25, 1.44e-3,  0.2576, 135.7,   376.9,    'v1 Text (Optimistic)',   '10⁻²² J/K', 'Original v1 prose heat capacity (10× below corrected Part III ref)'],
    [1.00e-21, 72.4,   1.0e-16, 1.7625e-24, 1.802e-24, 1.44e-4,  0.0814, 1356.8,  3768.8,   'Part III Reference',     '10⁻²¹ J/K', 'Corrected baseline matching v1 printed SNR₁ and cycle counts'],
    [1.00e-20, 724.3,  1.0e-15, 5.5736e-24, 5.697e-24, 1.44e-5,  0.0258, 13567.8, 37688.2,  'Ultra-Clean Graphene',   '10⁻²⁰ J/K', 'Aggressive mesoscopic graphene absorber target'],
    [5.90e-20, 4273.4, 5.9e-15, 1.3538e-23, 1.384e-23, 2.43e-6,  0.0106, 80049.8, 222360.6, 'Published Graphene*',    '5.9×10⁻²⁰', 'Kokkoniemi et al. (2020), Nature 586, 47–51 baseline (Kelvin-scale ref extrapolated to 15 mK*)'],
  ],
  cdsPink: {
    C_J_per_K: 1e-21,
    pinkRatio: 0.5,
    rawPeakStd_J: 4.063e-24,
    cdsStd_J: 4.206e-25,
    reductionX: 9.66,
  },
};

export const CAPS = RP04.sweep.map((row, idx) => ({
  idx,
  C: row[0],
  C_kB: row[1],
  G: row[2],
  dE_theory: row[3],
  dE_sim: row[4],
  dT_jump: row[5],
  snr1: row[6],
  n3sigma: Math.ceil(row[7]),
  n5sigma: Math.ceil(row[8]),
  label: row[9],
  shortLabel: row[10],
  context: row[11],
}));

export const PLATES = [
  {
    code: 'PLATE 00', title: 'Just-In-Time Rendering Hypothesis', status: 'FRAMEWORK',
    summary: 'Couples classical dynamical retrodiction bounds (RP01) with quantum scrambling (RP02), redundant pointer records (RP03), and Landauer dissipation (RP04).',
    equation: 'ΔE_render ≥ k_B T₀ ln 2 · ΔI_recorded',
    note: 'Open-source framework; Zenodo DOI archival pending.',
  },
  {
    code: 'PLATE 01', title: 'RP01 · Classical Chaos Horizon', status: 'VERIFIED SIM',
    summary: 'Joint RK4 STM + Joseph-form EKS + EnKS (M=64) across 15 seeds. Confirms min eig(P) > 0 everywhere and a 46.7× EKS cliff across 3.62–5.43 LT on Lorenz ’63 (31.3× on Rössler).',
    equation: 'J = ∑ Hᵀ R⁻¹ H + Q⁻¹  |  EKS/PCRB(tr) ≈ 17,670× at 10.87 LT',
    note: 'Per-coordinate Mid MSE vs trace PCRB tr(J⁻¹) explicitly separated. Public train.csv only (zero solution.csv).',
  },
  {
    code: 'PLATE 02', title: 'RP02 · Loschmidt Echo & Scrambling', status: 'NOISY SIM',
    summary: '4-qubit brickwork CZ circuit on qiskit-aer (1,024 shots, Z₀ perturbation). Shows depth-3 echo revival (0.205) before settling near the 4-qubit Haar floor (0.064 vs 0.0625).',
    equation: 'F(d) = P_pert(|0000⟩) / P_unpert(|0000⟩)',
    note: 'Open patch: thermal_relaxation_error is instantiated in Notebook 03 without attaching to delay gates (idle r_x ≈ 1.0).',
  },
  {
    code: 'PLATE 03', title: 'RP03 · Quantum Darwinism GHZ Vault', status: 'NOISY SIM',
    summary: '5-qubit CNOT-fanout GHZ (1 system + 4 environment qubits). A single fragment already captures 91.8% of classical Z-basis information (0.916 / 0.998 bits); global parity ⟨X⊗⁵⟩ = +0.949.',
    equation: 'I_Z(S : F₁) = 0.916 bits  vs.  I_vN(S : E) = 2.000 bits',
    note: 'Empirical classical plateau verified via qiskit-aer; 2.0-bit curve represents ideal von Neumann entanglement.',
  },
  {
    code: 'PLATE 04', title: 'RP04 · 15 mK Nanobolometer & √10 Erratum', status: 'CORRECTED',
    summary: 'White-phonon Langevin calorimeter ODE (N=8,000, τ_th=10 μs). Discloses √10 v1 erratum (C=10⁻²² vs 10⁻²¹ J/K), EM+seed variance (+0.25% / +2.2%), and 9.66× CDS suppression of 1/f drift.',
    equation: 'SNR₁ = Q_min / √(k_B T₀² C)  |  Q̂_CDS = C[ΔT(t₀⁺) − ΔT(t₀⁻)]',
    note: 'Published graphene baseline cites Kokkoniemi et al. (2020), Nature 586, 47–51 (Kelvin-scale ref extrapolated to 15 mK).',
  },
];

export const ERRATA = [
  { id: 'rp01-v1-psd',    severity: 'retracted',  title: 'RP01 v1 Euler Non-PSD Artifact', summary: 'First-order Euler + non-Joseph EKS produced spurious negative covariance traces; rebuilt with joint RK4 STM + Joseph form (min eig(P) > 0 everywhere). The 2.9–5.4 LT cliff held.' },
  { id: 'rp04-v1-sqrt10', severity: 'corrected',  title: 'RP04 v1 √10 Heat-Capacity Typo', summary: 'v1 prose listed C = 10⁻²² J/K while printing metrics for 10⁻²¹ J/K (ΔE_rms off by √10 = 3.162×; N₅σ off by 10×: 377 vs 3,769 cycles).' },
  { id: 'rp02-expa-delay',severity: 'open_patch', title: 'RP02 Notebook 03 Delay Gate Patch', summary: 'thermal_relaxation_error (T1 = 120 μs, T2 = 90 μs) is constructed without attaching to delay instructions; idle r_x stays ≈ 1.0 pending v2.1 patch.' },
  { id: 'rp04-em-seed',   severity: 'disclosure', title: 'RP04 +2.2% Sim Excess Breakdown', summary: 'Analytical EM bias at dt/τ_th = 0.01 is only +0.25%; the uniform +2.21%..+2.24% excess stems from reusing seed = 42 across all C values (N = 8,000, SE ≈ ±0.79%).' },
];

export const CITATIONS = [
  'Rauch, Tung & Striebel (1965), AIAA J. 3(8), 1445–1450.',
  'Tichavský, Muravchik & Nehorai (1998), IEEE TSP 46(5), 1386–1396.',
  'Bennett (1982), Int. J. Theor. Phys. 21, 905–940.',
  'Zurek (2009), Nature Physics 5(3), 181–188.',
  'Gärttner, Hauke & Rey (2018), PRL 120, 040402.',
  'Boddy, Carroll & Pollack (2016), Found. Phys. 46, 702–735 (arXiv:1405.0298).',
  'Proietti et al. (2019), Science Advances 5(9), eaaw9832.',
  'Kokkoniemi et al. (2020), Nature 586, 47–51.',
  'Pekola (2015), Nature Physics 11(2), 118–123.',
];

export const BIBTEX = `@misc{richardson2026structure,
  author       = {Richardson, Rahman R.},
  title        = {The Structure of Reality: Quantum Chaos and the Just-In-Time Universe},
  year         = {2026},
  month        = dec,
  url          = {https://github.com/rayrrr21/Structure-of-Reality},
  howpublished = {Open-source physics framework and Kaggle benchmark (beyond-the-lyapunov-horizon)},
  note         = {Interactive companion: https://rayrrr21.github.io/Structure-of-Reality/ — Zenodo DOI pending}
}`;

// =========================================================================
// Pure Physics, Formatting, Deterministic PRNG & Deep-Link Helpers
// =========================================================================

const SUP = { '0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','-':'⁻','+':'⁺' };

export function fmtSci(val, sig = 2) {
  if (!Number.isFinite(val)) return '—';
  if (val === 0) return '0';
  const [m, e] = val.toExponential(sig).split('e');
  const exp = String(parseInt(e, 10)).replace(/[-+0-9]/g, ch => SUP[ch] || ch);
  return `${m}×10${exp}`;
}

export function landauerEnergy(T_K = RP04.constants.T0_K) {
  return RP04.constants.kB * T_K * Math.LN2;
}

export function seededRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeHash(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function computeReceiptStats({ capIdx = 1, driftOn = true, cdsOn = true, shots = 1, T_K = RP04.constants.T0_K } = {}) {
  const safeIdx = Math.max(0, Math.min(CAPS.length - 1, capIdx | 0));
  const cap = CAPS[safeIdx];
  const N = Math.max(1, Math.min(500000, Math.round(shots || 1)));
  const qMin = landauerEnergy(T_K);
  const dE_white = Math.sqrt(RP04.constants.kB * T_K * T_K * cap.C);
  // 1/f pink drift multiplier anchored to verified RP04 CDS experiment (4.063e-24 / 1.7625e-24 = 2.305× raw; CDS reduces 9.66×!)
  const driftRatioRaw = RP04.cdsPink.rawPeakStd_J / RP04.sweep[1][3];
  const driftFactor = driftOn ? (cdsOn ? 1.0 : driftRatioRaw) : 1.0;
  const dE_eff = driftOn && cdsOn
    ? Math.max(dE_white, (cap.C / 1e-21) ** 0.5 * RP04.cdsPink.cdsStd_J) // calibrated floor
    : dE_white * driftFactor;
  const snr1 = qMin / dE_eff;
  const snrN = snr1 * Math.sqrt(N);
  const n3 = Math.ceil((3 / snr1) ** 2);
  const n5 = Math.ceil((5 / snr1) ** 2);
  const dT_jump = qMin / cap.C;
  const dT_rms_N = (dE_eff / Math.sqrt(N)) / cap.C;
  const status = !driftOn || cdsOn
    ? (snrN >= 5 ? '5SIGMA_LOCK' : snrN >= 3 ? '3SIGMA_HINT' : 'BELOW_NOISE')
    : (snrN >= 5 ? 'DRIFT_CONTAMINATED' : 'UNFILTERED_DRIFT');

  const key = `${T_K.toFixed(4)}|${safeIdx}|${driftOn ? 1 : 0}|${cdsOn ? 1 : 0}|${N}`;
  const hash = computeHash(key);
  const serial = `SOR-${(hash & 0xffff).toString(16).toUpperCase().padStart(4, '0')}-${((hash >>> 16) & 0xffff).toString(16).toUpperCase().padStart(4, '0')}`;
  const rng = seededRng(hash);
  const barcodeBits = Array.from({ length: 48 }, () => (rng() > 0.44 ? 1 : 0));

  return {
    capIdx: safeIdx, cap, T_K, driftOn, cdsOn, shots: N,
    qMin, dE_white, dE_eff, dE_avg_N: dE_eff / Math.sqrt(N),
    dT_jump, dT_rms_N, snr1, snrN, n3sigma: n3, n5sigma: n5,
    status, seedHash: hash, serial, barcodeBits,
    cdsReductionX: driftOn && cdsOn ? RP04.cdsPink.reductionX : 1.0,
  };
}

export function encodeUrlState({ view = 'overview', station = 0, mode = 'intuition', horizon = 'lorenz63', capIdx = 1, driftOn = true, cdsOn = true, shots = 1 } = {}) {
  const q = new URLSearchParams();
  if (mode === 'physicist') q.set('m', 'phys');
  if (station) q.set('s', String(station));
  if (horizon !== 'lorenz63') q.set('h', horizon);
  if (capIdx !== 1) q.set('c', String(capIdx));
  if (!driftOn) q.set('d', '0');
  if (!cdsOn) q.set('cds', '0');
  if (shots > 1) q.set('n', String(Math.round(shots)));
  const qs = q.toString();
  return `#${view}${qs ? '?' + qs : ''}`;
}

export function decodeUrlState(hashStr = '') {
  const raw = String(hashStr || '').replace(/^#/, '');
  const [viewRaw, qs] = raw.split('?');
  const p = new URLSearchParams(qs || '');
  const validViews = VIEWS.map(v => v.id);
  const view = validViews.includes(viewRaw) ? viewRaw : (viewRaw === 'audit' ? 'cryolab' : 'overview');
  return {
    view,
    mode: p.get('m') === 'phys' ? 'physicist' : 'intuition',
    station: Math.max(0, Math.min(3, parseInt(p.get('s') || '0', 10) || 0)),
    horizon: ['lorenz63', 'rossler', 'dho'].includes(p.get('h')) ? p.get('h') : 'lorenz63',
    capIdx: Math.max(0, Math.min(3, parseInt(p.get('c') ?? '1', 10) || 1)),
    driftOn: p.get('d') !== '0',
    cdsOn: p.get('cds') !== '0',
    shots: Math.max(1, Math.min(500000, parseInt(p.get('n') || '1', 10) || 1)),
    hasDeepHash: Boolean(viewRaw && viewRaw !== 'overview' && viewRaw !== 'intro'),
  };
}