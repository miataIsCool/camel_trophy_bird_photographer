import * as THREE from 'three';
import { createToonMaterial, PALETTE } from './materials.js';

export const TERRAIN_SIZE = 300;
export const TERRAIN_SEGMENTS = 160;
const MESH_SIZE = 520;
const MESH_SEGMENTS = 200;
export const WATER_LEVEL = -1.2;
export const LAKE_CENTER = { x: -70, z: 55 };
export const ROAD_HALF_WIDTH = 4;

// ---------- Determinisztikus zaj ----------
function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
const smooth = (t) => t * t * (3 - 2 * t);
function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = smooth(x - ix), fz = smooth(z - iz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fz;
}
function fbm(x, z, octaves) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += (valueNoise(x * freq + i * 17.3, z * freq - i * 9.1) * 2 - 1) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}
const smoothstep = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

// ---------- Földút ----------
export function getRoadX(z) {
  return Math.sin(z * 0.022) * 42 + Math.sin(z * 0.057 + 1.3) * 9 + 5;
}
function roadSlope(z) {
  return Math.cos(z * 0.022) * 42 * 0.022 + Math.cos(z * 0.057 + 1.3) * 9 * 0.057;
}
/** Közelítő távolság az út középvonalától. */
export function getRoadDistance(x, z) {
  const s = roadSlope(z);
  return Math.abs(x - getRoadX(z)) / Math.sqrt(1 + s * s);
}

export function getLakeDistance(x, z) {
  return Math.hypot(x - LAKE_CENTER.x, z - LAKE_CENTER.z);
}

// ---------- Magasság ----------
function rawHeight(x, z) {
  const big = fbm(x * 0.012, z * 0.012, 3) * 16;
  const detail = fbm(x * 0.045 + 50, z * 0.045 - 20, 4) * 3.2;
  return big + detail + 3;
}

export function getTerrainHeight(x, z) {
  let h = rawHeight(x, z);

  // út: elsimított, alacsony frekvenciájú szint az út mentén (a hegyperem előtt elfogy)
  const edgeD = Math.max(Math.abs(x), Math.abs(z));
  const d = getRoadDistance(x, z);
  const roadFade = 1 - smoothstep(118, 134, edgeD);
  const roadT = (1 - smoothstep(ROAD_HALF_WIDTH + 1, ROAD_HALF_WIDTH + 16, d)) * roadFade;
  if (roadT > 0) {
    const roadH = fbm(getRoadX(z) * 0.012, z * 0.012, 2) * 10 + 3.5;
    h = mix(h, roadH, roadT);
  }

  // tó: természetes mélyedés
  const ld = getLakeDistance(x, z);
  const lakeT = 1 - smoothstep(14, 40, ld);
  if (lakeT > 0) h = mix(h, -4.2, lakeT);

  // természetes, megmászhatatlan hegykoszorú a világ pereme körül
  const warp = fbm(x * 0.014 + 11, z * 0.014 - 7, 2) * 12;
  const rimT = smoothstep(124, 178, edgeD + warp);
  if (rimT > 0) {
    const ridge = 1 - Math.abs(fbm(x * 0.018 + 31, z * 0.018 + 19, 3));
    const mountainH = 36 + ridge * 34;
    h = mix(h, Math.max(h, mountainH), rimT);
  }

  return h;
}

export function getTerrainNormal(x, z, target = new THREE.Vector3()) {
  const e = 0.6;
  const hl = getTerrainHeight(x - e, z), hr = getTerrainHeight(x + e, z);
  const hd = getTerrainHeight(x, z - e), hu = getTerrainHeight(x, z + e);
  return target.set(hl - hr, 2 * e, hd - hu).normalize();
}

// ---------- Mesh ----------
export function createTerrain() {
  const geo = new THREE.PlaneGeometry(MESH_SIZE, MESH_SIZE, MESH_SEGMENTS, MESH_SEGMENTS);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, getTerrainHeight(pos.getX(i), pos.getZ(i)));
  }
  geo.computeVertexNormals();

  const cGrassA = new THREE.Color(PALETTE.grassLight);
  const cGrassB = new THREE.Color(PALETTE.grassDark);
  const cOlive = new THREE.Color(PALETTE.olive);
  const cDirt = new THREE.Color(PALETTE.dirt);
  const cDirtD = new THREE.Color(PALETTE.dirtDark);
  const cSand = new THREE.Color(PALETTE.sand);
  const cRock = new THREE.Color(PALETTE.rock);
  const cRockB = new THREE.Color(PALETTE.rockBrown);
  const cCream = new THREE.Color(PALETTE.cream);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = geo.attributes.normal.getY(i);
    const n = fbm(x * 0.09 + 7, z * 0.09 + 3, 3) * 0.5 + 0.5;

    // fű
    c.copy(cGrassB).lerp(cGrassA, smoothstep(0.3, 0.75, n));
    c.lerp(cOlive, smoothstep(2, 14, y) * 0.5);

    // szikla a meredek lejtőkön és a magas hegyoldalakon
    const rockT = Math.max(smoothstep(0.86, 0.72, ny), smoothstep(18, 34, y) * 0.9);
    c.lerp(n > 0.5 ? cRock : cRockB, rockT);

    // világosabb mészkő/csúcs tónus a magas hegycsúcsokon
    c.lerp(cCream, smoothstep(34, 60, y) * 0.45);

    // a part menti sav is fu (nincs homokos terep), csak kicsit sotetebb, nedvesebb zold
    const wetT = 1 - smoothstep(WATER_LEVEL, WATER_LEVEL + 1.5, y);
    c.lerp(cGrassB, wetT * 0.6 * (1 - rockT));

    // földút (a hegyperem előtt természetesen elfogy)
    const edgeD = Math.max(Math.abs(x), Math.abs(z));
    const d = getRoadDistance(x, z);
    const roadFade = 1 - smoothstep(116, 132, edgeD);
    const roadT = (1 - smoothstep(ROAD_HALF_WIDTH - 1, ROAD_HALF_WIDTH + 1.5, d)) * roadFade;
    const roadCol = cDirt.clone().lerp(cDirtD, smoothstep(0.4, 0.8, n) * 0.6);
    c.lerp(roadCol, roadT);

    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  // a terepen kikapcsolt outline: csak a tereptárgyak kapnak körvonalat
  const mat = createToonMaterial({ color: 0xffffff, vertexColors: true, outline: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

// ---------- Víz ----------
export function createWater() {
  const size = 100, seg = 80;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const deep = new THREE.Color(PALETTE.water).multiplyScalar(0.8);
  const shallow = new THREE.Color(PALETTE.water).lerp(new THREE.Color(0xdff7ee), 0.55);
  const foam = new THREE.Color(PALETTE.foam);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + LAKE_CENTER.x, wz = pos.getZ(i) + LAKE_CENTER.z;
    const depth = WATER_LEVEL - getTerrainHeight(wx, wz);
    c.copy(deep).lerp(shallow, 1 - smoothstep(0, 2.2, depth));
    if (depth > -0.15 && depth < 0.45) c.copy(foam); // habcsík a parton
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = createToonMaterial({
    color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.78,
    outline: false, depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(LAKE_CENTER.x, WATER_LEVEL, LAKE_CENTER.z);
  mesh.renderOrder = 1;
  mesh.userData.update = (t) => {
    mesh.position.y = WATER_LEVEL + Math.sin(t * 1.2) * 0.04;
    mat.opacity = 0.74 + Math.sin(t * 0.8) * 0.04;
  };
  return mesh;
}
