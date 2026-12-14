import * as THREE from 'three';
import { createToonMaterial } from './materials.js';
import {
  getTerrainHeight, getTerrainNormal, getRoadDistance, TERRAIN_SIZE, WATER_LEVEL, LAKE_CENTER,
} from './terrain.js';
import { colliders } from './environment.js';

// ---------------------------------------------------------------------------
// Meretek (meter). Az auto eleje a lokalis +Z, a bal oldala a lokalis +X.
// ---------------------------------------------------------------------------
const WHEEL_RADIUS = 0.46;
const WHEEL_WIDTH = 0.32;
const WHEELBASE = 2.8;
const TRACK = 1.72;

const COLORS = {
  sand: 0xd8a334,
  black: 0x1c1b1a,
  glass: 0x26343a,
  tire: 0x23201d,
  hub: 0xb9b3a4,
  olive: 0x6b7a3a,
  rust: 0x9a4a2c,
  lamp: 0xfff1b8,
  tailOff: 0x7a1a14,
  tailOn: 0xff3a24,
};

// ---------------------------------------------------------------------------
// Modell
// ---------------------------------------------------------------------------
function box(group, mat, w, h, l, x, y, z, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  group.add(m);
  return m;
}
function cyl(group, mat, rTop, rBot, h, seg, x, y, z, rotX = 0, rotZ = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat);
  m.position.set(x, y, z);
  m.rotation.set(rotX, 0, rotZ);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

/**
 * A karosszeria vizualis csoportja (kerekek nelkul). Egy kulso .glb modellre
 * cserelheto: csak ugyanezt a { group, brakeMaterial } alakot kell visszaadni,
 * a group eleje legyen +Z, a talaj pedig y = 0.
 */
export function createBodyMesh() {
  const g = new THREE.Group();
  const sand = createToonMaterial({ color: COLORS.sand });
  const black = createToonMaterial({ color: COLORS.black });
  const glass = createToonMaterial({ color: COLORS.glass, outline: false });
  const olive = createToonMaterial({ color: COLORS.olive });
  const rust = createToonMaterial({ color: COLORS.rust });
  const lamp = createToonMaterial({ color: COLORS.lamp, emissive: 0x8a7a40 });
  const brakeMaterial = createToonMaterial({ color: COLORS.tailOff, emissive: 0x2a0502 });

  // Also karosszeria, motorhazteto-szint es ov-vonal
  box(g, sand, 1.8, 0.8, 4.7, 0, 0.9, 0);
  box(g, sand, 1.2, 0.1, 1.3, 0, 1.33, 1.6); // motorhazteto-reszlet
  // Fulke
  box(g, sand, 1.72, 0.65, 3.1, 0, 1.625, -0.75);
  box(g, sand, 1.84, 0.07, 3.3, 0, 1.97, -0.7); // tetolemez
  // Ablakok (lapos, sotet)
  box(g, glass, 1.76, 0.42, 0.85, 0, 1.64, 0.3, false);
  box(g, glass, 1.76, 0.42, 0.85, 0, 1.64, -0.65, false);
  box(g, glass, 1.76, 0.42, 0.9, 0, 1.64, -1.65, false);
  box(g, glass, 1.5, 0.45, 0.06, 0, 1.64, 0.82, false); // szelvedo
  box(g, glass, 1.3, 0.4, 0.06, 0, 1.64, -2.31, false); // hatso ablak

  // Sarvedoivek
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) {
      box(g, black, 0.22, 0.12, 1.15, sx * 0.98, 1.02, sz * 1.4);
      box(g, black, 0.1, 0.34, 1.15, sx * 1.0, 0.85, sz * 1.4);
    }
  }
  // Lokharitok
  box(g, black, 1.95, 0.25, 0.3, 0, 0.62, 2.5);
  box(g, black, 1.95, 0.25, 0.3, 0, 0.62, -2.5);
  // Hutoracs es fenyszorok
  box(g, black, 1.1, 0.36, 0.06, 0, 1.0, 2.37);
  for (const sx of [1, -1]) {
    cyl(g, lamp, 0.15, 0.15, 0.08, 14, sx * 0.7, 1.0, 2.38, Math.PI / 2);
    // hatso lampak
    box(g, brakeMaterial, 0.14, 0.32, 0.06, sx * 0.8, 1.15, -2.37, false);
  }
  // Elso gallytoro racs
  for (const sx of [-0.72, 0, 0.72]) box(g, black, 0.06, 0.7, 0.06, sx, 1.0, 2.7);
  box(g, black, 1.55, 0.06, 0.06, 0, 0.7, 2.7);
  box(g, black, 1.55, 0.06, 0.06, 0, 1.3, 2.7);
  for (const sx of [1, -1]) box(g, black, 0.06, 0.06, 0.4, sx * 0.72, 1.0, 2.5);
  // Tukrok
  for (const sx of [1, -1]) {
    box(g, black, 0.3, 0.05, 0.05, sx * 1.0, 1.5, 0.78);
    box(g, black, 0.12, 0.3, 0.2, sx * 1.15, 1.5, 0.78);
  }
  // Snorkel (jobb oldal = -X)
  cyl(g, black, 0.05, 0.05, 1.15, 8, -0.95, 1.5, 0.95);
  box(g, black, 0.12, 0.14, 0.16, -0.95, 2.1, 0.98);
  box(g, black, 0.1, 0.1, 0.3, -0.95, 0.95, 1.15);

  // Tetocsomagtarto
  const rackY = 2.15;
  for (const sx of [1, -1]) {
    box(g, black, 0.05, 0.05, 3.3, sx * 0.82, rackY, -0.7);
    box(g, black, 0.05, 0.14, 0.05, sx * 0.82, 2.06, -2.1);
    box(g, black, 0.05, 0.14, 0.05, sx * 0.82, 2.06, 0.7);
  }
  for (const z of [-2.2, -1.4, -0.6, 0.2, 1.0]) box(g, black, 1.64, 0.05, 0.05, 0, rackY, z);
  // 4 kiegeszito reflektor
  box(g, black, 1.64, 0.1, 0.08, 0, 2.3, 1.05);
  for (const x of [-0.6, -0.2, 0.2, 0.6]) {
    cyl(g, black, 0.13, 0.13, 0.14, 12, x, 2.3, 1.12, Math.PI / 2);
    cyl(g, lamp, 0.1, 0.1, 0.04, 12, x, 2.3, 1.2, Math.PI / 2);
  }
  // Ladak es kanna a tetejen
  box(g, olive, 0.75, 0.4, 0.55, 0.3, 2.4, -0.2);
  box(g, rust, 0.65, 0.34, 0.5, -0.4, 2.37, -0.95);
  box(g, olive, 0.4, 0.46, 0.2, 0.45, 2.42, -1.65);
  box(g, rust, 0.3, 0.4, 0.2, -0.45, 2.4, -1.75);
  box(g, black, 0.18, 0.04, 0.04, 0.45, 2.68, -1.65);

  // Potkerek a hatso ajton
  const spare = cyl(g, createToonMaterial({ color: COLORS.tire }), WHEEL_RADIUS, WHEEL_RADIUS, 0.3, 20,
    -0.2, 1.2, -2.67, Math.PI / 2);
  cyl(g, createToonMaterial({ color: COLORS.hub }), 0.25, 0.25, 0.32, 14, -0.2, 1.2, -2.67, Math.PI / 2);
  spare.castShadow = true;
  // Letra a hatso oldalon
  for (const x of [0.6, 0.86]) box(g, black, 0.04, 1.5, 0.05, x, 1.45, -2.58);
  for (let i = 0; i < 6; i++) box(g, black, 0.3, 0.035, 0.035, 0.73, 0.85 + i * 0.25, -2.6);

  return { group: g, brakeMaterial };
}

function createWheel(isFront, tireMat, hubMat) {
  const steer = new THREE.Group();
  const spin = new THREE.Group();
  steer.add(spin);
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 20), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  spin.add(tire);
  // Terepmintas tuskek, hogy latszodjon a forgas
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const lug = new THREE.Mesh(new THREE.BoxGeometry(WHEEL_WIDTH * 1.05, 0.1, 0.14), tireMat);
    lug.position.set(0, Math.cos(a) * (WHEEL_RADIUS + 0.03), Math.sin(a) * (WHEEL_RADIUS + 0.03));
    lug.rotation.x = a;
    lug.castShadow = true;
    spin.add(lug);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, WHEEL_WIDTH + 0.02, 12), hubMat);
  hub.rotation.z = Math.PI / 2;
  spin.add(hub);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(WHEEL_WIDTH + 0.06, 0.08, 0.4), tireMat);
  spin.add(bar);
  return { steer, spin, isFront };
}

// ---------------------------------------------------------------------------
// Bemenet
// ---------------------------------------------------------------------------
function createInput() {
  const keys = new Set();
  const handled = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
  window.addEventListener('keydown', (e) => {
    if (handled.includes(e.code)) e.preventDefault();
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  const any = (...c) => c.some((k) => keys.has(k));
  return {
    get throttle() { return any('KeyW', 'ArrowUp') ? 1 : 0; },
    get brake() { return any('KeyS', 'ArrowDown') ? 1 : 0; },
    get steer() { return (any('KeyA', 'ArrowLeft') ? 1 : 0) - (any('KeyD', 'ArrowRight') ? 1 : 0); },
    get handbrake() { return keys.has('Space'); },
  };
}

// ---------------------------------------------------------------------------
// Jarmu + fizika
// ---------------------------------------------------------------------------
const LIMIT = TERRAIN_SIZE / 2 - 8;
const MAX_FWD = 22;
const MAX_REV = 7;
const G = 9.81;
const DEEP_WATER = WATER_LEVEL - 0.55;

const _n = new THREE.Vector3();
const _wn = new THREE.Vector3();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _q = new THREE.Quaternion();

function isWaterArea(x, z) {
  return Math.abs(x - LAKE_CENTER.x) <= 50 && Math.abs(z - LAKE_CENTER.z) <= 50;
}

export function createVehicle(scene, start) {
  const input = createInput();

  const root = new THREE.Group();
  const chassisGroup = new THREE.Group(); // dolesi csoport (a karosszeria)
  chassisGroup.position.y = 0.5; // dolesi forgaspont
  root.add(chassisGroup);
  const body = createBodyMesh();
  body.group.position.y = -0.5;
  chassisGroup.add(body.group);

  const tireMat = createToonMaterial({ color: COLORS.tire });
  const hubMat = createToonMaterial({ color: COLORS.hub });
  const wheels = [];
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const w = createWheel(sz > 0, tireMat, hubMat);
    w.steer.position.set(sx * TRACK / 2, WHEEL_RADIUS, sz * WHEELBASE / 2);
    w.lx = sx * TRACK / 2;
    w.lz = sz * WHEELBASE / 2;
    root.add(w.steer);
    wheels.push(w);
  }
  scene.add(root);

  let controlsEnabled = true;

  const state = {
    x: start.x, z: start.z, heading: start.heading,
    speed: 0, steer: 0, yawRate: 0,
    pitch: 0, roll: 0,
    tiltPitch: 0, tiltPitchVel: 0, tiltRoll: 0, tiltRollVel: 0,
    longAcc: 0, braking: false, groundError: 0,
  };

  function groundAt(lx, lz) {
    const s = Math.sin(state.heading), c = Math.cos(state.heading);
    const wx = state.x + lx * c + lz * s;
    const wz = state.z - lx * s + lz * c;
    return getTerrainHeight(wx, wz);
  }

  function resolveMountainWall(nx, nz, fx, fz, v, dt) {
    if (Math.max(Math.abs(nx), Math.abs(nz)) < 118) return { nx, nz, v };
    for (let pass = 0; pass < 3; pass++) {
      getTerrainNormal(nx, nz, _wn);
      const h = getTerrainHeight(nx, nz);
      // Ha meredek sziklafalra vagy tul magasra ert a hegyperemen, tolja vissza a volgy fele
      if (_wn.y >= 0.72 && h <= 15.5) break;
      let ux = _wn.x, uz = _wn.z;
      let len = Math.hypot(ux, uz);
      if (len < 0.05) {
        ux = -nx; uz = -nz;
        len = Math.hypot(ux, uz) || 1;
      }
      ux /= len; uz /= len;
      nx += ux * 0.35;
      nz += uz * 0.35;
      const into = -(ux * fx + uz * fz) * v;
      if (into > 0) v -= into * Math.min(0.85, 10 * dt);
    }
    return { nx, nz, v };
  }

  function resolveDeepWater(nx, nz, fx, fz, v, dt) {
    const s = Math.sin(state.heading), c = Math.cos(state.heading);
    for (let pass = 0; pass < 3; pass++) {
      let pushed = false;
      for (const d of [-1.6, 0, 1.6]) {
        const px = nx + s * d, pz = nz + c * d;
        if (!isWaterArea(px, pz)) continue;
        const h = getTerrainHeight(px, pz);
        if (h >= DEEP_WATER) continue;

        getTerrainNormal(px, pz, _wn);
        let ux = _wn.x, uz = _wn.z;
        let len = Math.hypot(ux, uz);
        if (len < 0.02) {
          ux = px - LAKE_CENTER.x;
          uz = pz - LAKE_CENTER.z;
          len = Math.hypot(ux, uz) || 1;
        }
        ux /= len; uz /= len;

        const push = Math.min(0.9, Math.max(0.15, (DEEP_WATER - h) * 1.4));
        nx += ux * push;
        nz += uz * push;
        const into = -(ux * fx + uz * fz) * v;
        if (into > 0) v -= into * Math.min(0.85, 10 * dt);
        pushed = true;
      }
      if (!pushed) break;
    }
    return { nx, nz, v };
  }

  function applyOrientation(dt, snap) {
    const hFL = groundAt(TRACK / 2, WHEELBASE / 2), hFR = groundAt(-TRACK / 2, WHEELBASE / 2);
    const hRL = groundAt(TRACK / 2, -WHEELBASE / 2), hRR = groundAt(-TRACK / 2, -WHEELBASE / 2);
    const tPitch = Math.atan2((hFL + hFR) / 2 - (hRL + hRR) / 2, WHEELBASE);
    const tRoll = Math.atan2((hFL + hRL) / 2 - (hFR + hRR) / 2, TRACK);
    const k = snap ? 1 : 1 - Math.exp(-14 * dt);
    state.pitch += (tPitch - state.pitch) * k;
    state.roll += (tRoll - state.roll) * k;
    const y = (hFL + hFR + hRL + hRR) / 4;
    root.position.set(state.x, y, state.z);
    _e.set(-state.pitch, state.heading, state.roll, 'YXZ');
    root.quaternion.setFromEuler(_e);
    return { y, tPitch, tRoll };
  }

  function update(dt) {
    dt = Math.min(dt, 0.05);
    const f = { x: Math.sin(state.heading), z: Math.cos(state.heading) };

    // --- Terep lejtese a haladasi iranyban ---
    getTerrainNormal(state.x, state.z, _n);
    const slope = -(_n.x * f.x + _n.z * f.z) / Math.max(_n.y, 0.2); // dh/ds
    const prevSpeed = state.speed;
    let v = state.speed;
    let acc = 0;
    let braking = false;

    // --- Gaz / fek / tolatas ---
    const thr = controlsEnabled ? input.throttle : 0;
    const brk = controlsEnabled ? input.brake : 0;
    const steerIn = controlsEnabled ? input.steer : 0;
    const hb = controlsEnabled ? input.handbrake : false;

    if (thr) {
      if (v < -0.3) { acc += 16; braking = true; }
      else acc += 10.5 * Math.max(0, 1 - v / MAX_FWD);
    }
    if (brk) {
      if (v > 0.3) { acc -= 16; braking = true; }
      else acc -= 7.5 * Math.max(0, 1 + v / MAX_REV);
    }
    const driving = thr || brk;

    // --- Gordulesi es kozegellenallas ---
    const onRoad = getRoadDistance(state.x, state.z) < 4.5;
    const roll = onRoad ? 0.55 : 1.3;
    const h0 = getTerrainHeight(state.x, state.z);
    const wet = isWaterArea(state.x, state.z) && h0 < WATER_LEVEL + 0.15 ? 4.5 : 0;
    const resist = roll + wet + 0.004 * v * Math.abs(v);
    // Lejtes: emelkedon lassit, lejton gyorsit
    const grade = !controlsEnabled && Math.abs(v) < 0.2
      ? 0
      : THREE.MathUtils.clamp(-G * 0.55 * slope, -5.5, 5.5);

    if (hb) {
      braking = Math.abs(v) > 0.3;
      const d = 18 * dt;
      v = Math.abs(v) <= d ? 0 : v - Math.sign(v) * d;
    } else if (!controlsEnabled) {
      // Fotozas modban lagyan fekezzen meg allasig
      braking = Math.abs(v) > 0.25;
      const d = 9 * dt;
      v = Math.abs(v) <= d ? 0 : v - Math.sign(v) * d;
    }

    // statikus surlodas
    if (!driving && !hb && Math.abs(v) < 0.6 && Math.abs(grade) < 1.6) {
      v *= Math.exp(-6 * dt);
      if (Math.abs(v) < 0.05) v = 0;
    } else {
      const r = resist * dt;
      if (Math.abs(v) <= r && !driving) v = 0;
      else v -= Math.sign(v) * Math.min(Math.abs(v), r);
      v += (acc + grade) * dt;
    }
    v = Math.max(-MAX_REV, Math.min(MAX_FWD + 6, v));
    if (v > MAX_FWD) v -= (v - MAX_FWD) * Math.min(1, 3 * dt);

    // --- Kormanyzas: sebessegfuggo szog, allo helyzetben nincs elfordulas ---
    const steerMax = 0.6 - 0.42 * Math.min(1, Math.abs(v) / 18);
    const target = steerIn * steerMax;
    const rate = Math.abs(target) > Math.abs(state.steer) ? 2.6 : 4.5;
    state.steer += (target - state.steer) * (1 - Math.exp(-rate * dt));
    let yawRate = (v * Math.tan(state.steer)) / WHEELBASE;
    yawRate = Math.max(-1.3, Math.min(1.3, yawRate));
    state.yawRate = yawRate;
    state.heading += yawRate * dt;

    // --- Mozgas, ütközések ---
    const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
    let nx = state.x + fx * v * dt;
    let nz = state.z + fz * v * dt;

    // kor-kor utkozes a fakkal es sziklakkal (3 kor az auto hossza menten)
    const sh = Math.sin(state.heading), ch = Math.cos(state.heading);
    for (let pass = 0; pass < 3; pass++) {
      for (const off of [-1.5, 0, 1.5]) {
        const radius = 0.95;
        const cx = nx + sh * off, cz = nz + ch * off;
        for (let i = 0; i < colliders.length; i++) {
          const c = colliders[i];
          const dx = cx - c.x, dz = cz - c.z;
          const rr = radius + c.radius;
          if (dx > rr || dx < -rr || dz > rr || dz < -rr) continue;
          const d2 = dx * dx + dz * dz;
          if (d2 >= rr * rr || d2 === 0) continue;
          const d = Math.sqrt(d2);
          const px = dx / d, pz = dz / d;
          nx += px * (rr - d);
          nz += pz * (rr - d);
          // csak akkor fekezzen, ha a sebesseg az akadaly fele mutat
          const intoSpeed = -(px * fx + pz * fz) * v;
          if (intoSpeed > 0) v -= intoSpeed * Math.min(0.65, 8 * dt);
        }
      }
    }

    // mely viz (csak a to teruleten): lagy kiszoritas a part fele, elakadas nelkul
    ({ nx, nz, v } = resolveDeepWater(nx, nz, fx, fz, v, dt));
    // korbevevo hegykoszoru: meredek falon nem tud felmaszni, lefele csuszik
    ({ nx, nz, v } = resolveMountainWall(nx, nz, fx, fz, v, dt));

    // palya szele: lagy megallitas csak kifele haladaskor
    if (nx > LIMIT) { nx = LIMIT; if (fx * v > 0) v *= Math.exp(-6 * dt); }
    else if (nx < -LIMIT) { nx = -LIMIT; if (fx * v < 0) v *= Math.exp(-6 * dt); }
    if (nz > LIMIT) { nz = LIMIT; if (fz * v > 0) v *= Math.exp(-6 * dt); }
    else if (nz < -LIMIT) { nz = -LIMIT; if (fz * v < 0) v *= Math.exp(-6 * dt); }

    state.x = nx; state.z = nz;
    state.speed = v;
    state.braking = braking;

    // --- Kerek forgas ---
    for (const w of wheels) {
      w.spin.rotation.x += (v * dt) / WHEEL_RADIUS;
      w.steer.rotation.y = w.isFront ? state.steer : 0;
    }

    // --- Talajkovetes ---
    const g = applyOrientation(dt, false);

    // --- Rugozas: dolés kanyarban es gyorsitaskor/fekezeskor ---
    const accRaw = (v - prevSpeed) / Math.max(dt, 1e-4);
    state.longAcc += (accRaw - state.longAcc) * (1 - Math.exp(-8 * dt));
    const latAcc = v * state.yawRate;
    const tPitch = Math.max(-0.07, Math.min(0.07, state.longAcc * 0.005));
    const tRoll = Math.max(-0.08, Math.min(0.08, latAcc * 0.006));
    const K = 55, C = 9;
    state.tiltPitchVel += (K * (tPitch - state.tiltPitch) - C * state.tiltPitchVel) * dt;
    state.tiltPitch += state.tiltPitchVel * dt;
    state.tiltRollVel += (K * (tRoll - state.tiltRoll) - C * state.tiltRollVel) * dt;
    state.tiltRoll += state.tiltRollVel * dt;
    // gyorsitas: az orr felemelkedik (negativ X forgas), balra kanyar: a bal oldal emelkedik
    chassisGroup.rotation.set(-state.tiltPitch, 0, state.tiltRoll);

    // --- Fek lampa ---
    const on = state.braking;
    body.brakeMaterial.color.setHex(on ? COLORS.tailOn : COLORS.tailOff);
    body.brakeMaterial.emissive.setHex(on ? 0xff2010 : 0x2a0502);

    // --- Hibakereso: kerekek talajtol valo elteresenek meresze ---
    root.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    let maxErr = 0;
    for (const w of wheels) {
      w.steer.getWorldPosition(p);
      const bottom = p.y - WHEEL_RADIUS;
      maxErr = Math.max(maxErr, Math.abs(bottom - getTerrainHeight(p.x, p.z)));
    }
    state.groundError = maxErr;
    return g;
  }

  // kezdeti elhelyezes
  applyOrientation(0, true);

  return {
    root, chassisGroup, state, update,
    setControlsEnabled(enabled) { controlsEnabled = Boolean(enabled); },
    get speedKmh() { return Math.abs(state.speed) * 3.6; },
    get position() { return root.position; },
    get heading() { return state.heading; },
  };
}
