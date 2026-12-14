import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createToonMaterial, PALETTE } from './materials.js';
import {
  getTerrainHeight, getTerrainNormal, getRoadDistance, getLakeDistance,
  TERRAIN_SIZE, WATER_LEVEL, LAKE_CENTER,
} from './terrain.js';

export const HORIZON_COLOR = 0xf6dcc0;
const TOP_COLOR = 0x8cc8ee;

// determinisztikus RNG
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// geometria + vertex szín, nem indexelt (egyesítéshez)
function part(geo, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  geo.scale(sx, sy, sz);
  geo.translate(x, y, z);
  const g = geo.index ? geo.toNonIndexed() : geo;
  const col = new THREE.Color(color);
  const arr = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < arr.length; i += 3) { arr[i] = col.r; arr[i + 1] = col.g; arr[i + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}

function buildPineGeometry() {
  return mergeGeometries([
    part(new THREE.CylinderGeometry(0.25, 0.4, 2, 6), PALETTE.trunk, 0, 1, 0),
    part(new THREE.ConeGeometry(2.2, 3, 8), PALETTE.pineDark, 0.1, 3.0, 0),
    part(new THREE.ConeGeometry(1.8, 2.8, 8), PALETTE.pine, -0.1, 4.6, 0.1),
    part(new THREE.ConeGeometry(1.3, 2.6, 8), PALETTE.pine, 0.05, 6.1, -0.05),
    part(new THREE.ConeGeometry(0.8, 2.0, 8), PALETTE.leaf, 0, 7.4, 0),
  ]);
}
function buildDeciduousGeometry() {
  return mergeGeometries([
    part(new THREE.CylinderGeometry(0.3, 0.5, 3, 6), PALETTE.trunk, 0, 1.5, 0),
    part(new THREE.IcosahedronGeometry(2.2, 1), PALETTE.leaf, 0, 4.4, 0),
    part(new THREE.IcosahedronGeometry(1.6, 1), PALETTE.leafAlt, 1.3, 3.8, 0.5),
    part(new THREE.IcosahedronGeometry(1.5, 1), PALETTE.leaf, -1.2, 3.9, -0.6),
  ]);
}
function buildBushGeometry() {
  return mergeGeometries([
    part(new THREE.IcosahedronGeometry(0.9, 1), PALETTE.bush, 0, 0.6, 0),
    part(new THREE.IcosahedronGeometry(0.7, 1), PALETTE.grassLight, 0.7, 0.45, 0.2),
    part(new THREE.IcosahedronGeometry(0.65, 1), PALETTE.bush, -0.6, 0.4, -0.3),
  ]);
}

/** Körös ütközők a fákhoz és sziklákhoz: { x, z, radius }. */
export const colliders = [];

/**
 * Tereptárgyak pozíciói a madarakhoz (és később más rendszerekhez).
 * trees: lombhullató, pines: fenyő, bushes: bokor, rocks: szikla ({ x, y, z, s | top, radius }).
 */
export const envData = {
  trees: [], pines: [], bushes: [], rocks: [],
  lake: { x: LAKE_CENTER.x, z: LAKE_CENTER.z, radius: 30, waterLevel: WATER_LEVEL },
  start: { x: 0, z: 0 },
};

/** Tereptárgyak (InstancedMesh) szórása a terepen. */
export function createEnvironment() {
  colliders.length = 0;
  envData.trees.length = envData.pines.length = envData.bushes.length = envData.rocks.length = 0;
  const group = new THREE.Group();
  const rand = mulberry32(1337);
  const half = TERRAIN_SIZE / 2 - 14;

  const vegMat = createToonMaterial({ color: 0xffffff, vertexColors: true });
  const rockMat = createToonMaterial({ color: 0xffffff });

  const buckets = {
    pine: { geo: buildPineGeometry(), mat: vegMat, items: [], max: 420 },
    tree: { geo: buildDeciduousGeometry(), mat: vegMat, items: [], max: 220 },
    bush: { geo: buildBushGeometry(), mat: vegMat, items: [], max: 260 },
    rock: { geo: new THREE.DodecahedronGeometry(1, 0), mat: rockMat, items: [], max: 120 },
  };

  const normal = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const placed = [];
  const tooClose = (x, z, r) => placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + r) ** 2);

  function tryPlace(kind, minRoad, minNy, minAboveWater, radius, scaleMin, scaleMax, tilt) {
    const b = buckets[kind];
    for (let attempt = 0; attempt < 40 && b.items.length < b.max; attempt++) {
      const x = (rand() * 2 - 1) * half, z = (rand() * 2 - 1) * half;
      if (getRoadDistance(x, z) < minRoad) continue;
      if (getLakeDistance(x, z) < 20) { /* tó és part közelében külön ellenőrzés */ }
      const y = getTerrainHeight(x, z);
      if (y < WATER_LEVEL + minAboveWater || y > 16) continue;
      getTerrainNormal(x, z, normal);
      if (normal.y < minNy) continue;
      if (tooClose(x, z, radius)) continue;
      const s = scaleMin + rand() * (scaleMax - scaleMin);
      const q = new THREE.Quaternion();
      if (tilt) q.setFromUnitVectors(up, normal.clone().lerp(up, 0.5).normalize());
      q.multiply(new THREE.Quaternion().setFromAxisAngle(up, rand() * Math.PI * 2));
      placed.push({ x, z, r: radius * s });
      b.items.push({ x, y, z, q, s });
      return true;
    }
    return false;
  }

  // sűrűbben erdő a magasabb részeken; több kör próbálkozás
  for (let i = 0; i < 2500; i++) tryPlace('pine', 9, 0.82, 1.2, 2.2, 0.8, 1.5, false);
  for (let i = 0; i < 1500; i++) tryPlace('tree', 9, 0.85, 1.0, 2.4, 0.8, 1.3, false);
  for (let i = 0; i < 1500; i++) tryPlace('bush', 6, 0.8, 0.5, 1.0, 0.7, 1.4, true);
  for (let i = 0; i < 800; i++) {
    // sziklák: meredekebb lejtőkön és a part mentén is megengedettek
    tryPlace('rock', 7, 0.55, -0.3, 1.5, 0.6, 2.2, true);
  }

  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const color = new THREE.Color();
  const rockCols = [PALETTE.cream, PALETTE.rock, PALETTE.rockBrown].map((c) => new THREE.Color(c));

  for (const [kind, b] of Object.entries(buckets)) {
    if (!b.items.length) continue;
    const mesh = new THREE.InstancedMesh(b.geo, b.mat, b.items.length);
    b.items.forEach((it, i) => {
      if (kind === 'rock') {
        sc.set(it.s * (0.8 + rand() * 0.6), it.s * (0.6 + rand() * 0.5), it.s * (0.8 + rand() * 0.6));
        pos.set(it.x, it.y + sc.y * 0.25, it.z);
        color.copy(rockCols[Math.floor(rand() * rockCols.length)]);
        mesh.setColorAt(i, color);
        colliders.push({ x: it.x, z: it.z, radius: Math.max(sc.x, sc.z) * 0.95 });
        envData.rocks.push({ x: it.x, y: it.y, z: it.z, radius: Math.max(sc.x, sc.z), top: it.y + sc.y * 1.0 });
      } else {
        sc.setScalar(it.s);
        pos.set(it.x, it.y - 0.1, it.z);
        if (kind === 'pine') {
          colliders.push({ x: it.x, z: it.z, radius: 0.6 * it.s });
          envData.pines.push({ x: it.x, y: it.y, z: it.z, s: it.s });
        } else if (kind === 'tree') {
          colliders.push({ x: it.x, z: it.z, radius: 0.7 * it.s });
          envData.trees.push({ x: it.x, y: it.y, z: it.z, s: it.s });
        } else if (kind === 'bush') {
          envData.bushes.push({ x: it.x, y: it.y, z: it.z, s: it.s });
        }
      }
      m.compose(pos, it.q, sc);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

// ---------- Fények, köd ----------
export function createLighting(scene) {
  const sun = new THREE.DirectionalLight(0xffe2b0, 2.6);
  sun.position.set(90, 120, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const r = 70;
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 400 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const hemi = new THREE.HemisphereLight(0xbfe3ff, 0xc9a070, 1.1);
  scene.add(hemi);

  scene.fog = new THREE.Fog(HORIZON_COLOR, 110, 390);
  scene.background = new THREE.Color(HORIZON_COLOR);
  return { sun, hemi };
}

// ---------- Égbolt ----------
export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(TOP_COLOR) },
      midColor: { value: new THREE.Color(0xc9e3ef) },
      horizonColor: { value: new THREE.Color(HORIZON_COLOR) },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        // lépcsőzetes, rajzolt hatású átmenet
        float t = smoothstep(0.0, 0.7, h);
        t = floor(t * 6.0 + 0.5) / 6.0 * 0.4 + t * 0.6;
        vec3 c = mix(horizonColor, midColor, smoothstep(0.0, 0.35, t));
        c = mix(c, topColor, smoothstep(0.3, 1.0, t));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  mat.userData.outlineParameters = { visible: false }; // különben sötét körvonal fedi az eget
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

// ---------- Felhők ----------
export function createClouds() {
  const group = new THREE.Group();
  const rand = mulberry32(99);
  const mat = createToonMaterial({ color: 0xffffff, fog: false, emissive: 0x555555 });
  const geo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 12; i++) {
    const cloud = new THREE.Group();
    const n = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < n; j++) {
      const puff = new THREE.Mesh(geo, mat);
      const s = 5 + rand() * 6;
      puff.scale.set(s * 1.3, s * 0.7, s);
      puff.position.set((j - n / 2) * 8 + rand() * 3, rand() * 3, rand() * 5);
      cloud.add(puff);
    }
    cloud.position.set((rand() * 2 - 1) * 280, 70 + rand() * 30, (rand() * 2 - 1) * 280);
    cloud.userData.speed = 1.2 + rand() * 1.5;
    group.add(cloud);
  }
  group.userData.update = (dt) => {
    for (const c of group.children) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 300) c.position.x = -300;
    }
  };
  return group;
}
