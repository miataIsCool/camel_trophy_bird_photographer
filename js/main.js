import * as THREE from 'three';
import { createOutlineEffect } from './materials.js';
import { createTerrain, createWater, getTerrainHeight, getRoadX, getLakeDistance } from './terrain.js';
import { createEnvironment, createLighting, createSky, createClouds, envData } from './environment.js';
import { createVehicle } from './vehicle.js';
import { FollowCamera } from './camera.js';
import { createBirds, updateBirds } from './birds.js';
import { createPhotoMode } from './photoMode.js';
import { createAlbum } from './album.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const effect = createOutlineEffect(renderer);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.3, 2000);

const { sun } = createLighting(scene);
const sky = createSky();
const clouds = createClouds();
const terrain = createTerrain();
const water = createWater();
const envGroup = createEnvironment();
scene.add(sky, clouds, terrain, water, envGroup);

/** A foldut leglaposabb szakaszanak megkeresese. */
function findFlatRoadSpot() {
  let best = null;
  for (let z = -120; z <= 120; z += 2) {
    const x = getRoadX(z);
    if (Math.abs(x) > 120 || getLakeDistance(x, z) < 45) continue;
    let minH = Infinity, maxH = -Infinity;
    for (let dz = -8; dz <= 8; dz += 2) {
      const h = getTerrainHeight(getRoadX(z + dz), z + dz);
      minH = Math.min(minH, h); maxH = Math.max(maxH, h);
    }
    const score = maxH - minH;
    if (!best || score < best.score) {
      const slope = (getRoadX(z + 1) - getRoadX(z - 1)) / 2;
      best = { score, x, z, heading: Math.atan2(slope, 1) };
    }
  }
  return best;
}

const spot = findFlatRoadSpot();
envData.start = spot;
const birds = createBirds(scene, envData);
const car = createVehicle(scene, spot);
const followCam = new FollowCamera(camera, canvas);
followCam.update(0.016, car);
let album = null;
const photoMode = createPhotoMode({
  scene, camera, effect, canvas,
  vehicle: car,
  birds,
  occluders: [terrain, envGroup],
  followCam,
  onCapture: () => { if (album) album.refresh(); },
});
album = createAlbum({ vehicle: car, followCam, photoMode });

// HUD
const speedEl = document.getElementById('speed');
const debugEl = document.getElementById('debug');
const debug = location.hash === '#debug';
if (debug) {
  debugEl.hidden = false;
  window.game = { car, camera, followCam, birds, photoMode, album };
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  effect.setSize(window.innerWidth, window.innerHeight);
});

const sunOffset = new THREE.Vector3(90, 120, 60);
const clock = new THREE.Clock();
let hudTimer = 0;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;

  car.update(dt);
  updateBirds(dt, t, car.position, car.state.speed);
  if (photoMode.active) photoMode.update(dt);
  else {
    photoMode.update(dt);
    followCam.update(dt, car);
  }

  // a napfeny arnyekterkepe az autot koveti
  sun.target.position.copy(car.position);
  sun.position.copy(car.position).add(sunOffset);

  sky.position.copy(camera.position);
  clouds.userData.update(dt);
  water.userData.update(t);

  hudTimer += dt;
  if (hudTimer > 0.1) {
    hudTimer = 0;
    speedEl.textContent = Math.round(car.speedKmh);
    if (debug) {
      const s = car.state;
      let nearest = null, minD = Infinity;
      const counts = { idle: 0, fleeing: 0, circling: 0 };
      for (const b of birds) {
        counts[b.state] = (counts[b.state] || 0) + 1;
        const d = Math.hypot(b.x - s.x, b.z - s.z);
        if (d < minD) { minD = d; nearest = b; }
      }
      debugEl.textContent = `x=${s.x.toFixed(1)} z=${s.z.toFixed(1)} v=${s.speed.toFixed(2)} ` +
        `groundErr=${s.groundError.toFixed(3)} | birds=${birds.length} ` +
        `(idle:${counts.idle} flee:${counts.fleeing} circ:${counts.circling}) ` +
        `near=${nearest ? `${nearest.speciesId}@${minD.toFixed(1)}m` : '-'}`;
    }
  }
  effect.render(scene, camera);
  photoMode.captureIfPending();
}
animate();
