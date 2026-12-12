import * as THREE from 'three';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';

// 3 fokozatú gradient map: sötét árnyék, középtónus, világos tónus
let gradientMap = null;
export function getGradientMap() {
  if (!gradientMap) {
    const data = new Uint8Array([
      110, 110, 110, 255,
      190, 190, 190, 255,
      255, 255, 255, 255,
    ]);
    gradientMap = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    gradientMap.minFilter = THREE.NearestFilter;
    gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.generateMipmaps = false;
    gradientMap.needsUpdate = true;
  }
  return gradientMap;
}

// Színpaletta
export const PALETTE = {
  grassLight: 0x9db55a,
  grassDark: 0x6f8f3e,
  olive: 0x7a8442,
  dirt: 0xc89654,
  dirtDark: 0xa66a3a,
  sand: 0xe6d3a0,
  rock: 0x8d867a,
  rockBrown: 0x7d6650,
  cream: 0xf0e4c4,
  water: 0x58c7c4,
  foam: 0xf4fbf2,
  trunk: 0x6b4a32,
  pine: 0x4f7a47,
  pineDark: 0x3f6540,
  leaf: 0x8fb04c,
  leafAlt: 0xb0b84a,
  bush: 0x6f9a48,
};

/**
 * Központi material-gyár: minden objektum MeshToonMaterial.
 * options.outline === false -> a körvonal kikapcsolása az adott materialon.
 * options.outlineThickness -> egyedi vastagság.
 */
export function createToonMaterial({ color = 0xffffff, outline = true, outlineThickness, ...rest } = {}) {
  const mat = new THREE.MeshToonMaterial({ color, gradientMap: getGradientMap(), ...rest });
  if (!outline) {
    mat.userData.outlineParameters = { visible: false };
  } else if (outlineThickness !== undefined) {
    mat.userData.outlineParameters = { thickness: outlineThickness };
  }
  return mat;
}

export function createOutlineEffect(renderer) {
  return new OutlineEffect(renderer, {
    defaultThickness: 0.003,
    defaultColor: [0.12, 0.1, 0.08],
    defaultAlpha: 1,
    defaultKeepAlive: true,
  });
}
