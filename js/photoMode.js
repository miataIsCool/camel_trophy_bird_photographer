import * as THREE from 'three';
import { STORAGE_KEY, getBirdAlbum, saveBirdPhoto } from './album.js';

export { STORAGE_KEY, getBirdAlbum };

const FOV_MIN = 14; // 4.0x
const FOV_MAX = 55; // 1.0x
const ZOOM_MIN = 1.0;
const ZOOM_MAX = 4.0;
const PITCH_MIN = THREE.MathUtils.degToRad(-45);
const PITCH_MAX = THREE.MathUtils.degToRad(70);
const SHOT_COOLDOWN = 0.8;
const SNAP_W = 640;
const SNAP_H = 400;

function zoomToFov(z) {
  const t = (z - ZOOM_MIN) / (ZOOM_MAX - ZOOM_MIN);
  return THREE.MathUtils.lerp(FOV_MAX, FOV_MIN, t);
}

export function createPhotoMode({ scene, camera, effect, canvas, vehicle, birds, occluders, followCam, onCapture }) {
  const viewfinderEl = document.getElementById('viewfinder');
  const reticleEl = document.getElementById('vf-reticle');
  const zoomEl = document.getElementById('vf-zoom');
  const targetEl = document.getElementById('vf-target');
  const flashEl = document.getElementById('shutter-flash');
  const toastEl = document.getElementById('photo-toast');
  const toastImg = document.getElementById('toast-img');
  const toastCaption = document.getElementById('toast-caption');
  const birdCountEl = document.getElementById('bird-count');
  const hudEl = document.getElementById('hud');

  // Ideiglenes 2D vászon a 640x400-as JPEG kivágáshoz
  const snapCanvas = document.createElement('canvas');
  snapCanvas.width = SNAP_W;
  snapCanvas.height = SNAP_H;
  const snapCtx = snapCanvas.getContext('2d');

  const raycaster = new THREE.Raycaster();
  const _camPos = new THREE.Vector3();
  const _camDir = new THREE.Vector3();
  const _rootPos = new THREE.Vector3();
  const _headPos = new THREE.Vector3();
  const _bodyPos = new THREE.Vector3();
  const _ndc = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _roofLocal = new THREE.Vector3(0, 2.9, 0.35);

  let active = false;
  let paused = false;
  let camYaw = 0;
  let camPitch = 0;
  let zoom = ZOOM_MIN;
  let targetZoom = ZOOM_MIN;
  let cooldown = 0;
  let pendingCapture = false;
  let toastTimer = 0;
  let wasLocked = false;
  let ignoringUnlock = false;

  // Fallback egérhúzás Pointer Lock nélkül
  let dragging = false;
  let dragDistance = 0;
  let lastClientX = 0;
  let lastClientY = 0;
  const keys = new Set();

  function refreshBirdCount() {
    if (birdCountEl) birdCountEl.textContent = String(Object.keys(getBirdAlbum()).length);
  }
  refreshBirdCount();

  function requestLock() {
    if (document.pointerLockElement === canvas || !canvas.requestPointerLock) return;
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Pointer Lock nem támogatott vagy tiltott -> marad az egérhúzásos fallback
    }
  }

  function releaseLock() {
    if (document.pointerLockElement === canvas && document.exitPointerLock) {
      ignoringUnlock = true;
      try {
        document.exitPointerLock();
      } catch {
        ignoringUnlock = false;
      }
    }
  }

  function enter() {
    if (active) return;
    active = true;
    dragging = false;
    pendingCapture = false;
    followCam.enabled = false;
    vehicle.setControlsEnabled(false);

    // Kezdeti irány a kamera aktuális nézési iránya felől
    camera.getWorldDirection(_camDir);
    camYaw = Math.atan2(-_camDir.x, -_camDir.z);
    camPitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(_camDir.y, -1, 1)), PITCH_MIN, PITCH_MAX);
    zoom = ZOOM_MIN;
    targetZoom = ZOOM_MIN;
    camera.fov = zoomToFov(zoom);
    camera.updateProjectionMatrix();

    viewfinderEl.hidden = false;
    hudEl.hidden = true;
    requestLock();
  }

  function exit() {
    if (!active) return;
    active = false;
    dragging = false;
    pendingCapture = false;
    keys.clear();
    followCam.enabled = true;
    vehicle.setControlsEnabled(true);

    camera.fov = 60;
    camera.updateProjectionMatrix();

    viewfinderEl.hidden = true;
    reticleEl.classList.remove('locked');
    targetEl.textContent = '';
    hudEl.hidden = false;
    releaseLock();
  }

  function setPaused(value) {
    paused = Boolean(value);
    dragging = false;
    pendingCapture = false;
    keys.clear();
    if (paused) {
      releaseLock();
      if (active) viewfinderEl.hidden = true;
    } else if (active) {
      viewfinderEl.hidden = false;
      hudEl.hidden = true;
      followCam.enabled = false;
      vehicle.setControlsEnabled(false);
    }
  }

  function toggle() {
    if (active) exit();
    else enter();
  }

  function triggerShutter() {
    if (!active || cooldown > 0 || pendingCapture) return;
    cooldown = SHOT_COOLDOWN;
    pendingCapture = true;
  }

  // Madárfelismerés: Frustum + Távolság + Raycast takarás nélkül
  function detectAimedBird() {
    camera.updateMatrixWorld();
    _camPos.copy(camera.position);
    const maxRange = Math.min(160, 45 * zoom);

    let best = null;
    let bestScore = Infinity;

    for (const bird of birds) {
      bird.root.updateMatrixWorld(true);
      bird.root.getWorldPosition(_rootPos);
      bird.head.getWorldPosition(_headPos);
      _bodyPos.copy(_rootPos).lerp(_headPos, 0.55);

      const dist = _camPos.distanceTo(_bodyPos);
      if (dist > maxRange || dist < 0.8) continue;

      _ndc.copy(_bodyPos).project(camera);
      if (_ndc.z < -1 || _ndc.z >= 1) continue;
      if (Math.abs(_ndc.x) > 0.38 || Math.abs(_ndc.y) > 0.38) continue;

      // Kitakarás ellenőrzése a terep és tereptárgyak felé (az autó nincs az occluders listában)
      raycaster.set(_camPos, _dir.copy(_bodyPos).sub(_camPos).normalize());
      raycaster.near = 0.2;
      raycaster.far = Math.max(0.25, dist - 0.55);
      let occluded = raycaster.intersectObjects(occluders, true).length > 0;

      if (occluded) {
        const headDist = _camPos.distanceTo(_headPos);
        raycaster.set(_camPos, _dir.copy(_headPos).sub(_camPos).normalize());
        raycaster.far = Math.max(0.25, headDist - 0.45);
        occluded = raycaster.intersectObjects(occluders, true).length > 0;
      }
      if (occluded) continue;

      const score = Math.hypot(_ndc.x, _ndc.y);
      if (score < bestScore) {
        bestScore = score;
        best = { bird, distance: dist, centerDist: score };
      }
    }
    return best;
  }

  function showToast(dataUrl, caption) {
    toastImg.src = dataUrl;
    toastCaption.textContent = caption;
    toastEl.hidden = false;
    toastTimer = 3.0;
  }

  function playFlash() {
    flashEl.classList.remove('flash');
    void flashEl.offsetWidth;
    flashEl.classList.add('flash');
  }

  function captureSnapshotDataUrl() {
    const srcW = canvas.width;
    const srcH = canvas.height;
    if (!srcW || !srcH) return '';
    const dstAspect = SNAP_W / SNAP_H;
    const srcAspect = srcW / srcH;

    let sx = 0, sy = 0, cropW = srcW, cropH = srcH;
    if (srcAspect > dstAspect) {
      cropW = srcH * dstAspect;
      sx = (srcW - cropW) * 0.5;
    } else if (srcAspect < dstAspect) {
      cropH = srcW / dstAspect;
      sy = (srcH - cropH) * 0.5;
    }
    snapCtx.drawImage(canvas, sx, sy, cropW, cropH, 0, 0, SNAP_W, SNAP_H);
    return snapCanvas.toDataURL('image/jpeg', 0.82);
  }

  function captureIfPending() {
    if (!pendingCapture) return null;
    pendingCapture = false;

    const photoDataUrl = captureSnapshotDataUrl();
    playFlash();

    const hit = detectAimedBird();
    let caption = 'Nem látszik madár a képen';
    if (hit) {
      const { bird, distance } = hit;
      const { existed } = saveBirdPhoto(bird.speciesId, photoDataUrl, distance);
      refreshBirdCount();
      caption = existed
        ? `Új fotó mentve: ${bird.species.name}`
        : `Új faj lefotózva: ${bird.species.name}`;
    }

    if (onCapture) onCapture(hit, photoDataUrl);
    showToast(photoDataUrl, caption);
    return { photoDataUrl, hit, caption };
  }

  // ---------- Eseménykezelők ----------
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    if (ignoringUnlock && !locked) {
      ignoringUnlock = false;
      wasLocked = false;
      return;
    }
    if (wasLocked && !locked && active) {
      // Esc feloldotta a Pointer Lockot -> kilépés a fotózás módból
      exit();
    }
    wasLocked = locked;
  });

  window.addEventListener('keydown', (e) => {
    if (paused) return;
    if (e.code === 'KeyC' && !e.repeat) {
      e.preventDefault();
      toggle();
      return;
    }
    if (!active) return;

    if (e.code === 'Escape') {
      e.preventDefault();
      exit();
      return;
    }
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      triggerShutter();
      return;
    }
    if (e.code === 'KeyQ' || e.code === 'KeyE') {
      keys.add(e.code);
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    dragging = false;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (paused) return;
    if (e.button === 2) {
      e.preventDefault();
      toggle();
      return;
    }
    if (!active || e.button !== 0) return;

    if (document.pointerLockElement === canvas) {
      triggerShutter();
    } else {
      dragging = true;
      dragDistance = 0;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      requestLock();
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (paused || !active) return;
    const locked = document.pointerLockElement === canvas;
    if (!locked && !dragging) return;

    const sens = 0.0028 / zoom;
    const dx = locked ? (e.movementX || 0) : (e.movementX || (e.clientX - lastClientX));
    const dy = locked ? (e.movementY || 0) : (e.movementY || (e.clientY - lastClientY));
    lastClientX = e.clientX;
    lastClientY = e.clientY;
    if (!locked) dragDistance += Math.hypot(dx, dy);

    camYaw -= dx * sens;
    camPitch = THREE.MathUtils.clamp(camPitch - dy * sens, PITCH_MIN, PITCH_MAX);
  });

  window.addEventListener('pointerup', (e) => {
    if (paused || !active || e.button !== 0) return;
    if (dragging) {
      dragging = false;
      if (dragDistance < 6) triggerShutter();
    }
  });

  canvas.addEventListener('wheel', (e) => {
    if (paused || !active) return;
    e.preventDefault();
    targetZoom = THREE.MathUtils.clamp(targetZoom - Math.sign(e.deltaY) * 0.35, ZOOM_MIN, ZOOM_MAX);
  }, { passive: false });

  // ---------- Frame-enkénti frissítés ----------
  function update(dt) {
    dt = Math.min(dt, 0.1);
    if (cooldown > 0) cooldown = Math.max(0, cooldown - dt);

    if (toastTimer > 0) {
      toastTimer = Math.max(0, toastTimer - dt);
      if (toastTimer === 0) toastEl.hidden = true;
    }

    if (!active || paused) return;

    // Q / E billentyűs zoom
    const zoomDir = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    if (zoomDir !== 0) {
      targetZoom = THREE.MathUtils.clamp(targetZoom + zoomDir * 2.0 * dt, ZOOM_MIN, ZOOM_MAX);
    }

    zoom += (targetZoom - zoom) * (1 - Math.exp(-12 * dt));
    const newFov = zoomToFov(zoom);
    if (Math.abs(camera.fov - newFov) > 0.01) {
      camera.fov = newFov;
      camera.updateProjectionMatrix();
    }

    // Kamera rögzítése a Defender tetőcsomagtartója fölé
    vehicle.root.updateMatrixWorld(true);
    camera.position.copy(_roofLocal);
    vehicle.root.localToWorld(camera.position);
    camera.rotation.set(camPitch, camYaw, 0, 'YXZ');

    // Élő kereső UI és autofókusz jelzés
    zoomEl.textContent = `ZOOM: ${zoom.toFixed(1)}x`;
    const aimed = detectAimedBird();
    if (aimed) {
      reticleEl.classList.add('locked');
      targetEl.textContent = `${aimed.bird.species.name} (${Math.round(aimed.distance)} m)`;
    } else {
      reticleEl.classList.remove('locked');
      targetEl.textContent = '';
    }
  }

  return {
    get active() { return active; },
    get paused() { return paused; },
    get zoom() { return zoom; },
    enter,
    exit,
    toggle,
    setPaused,
    triggerShutter,
    detectAimedBird,
    captureIfPending,
    update,
  };
}
