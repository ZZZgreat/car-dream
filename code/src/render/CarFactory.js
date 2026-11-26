import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getTier } from '../data/tiers.js';

const gradientData = new Uint8Array([
  72, 72, 72, 255,
  140, 140, 140, 255,
  210, 210, 210, 255,
  255, 255, 255, 255
]);
const gradientMap = new THREE.DataTexture(gradientData, 4, 1, THREE.RGBAFormat);
gradientMap.minFilter = THREE.NearestFilter;
gradientMap.magFilter = THREE.NearestFilter;
gradientMap.generateMipmaps = false;
gradientMap.needsUpdate = true;

export const toonMaterial = new THREE.MeshToonMaterial({
  gradientMap,
  vertexColors: true
});

export const outlineMaterial = new THREE.MeshBasicMaterial({
  color: 0x3b302a,
  side: THREE.BackSide
});

const geometryCache = new Map();

function colorize(geometry, color) {
  geometry.deleteAttribute('uv');
  geometry.deleteAttribute('uv2');
  const count = geometry.attributes.position.count;
  const array = new Float32Array(count * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < count; i += 1) {
    array[i * 3] = c.r;
    array[i * 3 + 1] = c.g;
    array[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(array, 3));
  return geometry;
}

export function collectPart(list, geometry, color, options = {}) {
  const {
    x = 0, y = 0, z = 0,
    rx = 0, ry = 0, rz = 0,
    sx = 1, sy = 1, sz = 1
  } = options;
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  if (geo !== geometry) geometry.dispose();
  geo.scale(sx, sy, sz);
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  geo.translate(x, y, z);
  colorize(geo, color);
  list.push(geo);
  return geo;
}

export function mergeParts(list) {
  if (!list.length) return null;
  const merged = mergeGeometries(list, false);
  if (!merged) {
    console.warn('mergeGeometries failed');
    return null;
  }
  merged.computeBoundingBox();
  const box = merged.boundingBox;
  merged.translate(
    -(box.min.x + box.max.x) / 2,
    0.02 - box.min.y,
    -(box.min.z + box.max.z) / 2
  );
  merged.computeBoundingBox();
  return merged;
}

function box(list, w, h, d, color, x, y, z, options = {}) {
  const radius = options.radius ?? Math.min(0.035, Math.min(w, h, d) * 0.35);
  const geometry = new RoundedBoxGeometry(w, h, d, options.segments ?? 2, radius);
  return collectPart(list, geometry, color, { ...options, x, y, z });
}

function addWheel(list, x, z, radius, width, palette, options = {}) {
  const tire = new THREE.CylinderGeometry(radius, radius, width, 18);
  collectPart(list, tire, palette.dark, { x, y: radius, z, rz: Math.PI / 2 });
  const hub = new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, width + 0.012, 12);
  collectPart(list, hub, palette.accent, { x, y: radius, z, rz: Math.PI / 2 });
  if (options.tread !== false) {
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      box(
        list,
        width * 0.9,
        radius * 0.18,
        radius * 0.34,
        palette.dark,
        x,
        radius + Math.sin(angle) * radius * 0.92,
        z + Math.cos(angle) * radius * 0.92,
        { rz: Math.PI / 2, radius: 0.01 }
      );
    }
  }
}

function buildMaterialTier(tierDef) {
  const p = tierDef.palette;
  const parts = [];
  const style = tierDef.style;

  if (style === 'scrap') {
    box(parts, 0.82, 0.035, 0.52, p.body, 0, 0.06, 0, { ry: 0.22, radius: 0.015 });
    box(parts, 0.82, 0.03, 0.18, p.dark, 0, 0.14, 0.23, {
      rx: -0.55, ry: 0.22, radius: 0.012
    });
    for (let i = 0; i < 7; i += 1) {
      const g = new THREE.CylinderGeometry(0.022, 0.022, 0.025, 8);
      collectPart(parts, g, p.accent, {
        x: -0.32 + (i % 3) * 0.24,
        y: 0.09,
        z: -0.12 + Math.floor(i / 3) * 0.16
      });
    }
  } else if (style === 'gear') {
    const gear = new THREE.CylinderGeometry(0.24, 0.24, 0.12, 24);
    collectPart(parts, gear, p.body, { y: 0.14 });
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      box(parts, 0.09, 0.11, 0.08, p.body, Math.cos(angle) * 0.27, 0.14, Math.sin(angle) * 0.27, {
        ry: -angle, radius: 0.012
      });
    }
    const hole = new THREE.CylinderGeometry(0.07, 0.07, 0.145, 16);
    collectPart(parts, hole, p.dark, { y: 0.14 });
    for (let i = 0; i < 3; i += 1) {
      const screw = new THREE.CylinderGeometry(0.035, 0.035, 0.16, 10);
      collectPart(parts, screw, p.accent, {
        x: 0.34 + i * 0.08,
        y: 0.08,
        z: 0.18 - i * 0.14,
        rz: Math.PI / 2
      });
    }
  } else if (style === 'tire') {
    const tire = new THREE.TorusGeometry(0.24, 0.085, 12, 24);
    collectPart(parts, tire, p.body, { y: 0.3 });
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2;
      box(parts, 0.09, 0.11, 0.14, p.dark, Math.cos(angle) * 0.27, 0.3 + Math.sin(angle) * 0.27, 0, {
        rz: angle, radius: 0.01
      });
    }
    const hub = new THREE.CylinderGeometry(0.1, 0.1, 0.14, 14);
    collectPart(parts, hub, p.accent, { y: 0.3, rx: Math.PI / 2 });
    box(parts, 0.5, 0.06, 0.38, p.dark, 0, 0.03, 0.36, { radius: 0.02 });
  } else if (style === 'chassis') {
    box(parts, 0.07, 0.06, 0.82, p.body, -0.24, 0.16, 0, { radius: 0.02 });
    box(parts, 0.07, 0.06, 0.82, p.body, 0.24, 0.16, 0, { radius: 0.02 });
    for (let i = 0; i < 3; i += 1) {
      box(parts, 0.52, 0.048, 0.07, p.dark, 0, 0.16, -0.28 + i * 0.28, { radius: 0.015 });
    }
    box(parts, 0.34, 0.05, 0.3, p.accent, 0, 0.25, 0.02, { radius: 0.02 });
    [[-0.28, 0.34], [0.28, 0.34], [-0.28, -0.34], [0.28, -0.34]].forEach(([x, z]) => {
      addWheel(parts, x, z, 0.11, 0.07, p, { tread: false });
    });
  } else if (style === 'engine') {
    box(parts, 0.42, 0.26, 0.34, p.body, 0, 0.2, 0, { radius: 0.04 });
    for (let i = 0; i < 4; i += 1) {
      const cylinder = new THREE.CylinderGeometry(0.055, 0.055, 0.2, 12);
      collectPart(parts, cylinder, p.dark, { x: -0.15 + i * 0.1, y: 0.41, z: 0.01 });
      const cap = new THREE.CylinderGeometry(0.065, 0.065, 0.04, 12);
      collectPart(parts, cap, p.accent, { x: -0.15 + i * 0.1, y: 0.53, z: 0.01 });
    }
    const pipe = new THREE.CylinderGeometry(0.045, 0.045, 0.34, 10);
    collectPart(parts, pipe, p.dark, { x: 0.24, y: 0.28, z: -0.02, rx: Math.PI / 2 });
    box(parts, 0.18, 0.14, 0.2, p.accent, 0, 0.15, 0.24, { radius: 0.02 });
    box(parts, 0.5, 0.06, 0.42, p.dark, 0, 0.04, 0, { radius: 0.02 });
  } else if (style === 'shell') {
    const shell = new THREE.SphereGeometry(1, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.62);
    collectPart(parts, shell, p.body, { y: 0.12, sx: 0.36, sy: 0.32, sz: 0.28 });
    box(parts, 0.3, 0.02, 0.18, p.dark, 0, 0.37, 0.18, { rx: -0.35, radius: 0.01 });
    box(parts, 0.62, 0.07, 0.48, p.dark, 0, 0.035, 0, { radius: 0.025 });
    box(parts, 0.58, 0.05, 0.44, p.accent, 0, 0.075, 0, { radius: 0.02 });
  }

  return mergeParts(parts);
}

const CAR_STYLES = {
  truck: { length: 0.84, width: 0.44, bodyH: 0.18, cabH: 0.22, cabLen: 0.3, cabZ: 0.2, wheelR: 0.12, wheelW: 0.08 },
  bubble: { length: 0.76, width: 0.46, bodyH: 0.24, cabH: 0.14, cabLen: 0.32, cabZ: 0.02, wheelR: 0.11, wheelW: 0.075 },
  beetle: { length: 0.8, width: 0.44, bodyH: 0.19, cabH: 0.18, cabLen: 0.32, cabZ: -0.01, wheelR: 0.12, wheelW: 0.08 },
  wagon: { length: 0.9, width: 0.44, bodyH: 0.17, cabH: 0.18, cabLen: 0.54, cabZ: -0.03, wheelR: 0.115, wheelW: 0.075 },
  jeep: { length: 0.88, width: 0.46, bodyH: 0.19, cabH: 0.17, cabLen: 0.45, cabZ: -0.02, wheelR: 0.135, wheelW: 0.085 },
  coupe: { length: 0.9, width: 0.45, bodyH: 0.15, cabH: 0.15, cabLen: 0.35, cabZ: -0.09, wheelR: 0.12, wheelW: 0.08 },
  gt: { length: 0.94, width: 0.45, bodyH: 0.15, cabH: 0.17, cabLen: 0.4, cabZ: -0.06, wheelR: 0.12, wheelW: 0.08 },
  convertible: { length: 0.92, width: 0.45, bodyH: 0.16, cabH: 0.0, cabLen: 0.36, cabZ: -0.04, wheelR: 0.12, wheelW: 0.08 },
  super: { length: 0.94, width: 0.5, bodyH: 0.13, cabH: 0.13, cabLen: 0.3, cabZ: -0.08, wheelR: 0.125, wheelW: 0.09 },
  limo: { length: 1.0, width: 0.45, bodyH: 0.17, cabH: 0.21, cabLen: 0.62, cabZ: -0.05, wheelR: 0.115, wheelW: 0.075 },
  hyper: { length: 0.98, width: 0.5, bodyH: 0.12, cabH: 0.12, cabLen: 0.3, cabZ: -0.1, wheelR: 0.125, wheelW: 0.09 },
  luxgt: { length: 0.98, width: 0.44, bodyH: 0.16, cabH: 0.18, cabLen: 0.46, cabZ: -0.04, wheelR: 0.115, wheelW: 0.075 },
  concept: { length: 0.94, width: 0.48, bodyH: 0.2, cabH: 0.14, cabLen: 0.42, cabZ: 0, wheelR: 0.11, wheelW: 0.08 },
  legend: { length: 0.98, width: 0.46, bodyH: 0.18, cabH: 0.2, cabLen: 0.44, cabZ: -0.03, wheelR: 0.12, wheelW: 0.08 }
};

function buildCarTier(tierDef) {
  const cfg = CAR_STYLES[tierDef.style] || CAR_STYLES.gt;
  const p = tierDef.palette;
  const parts = [];
  const {
    length: L, width: W, bodyH: BH, cabH: CH, cabLen: CL, cabZ: CZ,
    wheelR: WR, wheelW: WW
  } = cfg;

  const wheelAxis = W / 2 - 0.005;
  const wheelZ = L * 0.29;
  const wheelInset = 0.01;
  const bodyY = WR + BH / 2 - 0.02;
  const bodyTop = WR + BH - 0.02;

  if (tierDef.style === 'truck') {
    box(parts, W, BH, L * 0.62, p.body, 0, bodyY, L * 0.17, { radius: 0.07 });
    box(parts, W * 0.9, 0.05, L * 0.46, p.dark, 0, bodyTop + 0.01, -L * 0.25, { radius: 0.02 });
    box(parts, W * 0.9, 0.12, 0.05, p.body, 0, bodyTop + 0.07, -L * 0.47, { radius: 0.02 });
    box(parts, 0.05, 0.12, L * 0.46, p.body, -W * 0.45, bodyTop + 0.07, -L * 0.25, { radius: 0.02 });
    box(parts, 0.05, 0.12, L * 0.46, p.body, W * 0.45, bodyTop + 0.07, -L * 0.25, { radius: 0.02 });
    [[-0.12, 0.03], [0.1, 0.1], [0.02, -0.12]].forEach(([x, z], i) => {
      const apple = new THREE.SphereGeometry(0.06, 10, 8);
      collectPart(parts, apple, i === 1 ? p.accent : '#C8534A', {
        x, y: bodyTop + 0.11, z: -L * 0.25 + z
      });
    });
  } else {
    box(parts, W, BH, L, p.body, 0, bodyY, 0, { radius: tierDef.style === 'jeep' ? 0.03 : 0.09 });
  }

  if (tierDef.style === 'bubble') {
    const bubble = new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58);
    collectPart(parts, bubble, p.body, { y: WR + 0.02, sx: W * 0.56, sy: BH * 1.45, sz: L * 0.52 });
  }

  if (tierDef.style === 'beetle') {
    [[-wheelAxis - 0.01, wheelZ], [wheelAxis + 0.01, wheelZ], [-wheelAxis - 0.01, -wheelZ], [wheelAxis + 0.01, -wheelZ]].forEach(([x, z]) => {
      const fender = new THREE.SphereGeometry(1, 14, 10);
      collectPart(parts, fender, p.body, { x, y: WR + 0.03, z, sx: 0.1, sy: 0.08, sz: 0.15 });
    });
  }

  if (tierDef.style !== 'convertible') {
    const glassY = bodyTop + CH * 0.36;
    box(parts, W * 0.76, CH * 0.7, CL, p.glass, 0, glassY, CZ, { radius: 0.045 });
    box(parts, W * 0.8, 0.05, CL * 0.94, p.body, 0, bodyTop + CH * 0.8, CZ, { radius: 0.025 });
    box(parts, 0.035, CH * 0.76, 0.06, p.body, -W * 0.38, glassY, CZ, { radius: 0.01 });
    box(parts, 0.035, CH * 0.76, 0.06, p.body, W * 0.38, glassY, CZ, { radius: 0.01 });
  }

  if (tierDef.style === 'convertible') {
    box(parts, W * 0.68, 0.15, 0.035, p.glass, 0, bodyTop + 0.1, 0.09, {
      rx: -0.18, radius: 0.015
    });
    [[-0.14, -0.02], [0.14, -0.02]].forEach(([x, z]) => {
      box(parts, 0.18, 0.08, 0.16, p.accent, x, bodyTop + 0.05, z, { radius: 0.025 });
      box(parts, 0.16, 0.13, 0.04, p.dark, x, bodyTop + 0.13, z - 0.06, { radius: 0.015 });
    });
    const wheel = new THREE.TorusGeometry(0.05, 0.012, 6, 12);
    collectPart(parts, wheel, p.dark, { x: -0.14, y: bodyTop + 0.19, z: 0.09, rx: Math.PI / 2 });
  }

  if (tierDef.style === 'wagon') {
    box(parts, W * 0.86, 0.035, 0.06, p.accent, 0, bodyTop + CH + 0.05, CZ - CL * 0.3, { radius: 0.012 });
    box(parts, W * 0.86, 0.035, 0.06, p.accent, 0, bodyTop + CH + 0.05, CZ + CL * 0.3, { radius: 0.012 });
    box(parts, W * 0.5, 0.16, 0.3, p.accent, 0, bodyTop + CH + 0.13, CZ, { radius: 0.04 });
    box(parts, W * 0.86, 0.02, 0.05, p.dark, 0, bodyTop + CH + 0.05, CZ - CL * 0.1, { radius: 0.008 });
  }

  if (tierDef.style === 'jeep') {
    box(parts, W * 0.72, 0.03, CL * 0.85, p.dark, 0, bodyTop + CH + 0.035, CZ, { radius: 0.01 });
    box(parts, W * 0.7, 0.025, 0.05, p.accent, 0, bodyTop + CH + 0.065, CZ - CL * 0.3, { radius: 0.008 });
    const spare = new THREE.TorusGeometry(0.11, 0.045, 8, 16);
    collectPart(parts, spare, p.dark, { y: WR + 0.02, z: -L / 2 - 0.03 });
    const spareHub = new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10);
    collectPart(parts, spareHub, p.accent, { y: WR + 0.02, z: -L / 2 - 0.01, rx: Math.PI / 2 });
    box(parts, W * 0.68, 0.05, 0.05, p.accent, 0, WR * 0.75, L / 2 + 0.045, { radius: 0.012 });
    box(parts, 0.04, 0.2, 0.05, p.accent, -W * 0.3, WR * 0.72, L / 2 + 0.05, { radius: 0.01 });
    box(parts, 0.04, 0.2, 0.05, p.accent, W * 0.3, WR * 0.72, L / 2 + 0.05, { radius: 0.01 });
  }

  if (tierDef.style === 'coupe') {
    box(parts, W * 0.92, 0.03, 0.16, p.accent, 0, bodyTop + 0.01, L / 2 - 0.15, { radius: 0.012 });
    box(parts, W * 0.82, 0.035, 0.14, p.dark, 0, bodyTop + 0.1, -L / 2 + 0.03, { radius: 0.012 });
  }

  if (tierDef.style === 'gt' || tierDef.style === 'luxgt' || tierDef.style === 'limo') {
    box(parts, W * 1.01, 0.025, L * 0.74, p.accent, 0, bodyY + 0.02, -L * 0.02, { radius: 0.01 });
    box(parts, 0.03, 0.06, 0.08, p.dark, -W * 0.38, bodyTop + 0.04, 0.12, { radius: 0.01 });
    box(parts, 0.03, 0.06, 0.08, p.dark, W * 0.38, bodyTop + 0.04, 0.12, { radius: 0.01 });
  }

  if (tierDef.style === 'limo') {
    box(parts, W * 0.8, CH * 0.32, 0.04, p.dark, 0, bodyTop + CH * 0.45, CZ - CL * 0.18, { radius: 0.01 });
    box(parts, W * 0.8, CH * 0.32, 0.04, p.dark, 0, bodyTop + CH * 0.45, CZ + CL * 0.18, { radius: 0.01 });
    box(parts, 0.03, 0.12, 0.03, p.accent, -W * 0.45, bodyTop + 0.12, L / 2 - 0.02, { radius: 0.008 });
    box(parts, 0.03, 0.12, 0.03, p.accent, W * 0.45, bodyTop + 0.12, L / 2 - 0.02, { radius: 0.008 });
  }

  if (tierDef.style === 'super' || tierDef.style === 'hyper') {
    box(parts, W * 0.88, 0.035, 0.18, p.accent, 0, bodyTop + 0.16, -L / 2 + 0.08, { radius: 0.012 });
    box(parts, 0.045, 0.16, 0.05, p.dark, -W * 0.3, bodyTop + 0.07, -L / 2 + 0.08, { radius: 0.01 });
    box(parts, 0.045, 0.16, 0.05, p.dark, W * 0.3, bodyTop + 0.07, -L / 2 + 0.08, { radius: 0.01 });
    box(parts, 0.05, 0.1, 0.24, p.dark, -W * 0.48, bodyY + 0.01, -0.08, { radius: 0.015 });
    box(parts, 0.05, 0.1, 0.24, p.dark, W * 0.48, bodyY + 0.01, -0.08, { radius: 0.015 });
  }

  if (tierDef.style === 'hyper') {
    box(parts, 0.04, 0.14, 0.26, p.accent, 0, bodyTop + 0.1, -L / 2 + 0.2, { radius: 0.01 });
    box(parts, W * 0.7, 0.02, 0.03, p.accent, 0, bodyY + 0.06, L / 2 - 0.08, { rx: -0.6, radius: 0.006 });
  }

  if (tierDef.style === 'concept') {
    [[-wheelAxis, wheelZ], [wheelAxis, wheelZ], [-wheelAxis, -wheelZ], [wheelAxis, -wheelZ]].forEach(([x, z]) => {
      collectPart(parts, new THREE.TorusGeometry(0.1, 0.025, 8, 18), p.accent, { x, y: 0.1, z, rx: Math.PI / 2 });
    });
    box(parts, 0.03, 0.05, L * 0.65, p.accent, -W * 0.5, bodyY + 0.02, 0, { radius: 0.008 });
    box(parts, 0.03, 0.05, L * 0.65, p.accent, W * 0.5, bodyY + 0.02, 0, { radius: 0.008 });
    box(parts, W * 0.5, 0.02, 0.05, p.accent, 0, bodyTop + 0.02, L / 2 - 0.06, { radius: 0.006 });
  }

  if (tierDef.style === 'legend') {
    [[-1, 0.32], [1, -0.32]].forEach(([side, tilt]) => {
      box(parts, 0.5, 0.025, 0.16, p.accent, side * 0.34, bodyTop + 0.08, -L * 0.12, {
        rz: tilt, radius: 0.01
      });
    });
    box(parts, W * 0.92, 0.03, 0.06, p.accent, 0, bodyTop + CH + 0.04, -L / 2 + 0.04, { radius: 0.01 });
  }

  if (tierDef.style !== 'concept') {
    addWheel(parts, -wheelAxis + wheelInset, wheelZ, WR, WW, p);
    addWheel(parts, wheelAxis - wheelInset, wheelZ, WR, WW, p);
    addWheel(parts, -wheelAxis + wheelInset, -wheelZ, WR, WW, p);
    addWheel(parts, wheelAxis - wheelInset, -wheelZ, WR, WW, p);
  }

  box(parts, W * 0.98, 0.055, 0.06, p.accent, 0, WR * 0.72, L / 2 - 0.01, { radius: 0.018 });
  box(parts, W * 0.98, 0.055, 0.06, p.accent, 0, WR * 0.72, -L / 2 + 0.01, { radius: 0.018 });
  box(parts, W * 0.36, 0.1, 0.04, p.dark, 0, bodyTop - 0.01, L / 2 + 0.005, { radius: 0.012 });

  [-1, 1].forEach((side) => {
    const light = new THREE.SphereGeometry(0.06, 12, 8);
    collectPart(parts, light, '#FFF6D8', {
      x: side * W * 0.3, y: bodyTop - 0.01, z: L / 2 + 0.01, sx: 1.1, sy: 0.9, sz: 0.7
    });
    box(parts, 0.1, 0.04, 0.025, '#D9534A', side * W * 0.32, bodyTop - 0.02, -L / 2 - 0.005, {
      radius: 0.008
    });
  });

  box(parts, 0.05, 0.04, 0.06, p.accent, -W * 0.4, bodyTop + 0.03, 0.1, { radius: 0.008 });
  box(parts, 0.05, 0.04, 0.06, p.accent, W * 0.4, bodyTop + 0.03, 0.1, { radius: 0.008 });

  return mergeParts(parts);
}

export function getCarGeometry(tier) {
  if (geometryCache.has(tier)) return geometryCache.get(tier);
  const tierDef = getTier(tier);
  const geometry = tierDef.kind === 'material'
    ? buildMaterialTier(tierDef)
    : buildCarTier(tierDef);
  geometryCache.set(tier, geometry);
  return geometry;
}

export function getCarMesh(tier, options = {}) {
  const group = new THREE.Group();
  const geometry = getCarGeometry(tier);
  if (!geometry) return group;

  if (options.outline !== false) {
    const outline = new THREE.Mesh(geometry, outlineMaterial);
    outline.scale.setScalar(1.045);
    outline.renderOrder = 0;
    group.add(outline);
  }

  const body = new THREE.Mesh(geometry, toonMaterial);
  body.castShadow = true;
  body.receiveShadow = false;
  body.renderOrder = 1;
  group.add(body);
  return group;
}

export function clearCarGeometryCache() {
  for (const geometry of geometryCache.values()) geometry.dispose();
  geometryCache.clear();
}
