import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getTier } from '../data/tiers.js';

// 三渲二：4 段色阶，柔和漫反射，不再使用黑色描边
const gradientData = new Uint8Array([
  92, 92, 92, 255,
  152, 152, 152, 255,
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

const geometryCache = new Map();

const TIRE = '#3B3B44';
const GLASS = '#6E8FA6';
const GLASS_DARK = '#587386';
const CHROME = '#DCE6EA';
const HEADLIGHT = '#FFF2CC';
const TAILLIGHT = '#E8584A';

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
  const radius = options.radius ?? Math.min(0.03, Math.min(w, h, d) * 0.32);
  const geometry = new RoundedBoxGeometry(w, h, d, options.segments ?? 2, radius);
  return collectPart(list, geometry, color, { ...options, x, y, z });
}

function addWheel(list, x, z, radius, width, palette, options = {}) {
  const tire = new THREE.CylinderGeometry(radius, radius, width, 16);
  collectPart(list, tire, TIRE, { x, y: radius, z, rz: Math.PI / 2 });
  const hub = new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, width + 0.012, 12);
  collectPart(list, hub, palette.accent, { x, y: radius, z, rz: Math.PI / 2 });
  if (options.spokes) {
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2;
      box(
        list,
        width * 1.02,
        radius * 0.12,
        radius * 0.62,
        palette.accent,
        x,
        radius + Math.cos(angle) * radius * 0.42,
        z + Math.sin(angle) * radius * 0.42,
        { rz: Math.PI / 2, ry: angle, radius: 0.006 }
      );
    }
  }
}

// ---------------------------------------------------------------- 车形数据
// 归一化侧面轮廓：(y, z)，y=-0.5 车头，z 向上。运行时 y 轴翻到 +Z。
const PROFILES = {
  tri: [[-0.50, 0.06], [-0.50, 0.19], [-0.42, 0.23], [-0.30, 0.28], [-0.18, 0.39],
    [-0.06, 0.39], [0.02, 0.28], [0.14, 0.23], [0.50, 0.21], [0.50, 0.06]],
  van: [[-0.50, 0.06], [-0.50, 0.15], [-0.48, 0.25], [-0.40, 0.31], [-0.24, 0.36],
    [-0.12, 0.48], [0.28, 0.48], [0.44, 0.43], [0.50, 0.32], [0.50, 0.06]],
  hatch: [[-0.50, 0.06], [-0.50, 0.17], [-0.46, 0.22], [-0.34, 0.26], [-0.20, 0.29],
    [-0.08, 0.39], [0.10, 0.40], [0.26, 0.36], [0.40, 0.29], [0.48, 0.22],
    [0.50, 0.14], [0.50, 0.06]],
  pickup: [[-0.50, 0.06], [-0.50, 0.20], [-0.46, 0.25], [-0.36, 0.27], [-0.26, 0.32],
    [-0.16, 0.42], [0.02, 0.42], [0.10, 0.31], [0.22, 0.28], [0.50, 0.26],
    [0.50, 0.06]],
  buggy: [[-0.48, 0.06], [-0.48, 0.16], [-0.40, 0.22], [-0.26, 0.24], [-0.12, 0.22],
    [0.12, 0.22], [0.28, 0.24], [0.40, 0.22], [0.48, 0.18], [0.48, 0.06]],
  rally: [[-0.50, 0.06], [-0.50, 0.17], [-0.46, 0.22], [-0.34, 0.26], [-0.20, 0.29],
    [-0.08, 0.39], [0.10, 0.40], [0.26, 0.36], [0.40, 0.29], [0.48, 0.22],
    [0.50, 0.14], [0.50, 0.06]],
  truck: [[-0.50, 0.06], [-0.50, 0.18], [-0.44, 0.23], [-0.34, 0.28], [-0.28, 0.40],
    [-0.12, 0.40], [-0.06, 0.29], [0.06, 0.24], [0.50, 0.22], [0.50, 0.06]],
  bubble: [[-0.46, 0.06], [-0.46, 0.16], [-0.40, 0.23], [-0.30, 0.27], [-0.20, 0.35],
    [-0.06, 0.42], [0.12, 0.42], [0.26, 0.35], [0.38, 0.27], [0.46, 0.18],
    [0.46, 0.06]],
  beetle: [[-0.48, 0.06], [-0.48, 0.16], [-0.42, 0.21], [-0.32, 0.24], [-0.20, 0.31],
    [-0.06, 0.38], [0.10, 0.38], [0.24, 0.32], [0.36, 0.25], [0.44, 0.19],
    [0.48, 0.13], [0.48, 0.06]],
  wagon: [[-0.50, 0.06], [-0.50, 0.17], [-0.46, 0.22], [-0.32, 0.26], [-0.18, 0.29],
    [-0.06, 0.39], [0.30, 0.40], [0.44, 0.35], [0.49, 0.26], [0.50, 0.14],
    [0.50, 0.06]],
  jeep: [[-0.50, 0.06], [-0.50, 0.22], [-0.46, 0.29], [-0.40, 0.32], [-0.38, 0.44],
    [-0.10, 0.44], [-0.06, 0.34], [0.22, 0.34], [0.26, 0.45], [0.44, 0.45],
    [0.48, 0.34], [0.50, 0.20], [0.50, 0.06]],
  coupe: [[-0.50, 0.06], [-0.50, 0.13], [-0.44, 0.18], [-0.32, 0.21], [-0.18, 0.25],
    [-0.06, 0.35], [0.14, 0.35], [0.30, 0.30], [0.44, 0.23], [0.50, 0.16],
    [0.50, 0.06]],
  gt: [[-0.50, 0.06], [-0.50, 0.13], [-0.44, 0.18], [-0.30, 0.21], [-0.16, 0.25],
    [-0.04, 0.35], [0.18, 0.35], [0.36, 0.30], [0.48, 0.21], [0.50, 0.14],
    [0.50, 0.06]],
  convertible: [[-0.50, 0.06], [-0.50, 0.14], [-0.44, 0.19], [-0.30, 0.22], [-0.16, 0.25],
    [0.10, 0.25], [0.28, 0.23], [0.44, 0.21], [0.50, 0.16], [0.50, 0.06]],
  super: [[-0.50, 0.05], [-0.50, 0.11], [-0.40, 0.15], [-0.26, 0.18], [-0.12, 0.23],
    [0.02, 0.30], [0.18, 0.28], [0.34, 0.22], [0.46, 0.16], [0.50, 0.11],
    [0.50, 0.05]],
  limo: [[-0.50, 0.06], [-0.50, 0.16], [-0.47, 0.21], [-0.42, 0.24], [-0.38, 0.31],
    [-0.26, 0.34], [0.28, 0.34], [0.38, 0.31], [0.44, 0.25], [0.49, 0.18],
    [0.50, 0.13], [0.50, 0.06]],
  hyper: [[-0.50, 0.05], [-0.50, 0.10], [-0.42, 0.14], [-0.28, 0.17], [-0.14, 0.22],
    [-0.02, 0.30], [0.12, 0.28], [0.28, 0.21], [0.44, 0.15], [0.50, 0.10],
    [0.50, 0.05]],
  luxgt: [[-0.50, 0.06], [-0.50, 0.13], [-0.44, 0.18], [-0.30, 0.21], [-0.18, 0.25],
    [-0.06, 0.33], [0.18, 0.33], [0.36, 0.29], [0.46, 0.23], [0.50, 0.16],
    [0.50, 0.06]],
  concept: [[-0.50, 0.06], [-0.50, 0.12], [-0.42, 0.16], [-0.28, 0.19], [-0.14, 0.24],
    [0.02, 0.34], [0.22, 0.33], [0.38, 0.26], [0.48, 0.18], [0.50, 0.12],
    [0.50, 0.06]],
  legend: [[-0.50, 0.06], [-0.50, 0.12], [-0.42, 0.16], [-0.28, 0.19], [-0.14, 0.24],
    [0.02, 0.35], [0.24, 0.34], [0.40, 0.26], [0.48, 0.18], [0.50, 0.12],
    [0.50, 0.06]]
};

const WINDOWS = {
  tri: { ws: [[-0.30, 0.28], [-0.18, 0.38]], side: [-0.27, -0.10, 0.27, 0.37] },
  van: { ws: [[-0.42, 0.29], [-0.12, 0.47]], side: [-0.36, 0.40, 0.29, 0.44], rw: [[0.44, 0.42], [0.49, 0.32]] },
  hatch: { ws: [[-0.35, 0.25], [-0.08, 0.38]], side: [-0.31, 0.25, 0.27, 0.37], rw: [[0.26, 0.35], [0.42, 0.28]] },
  pickup: { ws: [[-0.36, 0.27], [-0.15, 0.41]], side: [-0.32, 0.06, 0.28, 0.39] },
  buggy: { ws: [[-0.34, 0.21], [-0.22, 0.32]], side: null },
  rally: { ws: [[-0.35, 0.25], [-0.08, 0.38]], side: [-0.31, 0.25, 0.27, 0.37], rw: [[0.28, 0.35], [0.42, 0.28]] },
  truck: { ws: [[-0.35, 0.29], [-0.28, 0.39]], side: [-0.32, -0.12, 0.28, 0.38] },
  bubble: { ws: [[-0.28, 0.26], [-0.04, 0.40]], side: [-0.24, 0.22, 0.26, 0.39], rw: [[0.24, 0.35], [0.37, 0.28]] },
  beetle: { ws: [[-0.33, 0.24], [-0.06, 0.37]], side: [-0.28, 0.20, 0.26, 0.35], rw: [[0.24, 0.31], [0.35, 0.25]] },
  wagon: { ws: [[-0.33, 0.25], [-0.06, 0.38]], side: [-0.30, 0.38, 0.27, 0.37], rw: [[0.42, 0.34], [0.48, 0.26]] },
  jeep: { ws: [[-0.39, 0.31], [-0.10, 0.43]], side: [-0.34, 0.20, 0.34, 0.42], rw: [[0.28, 0.44], [0.43, 0.34]] },
  coupe: { ws: [[-0.32, 0.21], [-0.06, 0.34]], side: [-0.28, 0.18, 0.24, 0.33], rw: [[0.15, 0.34], [0.44, 0.23]] },
  gt: { ws: [[-0.32, 0.21], [-0.04, 0.34]], side: [-0.28, 0.24, 0.24, 0.33], rw: [[0.20, 0.34], [0.46, 0.22]] },
  convertible: { ws: [[-0.32, 0.22], [-0.20, 0.33]], side: null },
  super: { ws: [[-0.28, 0.18], [0.00, 0.30]], side: [-0.24, 0.10, 0.19, 0.27] },
  limo: { ws: [[-0.42, 0.24], [-0.27, 0.34]], side: [-0.36, 0.34, 0.25, 0.33], rw: [[0.38, 0.31], [0.44, 0.25]] },
  hyper: { ws: [[-0.30, 0.16], [-0.02, 0.29]], side: [-0.24, 0.06, 0.17, 0.26] },
  luxgt: { ws: [[-0.32, 0.21], [-0.05, 0.33]], side: [-0.28, 0.28, 0.24, 0.31], rw: [[0.22, 0.32], [0.44, 0.23]] },
  concept: { ws: [[-0.34, 0.23], [-0.02, 0.34]], side: [-0.30, 0.24, 0.25, 0.33], rw: [[0.12, 0.33], [0.42, 0.23]] },
  legend: { ws: [[-0.33, 0.22], [-0.04, 0.34]], side: [-0.29, 0.28, 0.24, 0.32], rw: [[0.18, 0.34], [0.44, 0.24]] }
};

const WHEELS = {
  tri: { r: 0.095, w: 0.075, fy: 0.34, ry: 0.30, tri: true },
  van: { r: 0.105, w: 0.075, fy: 0.31, ry: 0.30 },
  hatch: { r: 0.108, w: 0.078, fy: 0.31, ry: 0.30 },
  pickup: { r: 0.115, w: 0.082, fy: 0.31, ry: 0.30 },
  buggy: { r: 0.145, w: 0.095, fy: 0.32, ry: 0.32 },
  rally: { r: 0.115, w: 0.082, fy: 0.31, ry: 0.30 },
  truck: { r: 0.110, w: 0.078, fy: 0.32, ry: 0.30 },
  bubble: { r: 0.105, w: 0.078, fy: 0.29, ry: 0.29 },
  beetle: { r: 0.110, w: 0.080, fy: 0.30, ry: 0.30 },
  wagon: { r: 0.112, w: 0.078, fy: 0.31, ry: 0.31 },
  jeep: { r: 0.140, w: 0.090, fy: 0.31, ry: 0.31 },
  coupe: { r: 0.115, w: 0.082, fy: 0.31, ry: 0.31 },
  gt: { r: 0.115, w: 0.082, fy: 0.31, ry: 0.31 },
  convertible: { r: 0.116, w: 0.082, fy: 0.31, ry: 0.31 },
  super: { r: 0.120, w: 0.090, fy: 0.31, ry: 0.30 },
  limo: { r: 0.108, w: 0.075, fy: 0.32, ry: 0.32 },
  hyper: { r: 0.122, w: 0.092, fy: 0.31, ry: 0.30 },
  luxgt: { r: 0.113, w: 0.080, fy: 0.31, ry: 0.31 },
  concept: { r: 0.112, w: 0.082, fy: 0.30, ry: 0.30 },
  legend: { r: 0.115, w: 0.082, fy: 0.30, ry: 0.30 }
};

const WIDTHS = {
  tri: 0.42, van: 0.47, hatch: 0.44, pickup: 0.46, buggy: 0.48,
  rally: 0.45, truck: 0.44, bubble: 0.47, beetle: 0.45, wagon: 0.46,
  jeep: 0.47, coupe: 0.46, gt: 0.46, convertible: 0.46, super: 0.50,
  limo: 0.46, hyper: 0.51, luxgt: 0.46, concept: 0.49, legend: 0.47
};

const ROUND_LIGHTS = new Set(['tri', 'van', 'hatch', 'bubble', 'beetle', 'truck', 'concept', 'legend']);

// ---------------------------------------------------------------- 车身
function addBody(parts, style, width, color) {
  const points = PROFILES[style] || PROFILES.hatch;
  const shape = new THREE.Shape();
  points.forEach(([y, z], index) => {
    const x = -y;
    if (index === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  });
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 4,
    steps: 1
  });
  geometry.computeBoundingBox();
  const b = geometry.boundingBox;
  geometry.translate(-(b.min.x + b.max.x) / 2, 0, -(b.min.z + b.max.z) / 2);
  geometry.rotateY(-Math.PI / 2);
  collectPart(parts, geometry, color, {});
}

function addGlass(parts, style, width, palette) {
  const win = WINDOWS[style] || WINDOWS.hatch;
  const sideX = width / 2 + 0.026;

  if (win.ws) {
    const [[y1, z1], [y2, z2]] = win.ws;
    const dy = z2 - z1;
    const dz = -(y2 - y1);
    const len = Math.hypot(dy, dz) || 0.01;
    const angle = Math.atan2(-dy, dz);
    const nY = -dz / len;
    const nZ = dy / len;
    box(parts, width * 0.66, 0.016, len + 0.012, GLASS,
      0, (z1 + z2) / 2 + nY * 0.022, -(y1 + y2) / 2 + nZ * 0.022,
      { rx: angle, radius: 0.006 });
  }

  if (win.rw) {
    const [[y1, z1], [y2, z2]] = win.rw;
    const dy = z2 - z1;
    const dz = -(y2 - y1);
    const len = Math.hypot(dy, dz) || 0.01;
    const angle = Math.atan2(-dy, dz);
    const nY = -dz / len;
    const nZ = dy / len;
    box(parts, width * 0.60, 0.014, len + 0.01, GLASS_DARK,
      0, (z1 + z2) / 2 + nY * 0.022, -(y1 + y2) / 2 + nZ * 0.022,
      { rx: angle, radius: 0.005 });
  }

  if (win.side) {
    const [y0, y1, z0, z1] = win.side;
    const cy = (y0 + y1) / 2;
    const cz = (z0 + z1) / 2;
    const len = Math.abs(y1 - y0);
    const hh = z1 - z0;
    for (const sx of [-1, 1]) {
      box(parts, 0.012, hh, len, GLASS, sx * sideX, cz, -cy, { radius: 0.005 });
      box(parts, 0.014, hh * 1.02, 0.022, palette.body, sx * (sideX + 0.002), cz, -cy - len * 0.02, { radius: 0.004 });
    }
  }
  return sideX;
}

function addFace(parts, style, width, palette) {
  const front = 0.516;
  const rear = -0.516;
  const lx = width * 0.33;
  const round = ROUND_LIGHTS.has(style);

  for (const sx of [-1, 1]) {
    if (round) {
      const ring = new THREE.CylinderGeometry(0.044, 0.044, 0.012, 18);
      collectPart(parts, ring, CHROME, { x: sx * lx, y: 0.235, z: front - 0.004, rx: Math.PI / 2 });
      const lens = new THREE.CylinderGeometry(0.031, 0.031, 0.014, 18);
      collectPart(parts, lens, HEADLIGHT, { x: sx * lx, y: 0.235, z: front, rx: Math.PI / 2 });
    } else {
      box(parts, 0.082, 0.042, 0.016, HEADLIGHT, sx * lx, 0.235, front, { radius: 0.008 });
    }
    box(parts, 0.075, 0.032, 0.014, TAILLIGHT, sx * lx, 0.155, rear, { radius: 0.006 });
  }

  box(parts, width * 0.34, 0.055, 0.014, palette.dark, 0, 0.175, front + 0.004, { radius: 0.008 });
  for (const sz of [-1, 1]) {
    box(parts, width * 1.01, 0.055, 0.045, palette.accent, 0, 0.105, sz * 0.505, { radius: 0.014 });
  }

  for (const sx of [-1, 1]) {
    box(parts, 0.045, 0.024, 0.030, palette.body, sx * (width / 2 + 0.030), 0.30, 0.11, { radius: 0.008 });
    box(parts, 0.022, 0.010, 0.012, palette.dark, sx * (width / 2 + 0.014), 0.295, 0.11, { radius: 0.003 });
  }
}

// ---------------------------------------------------------------- 特色件
function addExtras(parts, style, width, palette, tier) {
  const body = palette.body;
  const accent = palette.accent;
  const dark = palette.dark;
  const W = width;

  if (style === 'tri') {
    box(parts, 0.035, 0.10, 0.36, body, -W / 2 + 0.012, 0.30, -0.30, { radius: 0.01 });
    box(parts, 0.035, 0.10, 0.36, body, W / 2 - 0.012, 0.30, -0.30, { radius: 0.01 });
    box(parts, W * 0.9, 0.10, 0.035, body, 0, 0.30, -0.47, { radius: 0.01 });
    box(parts, 0.15, 0.13, 0.15, accent, -0.04, 0.36, -0.27, { radius: 0.018 });
    box(parts, 0.11, 0.10, 0.12, body, 0.05, 0.34, -0.38, { radius: 0.016 });
  } else if (style === 'van') {
    for (const sx of [-1, 1]) {
      box(parts, 0.022, 0.022, 0.60, dark, sx * W * 0.30, 0.56, -0.10, { radius: 0.006 });
      box(parts, 0.008, 0.026, 0.70, accent, sx * (W / 2 + 0.024), 0.315, -0.10, { radius: 0.003 });
    }
    for (const gy of [-0.10, 0.10, 0.30]) {
      box(parts, W * 0.62, 0.018, 0.018, dark, 0, 0.56, -gy, { radius: 0.005 });
    }
    box(parts, 0.20, 0.05, 0.14, accent, 0, 0.535, -0.22, { radius: 0.014 });
  } else if (style === 'pickup') {
    for (const sx of [-1, 1]) {
      box(parts, 0.030, 0.075, 0.40, body, sx * (W / 2 - 0.02), 0.29, -0.29, { radius: 0.008 });
    }
    box(parts, W * 0.9, 0.075, 0.030, body, 0, 0.29, -0.48, { radius: 0.008 });
    box(parts, 0.20, 0.16, 0.18, accent, -0.03, 0.34, -0.30, { radius: 0.018 });
  } else if (style === 'buggy') {
    for (const sx of [-1, 1]) {
      for (const gy of [-0.26, 0.16]) {
        box(parts, 0.026, 0.30, 0.026, dark, sx * W * 0.34, 0.38, -gy, { radius: 0.006 });
      }
      box(parts, 0.026, 0.026, 0.44, dark, sx * W * 0.34, 0.53, 0.05, { radius: 0.006 });
      box(parts, 0.14, 0.09, 0.16, accent, sx * 0.09, 0.30, -0.02, { radius: 0.018 });
    }
    box(parts, W * 0.66, 0.024, 0.024, dark, 0, 0.50, -0.16, { radius: 0.006 });
    box(parts, W * 0.8, 0.02, 0.10, CHROME, 0, 0.10, 0.44, { radius: 0.008 });
  } else if (style === 'rally') {
    for (const sx of [-1, 1]) {
      box(parts, 0.022, 0.10, 0.022, dark, sx * W * 0.30, 0.48, -0.42, { radius: 0.005 });
      box(parts, 0.008, 0.05, 0.34, accent, sx * (W / 2 + 0.024), 0.24, 0.02, { radius: 0.003 });
    }
    box(parts, W * 0.9, 0.022, 0.10, body, 0, 0.535, -0.44, { radius: 0.008 });
    box(parts, 0.22, 0.055, 0.16, body, 0, 0.455, -0.10, { radius: 0.014 });
    box(parts, 0.10, 0.008, 0.34, accent, 0, 0.286, 0.33, { radius: 0.003 });
  } else if (style === 'truck') {
    box(parts, W * 0.94, 0.035, 0.42, body, 0, 0.25, -0.28, { radius: 0.01 });
    for (const sx of [-1, 1]) {
      box(parts, 0.022, 0.075, 0.42, body, sx * W * 0.46, 0.30, -0.28, { radius: 0.006 });
    }
    box(parts, W * 0.94, 0.075, 0.024, body, 0, 0.30, -0.48, { radius: 0.006 });
    const apples = [[-0.10, -0.20], [0.02, -0.26], [0.10, -0.36]];
    apples.forEach(([ax, az], i) => {
      const apple = new THREE.SphereGeometry(0.055, 10, 8);
      collectPart(parts, apple, i === 1 ? accent : '#D9534A', { x: ax, y: 0.32, z: az });
    });
  } else if (style === 'bubble') {
    const dome = new THREE.SphereGeometry(1, 20, 14);
    collectPart(parts, dome, body, { x: 0, y: 0.20, z: 0.02, sx: W * 0.56, sy: 0.30, sz: 0.40 });
  } else if (style === 'beetle') {
    for (const sx of [-1, 1]) {
      for (const gz of [-0.30, 0.30]) {
        const fender = new THREE.SphereGeometry(1, 14, 10);
        collectPart(parts, fender, body, {
          x: sx * (W / 2 - 0.012), y: 0.105, z: gz, sx: 0.055, sy: 0.085, sz: 0.135
        });
      }
    }
    box(parts, W, 0.03, 0.04, CHROME, 0, 0.12, 0.485, { radius: 0.008 });
  } else if (style === 'wagon') {
    for (const sx of [-1, 1]) {
      box(parts, 0.018, 0.020, 0.66, CHROME, sx * W * 0.34, 0.465, 0.02, { radius: 0.005 });
    }
    box(parts, W * 0.56, 0.13, 0.58, accent, 0, 0.535, 0.06, { radius: 0.03 });
  } else if (style === 'jeep') {
    for (const sx of [-1, 1]) {
      box(parts, 0.020, 0.028, 0.66, dark, sx * W * 0.34, 0.515, -0.04, { radius: 0.006 });
      box(parts, 0.026, 0.10, 0.026, CHROME, sx * W * 0.28, 0.22, 0.52, { radius: 0.005 });
    }
    for (const gz of [0.18, -0.06, -0.30]) {
      box(parts, W * 0.70, 0.022, 0.022, dark, 0, 0.515, gz, { radius: 0.005 });
    }
    const spare = new THREE.CylinderGeometry(0.105, 0.105, 0.055, 20);
    collectPart(parts, spare, TIRE, { x: 0, y: 0.18, z: -0.515, rx: Math.PI / 2 });
    const spareHub = new THREE.CylinderGeometry(0.052, 0.052, 0.06, 14);
    collectPart(parts, spareHub, accent, { x: 0, y: 0.18, z: -0.525, rx: Math.PI / 2 });
    box(parts, W * 0.9, 0.04, 0.04, CHROME, 0, 0.17, 0.52, { radius: 0.008 });
  } else if (style === 'coupe' || style === 'gt' || style === 'luxgt') {
    for (const sx of [-1, 1]) {
      box(parts, 0.008, 0.045, 0.13, dark, sx * (W / 2 + 0.024), 0.22, 0.10, { radius: 0.003 });
    }
  } else if (style === 'convertible') {
    for (const sx of [-1, 1]) {
      box(parts, 0.16, 0.10, 0.16, accent, sx * 0.10, 0.30, -0.04, { radius: 0.02 });
      box(parts, 0.018, 0.17, 0.018, CHROME, sx * W * 0.34, 0.32, -0.20, { rx: 0.32, radius: 0.004 });
    }
    box(parts, W * 0.82, 0.03, 0.22, body, 0, 0.28, -0.34, { radius: 0.012 });
  } else if (style === 'super') {
    for (const sx of [-1, 1]) {
      box(parts, 0.008, 0.07, 0.18, dark, sx * (W / 2 + 0.024), 0.19, -0.14, { radius: 0.003 });
    }
    box(parts, W * 0.96, 0.022, 0.10, dark, 0, 0.075, 0.49, { radius: 0.008 });
  } else if (style === 'limo') {
    for (const sx of [-1, 1]) {
      box(parts, 0.008, 0.018, 0.80, CHROME, sx * (W / 2 + 0.024), 0.265, 0, { radius: 0.003 });
      box(parts, 0.012, 0.18, 0.012, CHROME, sx * W * 0.32, 0.34, 0.40, { radius: 0.004 });
      box(parts, 0.006, 0.06, 0.10, accent, sx * W * 0.32, 0.40, 0.35, { radius: 0.002 });
    }
    const orn = new THREE.SphereGeometry(0.028, 10, 8);
    collectPart(parts, orn, HEADLIGHT, { x: 0, y: 0.30, z: 0.46 });
  } else if (style === 'hyper') {
    for (const gz of [0.02, -0.08, -0.18]) {
      box(parts, W * 0.8, 0.045, 0.018, dark, 0, 0.10, gz, { radius: 0.004 });
    }
    box(parts, W * 0.44, 0.03, 0.26, GLASS, 0, 0.345, 0.04, { radius: 0.012 });
  } else if (style === 'concept') {
    const canopy = new THREE.SphereGeometry(1, 20, 14);
    collectPart(parts, canopy, GLASS, { x: 0, y: 0.19, z: 0, sx: W * 0.48, sy: 0.24, sz: 0.36 });
    box(parts, W * 0.82, 0.012, 0.62, '#9CFFF0', 0, 0.055, -0.02, { radius: 0.006 });
  } else if (style === 'legend') {
    for (const sx of [-1, 1]) {
      box(parts, 0.10, 0.022, 0.44, accent, sx * (W / 2 + 0.055), 0.33, 0.08,
        { ry: sx * 0.14, rz: sx * 0.10, radius: 0.01 });
      box(parts, 0.04, 0.04, 0.14, body, sx * (W / 2 + 0.105), 0.37, -0.18, { radius: 0.012 });
      box(parts, 0.024, 0.10, 0.22, body, sx * (W / 2 + 0.020), 0.33, -0.34, { radius: 0.006 });
    }
    box(parts, W * 0.9, 0.014, 0.66, '#BFF6FF', 0, 0.055, -0.02, { radius: 0.006 });
  }

  // 高阶段统一加一点金属饰条，低阶段保持朴素
  if (tier >= 12) {
    for (const sx of [-1, 1]) {
      box(parts, 0.006, 0.016, 0.42, CHROME, sx * (W / 2 + 0.026), 0.20, 0.05, { radius: 0.002 });
    }
  }
}

// ---------------------------------------------------------------- 组装
function buildCarTier(tierDef) {
  const style = tierDef.style;
  const palette = tierDef.palette;
  const parts = [];
  const width = (WIDTHS[style] || 0.46);
  const wheel = WHEELS[style] || WHEELS.hatch;

  addBody(parts, style, width, palette.body);
  addGlass(parts, style, width, palette);
  addFace(parts, style, width, palette);

  const wheelX = width / 2 - 0.014;
  const spokes = tierDef.tier >= 12;
  if (wheel.tri) {
    addWheel(parts, 0, wheel.fy, wheel.r, wheel.w, palette);
    addWheel(parts, -wheelX, -wheel.ry, wheel.r, wheel.w, palette);
    addWheel(parts, wheelX, -wheel.ry, wheel.r, wheel.w, palette);
  } else {
    for (const sx of [-1, 1]) {
      addWheel(parts, sx * wheelX, wheel.fy, wheel.r, wheel.w, palette, { spokes });
      addWheel(parts, sx * wheelX, -wheel.ry, wheel.r, wheel.w, palette, { spokes });
    }
  }

  addExtras(parts, style, width, palette, tierDef.tier);
  return mergeParts(parts);
}

export function getCarGeometry(tier) {
  if (geometryCache.has(tier)) return geometryCache.get(tier);
  const tierDef = getTier(tier);
  const geometry = buildCarTier(tierDef);
  geometryCache.set(tier, geometry);
  return geometry;
}

export function getCarMesh(tier, options = {}) {
  const group = new THREE.Group();
  const geometry = getCarGeometry(tier);
  if (!geometry) return group;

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
