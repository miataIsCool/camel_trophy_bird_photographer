import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Harmadik szemelyu koveto kamera egeres korbeforgatassal. */
export class FollowCamera {
  constructor(camera, domElement) {
    this.camera = camera;
    this.offsetYaw = 0;   // az auto mogotti iranyhoz kepesti elteres
    this.pitch = 0.32;
    this.distance = 10;
    this.idle = 0;
    this.dragging = false;
    this.lookAt = new THREE.Vector3();
    this.enabled = true;
    this.initialized = false;

    domElement.addEventListener('contextmenu', (e) => e.preventDefault());
    domElement.addEventListener('pointerdown', (e) => {
      if (!this.enabled || e.button !== 0) return;
      this.dragging = true;
      domElement.setPointerCapture(e.pointerId);
    });
    domElement.addEventListener('pointerup', (e) => {
      this.dragging = false;
      if (domElement.hasPointerCapture(e.pointerId)) domElement.releasePointerCapture(e.pointerId);
    });
    domElement.addEventListener('pointermove', (e) => {
      if (!this.enabled || !this.dragging) return;
      this.offsetYaw = wrapAngle(this.offsetYaw - e.movementX * 0.005);
      this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * 0.004, 0.05, 1.2);
      this.idle = 0;
    });
    domElement.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.distance = THREE.MathUtils.clamp(this.distance + Math.sign(e.deltaY) * 0.8, 6, 16);
    }, { passive: false });
  }

  update(dt, car) {
    dt = Math.min(dt, 0.1);
    const p = car.position;

    // ha nem forgatjuk es haladunk, lassan visszaall az auto moge
    this.idle += dt;
    if (!this.dragging && this.idle > 2.5 && Math.abs(car.state.speed) > 2) {
      this.offsetYaw -= this.offsetYaw * (1 - Math.exp(-1.2 * dt));
      this.pitch += (0.32 - this.pitch) * (1 - Math.exp(-0.8 * dt));
    }

    const yaw = car.heading + Math.PI + this.offsetYaw;
    const horiz = Math.cos(this.pitch) * this.distance;
    const desired = new THREE.Vector3(
      p.x + Math.sin(yaw) * horiz,
      p.y + 1.6 + Math.sin(this.pitch) * this.distance,
      p.z + Math.cos(yaw) * horiz,
    );
    const target = new THREE.Vector3(p.x, p.y + 1.4, p.z);

    if (!this.initialized) {
      this.camera.position.copy(desired);
      this.lookAt.copy(target);
      this.initialized = true;
    } else {
      const k = 1 - Math.exp(-6 * dt);
      this.camera.position.lerp(desired, k);
      this.lookAt.lerp(target, 1 - Math.exp(-12 * dt));
    }

    const minY = getTerrainHeight(this.camera.position.x, this.camera.position.z) + 1.5;
    if (this.camera.position.y < minY) this.camera.position.y = minY;
    this.camera.lookAt(this.lookAt);
  }
}
