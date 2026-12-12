import * as THREE from 'three';
import { createToonMaterial } from './materials.js';
import {
  getTerrainHeight, getTerrainNormal, getRoadDistance, getRoadX, getLakeDistance,
  TERRAIN_SIZE, WATER_LEVEL, LAKE_CENTER,
} from './terrain.js';

export const BIRD_SPECIES = [
  {
    id: 'jegmadar',
    name: 'Jégmadár',
    habitatHint: 'A tó partján, vízközeli köveken és alacsony ágakon figyelhető meg.',
    funFact: 'Villámgyorsan bukik a víz alá apró halakért, tollazata pedig a fénytöréstől ragyog kéknek.',
  },
  {
    id: 'szirti_sas',
    name: 'Szirti sas',
    habitatHint: 'Magasan a dombok és a völgy felett köröz a termikákon.',
    funFact: 'Szárnyfesztávolsága meghaladja a két métert, és több kilométerről is kiszúrja a zsákmányt.',
  },
  {
    id: 'szurke_gem',
    name: 'Szürke gém',
    habitatHint: 'A tó sekély, part menti vizében áll mozdulatlanul.',
    funFact: 'Hosszú nyakát repülés közben S alakban behúzza, így könnyen megkülönböztethető a gólyától.',
  },
  {
    id: 'erdei_fulesbagoly',
    name: 'Erdei fülesbagoly',
    habitatHint: 'Fák felső lombkoronájában pihen nappal, jól beleolvadva a környezetbe.',
    funFact: 'Tollfülei nem a hallását segítik, hanem a hangulatát és az álcázást szolgálják.',
  },
  {
    id: 'nagy_fakopancs',
    name: 'Nagy fakopáncs',
    habitatHint: 'Idősebb fák törzsén kapaszkodva kopogtatja a kérget.',
    funFact: 'Másodpercenként akár hússzor is képes a fába vágni csőrét anélkül, hogy megfájdulna a feje.',
  },
  {
    id: 'vorosbegy',
    name: 'Vörösbegy',
    habitatHint: 'Bokrok tövében és a földút menti tisztásokon ugrál a talajon.',
    funFact: 'Kíváncsi természetű, és télen-nyáron élénk csicsergéssel védi a saját kis területét.',
  },
];

// ---------------------------------------------------------------------------
// Segédfüggvények és material-gyorsítótár
// ---------------------------------------------------------------------------
const mats = new Map();
function mat(color, opts = {}) {
  const key = `${color}_${opts.outline !== false ? 1 : 0}`;
  if (!mats.has(key)) mats.set(key, createToonMaterial({ color, ...opts }));
  return mats.get(key);
}

function addPart(parent, geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, opts = {}) {
  const m = new THREE.Mesh(geo, mat(color, opts));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function createWingPair(parent, y, z, xOffset, buildFn) {
  const leftWing = new THREE.Group();
  leftWing.position.set(xOffset, y, z);
  buildFn(leftWing, 1);

  const rightWing = new THREE.Group();
  rightWing.position.set(-xOffset, y, z);
  buildFn(rightWing, -1);

  parent.add(leftWing, rightWing);
  return { leftWing, rightWing };
}

// ---------------------------------------------------------------------------
// 6 madárfaj modellje (előre = +Z, fel = +Y, bal = +X)
// ---------------------------------------------------------------------------
function buildKingfisher() {
  const root = new THREE.Group();
  // zömök test és narancssárga mell
  addPart(root, new THREE.SphereGeometry(0.16, 10, 8), 0x18a8c8, 0, 0.24, 0, -0.35, 0, 0);
  addPart(root, new THREE.SphereGeometry(0.145, 10, 8), 0xf27d24, 0, 0.21, 0.04);
  // farok
  addPart(root, new THREE.BoxGeometry(0.08, 0.03, 0.18), 0x1688a8, 0, 0.16, -0.18, 0.25);
  // apró narancs lábak
  for (const sx of [-0.05, 0.05]) {
    addPart(root, new THREE.CylinderGeometry(0.015, 0.015, 0.1, 6), 0xe86c20, sx, 0.05, 0);
  }
  // fej + fehér pofafolt + hosszú fekete csőr
  const head = new THREE.Group();
  head.position.set(0, 0.37, 0.08);
  addPart(head, new THREE.SphereGeometry(0.125, 10, 8), 0x22c4e0, 0, 0, 0);
  addPart(head, new THREE.SphereGeometry(0.06, 8, 6), 0xfaf6ea, 0.07, -0.03, 0.03);
  addPart(head, new THREE.SphereGeometry(0.06, 8, 6), 0xfaf6ea, -0.07, -0.03, 0.03);
  addPart(head, new THREE.ConeGeometry(0.038, 0.26, 7), 0x1f1c19, 0, -0.01, 0.22, Math.PI / 2);
  for (const sx of [-0.07, 0.07]) {
    addPart(head, new THREE.SphereGeometry(0.022, 6, 6), 0x161412, sx, 0.03, 0.09, 0, 0, 0, { outline: false });
  }
  root.add(head);

  const { leftWing, rightWing } = createWingPair(root, 0.28, 0.0, 0.12, (w, side) => {
    const g = new THREE.BoxGeometry(0.32, 0.035, 0.16);
    g.translate(side * 0.16, 0, -0.02);
    addPart(w, g, 0x18a8c8);
    const tip = new THREE.BoxGeometry(0.14, 0.028, 0.11);
    tip.translate(side * 0.34, 0, -0.04);
    addPart(w, tip, 0x137d9c);
  });

  return { root, head, leftWing, rightWing, foldZ: -1.18, foldY: -0.25 };
}

function buildEagle() {
  const root = new THREE.Group();
  // sötétbarna törzs
  const bodyGeo = new THREE.SphereGeometry(0.32, 12, 10);
  bodyGeo.scale(0.85, 0.78, 1.6);
  addPart(root, bodyGeo, 0x4d3524, 0, 0, 0);
  // széles legyezőfarok
  addPart(root, new THREE.CylinderGeometry(0.34, 0.14, 0.55, 6), 0x5c402b, 0, 0.02, -0.68, Math.PI / 2);
  // aranybarna tarkó és fej
  const head = new THREE.Group();
  head.position.set(0, 0.09, 0.48);
  const headGeo = new THREE.SphereGeometry(0.2, 10, 8);
  headGeo.scale(0.95, 0.9, 1.15);
  addPart(head, headGeo, 0x8b6239, 0, 0, 0);
  // horgas aranysárga csőr
  addPart(head, new THREE.ConeGeometry(0.08, 0.24, 7), 0xe8ad24, 0, -0.02, 0.27, Math.PI / 2);
  addPart(head, new THREE.ConeGeometry(0.045, 0.1, 6), 0x2a241e, 0, -0.06, 0.36, Math.PI * 0.78);
  for (const sx of [-0.12, 0.12]) {
    addPart(head, new THREE.SphereGeometry(0.032, 6, 6), 0xf2c830, sx, 0.04, 0.11, 0, 0, 0, { outline: false });
  }
  root.add(head);

  // széles szárnyak
  const { leftWing, rightWing } = createWingPair(root, 0.08, 0.1, 0.22, (w, side) => {
    const inner = new THREE.BoxGeometry(0.95, 0.07, 0.55);
    inner.translate(side * 0.46, 0, -0.05);
    addPart(w, inner, 0x4d3524);
    const outer = new THREE.BoxGeometry(0.65, 0.05, 0.4);
    outer.translate(side * 1.18, 0.02, -0.1);
    addPart(w, outer, 0x3b271a);
    // evezőtollak a végen
    for (let i = 0; i < 3; i++) {
      const f = new THREE.BoxGeometry(0.24, 0.035, 0.09);
      f.translate(side * (1.52 + i * 0.05), 0.03, 0.04 - i * 0.12);
      addPart(w, f, 0x2e1f15);
    }
  });

  return { root, head, leftWing, rightWing, foldZ: 0.05, foldY: 0 };
}

function buildHeron() {
  const root = new THREE.Group();
  // hosszú vékony lábak (talaj = y 0)
  for (const sx of [-0.09, 0.09]) {
    addPart(root, new THREE.CylinderGeometry(0.022, 0.018, 0.68, 6), 0x7e725c, sx, 0.34, 0);
    addPart(root, new THREE.BoxGeometry(0.08, 0.02, 0.14), 0x7e725c, sx, 0.01, 0.04);
  }
  // szürkésfehér test
  const bodyGeo = new THREE.SphereGeometry(0.24, 10, 8);
  bodyGeo.scale(0.82, 0.85, 1.45);
  addPart(root, bodyGeo, 0xc8d0d6, 0, 0.78, -0.02, -0.2);
  addPart(root, new THREE.ConeGeometry(0.14, 0.3, 6), 0x5a6570, 0, 0.72, -0.34, -Math.PI * 0.42);

  // hosszú S-alakban ívelt nyak
  addPart(root, new THREE.CylinderGeometry(0.05, 0.07, 0.34, 7), 0xd4dbe0, 0, 0.96, 0.18, 0.55);
  addPart(root, new THREE.CylinderGeometry(0.042, 0.05, 0.34, 7), 0xd4dbe0, 0, 1.18, 0.21, -0.35);

  const head = new THREE.Group();
  head.position.set(0, 1.34, 0.22);
  const headGeo = new THREE.SphereGeometry(0.095, 10, 8);
  headGeo.scale(0.85, 0.85, 1.25);
  addPart(head, headGeo, 0xe8edf0, 0, 0, 0);
  // fekete bóbita és sárga csőr
  addPart(head, new THREE.ConeGeometry(0.03, 0.22, 5), 0x22262b, 0, 0.04, -0.15, -Math.PI * 0.62);
  addPart(head, new THREE.ConeGeometry(0.036, 0.34, 7), 0xe8b931, 0, -0.01, 0.24, Math.PI / 2);
  for (const sx of [-0.06, 0.06]) {
    addPart(head, new THREE.SphereGeometry(0.022, 6, 6), 0xf0ca38, sx, 0.02, 0.06, 0, 0, 0, { outline: false });
  }
  root.add(head);

  const { leftWing, rightWing } = createWingPair(root, 0.84, 0.02, 0.16, (w, side) => {
    const g = new THREE.BoxGeometry(0.7, 0.045, 0.34);
    g.translate(side * 0.35, 0, -0.05);
    addPart(w, g, 0x9aa4ad);
    const tip = new THREE.BoxGeometry(0.35, 0.035, 0.26);
    tip.translate(side * 0.82, 0, -0.08);
    addPart(w, tip, 0x4b545e);
  });

  return { root, head, leftWing, rightWing, foldZ: -1.26, foldY: -0.25 };
}

function buildOwl() {
  const root = new THREE.Group();
  // zömök barna-bézs test
  const bodyGeo = new THREE.SphereGeometry(0.24, 10, 8);
  bodyGeo.scale(0.95, 1.32, 0.9);
  addPart(root, bodyGeo, 0x8a6443, 0, 0.34, 0);
  const bellyGeo = new THREE.SphereGeometry(0.2, 10, 8);
  bellyGeo.scale(0.88, 1.15, 0.7);
  addPart(root, bellyGeo, 0xd4bc94, 0, 0.31, 0.08);
  addPart(root, new THREE.BoxGeometry(0.16, 0.04, 0.2), 0x6b4b30, 0, 0.13, -0.18, 0.55);
  for (const sx of [-0.09, 0.09]) {
    addPart(root, new THREE.CylinderGeometry(0.022, 0.025, 0.12, 6), 0x4b3828, sx, 0.06, 0.04);
  }

  // fej, két tollfül, nagy sárga szemek
  const head = new THREE.Group();
  head.position.set(0, 0.65, 0.04);
  const headGeo = new THREE.SphereGeometry(0.2, 10, 8);
  headGeo.scale(1.08, 0.9, 0.95);
  addPart(head, headGeo, 0x8a6443, 0, 0, 0);
  addPart(head, new THREE.CylinderGeometry(0.17, 0.17, 0.06, 10), 0xdcc7a4, 0, -0.01, 0.14, Math.PI / 2);
  // tollfülek
  for (const sx of [-1, 1]) {
    addPart(head, new THREE.ConeGeometry(0.05, 0.18, 5), 0x5c3e26, sx * 0.13, 0.18, -0.01, 0, 0, -sx * 0.28);
    // nagy sárga szem + pupilla
    addPart(head, new THREE.SphereGeometry(0.055, 8, 8), 0xf5cc28, sx * 0.085, 0.02, 0.16, 0, 0, 0, { outline: false });
    addPart(head, new THREE.SphereGeometry(0.026, 6, 6), 0x161412, sx * 0.085, 0.02, 0.205, 0, 0, 0, { outline: false });
  }
  addPart(head, new THREE.ConeGeometry(0.04, 0.09, 6), 0x352a20, 0, -0.04, 0.21, Math.PI * 0.62);
  root.add(head);

  const { leftWing, rightWing } = createWingPair(root, 0.44, 0.0, 0.2, (w, side) => {
    const g = new THREE.BoxGeometry(0.46, 0.05, 0.26);
    g.translate(side * 0.23, 0, -0.04);
    addPart(w, g, 0x765336);
  });

  return { root, head, leftWing, rightWing, foldZ: -1.24, foldY: -0.25 };
}

function buildWoodpecker() {
  const root = new THREE.Group();
  // fekete hát, fehér has, piros farokalj
  const bodyGeo = new THREE.SphereGeometry(0.15, 10, 8);
  bodyGeo.scale(0.85, 0.85, 1.35);
  addPart(root, bodyGeo, 0x1f1e1d, 0, 0.2, 0);
  const bellyGeo = new THREE.SphereGeometry(0.13, 10, 8);
  bellyGeo.scale(0.82, 0.82, 1.2);
  addPart(root, bellyGeo, 0xf4f1ea, 0, 0.17, 0.02);
  // piros farokalj + fekete merev faroktollak
  addPart(root, new THREE.SphereGeometry(0.08, 8, 6), 0xd92b2b, 0, 0.16, -0.17);
  addPart(root, new THREE.BoxGeometry(0.09, 0.03, 0.22), 0x1f1e1d, 0, 0.18, -0.26, 0.2);

  // fej + piros tarkó + erős csőr
  const head = new THREE.Group();
  head.position.set(0, 0.28, 0.18);
  addPart(head, new THREE.SphereGeometry(0.105, 10, 8), 0x1f1e1d, 0, 0, 0);
  addPart(head, new THREE.SphereGeometry(0.075, 8, 6), 0xf4f1ea, 0, -0.03, 0.03);
  addPart(head, new THREE.SphereGeometry(0.065, 8, 6), 0xd92b2b, 0, 0.05, -0.06); // piros tarkó
  addPart(head, new THREE.ConeGeometry(0.036, 0.17, 6), 0x52565c, 0, -0.01, 0.16, Math.PI / 2);
  for (const sx of [-0.07, 0.07]) {
    addPart(head, new THREE.SphereGeometry(0.02, 6, 6), 0x161412, sx, 0.02, 0.07, 0, 0, 0, { outline: false });
  }
  root.add(head);

  const { leftWing, rightWing } = createWingPair(root, 0.23, 0.02, 0.12, (w, side) => {
    const g = new THREE.BoxGeometry(0.32, 0.035, 0.18);
    g.translate(side * 0.16, 0, -0.04);
    addPart(w, g, 0x1f1e1d);
    const patch = new THREE.BoxGeometry(0.15, 0.04, 0.1);
    patch.translate(side * 0.14, 0.005, -0.02);
    addPart(w, patch, 0xf4f1ea);
  });

  return { root, head, leftWing, rightWing, foldZ: -1.2, foldY: -0.22 };
}

function buildRobin() {
  const root = new THREE.Group();
  // kis gömbölyded barna test + élénk narancsvörös mell
  const bodyGeo = new THREE.SphereGeometry(0.15, 10, 8);
  bodyGeo.scale(0.95, 0.92, 1.15);
  addPart(root, bodyGeo, 0x856347, 0, 0.22, 0, -0.25);
  addPart(root, new THREE.SphereGeometry(0.13, 10, 8), 0xe85a24, 0, 0.21, 0.06);
  addPart(root, new THREE.SphereGeometry(0.11, 8, 6), 0xf0eadb, 0, 0.15, 0.01);
  addPart(root, new THREE.BoxGeometry(0.065, 0.025, 0.14), 0x6f5139, 0, 0.2, -0.18, 0.35);
  for (const sx of [-0.045, 0.045]) {
    addPart(root, new THREE.CylinderGeometry(0.012, 0.012, 0.1, 5), 0x3b2c20, sx, 0.05, 0);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.33, 0.08);
  addPart(head, new THREE.SphereGeometry(0.11, 10, 8), 0x856347, 0, 0, 0);
  addPart(head, new THREE.SphereGeometry(0.085, 8, 6), 0xe85a24, 0, -0.02, 0.045);
  addPart(head, new THREE.ConeGeometry(0.026, 0.08, 6), 0x26211c, 0, -0.01, 0.13, Math.PI / 2);
  for (const sx of [-0.065, 0.065]) {
    addPart(head, new THREE.SphereGeometry(0.02, 6, 6), 0x161412, sx, 0.02, 0.075, 0, 0, 0, { outline: false });
  }
  root.add(head);

  const { leftWing, rightWing } = createWingPair(root, 0.25, 0.0, 0.12, (w, side) => {
    const g = new THREE.BoxGeometry(0.26, 0.03, 0.15);
    g.translate(side * 0.13, 0, -0.03);
    addPart(w, g, 0x72543b);
  });

  return { root, head, leftWing, rightWing, foldZ: -1.16, foldY: -0.25 };
}

const BUILDERS = {
  jegmadar: buildKingfisher,
  szirti_sas: buildEagle,
  szurke_gem: buildHeron,
  erdei_fulesbagoly: buildOwl,
  nagy_fakopancs: buildWoodpecker,
  vorosbegy: buildRobin,
};

// ---------------------------------------------------------------------------
// Élőhely-választó és szabad pont kereső (leszálláshoz és elrepüléshez)
// ---------------------------------------------------------------------------
const HALF_WORLD = TERRAIN_SIZE / 2 - 14;
let rngState = 4242;
function rand() {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 4294967296;
}

function isFarFromOthers(x, z, list, minDist) {
  const d2 = minDist * minDist;
  for (const p of list) {
    const dx = p.x - x, dz = p.z - z;
    if (dx * dx + dz * dz < d2) return false;
  }
  return true;
}

function findLakeShorePoint(minDepth, maxDepth, occupied, minDist = 8) {
  for (let i = 0; i < 180; i++) {
    const a = rand() * Math.PI * 2;
    for (let r = 14; r <= 38; r += 1.5) {
      const x = LAKE_CENTER.x + Math.cos(a) * r;
      const z = LAKE_CENTER.z + Math.sin(a) * r;
      const depth = WATER_LEVEL - getTerrainHeight(x, z);
      if (depth >= minDepth && depth <= maxDepth && isFarFromOthers(x, z, occupied, minDist)) {
        return { x, y: getTerrainHeight(x, z), z, yaw: a + Math.PI * (0.3 + rand() * 0.4) };
      }
    }
  }
  return null;
}

function pickPerch(speciesId, envData, occupied, avoidPos = null, minFlyDist = 0) {
  const okDist = (x, z) => {
    if (!isFarFromOthers(x, z, occupied, 4)) return false;
    if (avoidPos && Math.hypot(x - avoidPos.x, z - avoidPos.z) < minFlyDist) return false;
    return true;
  };

  if (speciesId === 'szurke_gem') {
    for (let t = 0; t < 40; t++) {
      const p = findLakeShorePoint(0.06, 0.36, occupied, 8);
      if (p && (!avoidPos || Math.hypot(p.x - avoidPos.x, p.z - avoidPos.z) >= Math.min(minFlyDist, 24))) {
        return { ...p, mode: 'ground' };
      }
    }
    return { x: LAKE_CENTER.x + 22, y: getTerrainHeight(LAKE_CENTER.x + 22, LAKE_CENTER.z), z: LAKE_CENTER.z, yaw: 0, mode: 'ground' };
  }

  if (speciesId === 'jegmadar') {
    // tóhoz közeli kövek vagy bokrok
    const nearRocks = (envData.rocks || []).filter((r) => getLakeDistance(r.x, r.z) < 42);
    const nearBushes = (envData.bushes || []).filter((b) => getLakeDistance(b.x, b.z) < 44);
    const candidates = [
      ...nearRocks.map((r) => ({ x: r.x, y: r.top - 0.12, z: r.z })),
      ...nearBushes.map((b) => ({ x: b.x, y: b.y + 0.85 * b.s, z: b.z })),
    ];
    for (let t = 0; t < 30 && candidates.length; t++) {
      const c = candidates[Math.floor(rand() * candidates.length)];
      if (okDist(c.x, c.z)) return { ...c, yaw: rand() * Math.PI * 2, mode: 'perch' };
    }
    const shore = findLakeShorePoint(-0.7, -0.08, occupied, 6);
    if (shore) return { ...shore, mode: 'ground' };
    return { x: LAKE_CENTER.x + 26, y: getTerrainHeight(LAKE_CENTER.x + 26, LAKE_CENTER.z), z: LAKE_CENTER.z, yaw: 0, mode: 'ground' };
  }

  if (speciesId === 'erdei_fulesbagoly') {
    const trees = [...(envData.trees || []), ...(envData.pines || [])];
    for (let t = 0; t < 80 && trees.length; t++) {
      const tr = trees[Math.floor(rand() * trees.length)];
      const isPine = tr.s !== undefined && (envData.pines || []).includes(tr);
      const a = rand() * Math.PI * 2;
      const offR = isPine ? 0.58 * tr.s : 0.95 * tr.s;
      const x = tr.x + Math.cos(a) * offR;
      const z = tr.z + Math.sin(a) * offR;
      const y = tr.y - 0.1 + (isPine ? 6.2 : 6.15) * tr.s;
      if (okDist(x, z)) return { x, y, z, yaw: rand() * Math.PI * 2, mode: 'perch' };
    }
  }

  if (speciesId === 'nagy_fakopancs') {
    const trees = envData.trees && envData.trees.length ? envData.trees : (envData.pines || []);
    for (let t = 0; t < 80 && trees.length; t++) {
      const tr = trees[Math.floor(rand() * trees.length)];
      const a = rand() * Math.PI * 2;
      const trunkR = 0.35 * tr.s;
      const x = tr.x + Math.sin(a) * trunkR;
      const z = tr.z + Math.cos(a) * trunkR;
      const y = tr.y - 0.1 + (1.3 + rand() * 0.9) * tr.s;
      if (okDist(x, z)) {
        // yaw = a + PI -> has/csőr befelé, hát kifelé, függőlegesen kapaszkodva
        return { x, y, z, yaw: a + Math.PI, mode: 'trunk' };
      }
    }
  }

  // vorosbegy (és általános tartalék): bokrok mellett vagy út menti tisztásokon
  if (speciesId === 'vorosbegy') {
    const bushes = envData.bushes || [];
    for (let t = 0; t < 50; t++) {
      let x, z;
      if (bushes.length && rand() < 0.55) {
        const b = bushes[Math.floor(rand() * bushes.length)];
        const a = rand() * Math.PI * 2;
        x = b.x + Math.cos(a) * (1.2 + rand() * 1.4);
        z = b.z + Math.sin(a) * (1.2 + rand() * 1.4);
      } else {
        z = (rand() * 2 - 1) * (HALF_WORLD - 10);
        const side = rand() < 0.5 ? -1 : 1;
        x = getRoadX(z) + side * (5 + rand() * 5);
      }
      if (Math.abs(x) > HALF_WORLD || Math.abs(z) > HALF_WORLD) continue;
      if (getRoadDistance(x, z) < 4.5) continue;
      const y = getTerrainHeight(x, z);
      if (y < WATER_LEVEL + 0.2) continue;
      const n = getTerrainNormal(x, z);
      if (n.y < 0.85) continue;
      if (okDist(x, z)) return { x, y, z, yaw: rand() * Math.PI * 2, mode: 'ground' };
    }
  }

  const x = (rand() * 2 - 1) * 80, z = (rand() * 2 - 1) * 80;
  return { x, y: Math.max(WATER_LEVEL + 0.5, getTerrainHeight(x, z)), z, yaw: rand() * Math.PI * 2, mode: 'ground' };
}

// ---------------------------------------------------------------------------
// Példányok létrehozása és állapotgép frissítése
// ---------------------------------------------------------------------------
const birds = [];
let envRef = null;

function setBirdUserData(root, speciesId, instance) {
  root.traverse((obj) => {
    obj.userData.birdSpeciesId = speciesId;
    obj.userData.birdInstance = instance;
  });
}

function applyPerchedTransform(bird) {
  const { root, leftWing, rightWing, foldZ, foldY } = bird;
  root.position.set(bird.x, bird.y, bird.z);
  if (bird.mode === 'trunk') {
    root.rotation.set(-Math.PI / 2, bird.yaw, 0, 'YXZ');
  } else {
    root.rotation.set(0, bird.yaw, 0, 'YXZ');
  }
  leftWing.rotation.set(0, foldY, foldZ);
  rightWing.rotation.set(0, -foldY, -foldZ);
}

const COUNTS = {
  jegmadar: 3,
  szirti_sas: 2,
  szurke_gem: 3,
  erdei_fulesbagoly: 3,
  nagy_fakopancs: 3,
  vorosbegy: 3,
};

export function createBirds(scene, envData) {
  birds.length = 0;
  envRef = envData;
  const occupied = [];

  // első vörösbegy az autó közelében egy út menti tisztáson, hogy könnyen észrevehető legyen
  const startSpot = envData && envData.start ? envData.start : null;

  for (const spec of BIRD_SPECIES) {
    const count = COUNTS[spec.id] || 2;
    for (let i = 0; i < count; i++) {
      const model = BUILDERS[spec.id]();
      const bird = {
        speciesId: spec.id,
        species: spec,
        ...model,
        state: spec.id === 'szirti_sas' ? 'circling' : 'idle',
        x: 0, y: 0, z: 0, yaw: 0, mode: 'ground',
        phase: rand() * Math.PI * 2,
        nextActionTime: 1 + rand() * 3,
        peckTime: 0,
        hopTime: 0,
        cooldown: 0,
        // sas körözéshez
        circleCenter: new THREE.Vector3((i === 0 ? -25 : 35), 22 + i * 5, (i === 0 ? 20 : -35)),
        circleRadius: 34 + i * 12,
        circleSpeed: (i === 0 ? 1 : -1) * (0.14 + rand() * 0.05),
        circleAngle: rand() * Math.PI * 2,
        flapBurst: 0,
        // menekülési ívhez
        flight: null,
      };

      if (spec.id === 'szirti_sas') {
        bird.mode = 'air';
        const baseY = getTerrainHeight(bird.circleCenter.x, bird.circleCenter.z);
        bird.circleCenter.y = Math.max(20, baseY + 20 + i * 4);
      } else {
        let perch;
        if (spec.id === 'vorosbegy' && i === 0 && startSpot) {
          const z = startSpot.z + 20;
          const x = getRoadX(z) + 6.5;
          const y = getTerrainHeight(x, z);
          if (y > WATER_LEVEL + 0.3) perch = { x, y, z, yaw: -Math.PI * 0.6, mode: 'ground' };
        }
        if (!perch) perch = pickPerch(spec.id, envData, occupied);
        Object.assign(bird, perch);
        occupied.push({ x: bird.x, z: bird.z });
        applyPerchedTransform(bird);
      }

      setBirdUserData(bird.root, spec.id, bird);
      scene.add(bird.root);
      birds.push(bird);
    }
  }
  return birds;
}

const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();

function startFleeing(bird, vehiclePos) {
  const occupied = birds.filter((b) => b !== bird).map((b) => ({ x: b.x, z: b.z }));
  const minFly = 32 + rand() * 18;
  let dest = pickPerch(bird.speciesId, envRef || {}, occupied, { x: bird.x, z: bird.z }, minFly);

  // ha az új pont is közel lenne az autóhoz, próbáljunk még egyet az ellenkező irányba
  if (vehiclePos && Math.hypot(dest.x - vehiclePos.x, dest.z - vehiclePos.z) < 28) {
    const alt = pickPerch(bird.speciesId, envRef || {}, occupied, vehiclePos, 35);
    if (alt) dest = alt;
  }

  const p0 = new THREE.Vector3(bird.x, bird.y, bird.z);
  const p2 = new THREE.Vector3(dest.x, dest.y, dest.z);
  const midX = (p0.x + p2.x) * 0.5;
  const midZ = (p0.z + p2.z) * 0.5;
  const groundMid = getTerrainHeight(midX, midZ);
  const peakY = Math.max(p0.y, p2.y, groundMid) + 9 + rand() * 5;
  const p1 = new THREE.Vector3(midX, peakY, midZ);
  const dist = p0.distanceTo(p2);
  const speed = 13 + rand() * 3;

  bird.state = 'fleeing';
  bird.head.rotation.set(0, 0, 0);
  bird.flight = {
    p0, p1, p2, dest,
    t: 0,
    duration: Math.max(2.0, dist / speed),
  };
}

export function updateBirds(dt, elapsedTime, vehiclePos, vehicleSpeed = 0) {
  dt = Math.min(dt, 0.1);
  const absSpeed = Math.abs(vehicleSpeed);

  for (const bird of birds) {
    bird.phase += dt;
    if (bird.cooldown > 0) bird.cooldown = Math.max(0, bird.cooldown - dt);

    // 1. Szirti sas: folyamatos magaslati körözés + időszakos szárnycsapások
    if (bird.state === 'circling') {
      bird.circleAngle += bird.circleSpeed * dt;
      const a = bird.circleAngle;
      const cx = bird.circleCenter.x + Math.cos(a) * bird.circleRadius;
      const cz = bird.circleCenter.z + Math.sin(a) * bird.circleRadius;
      const cy = Math.max(
        bird.circleCenter.y + Math.sin(a * 2 + bird.phase * 0.2) * 2.2,
        getTerrainHeight(cx, cz) + 18,
      );
      // tangens irány
      const dir = bird.circleSpeed > 0 ? 1 : -1;
      const tx = -Math.sin(a) * dir;
      const tz = Math.cos(a) * dir;
      bird.x = cx; bird.y = cy; bird.z = cz;
      bird.yaw = Math.atan2(tx, tz);
      bird.root.position.set(cx, cy, cz);
      bird.root.rotation.set(0, bird.yaw, dir * -0.22, 'YXZ');

      // időnként 2-3 lassú szárnycsapás, egyébként vitorlázás
      if (elapsedTime > bird.nextActionTime) {
        bird.flapBurst = 2.6;
        bird.nextActionTime = elapsedTime + 5 + rand() * 5;
      }
      let flap = 0.08 + Math.sin(elapsedTime * 1.4 + bird.phase) * 0.04;
      if (bird.flapBurst > 0) {
        bird.flapBurst = Math.max(0, bird.flapBurst - dt);
        flap = Math.sin(bird.flapBurst * Math.PI * 2.3) * 0.55 + 0.1;
      }
      bird.leftWing.rotation.set(0, 0, flap);
      bird.rightWing.rotation.set(0, 0, -flap);
      bird.head.rotation.y = Math.sin(elapsedTime * 0.9 + bird.phase) * 0.25;
      continue;
    }

    // 2. Menekülés íves Bézier-pályán
    if (bird.state === 'fleeing' && bird.flight) {
      const fl = bird.flight;
      fl.t = Math.min(1, fl.t + dt / fl.duration);
      const u = fl.t;
      const inv = 1 - u;

      // másodfokú Bézier: B(u) = (1-u)^2 P0 + 2(1-u)u P1 + u^2 P2
      _p0.copy(fl.p0).multiplyScalar(inv * inv);
      _p1.copy(fl.p1).multiplyScalar(2 * inv * u);
      _p2.copy(fl.p2).multiplyScalar(u * u);
      _pos.copy(_p0).add(_p1).add(_p2);

      // érintő: B'(u) = 2(1-u)(P1 - P0) + 2u(P2 - P1)
      _tan.copy(fl.p1).sub(fl.p0).multiplyScalar(2 * inv)
        .add(_p2.copy(fl.p2).sub(fl.p1).multiplyScalar(2 * u));

      bird.x = _pos.x; bird.y = _pos.y; bird.z = _pos.z;
      bird.root.position.copy(_pos);

      const horiz = Math.hypot(_tan.x, _tan.z);
      if (horiz > 0.01) {
        bird.yaw = Math.atan2(_tan.x, _tan.z);
        const pitch = Math.atan2(_tan.y, horiz);
        bird.root.rotation.set(-pitch * 0.85, bird.yaw, 0, 'YXZ');
      }

      // gyors szárnycsapkodás
      const flap = Math.sin(elapsedTime * 22 + bird.phase) * 0.85 + 0.1;
      bird.leftWing.rotation.set(0, 0, flap);
      bird.rightWing.rotation.set(0, 0, -flap);

      if (fl.t >= 1) {
        Object.assign(bird, fl.dest);
        bird.state = 'idle';
        bird.flight = null;
        bird.cooldown = 1.8;
        applyPerchedTransform(bird);
      }
      continue;
    }

    // 3. Idle viselkedés + ijedés figyelése
    if (vehiclePos && bird.cooldown <= 0) {
      const dist = Math.hypot(bird.x - vehiclePos.x, bird.z - vehiclePos.z);
      let scareRadius = 4.2; // álló autónál csak közvetlen ütközés előtt repül el
      if (absSpeed >= 4.5) {
        scareRadius = 12 + Math.min(1, (absSpeed - 4.5) / 14) * 8; // 12m..20m
      } else if (absSpeed >= 0.8) {
        scareRadius = 6 + ((absSpeed - 0.8) / 3.7) * 5; // lassú lopakodásnál 6..11m
      }
      if (dist < scareRadius) {
        startFleeing(bird, vehiclePos);
        continue;
      }
    }

    // Időszakos fejforgatás minden ülő madárnál
    const look = Math.sin(elapsedTime * 1.6 + bird.phase) * 0.35 + Math.sin(elapsedTime * 4.1 + bird.phase) * 0.08;
    bird.head.rotation.y = Math.max(-0.55, Math.min(0.55, look));
    bird.head.rotation.x = Math.sin(elapsedTime * 1.1 + bird.phase) * 0.08;

    // Nagy fakopáncs: időnként gyors kopogtatás a törzs felé
    if (bird.speciesId === 'nagy_fakopancs') {
      if (elapsedTime > bird.nextActionTime) {
        bird.peckTime = 0.75;
        bird.nextActionTime = elapsedTime + 2.5 + rand() * 3.5;
      }
      if (bird.peckTime > 0) {
        bird.peckTime = Math.max(0, bird.peckTime - dt);
        bird.head.rotation.y = 0;
        bird.head.rotation.x = Math.abs(Math.sin(bird.peckTime * Math.PI * 10)) * 0.62;
      }
    }

    // Vörösbegy: időnként kis ugrás a helyén
    if (bird.speciesId === 'vorosbegy') {
      if (elapsedTime > bird.nextActionTime) {
        bird.hopTime = 0.28;
        bird.nextActionTime = elapsedTime + 2.2 + rand() * 3.2;
      }
      if (bird.hopTime > 0) {
        bird.hopTime = Math.max(0, bird.hopTime - dt);
        const hNorm = 1 - bird.hopTime / 0.28;
        const hopY = Math.sin(hNorm * Math.PI) * 0.22;
        bird.root.position.y = bird.y + hopY;
        const twitch = Math.sin(hNorm * Math.PI) * 0.35;
        bird.leftWing.rotation.z = bird.foldZ + twitch;
        bird.rightWing.rotation.z = -bird.foldZ - twitch;
      } else {
        bird.root.position.y = bird.y;
        bird.leftWing.rotation.z = bird.foldZ;
        bird.rightWing.rotation.z = -bird.foldZ;
      }
    }
  }
}
