import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectSystem } from './Effects.js';
import { collectPart, getCarMesh, mergeParts, toonMaterial } from './CarFactory.js';
import { getCarMeshFromGLB, hasCar } from './CarAssets.js';
import { buildSceneModule, hasScene } from './SceneAssets.js';

const PITCH = 1.12;

const MOODS = {
  title: {
    top: '#7CC3E8', mid: '#CBE9F4', bottom: '#F7E9C8', sun: '#FFF0C4',
    sunDir: [0.45, 0.42, -0.78], fog: '#CFE3D9', fogNear: 22, fogFar: 62,
    dirColor: '#FFE9C4', dirIntensity: 1.55, hemiIntensity: 0.72,
    cloud: '#FFFFFF', stars: 0, rain: 0, lamp: 0.0
  },
  day: {
    top: '#79C1E8', mid: '#C6E8F4', bottom: '#F6E8C6', sun: '#FFF0C0',
    sunDir: [0.45, 0.42, -0.78], fog: '#CFE3D9', fogNear: 22, fogFar: 62,
    dirColor: '#FFE9C4', dirIntensity: 1.55, hemiIntensity: 0.72,
    cloud: '#FFFFFF', stars: 0, rain: 0, lamp: 0.0
  },
  grass: {
    top: '#6FC0E8', mid: '#CFECF2', bottom: '#F8EDC8', sun: '#FFF2C4',
    sunDir: [0.38, 0.52, -0.76], fog: '#D6E8C8', fogNear: 26, fogFar: 72,
    dirColor: '#FFEFC2', dirIntensity: 1.62, hemiIntensity: 0.78,
    cloud: '#FFFFFF', stars: 0, rain: 0, lamp: 0.0
  },
  dusk: {
    top: '#6E7FB8', mid: '#F0A98C', bottom: '#FFE2B2', sun: '#FFB46B',
    sunDir: [-0.5, 0.28, -0.82], fog: '#E8C7B0', fogNear: 20, fogFar: 58,
    dirColor: '#FFD0A0', dirIntensity: 1.25, hemiIntensity: 0.6,
    cloud: '#FFE0C4', stars: 0.15, rain: 0, lamp: 0.55
  },
  night: {
    top: '#16233F', mid: '#314C6A', bottom: '#71869A', sun: '#BBD8F0',
    sunDir: [-0.4, 0.5, -0.7], fog: '#2C3D50', fogNear: 18, fogFar: 56,
    dirColor: '#A8C8E8', dirIntensity: 0.62, hemiIntensity: 0.42,
    cloud: '#6E8298', stars: 1, rain: 0, lamp: 1.3
  },
  rain: {
    top: '#7C8F9E', mid: '#B9C8CE', bottom: '#DCE3DE', sun: '#E0EAEF',
    sunDir: [0.2, 0.5, -0.8], fog: '#B9C8CE', fogNear: 16, fogFar: 52,
    dirColor: '#DCE8EC', dirIntensity: 0.95, hemiIntensity: 0.6,
    cloud: '#C8D4D8', stars: 0, rain: 1, lamp: 0.35
  },
  storm: {
    top: '#3A4A5C', mid: '#6F8090', bottom: '#A9B6B8', sun: '#C8D8E0',
    sunDir: [0.1, 0.45, -0.85], fog: '#6F8090', fogNear: 14, fogFar: 48,
    dirColor: '#C8D8E0', dirIntensity: 0.7, hemiIntensity: 0.48,
    cloud: '#8A9AA4', stars: 0, rain: 1.7, lamp: 0.9
  },
  legend: {
    top: '#6FA8D8', mid: '#F3D3A2', bottom: '#FFF2D0', sun: '#FFE6A8',
    sunDir: [-0.2, 0.55, -0.8], fog: '#F0DDB8', fogNear: 24, fogFar: 68,
    dirColor: '#FFE8B8', dirIntensity: 1.7, hemiIntensity: 0.8,
    cloud: '#FFF1D8', stars: 0.35, rain: 0, lamp: 0.6
  }
};

function makeSkyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color('#79C1E8') },
      uMid: { value: new THREE.Color('#C6E8F4') },
      uBottom: { value: new THREE.Color('#F6E8C6') },
      uSunColor: { value: new THREE.Color('#FFF0C0') },
      uSunDir: { value: new THREE.Vector3(0.45, 0.42, -0.78).normalize() }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBottom;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.15, 1.0);
        vec3 col = mix(uBottom, uMid, smoothstep(-0.06, 0.22, h));
        col = mix(col, uTop, smoothstep(0.2, 0.78, h));
        float sun = pow(max(dot(vDir, normalize(uSunDir)), 0.0), 220.0);
        float glow = pow(max(dot(vDir, normalize(uSunDir)), 0.0), 9.0);
        col += uSunColor * sun * 1.5 + uSunColor * glow * 0.16;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
}

function makeCloudTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const blobs = [
    [70, 82, 46], [116, 62, 56], [168, 78, 42], [204, 84, 30], [146, 92, 38]
  ];
  for (const [x, y, r] of blobs) {
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.96)');
    grad.addColorStop(0.65, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeGrassBackdropTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const sky = ctx.createLinearGradient(0, 0, 0, 112);
  sky.addColorStop(0, '#6FC0E8');
  sky.addColorStop(0.55, '#CFECF2');
  sky.addColorStop(1, '#F8EDC8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 128);

  const sun = ctx.createRadialGradient(760, 32, 4, 760, 32, 58);
  sun.addColorStop(0, 'rgba(255,248,214,0.95)');
  sun.addColorStop(0.4, 'rgba(255,244,200,0.35)');
  sun.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(680, 0, 160, 100);

  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (const [cx, cy, rx, ry] of [[180, 40, 46, 10], [230, 46, 34, 8], [620, 34, 38, 8]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const ridge = (baseY, peaks, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (const [x, h] of peaks) {
      ctx.lineTo(x - 90, baseY);
      ctx.lineTo(x, baseY - h);
      ctx.lineTo(x + 90, baseY);
    }
    ctx.lineTo(1024, baseY);
    ctx.lineTo(1024, 128);
    ctx.lineTo(0, 128);
    ctx.closePath();
    ctx.fill();
  };

  ridge(94, [[80, 24], [230, 34], [390, 20], [560, 38], [740, 22], [900, 30]], '#A8C8B4');
  ridge(106, [[30, 16], [180, 26], [340, 14], [500, 28], [670, 16], [840, 24], [990, 14]], '#95BC9F');
  ridge(118, [[110, 12], [280, 18], [450, 10], [620, 16], [790, 11], [950, 17]], '#86AE86');

  ctx.fillStyle = '#95C172';
  ctx.fillRect(0, 120, 1024, 8);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

function makeGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,246,220,0.75)');
  grad.addColorStop(1, 'rgba(255,246,220,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function staticMesh(parts, options = {}) {
  if (!parts.length) return null;
  const geometry = mergeGeometries(parts, false);
  if (!geometry) return null;
  const mesh = new THREE.Mesh(geometry, toonMaterial);
  mesh.castShadow = options.castShadow ?? false;
  mesh.receiveShadow = options.receiveShadow ?? true;
  return mesh;
}

function addBox(list, w, h, d, color, x, y, z, options = {}) {
  const radius = options.radius ?? Math.min(0.04, Math.min(w, h, d) * 0.3);
  const geometry = new RoundedBoxGeometry(w, h, d, 2, radius);
  collectPart(list, geometry, color, { ...options, x, y, z });
}

function makeBackdropTexture(skyStops, bandColor, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 120);
  for (const [stop, color] of skyStops) sky.addColorStop(stop, color);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 128);
  draw(ctx);
  ctx.fillStyle = bandColor;
  ctx.fillRect(0, 120, 1024, 8);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

function drawRidge(ctx, baseY, peaks, color, snow = false) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  for (const [x, h] of peaks) {
    ctx.lineTo(x - 90, baseY);
    ctx.lineTo(x, baseY - h);
    ctx.lineTo(x + 90, baseY);
  }
  ctx.lineTo(1024, baseY);
  ctx.lineTo(1024, 128);
  ctx.lineTo(0, 128);
  ctx.closePath();
  ctx.fill();
  if (!snow) return;
  ctx.fillStyle = '#F4F8FA';
  for (const [x, h] of peaks) {
    ctx.beginPath();
    ctx.moveTo(x - 24, baseY - h + 16);
    ctx.lineTo(x, baseY - h);
    ctx.lineTo(x + 24, baseY - h + 16);
    ctx.lineTo(x + 10, baseY - h + 11);
    ctx.lineTo(x, baseY - h + 18);
    ctx.lineTo(x - 10, baseY - h + 11);
    ctx.closePath();
    ctx.fill();
  }
}

function makeCityBackdropTexture() {
  return makeBackdropTexture(
    [[0, '#79C1E8'], [0.62, '#D6EEF6'], [1, '#F8EDD2']],
    '#8E9A92',
    (ctx) => {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (const [cx, cy, rx, ry] of [[170, 34, 42, 9], [650, 28, 34, 8], [870, 44, 46, 10]]) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      drawRidge(ctx, 114, [[90, 16], [300, 22], [560, 14], [820, 20]], '#B4CDC0');
      const buildings = [
        [24, 58, 62, '#A9BECB'], [96, 46, 80, '#93AABA'], [152, 64, 52, '#B9CBD5'],
        [236, 40, 92, '#8FA6B5'], [292, 54, 68, '#AFC2CC'], [368, 48, 78, '#9BB1BF'],
        [436, 66, 58, '#BCCDD6'], [520, 42, 88, '#93AABA'], [586, 58, 66, '#A9BECB'],
        [664, 50, 82, '#8FA6B5'], [736, 62, 60, '#B4C6D0'], [826, 44, 90, '#9BB1BF'],
        [892, 64, 70, '#BCCDD6'], [966, 42, 84, '#93AABA']
      ];
      for (const [x, w, h, color] of buildings) {
        ctx.fillStyle = color;
        ctx.fillRect(x, 120 - h, w, h);
        ctx.fillStyle = 'rgba(255,232,180,0.6)';
        for (let wy = 120 - h + 8; wy < 112; wy += 14) {
          for (let wx = x + 7; wx < x + w - 8; wx += 13) {
            ctx.fillRect(wx, wy, 4, 6);
          }
        }
      }
      ctx.strokeStyle = 'rgba(110,130,140,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(262, 30);
      ctx.lineTo(262, 60);
      ctx.stroke();
    }
  );
}

function makeMountainBackdropTexture() {
  return makeBackdropTexture(
    [[0, '#7CC3E8'], [0.6, '#CFE8F0'], [1, '#F1EBD6']],
    '#7FA86A',
    (ctx) => {
      drawRidge(ctx, 100, [[70, 52], [250, 68], [430, 44], [620, 72], [810, 50], [980, 60]], '#9DB8C6', true);
      drawRidge(ctx, 114, [[20, 24], [190, 32], [380, 20], [560, 34], [760, 22], [940, 30]], '#8FAE96');
    }
  );
}

function makeLakeBackdropTexture() {
  return makeBackdropTexture(
    [[0, '#6FA8D8'], [0.58, '#CDE8F2'], [1, '#F8EDC8']],
    '#7FC4D8',
    (ctx) => {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (const [cx, cy, rx, ry] of [[210, 30, 44, 9], [720, 38, 52, 10]]) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      drawRidge(ctx, 98, [[80, 40], [280, 54], [500, 34], [720, 52], [930, 38]], '#A3BFCC', true);
      drawRidge(ctx, 110, [[30, 16], [210, 24], [420, 14], [640, 26], [860, 16], [1000, 22]], '#91B49C');
      ctx.fillStyle = '#7FC4D8';
      ctx.fillRect(0, 104, 1024, 24);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      for (const y of [108, 114, 119]) {
        ctx.beginPath();
        ctx.moveTo(20, y);
        ctx.lineTo(1004, y);
        ctx.stroke();
      }
    }
  );
}

function makeSnowBackdropTexture() {
  return makeBackdropTexture(
    [[0, '#9FC8E8'], [0.55, '#E4F0F8'], [1, '#FBF6EA']],
    '#E8F2F6',
    (ctx) => {
      const sun = ctx.createRadialGradient(780, 34, 4, 780, 34, 50);
      sun.addColorStop(0, 'rgba(255,252,230,0.95)');
      sun.addColorStop(1, 'rgba(255,252,230,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(710, 0, 140, 90);
      drawRidge(ctx, 102, [[80, 50], [270, 66], [470, 42], [660, 70], [850, 48], [1000, 58]], '#B7CFDE', true);
      drawRidge(ctx, 116, [[20, 18], [200, 26], [400, 16], [590, 28], [790, 18], [960, 24]], '#DDEBF3');
    }
  );
}

function makeDesertBackdropTexture() {
  return makeBackdropTexture(
    [[0, '#F2C98A'], [0.5, '#F8E3C0'], [1, '#FBEBCF']],
    '#E3C48A',
    (ctx) => {
      const sun = ctx.createRadialGradient(760, 46, 6, 760, 46, 54);
      sun.addColorStop(0, 'rgba(255,244,196,0.95)');
      sun.addColorStop(1, 'rgba(255,244,196,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(690, 0, 140, 104);
      ctx.fillStyle = '#D9B87C';
      ctx.beginPath();
      ctx.moveTo(0, 128);
      ctx.bezierCurveTo(150, 86, 300, 112, 450, 96);
      ctx.bezierCurveTo(610, 78, 760, 108, 1024, 88);
      ctx.lineTo(1024, 128);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#C9A66A';
      ctx.beginPath();
      ctx.moveTo(0, 128);
      ctx.bezierCurveTo(200, 106, 340, 122, 520, 110);
      ctx.bezierCurveTo(700, 98, 860, 118, 1024, 104);
      ctx.lineTo(1024, 128);
      ctx.closePath();
      ctx.fill();
    }
  );
}

const SCENIC_CONFIGS = {
  city: {
    apron: '#9AA7A3', deck: '#6F7A80',
    tiles: ['#C9D0CC', '#BFC7C3', '#D2D8D4'],
    frame: '#6D7A7E', trim: '#E8C56A', post: '#556166',
    backdrop: makeCityBackdropTexture,
    props({ parts, propBox, width, depth, GROUND }) {
      const back = -depth / 2 - 0.8;
      for (let i = 0; i < 7; i += 1) {
        propBox(0.62, 0.02, 0.14, '#F2E6C8', -6 + i * 2, GROUND + 0.015, back - 1.4, { radius: 0.03 });
      }
      for (const sx of [-1, 1]) {
        propBox(1.25, 0.4, 0.5, '#8A6A4A', sx * (width / 2 - 1.0), GROUND + 0.2, back + 0.1, { radius: 0.05 });
        propBox(1.05, 0.3, 0.38, '#6F9E63', sx * (width / 2 - 1.0), GROUND + 0.48, back + 0.1, { radius: 0.08 });
        collectPart(parts, new THREE.CylinderGeometry(0.035, 0.045, 1.25, 8), '#556166', {
          x: sx * (width / 2 - 0.2), y: GROUND + 0.63, z: back - 0.1
        });
        propBox(0.16, 0.1, 0.16, '#FFF0C0', sx * (width / 2 - 0.2), GROUND + 1.28, back - 0.1, { radius: 0.04 });
      }
      collectPart(parts, new THREE.CylinderGeometry(0.04, 0.05, 1.0, 8), '#556166', {
        x: width / 2 - 1.5, y: GROUND + 0.5, z: back - 0.9
      });
      propBox(0.16, 0.36, 0.12, '#3E4A4E', width / 2 - 1.5, GROUND + 1.06, back - 0.9, { radius: 0.03 });
      for (let i = 0; i < 3; i += 1) {
        collectPart(parts, new THREE.SphereGeometry(0.03, 8, 6),
          ['#E8584A', '#F2C14E', '#5FBFAE'][i], {
            x: width / 2 - 1.5, y: GROUND + 1.16 - i * 0.08, z: back - 0.83
          });
      }
      propBox(1.0, 0.08, 0.36, '#B98F62', -width / 2 + 1.0, GROUND + 0.34, back - 0.2, { radius: 0.03 });
      for (const lx of [-0.35, 0.35]) {
        propBox(0.07, 0.34, 0.07, '#6B5A48', -width / 2 + 1.0 + lx, GROUND + 0.17, back - 0.2, { radius: 0.02 });
      }
    }
  },
  mountain: {
    apron: '#7FA86A', deck: '#8A7458',
    tiles: ['#A9B58F', '#9BAA82', '#B4C09A'],
    frame: '#8A6A4A', trim: '#D8C9A8', post: '#6E553C',
    backdrop: makeMountainBackdropTexture,
    props({ parts, propBox, width, depth, GROUND }) {
      const back = -depth / 2 - 0.85;
      const pine = (x, z, h, s) => {
        collectPart(parts, new THREE.CylinderGeometry(0.07 * s, 0.1 * s, h * 0.45, 8), '#7A5A3C', {
          x, y: GROUND + h * 0.22, z
        });
        for (let i = 0; i < 3; i += 1) {
          collectPart(parts, new THREE.ConeGeometry((0.52 - i * 0.1) * s, h * 0.5, 8),
            i % 2 === 0 ? '#5E8A5E' : '#6F9A68', {
              x, y: GROUND + h * (0.4 + i * 0.18), z
            });
        }
      };
      pine(-width / 2 + 0.5, back - 0.2, 1.5, 1);
      pine(-width / 2 + 1.4, back - 1.3, 1.1, 0.85);
      pine(width / 2 - 0.6, back - 0.4, 1.65, 1.05);
      pine(width / 2 - 1.6, back - 1.5, 1.2, 0.9);
      for (const [rx, rz, rs] of [[-width / 2 + 0.2, back + 0.1, 0.42], [width / 2 - 0.3, back + 0.2, 0.5], [0.2, back - 1.9, 0.34]]) {
        collectPart(parts, new THREE.IcosahedronGeometry(rs, 0), '#8A8F7C', {
          x: rx, y: GROUND + rs * 0.55, z: rz, sy: 0.8
        });
      }
      collectPart(parts, new THREE.ConeGeometry(0.7, 0.9, 4), '#E8874A', {
        x: 0.4, y: GROUND + 0.45, z: back - 1.1, ry: Math.PI / 4
      });
      propBox(0.06, 0.9, 0.06, '#8A6A4A', 1.6, GROUND + 0.45, back + 0.1, { radius: 0.02 });
      propBox(0.5, 0.22, 0.06, '#D8C9A8', 1.7, GROUND + 0.82, back + 0.1, { radius: 0.03 });
    }
  },
  lake: {
    apron: '#86B98A', deck: '#8A6A48',
    tiles: ['#B98F62', '#AD8458', '#C49A6C'],
    frame: '#8A6A48', trim: '#E0C9A0', post: '#6E553C',
    backdrop: makeLakeBackdropTexture,
    props({ parts, propBox, width, depth, GROUND }) {
      const back = -depth / 2 - 0.8;
      for (let i = 0; i < 10; i += 1) {
        propBox(1.4, 0.015, 0.05, '#DDF2F6', -7 + i * 1.6, GROUND + 0.035, -4.7 - (i % 3) * 0.7, { radius: 0.02 });
      }
      const reed = (x, z, h) => {
        collectPart(parts, new THREE.CylinderGeometry(0.018, 0.025, h, 6), '#6F9A68', {
          x, y: GROUND + h / 2, z
        });
        collectPart(parts, new THREE.CylinderGeometry(0.045, 0.045, 0.14, 8), '#8A6A48', {
          x, y: GROUND + h + 0.06, z
        });
      };
      reed(-width / 2 + 0.35, back + 0.3, 0.95);
      reed(-width / 2 + 0.62, back + 0.5, 0.75);
      reed(width / 2 - 0.45, back + 0.2, 1.05);
      reed(width / 2 - 0.72, back + 0.45, 0.82);
      for (const sx of [-1, 1]) {
        collectPart(parts, new THREE.CylinderGeometry(0.09, 0.11, 0.55, 8), '#8A6A48', {
          x: sx * (width / 2 + 0.3), y: GROUND + 0.22, z: back - 0.35
        });
      }
      propBox(1.0, 0.14, 0.4, '#C97B5A', 2.4, GROUND + 0.12, back - 1.2, { radius: 0.08 });
      propBox(0.7, 0.08, 0.26, '#8A5A3C', 2.4, GROUND + 0.19, back - 1.2, { radius: 0.05 });
      propBox(0.8, 0.04, 0.06, '#D8C9A8', 2.9, GROUND + 0.2, back - 1.15, { rx: 0.35, ry: 0.3, radius: 0.02 });
      propBox(0.8, 0.04, 0.06, '#D8C9A8', 1.9, GROUND + 0.2, back - 1.25, { rx: 0.35, ry: -0.3, radius: 0.02 });
      propBox(1.1, 0.12, 0.5, '#C97B5A', -2.6, GROUND + 0.15, back - 1.6, { radius: 0.1 });
    }
  },
  snow: {
    apron: '#E8F2F6', deck: '#8FA6B5',
    tiles: ['#DCEBF2', '#CFE3EC', '#E8F4F8'],
    frame: '#7A8A96', trim: '#FFFFFF', post: '#6A7A86',
    backdrop: makeSnowBackdropTexture,
    props({ parts, propBox, width, depth, GROUND }) {
      const back = -depth / 2 - 0.9;
      const pine = (x, z, h, s) => {
        collectPart(parts, new THREE.CylinderGeometry(0.06 * s, 0.09 * s, h * 0.4, 8), '#7A5A3C', {
          x, y: GROUND + h * 0.2, z
        });
        for (let i = 0; i < 3; i += 1) {
          collectPart(parts, new THREE.ConeGeometry((0.5 - i * 0.1) * s, h * 0.5, 8),
            i % 2 === 0 ? '#5E8A6A' : '#6F9A78', {
              x, y: GROUND + h * (0.38 + i * 0.18), z
            });
          collectPart(parts, new THREE.ConeGeometry((0.36 - i * 0.07) * s, h * 0.2, 8), '#F4F8FA', {
            x, y: GROUND + h * (0.5 + i * 0.18), z
          });
        }
      };
      pine(-width / 2 + 0.45, back - 0.3, 1.5, 1);
      pine(-width / 2 + 1.3, back - 1.4, 1.1, 0.85);
      pine(width / 2 - 0.55, back - 0.5, 1.6, 1);
      pine(width / 2 - 1.5, back - 1.5, 1.2, 0.9);
      const snowman = (x, z, s) => {
        for (let i = 0; i < 3; i += 1) {
          collectPart(parts, new THREE.SphereGeometry(1, 12, 9), '#F7FBFC', {
            x, y: GROUND + (0.22 + i * 0.3) * s, z, sx: (0.38 - i * 0.08) * s,
            sy: (0.3 - i * 0.05) * s, sz: (0.32 - i * 0.06) * s
          });
        }
        collectPart(parts, new THREE.ConeGeometry(0.05 * s, 0.18 * s, 6), '#E8874A', {
          x, y: GROUND + 0.84 * s, z: z + 0.16 * s, rx: Math.PI / 2
        });
        propBox(0.05 * s, 0.05 * s, 0.04 * s, '#3B3B44', x - 0.12 * s, GROUND + 0.9 * s, z + 0.12 * s, { radius: 0.01 });
        propBox(0.05 * s, 0.05 * s, 0.04 * s, '#3B3B44', x + 0.12 * s, GROUND + 0.9 * s, z + 0.12 * s, { radius: 0.01 });
      };
      snowman(2.1, back - 0.6, 1);
      snowman(-1.2, back - 1.8, 0.7);
      for (const [bx, bz] of [[-2.2, back - 0.2], [0.4, back - 1.2]]) {
        propBox(0.5, 0.3, 0.5, '#BFE3F0', bx, GROUND + 0.15, bz, { radius: 0.06 });
      }
      for (const [hx, hz, hs] of [[-3.1, back - 1.0, 0.5], [3.2, back - 1.8, 0.4], [0.9, back + 0.1, 0.35]]) {
        collectPart(parts, new THREE.SphereGeometry(1, 10, 8), '#F4F8FA', {
          x: hx, y: GROUND + hs * 0.1, z: hz, sx: hs * 2, sy: hs, sz: hs * 1.3
        });
      }
    }
  },
  desert: {
    apron: '#E3C48A', deck: '#B98F5A',
    tiles: ['#E3C48A', '#D9B87C', '#EBCF9A'],
    frame: '#A9825A', trim: '#F2E0B8', post: '#8A6644',
    backdrop: makeDesertBackdropTexture,
    props({ parts, propBox, width, depth, GROUND }) {
      const back = -depth / 2 - 0.9;
      const cactus = (x, z, h, s) => {
        collectPart(parts, new THREE.CylinderGeometry(0.11 * s, 0.14 * s, h, 8), '#6F9A68', {
          x, y: GROUND + h / 2, z
        });
        collectPart(parts, new THREE.CylinderGeometry(0.07 * s, 0.08 * s, h * 0.42, 8), '#6F9A68', {
          x: x - 0.18 * s, y: GROUND + h * 0.58, z, rz: 0.5
        });
        collectPart(parts, new THREE.CylinderGeometry(0.06 * s, 0.07 * s, h * 0.35, 8), '#6F9A68', {
          x: x + 0.16 * s, y: GROUND + h * 0.68, z, rz: -0.55
        });
        collectPart(parts, new THREE.SphereGeometry(0.07 * s, 8, 6), '#E8A0A8', {
          x, y: GROUND + h + 0.02, z
        });
      };
      cactus(-width / 2 + 0.5, back - 0.2, 1.2, 1);
      cactus(width / 2 - 0.6, back - 0.7, 1.0, 0.85);
      cactus(1.6, back - 1.7, 0.8, 0.7);
      for (const [rx, rz, rs, color] of [
        [-width / 2 + 1.3, back + 0.2, 0.38, '#C9A66A'],
        [width / 2 - 1.4, back - 1.4, 0.46, '#B98F5A'],
        [-0.6, back - 1.9, 0.3, '#C9A66A']
      ]) {
        collectPart(parts, new THREE.IcosahedronGeometry(rs, 0), color, {
          x: rx, y: GROUND + rs * 0.55, z: rz
        });
      }
      for (const [dx, dz, ds] of [[-5.2, -6.2, 1.8], [5.0, -6.8, 2.1], [0.2, -7.4, 1.5]]) {
        collectPart(parts, new THREE.SphereGeometry(1, 12, 8), '#D9B87C', {
          x: dx, y: GROUND + 0.06, z: dz, sx: ds * 2.2, sy: ds * 0.5, sz: ds
        });
      }
      propBox(0.06, 1.0, 0.06, '#8A6644', 2.4, GROUND + 0.5, back + 0.2, { radius: 0.02 });
      propBox(0.62, 0.2, 0.06, '#F2E0B8', 2.62, GROUND + 0.9, back + 0.2, { radius: 0.03 });
      propBox(0.46, 0.16, 0.06, '#E8C56A', 2.36, GROUND + 0.62, back + 0.2, { radius: 0.03 });
    }
  }
};

const BACKDROP_TINTS = {
  title: '#FFFFFF',
  day: '#FFFFFF',
  grass: '#FFFFFF',
  legend: '#FFFFFF',
  dusk: '#F2C6B4',
  night: '#9FAFC8',
  rain: '#B8C4C8',
  storm: '#7E8A94'
};

const THEME_GROUND = {
  workshop: '#6E7476',
  grass: '#95C172',
  city: '#8E9A92',
  mountain: '#7FA86A',
  lake: '#86B98A',
  snow: '#E8F2F6',
  desert: '#E3C48A'
};

export class SceneManager {
  constructor(canvas, quality = 'auto') {
    this.canvas = canvas;
    this.quality = quality === 'auto' ? 'high' : quality;
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.mode = 'title';
    this.sceneTheme = 'workshop';
    this.backdropMeshes = [];
    this.backdropTint = '#FFFFFF';
    this.shakeAmount = 0;
    this.shakeTime = 0;
    this.fovTarget = 40;
    this.orbit = 0.6;
    this.boardCols = 4;
    this.boardRows = 4;
    this.gameCamPos = new THREE.Vector3(0, 9, 8);
    this.gameLook = new THREE.Vector3(0, 0, 0);
    this.lookCurrent = new THREE.Vector3(0, 1.2, 0);

    this.initRenderer();
    this.initScene();
    this.initSky();
    this.initEnvironment();
    this.initShowcase();
    this.initWeather();
    this.effects = new EffectSystem(this.scene, this.quality);
    this.resize();
    this.setMood('title');
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: (window.devicePixelRatio || 1) < 2,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality === 'low' ? 1.2 : 2));
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#BFE3F2');
    this.scene.fog = new THREE.Fog('#CFE3D9', 22, 62);

    this.camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 220);
    this.camera.position.set(0, 4.5, 8.6);
    this.camera.lookAt(0, 1.2, 0);

    this.world = new THREE.Group();
    this.scene.add(this.world);

    this.hemi = new THREE.HemisphereLight(0xbfe3ff, 0x9c8a6e, 0.72);
    this.scene.add(this.hemi);

    this.sunLight = new THREE.DirectionalLight(0xffe9c4, 1.55);
    this.sunLight.position.set(6, 13, 7);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1536, 1536);
    this.sunLight.shadow.camera.left = -8;
    this.sunLight.shadow.camera.right = 8;
    this.sunLight.shadow.camera.top = 8;
    this.sunLight.shadow.camera.bottom = -8;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 40;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.lampLight = new THREE.PointLight(0xffcf8a, 0, 12, 2);
    this.lampLight.position.set(0, 2.6, 2.4);
    this.scene.add(this.lampLight);
  }

  initSky() {
    this.skyMaterial = makeSkyMaterial();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 20), this.skyMaterial);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeGlowTexture(),
      color: 0xfff0c0,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    }));
    this.sunSprite.scale.set(14, 14, 1);
    this.scene.add(this.sunSprite);

    this.cloudTexture = makeCloudTexture();
    this.cloudMaterial = new THREE.SpriteMaterial({
      map: this.cloudTexture,
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      fog: false
    });
    this.clouds = [];
    const cloudDefs = [
      [-18, 11, -26, 13], [-6, 14, -30, 10], [10, 12, -28, 15], [22, 10, -24, 11],
      [-24, 9, -10, 9], [24, 13, -6, 12], [0, 16, -34, 18], [-14, 8, 18, 8],
      [16, 9, 20, 9]
    ];
    for (const [x, y, z, scale] of cloudDefs) {
      const sprite = new THREE.Sprite(this.cloudMaterial);
      sprite.position.set(x, y, z);
      sprite.scale.set(scale, scale * 0.5, 1);
      sprite.userData.baseX = x;
      sprite.userData.speed = 0.2 + Math.random() * 0.25;
      this.scene.add(sprite);
      this.clouds.push(sprite);
    }

    this.starGeometry = new THREE.BufferGeometry();
    const starPos = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.46;
      const r = 80;
      starPos[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r * 0.85 + 8;
      starPos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
    }
    this.starGeometry.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMaterial = new THREE.PointsMaterial({
      color: 0xfff4d8,
      size: 0.5,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false
    });
    this.stars = new THREE.Points(this.starGeometry, this.starMaterial);
    this.scene.add(this.stars);
  }

  initEnvironment() {
    const groundMat = new THREE.MeshToonMaterial({
      color: 0x9cbf7a,
      gradientMap: toonMaterial.gradientMap
    });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(48, 48), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.21;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.groundMaterial = groundMat;

    const parts = [];
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2 + 0.12;
      const radius = 20 + (i % 3) * 2.4;
      const scale = 2.4 + (i % 4) * 0.6;
      const colors = ['#7FA88A', '#6B8E79', '#89B092', '#759A81'];
      const geo = new THREE.IcosahedronGeometry(1, 0);
      collectPart(parts, geo, colors[i % colors.length], {
        x: Math.cos(angle) * radius,
        y: -1.2 + (i % 2) * 0.2,
        z: Math.sin(angle) * radius,
        sx: scale * 1.4,
        sy: scale * 0.55,
        sz: scale * 1.2
      });
    }
    const hills = staticMesh(parts, { receiveShadow: false });
    if (hills) {
      hills.material.fog = true;
      this.scene.add(hills);
    }

    const treeParts = [];
    const treePositions = [
      [-10.6, -9.4], [10.4, -9.8], [-12.6, 2.2], [12.8, 1.4], [-11.0, 9.8],
      [10.8, 9.4], [-13.6, -4.4], [13.8, -3.0], [-14.4, 8.8], [14.2, 9.4]
    ];
    for (let i = 0; i < treePositions.length; i += 1) {
      const [x, z] = treePositions[i];
      const h = 1.2 + (i % 3) * 0.35;
      const trunk = new THREE.CylinderGeometry(0.09, 0.13, h, 8);
      collectPart(treeParts, trunk, '#8B6B4A', { x, y: h / 2 - 0.2, z });
      const foliageColor = i % 2 === 0 ? '#7FA86A' : '#8FB877';
      const f1 = new THREE.SphereGeometry(0.52, 10, 8);
      collectPart(treeParts, f1, foliageColor, { x, y: h - 0.05, z, sz: 1.05 });
      const f2 = new THREE.SphereGeometry(0.4, 10, 8);
      collectPart(treeParts, f2, foliageColor, { x: x + 0.28, y: h + 0.22, z: z - 0.12 });
      const f3 = new THREE.SphereGeometry(0.34, 10, 8);
      collectPart(treeParts, f3, foliageColor, { x: x - 0.26, y: h + 0.12, z: z + 0.16 });
    }
    const trees = staticMesh(treeParts, { castShadow: true });
    if (trees) this.scene.add(trees);

    const grassParts = [];
    const grassColors = ['#EFE3C8', '#F2C9C0', '#DDEAC0'];
    for (let i = 0; i < 44; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 6.4 + Math.random() * 5.6;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (Math.abs(x) < 4.2 && Math.abs(z) < 4.8) continue;
      const flower = new THREE.SphereGeometry(0.05, 6, 4);
      collectPart(grassParts, flower, grassColors[i % grassColors.length], {
        x, y: 0.02, z, sy: 0.6
      });
    }
    const flowers = staticMesh(grassParts, { receiveShadow: false });
    if (flowers) {
      this.flowers = flowers;
      this.scene.add(flowers);
    }
  }

  initShowcase() {
    this.showcaseGroup = new THREE.Group();
    this.scene.add(this.showcaseGroup);

    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(1.65, 1.85, 0.42, 32),
      new THREE.MeshToonMaterial({ color: 0x8b6b4a, gradientMap: toonMaterial.gradientMap })
    );
    platform.position.y = 0.21;
    platform.receiveShadow = true;
    platform.castShadow = true;
    this.showcaseGroup.add(platform);

    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.55, 0.06, 32),
      new THREE.MeshToonMaterial({ color: 0xd8cbb4, gradientMap: toonMaterial.gradientMap })
    );
    top.position.y = 0.45;
    top.receiveShadow = true;
    this.showcaseGroup.add(top);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.5, 0.025, 8, 40),
      new THREE.MeshBasicMaterial({
        color: 0xe8b44a,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.48;
    this.showcaseRing = ring;
    this.showcaseGroup.add(ring);

    const spot = new THREE.PointLight(0xffe0a8, 1.4, 10, 2);
    spot.position.set(0, 4.2, 2.2);
    this.showcaseGroup.add(spot);
  }

  initWeather() {
    this.rainCount = 650;
    const rainGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(this.rainCount * 3);
    this.rainSpeeds = new Float32Array(this.rainCount);
    for (let i = 0; i < this.rainCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = Math.random() * 13;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 16;
      this.rainSpeeds[i] = 7 + Math.random() * 6;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainMaterial = new THREE.PointsMaterial({
      color: 0xd3e8f2,
      size: 0.075,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false
    });
    this.rain = new THREE.Points(rainGeo, this.rainMaterial);
    this.rain.visible = false;
    this.scene.add(this.rain);
  }

  setShowcase(tier) {
    if (this.showcaseCar) {
      this.showcaseGroup.remove(this.showcaseCar);
      this.showcaseCar = null;
    }
    const car = hasCar(tier) ? getCarMeshFromGLB(tier) : getCarMesh(tier, { outline: true });
    car.scale.setScalar(2.15);
    car.rotation.y = 0.5;
    car.position.y = 0.49;
    this.showcaseGroup.add(car);
    this.showcaseCar = car;
  }

  setMood(moodName) {
    const mood = MOODS[moodName] || MOODS.day;
    this.mood = mood;
    this.backdropTint = BACKDROP_TINTS[moodName] || '#FFFFFF';
    this.backdropMeshes = (this.backdropMeshes || []).filter((mesh) => mesh.parent);
    for (const mesh of this.backdropMeshes) mesh.material.color.set(this.backdropTint);
    this.skyMaterial.uniforms.uTop.value.set(mood.top);
    this.skyMaterial.uniforms.uMid.value.set(mood.mid);
    this.skyMaterial.uniforms.uBottom.value.set(mood.bottom);
    this.skyMaterial.uniforms.uSunColor.value.set(mood.sun);
    this.skyMaterial.uniforms.uSunDir.value.set(...mood.sunDir).normalize();

    this.scene.fog.color.set(mood.fog);
    this.scene.fog.near = mood.fogNear;
    this.scene.fog.far = mood.fogFar;

    this.sunLight.color.set(mood.dirColor);
    this.sunLight.intensity = mood.dirIntensity;
    this.sunLight.position.set(mood.sunDir[0] * 18, mood.sunDir[1] * 24 + 8, mood.sunDir[2] * 18);
    this.hemi.intensity = mood.hemiIntensity;
    this.lampLight.intensity = mood.lamp * 1.2;

    this.cloudMaterial.color.set(mood.cloud);
    this.cloudMaterial.opacity = moodName === 'storm' ? 0.98 : 0.9;

    this.starMaterial.opacity = mood.stars;
    this.stars.visible = mood.stars > 0;

    this.rain.visible = mood.rain > 0;
    this.rainMaterial.opacity = Math.min(0.7, mood.rain * 0.4);
    this.rainSpeedScale = mood.rain;

    const sunPos = new THREE.Vector3(...mood.sunDir).normalize().multiplyScalar(68);
    this.sunSprite.position.copy(sunPos);
    this.sunSprite.material.color.set(mood.sun);
    this.sunSprite.material.opacity = moodName === 'night' ? 0.7 : 0.9;

    this.scene.background.set(mood.mid);
    this.effects?.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  }

  createBoardStage(cols, rows, theme = 'workshop') {
    if (theme === 'grass') {
      return this.createGrassBoardStage(cols, rows);
    }
    if (SCENIC_CONFIGS[theme]) {
      return this.createScenicBoardStage(cols, rows, theme);
    }
    this.setSceneTheme('workshop');
    const width = cols * PITCH + 0.4;
    const depth = rows * PITCH + 0.4;
    const group = new THREE.Group();
    const geometries = [];
    const pushMesh = (mesh) => {
      if (!mesh) return;
      group.add(mesh);
      geometries.push(mesh.geometry);
    };

    // 车间地坪
    const apronGeo = new RoundedBoxGeometry(width + 1.5, 0.24, depth + 1.5, 3, 0.16);
    const apron = new THREE.Mesh(apronGeo, new THREE.MeshToonMaterial({
      color: 0x5c6267,
      gradientMap: toonMaterial.gradientMap
    }));
    apron.position.y = -0.2;
    apron.receiveShadow = true;
    group.add(apron);
    geometries.push(apronGeo);

    // 组装台钢板
    const deckGeo = new RoundedBoxGeometry(width, 0.16, depth, 3, 0.1);
    const deck = new THREE.Mesh(deckGeo, new THREE.MeshToonMaterial({
      color: 0x8f969b,
      gradientMap: toonMaterial.gradientMap
    }));
    deck.position.y = -0.02;
    deck.receiveShadow = true;
    group.add(deck);
    geometries.push(deckGeo);

    // 工位钢板
    const plateParts = [];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const x = (col - (cols - 1) / 2) * PITCH;
        const z = (row - (rows - 1) / 2) * PITCH;
        const color = (col + row) % 2 === 0 ? '#b3b9bd' : '#a9afb4';
        const plate = new RoundedBoxGeometry(0.97, 0.03, 0.97, 2, 0.045);
        collectPart(plateParts, plate, color, { x, y: 0.075, z });
      }
    }
    const platesMesh = staticMesh(plateParts, { receiveShadow: true });
    if (platesMesh) {
      platesMesh.userData.kind = 'plates';
      pushMesh(platesMesh);
    }

    // 单层金属包边 + 黄色安全条
    const frameParts = [];
    const halfW = width / 2 + 0.14;
    const halfD = depth / 2 + 0.14;
    const barY = 0.07;
    const barH = 0.1;
    addBox(frameParts, width + 0.28, barH, 0.14, '#3e4347', 0, barY, halfD, { radius: 0.03 });
    addBox(frameParts, width + 0.28, barH, 0.14, '#3e4347', 0, barY, -halfD, { radius: 0.03 });
    addBox(frameParts, 0.14, barH, depth + 0.28, '#3e4347', halfW, barY, 0, { radius: 0.03 });
    addBox(frameParts, 0.14, barH, depth + 0.28, '#3e4347', -halfW, barY, 0, { radius: 0.03 });
    const lineY = barY + barH / 2 + 0.005;
    addBox(frameParts, width + 0.28, 0.02, 0.05, '#e8b44a', 0, lineY, halfD, { radius: 0.008 });
    addBox(frameParts, width + 0.28, 0.02, 0.05, '#e8b44a', 0, lineY, -halfD, { radius: 0.008 });
    addBox(frameParts, 0.05, 0.02, depth + 0.28, '#e8b44a', halfW, lineY, 0, { radius: 0.008 });
    addBox(frameParts, 0.05, 0.02, depth + 0.28, '#e8b44a', -halfW, lineY, 0, { radius: 0.008 });
    const frameMesh = staticMesh(frameParts, { castShadow: true, receiveShadow: true });
    if (frameMesh) {
      frameMesh.userData.kind = 'frame';
      pushMesh(frameMesh);
    }

    // 地坪安全线
    const lineParts = [];
    const apronHalfW = width / 2 + 0.56;
    const apronHalfD = depth / 2 + 0.56;
    const apronY = -0.068;
    addBox(lineParts, apronHalfW * 2 - 0.24, 0.02, 0.06, '#e8b44a', 0, apronY, apronHalfD, { radius: 0.008 });
    addBox(lineParts, apronHalfW * 2 - 0.24, 0.02, 0.06, '#e8b44a', 0, apronY, -apronHalfD, { radius: 0.008 });
    addBox(lineParts, 0.06, 0.02, apronHalfD * 2 - 0.24, '#e8b44a', apronHalfW, apronY, 0, { radius: 0.008 });
    addBox(lineParts, 0.06, 0.02, apronHalfD * 2 - 0.24, '#e8b44a', -apronHalfW, apronY, 0, { radius: 0.008 });
    pushMesh(staticMesh(lineParts, { receiveShadow: false }));

    // 四角固定柱
    const cornerParts = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const geo = new THREE.CylinderGeometry(0.06, 0.075, 0.22, 12);
        collectPart(cornerParts, geo, '#e8b44a', {
          x: sx * (halfW + 0.03), y: 0.03, z: sz * (halfD + 0.03)
        });
      }
    }
    pushMesh(staticMesh(cornerParts, { castShadow: true }));

    // 车间道具：轮胎堆与工具车（远端，不遮挡棋格）
    const propParts = [];
    const tireX = -width / 2 - 0.45;
    const tireZ = -depth / 2 - 0.42;
    for (let i = 0; i < 3; i += 1) {
      const tire = new THREE.TorusGeometry(0.2, 0.075, 10, 20);
      collectPart(propParts, tire, i % 2 === 0 ? '#2f2d2c' : '#3a3836', {
        x: tireX, y: -0.02 + i * 0.12, z: tireZ, rx: Math.PI / 2
      });
      const hub = new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12);
      collectPart(propParts, hub, '#c9a227', { x: tireX, y: -0.02 + i * 0.12, z: tireZ });
    }
    const chestX = width / 2 + 0.46;
    const chestZ = -depth / 2 - 0.4;
    addBox(propParts, 0.5, 0.42, 0.34, '#c8534a', chestX, 0.13, chestZ, { radius: 0.04 });
    addBox(propParts, 0.44, 0.03, 0.36, '#3b302a', chestX, 0.24, chestZ, { radius: 0.01 });
    addBox(propParts, 0.44, 0.03, 0.36, '#3b302a', chestX, 0.13, chestZ, { radius: 0.01 });
    addBox(propParts, 0.16, 0.04, 0.02, '#e8b44a', chestX, 0.3, chestZ + 0.18, { radius: 0.01 });
    const propsMesh = staticMesh(propParts, { castShadow: true, receiveShadow: true });
    if (propsMesh) {
      propsMesh.userData.kind = 'props';
      pushMesh(propsMesh);
    }

    const tiles = new THREE.Group();
    tiles.name = 'tiles';
    tiles.position.y = 0.09;
    group.add(tiles);

    const blockers = new THREE.Group();
    blockers.name = 'blockers';
    group.add(blockers);

    group.userData = { tiles, blockers, geometries, cols, rows, width, depth };
    return group;
  }

  setSceneTheme(name) {
    this.sceneTheme = name || 'workshop';
    if (this.groundMaterial) {
      this.groundMaterial.color.set(this.mode === 'game'
        ? (THEME_GROUND[this.sceneTheme] || '#6E7476')
        : '#9CBF7A');
    }
    if (this.flowers) this.flowers.visible = this.mode !== 'game' || this.sceneTheme === 'grass';
  }

  createScenicBoardStage(cols, rows, themeName) {
    this.setSceneTheme(themeName);
    const cfg = SCENIC_CONFIGS[themeName];
    const GROUND = -0.21;
    const width = cols * PITCH + 0.4;
    const depth = rows * PITCH + 0.4;
    const group = new THREE.Group();
    const geometries = [];
    const pushMesh = (mesh) => {
      if (!mesh) return;
      group.add(mesh);
      geometries.push(mesh.geometry);
    };

    const apronGeo = new RoundedBoxGeometry(width + 1.6, 0.28, depth + 1.6, 3, 0.24);
    const apron = new THREE.Mesh(apronGeo, new THREE.MeshToonMaterial({
      color: cfg.apron,
      gradientMap: toonMaterial.gradientMap
    }));
    apron.position.y = -0.27;
    apron.receiveShadow = true;
    apron.userData.kind = 'apron';
    group.add(apron);
    geometries.push(apronGeo);

    const deckGeo = new RoundedBoxGeometry(width + 0.08, 0.20, depth + 0.08, 3, 0.12);
    const deck = new THREE.Mesh(deckGeo, new THREE.MeshToonMaterial({
      color: cfg.deck,
      gradientMap: toonMaterial.gradientMap
    }));
    deck.position.y = -0.10;
    deck.receiveShadow = true;
    deck.userData.kind = 'deck';
    group.add(deck);
    geometries.push(deckGeo);

    const plateParts = [];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const x = (col - (cols - 1) / 2) * PITCH;
        const z = (row - (rows - 1) / 2) * PITCH;
        addBox(plateParts, 0.985, 0.09, 0.985, cfg.tiles[(col + row) % cfg.tiles.length],
          x, 0.045, z, { radius: 0.055 });
      }
    }
    const platesMesh = staticMesh(plateParts, { receiveShadow: true });
    if (platesMesh) {
      platesMesh.userData.kind = 'plates';
      pushMesh(platesMesh);
    }

    const frameParts = [];
    const halfW = width / 2 + 0.14;
    const halfD = depth / 2 + 0.14;
    addBox(frameParts, width + 0.34, 0.14, 0.14, cfg.frame, 0, 0.03, halfD, { radius: 0.035 });
    addBox(frameParts, width + 0.34, 0.14, 0.14, cfg.frame, 0, 0.03, -halfD, { radius: 0.035 });
    addBox(frameParts, 0.14, 0.14, depth + 0.34, cfg.frame, halfW, 0.03, 0, { radius: 0.035 });
    addBox(frameParts, 0.14, 0.14, depth + 0.34, cfg.frame, -halfW, 0.03, 0, { radius: 0.035 });
    addBox(frameParts, width + 0.4, 0.03, 0.05, cfg.trim, 0, 0.095, halfD, { radius: 0.012 });
    addBox(frameParts, width + 0.4, 0.03, 0.05, cfg.trim, 0, 0.095, -halfD, { radius: 0.012 });
    addBox(frameParts, 0.05, 0.03, depth + 0.4, cfg.trim, halfW, 0.095, 0, { radius: 0.012 });
    addBox(frameParts, 0.05, 0.03, depth + 0.4, cfg.trim, -halfW, 0.095, 0, { radius: 0.012 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(frameParts, 0.10, 0.20, 0.10, cfg.post,
          sx * (halfW + 0.03), 0.05, sz * (halfD + 0.03), { radius: 0.025 });
      }
    }
    const frameMesh = staticMesh(frameParts, { castShadow: true, receiveShadow: true });
    if (frameMesh) {
      frameMesh.userData.kind = 'frame';
      pushMesh(frameMesh);
    }

    const backdropGeo = new THREE.PlaneGeometry(30, 3);
    const backdrop = new THREE.Mesh(backdropGeo, new THREE.MeshBasicMaterial({
      map: cfg.backdrop(),
      color: this.backdropTint,
      fog: false,
      toneMapped: false
    }));
    backdrop.position.set(0, 1.29, -9);
    backdrop.userData.kind = 'backdrop';
    group.add(backdrop);
    geometries.push(backdropGeo);
    this.backdropMeshes.push(backdrop);

    if (themeName === 'lake') {
      const waterGeo = new THREE.PlaneGeometry(30, 6.4);
      const water = new THREE.Mesh(waterGeo, new THREE.MeshBasicMaterial({
        color: '#7FC4D8',
        fog: false
      }));
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, GROUND + 0.03, -6.4);
      water.userData.kind = 'water';
      group.add(water);
      geometries.push(waterGeo);
    }

    const propParts = [];
    const propBox = (w, h, d, color, x, y, z, options = {}) =>
      addBox(propParts, w, h, d, color, x, y, z, options);
    cfg.props({ parts: propParts, propBox, width, depth, GROUND });
    const propsMesh = staticMesh(propParts, { castShadow: true, receiveShadow: true });
    if (propsMesh) {
      propsMesh.userData.kind = 'props';
      pushMesh(propsMesh);
    }

    const tiles = new THREE.Group();
    tiles.name = 'tiles';
    tiles.position.y = 0.09;
    group.add(tiles);

    const blockers = new THREE.Group();
    blockers.name = 'blockers';
    group.add(blockers);

    this.applySceneModule(group, width, depth);

    group.userData = {
      tiles, blockers, geometries, cols, rows, width, depth,
      textures: [backdrop.material.map]
    };
    return group;
  }

  createGrassBoardStage(cols, rows) {
    this.setSceneTheme('grass');
    const GROUND = -0.21;
    const width = cols * PITCH + 0.4;
    const depth = rows * PITCH + 0.4;
    const group = new THREE.Group();
    const geometries = [];
    const pushMesh = (mesh) => {
      if (!mesh) return;
      group.add(mesh);
      geometries.push(mesh.geometry);
    };

    // 草地地台
    const apronGeo = new RoundedBoxGeometry(width + 1.6, 0.28, depth + 1.6, 3, 0.24);
    const apron = new THREE.Mesh(apronGeo, new THREE.MeshToonMaterial({
      color: 0x8fbf6a,
      gradientMap: toonMaterial.gradientMap
    }));
    apron.position.y = -0.27;
    apron.receiveShadow = true;
    apron.userData.kind = 'apron';
    group.add(apron);
    geometries.push(apronGeo);

    // 木色棋盘底座
    const deckGeo = new RoundedBoxGeometry(width + 0.08, 0.20, depth + 0.08, 3, 0.12);
    const deck = new THREE.Mesh(deckGeo, new THREE.MeshToonMaterial({
      color: 0xa9845a,
      gradientMap: toonMaterial.gradientMap
    }));
    deck.position.y = -0.10;
    deck.receiveShadow = true;
    deck.userData.kind = 'deck';
    group.add(deck);
    geometries.push(deckGeo);

    // 草皮棋格：只保留草色变化，避免土色格子被误认为空位
    const plateParts = [];
    const grassColors = ['#94c56f', '#8abc65', '#9bcd78'];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const x = (col - (cols - 1) / 2) * PITCH;
        const z = (row - (rows - 1) / 2) * PITCH;
        const color = grassColors[(col + row) % 3];
        addBox(plateParts, 0.985, 0.09, 0.985, color, x, 0.045, z, { radius: 0.055 });
      }
    }
    const platesMesh = staticMesh(plateParts, { receiveShadow: true });
    if (platesMesh) {
      platesMesh.userData.kind = 'plates';
      pushMesh(platesMesh);
    }

    // 木框包边
    const frameParts = [];
    const halfW = width / 2 + 0.14;
    const halfD = depth / 2 + 0.14;
    addBox(frameParts, width + 0.34, 0.14, 0.14, '#b08a5e', 0, 0.03, halfD, { radius: 0.035 });
    addBox(frameParts, width + 0.34, 0.14, 0.14, '#b08a5e', 0, 0.03, -halfD, { radius: 0.035 });
    addBox(frameParts, 0.14, 0.14, depth + 0.34, '#b08a5e', halfW, 0.03, 0, { radius: 0.035 });
    addBox(frameParts, 0.14, 0.14, depth + 0.34, '#b08a5e', -halfW, 0.03, 0, { radius: 0.035 });
    addBox(frameParts, width + 0.4, 0.03, 0.05, '#e6cfa4', 0, 0.095, halfD, { radius: 0.012 });
    addBox(frameParts, width + 0.4, 0.03, 0.05, '#e6cfa4', 0, 0.095, -halfD, { radius: 0.012 });
    addBox(frameParts, 0.05, 0.03, depth + 0.4, '#e6cfa4', halfW, 0.095, 0, { radius: 0.012 });
    addBox(frameParts, 0.05, 0.03, depth + 0.4, '#e6cfa4', -halfW, 0.095, 0, { radius: 0.012 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(frameParts, 0.10, 0.20, 0.10, '#8a6644',
          sx * (halfW + 0.03), 0.05, sz * (halfD + 0.03), { radius: 0.025 });
      }
    }
    const frameMesh = staticMesh(frameParts, { castShadow: true, receiveShadow: true });
    if (frameMesh) {
      frameMesh.userData.kind = 'frame';
      pushMesh(frameMesh);
    }

    // 场景道具：栅栏、风车、羊、干草、树与野花
    const propParts = [];
    const propBox = (w, h, d, color, x, y, z, options = {}) =>
      addBox(propParts, w, h, d, color, x, y, z, options);

    // 后方木栅栏
    const fenceZ = -depth / 2 - 0.9;
    const postCount = 7;
    for (let i = 0; i < postCount; i += 1) {
      const x = -width / 2 - 0.6 + (i / (postCount - 1)) * (width + 1.2);
      propBox(0.07, 0.58, 0.07, '#d8b98c', x, GROUND + 0.29, fenceZ, { radius: 0.02 });
      propBox(0.09, 0.05, 0.09, '#a9825a', x, GROUND + 0.58, fenceZ, { radius: 0.015 });
    }
    propBox(width + 1.25, 0.045, 0.05, '#e6cfa4', 0, GROUND + 0.22, fenceZ, { radius: 0.012 });
    propBox(width + 1.25, 0.045, 0.05, '#e6cfa4', 0, GROUND + 0.44, fenceZ, { radius: 0.012 });

    // 远景天空与山脊背板
    const backdropGeo = new THREE.PlaneGeometry(30, 3);
    const backdrop = new THREE.Mesh(backdropGeo, new THREE.MeshBasicMaterial({
      map: makeGrassBackdropTexture(),
      color: this.backdropTint,
      fog: false,
      toneMapped: false
    }));
    backdrop.position.set(0, 1.29, -9);
    backdrop.userData.kind = 'backdrop';
    group.add(backdrop);
    geometries.push(backdropGeo);
    this.backdropMeshes.push(backdrop);

    // 草原公路：横穿远景的一条土路
    for (let i = 0; i < 11; i += 1) {
      const rx = -8.2 + i * 1.65;
      const rz = -6.1 + Math.sin(i * 0.8) * 0.45;
      propBox(2.2, 0.02, 1.35, i % 2 === 0 ? '#c9b287' : '#c3aa7d',
        rx, GROUND + 0.012, rz, { radius: 0.16, ry: Math.sin(i * 0.6) * 0.07 });
    }

    // 远处起伏的草丘
    const hillDefs = [
      [-7.2, -4.9, 2.1, 0.62], [7.0, -5.1, 2.4, 0.68],
      [-3.4, -7.5, 2.9, 0.86], [3.6, -7.7, 3.2, 0.94]
    ];
    for (let i = 0; i < hillDefs.length; i += 1) {
      const [hx, hz, hsx, hsy] = hillDefs[i];
      collectPart(propParts, new THREE.SphereGeometry(1, 14, 10),
        i % 2 === 0 ? '#9cc08f' : '#a8c99a', {
          x: hx, y: GROUND + 0.05, z: hz, sx: hsx, sy: hsy, sz: hsx * 0.55
        });
    }

    // 远景灌木
    const bushes = [
      [-6.0, -5.2, 0.62], [-4.4, -6.9, 0.78], [5.2, -5.5, 0.66],
      [7.0, -6.6, 0.86], [-7.6, -7.3, 0.52], [3.8, -7.6, 0.6]
    ];
    for (const [bx, bz, bs] of bushes) {
      collectPart(propParts, new THREE.SphereGeometry(1, 10, 8), '#7fa86a', {
        x: bx, y: GROUND + bs * 0.55, z: bz, sx: bs, sy: bs * 0.7, sz: bs
      });
      collectPart(propParts, new THREE.SphereGeometry(1, 8, 6), '#8fb877', {
        x: bx + bs * 0.35, y: GROUND + bs * 0.7, z: bz - bs * 0.15,
        sx: bs * 0.65, sy: bs * 0.5, sz: bs * 0.65
      });
    }

    // 风车
    const wx = -width / 2 - 0.15;
    const wz = -depth / 2 - 1.85;
    collectPart(propParts, new THREE.CylinderGeometry(0.30, 0.46, 2.0, 8), '#efe4cc', {
      x: wx, y: GROUND + 1.0, z: wz
    });
    collectPart(propParts, new THREE.ConeGeometry(0.44, 0.5, 8), '#c97b5a', {
      x: wx, y: GROUND + 2.22, z: wz
    });
    propBox(0.24, 0.44, 0.06, '#8a5a3c', wx, GROUND + 0.22, wz + 0.41, { radius: 0.03 });
    collectPart(propParts, new THREE.CylinderGeometry(0.075, 0.075, 0.10, 10), '#8a5a3c', {
      x: wx, y: GROUND + 1.55, z: wz + 0.33, rx: Math.PI / 2
    });
    for (let i = 0; i < 4; i += 1) {
      propBox(0.12, 1.0, 0.03, i % 2 === 0 ? '#f7efd9' : '#f2e2c2',
        wx, GROUND + 1.55, wz + 0.37, { rz: (i / 4) * Math.PI * 2, radius: 0.02 });
    }

    // 干草卷
    const hayX = width / 2 + 0.92;
    const hayZ = 0.55;
    collectPart(propParts, new THREE.CylinderGeometry(0.22, 0.22, 0.42, 14), '#d9b36c', {
      x: hayX, y: GROUND + 0.22, z: hayZ, rz: Math.PI / 2
    });
    collectPart(propParts, new THREE.CylinderGeometry(0.225, 0.225, 0.035, 14), '#c49a55', {
      x: hayX - 0.11, y: GROUND + 0.22, z: hayZ, rz: Math.PI / 2
    });
    collectPart(propParts, new THREE.CylinderGeometry(0.225, 0.225, 0.035, 14), '#c49a55', {
      x: hayX + 0.11, y: GROUND + 0.22, z: hayZ, rz: Math.PI / 2
    });

    // 小羊
    const addSheep = (sx, sz, s, face) => {
      collectPart(propParts, new THREE.SphereGeometry(1, 12, 9), '#f7f2e4', {
        x: sx, y: GROUND + 0.30 * s, z: sz, sx: 0.32 * s, sy: 0.24 * s, sz: 0.24 * s
      });
      propBox(0.16 * s, 0.14 * s, 0.15 * s, '#4a423c',
        sx, GROUND + 0.36 * s, sz + face * 0.28 * s, { radius: 0.04 });
      propBox(0.05 * s, 0.05 * s, 0.08 * s, '#4a423c',
        sx - 0.10 * s, GROUND + 0.42 * s, sz + face * 0.26 * s, { radius: 0.015 });
      propBox(0.05 * s, 0.05 * s, 0.08 * s, '#4a423c',
        sx + 0.10 * s, GROUND + 0.42 * s, sz + face * 0.26 * s, { radius: 0.015 });
      for (const lx of [-1, 1]) {
        for (const lz of [-1, 1]) {
          propBox(0.05 * s, 0.22 * s, 0.05 * s, '#d8c8ae',
            sx + lx * 0.14 * s, GROUND + 0.11 * s, sz + lz * 0.12 * s, { radius: 0.015 });
        }
      }
    };
    addSheep(width / 2 - 0.25, -depth / 2 - 0.75, 0.9, 1);
    addSheep(width / 2 + 0.35, -depth / 2 - 0.55, 0.72, 1);

    // 两棵圆树
    const addTree = (tx, tz, th) => {
      collectPart(propParts, new THREE.CylinderGeometry(0.09, 0.13, th, 8), '#8b6b4a', {
        x: tx, y: GROUND + th / 2, z: tz
      });
      collectPart(propParts, new THREE.SphereGeometry(0.52, 10, 8), '#7fa86a', {
        x: tx, y: GROUND + th, z: tz, sz: 1.05
      });
      collectPart(propParts, new THREE.SphereGeometry(0.38, 10, 8), '#8fb877', {
        x: tx + 0.3, y: GROUND + th + 0.22, z: tz - 0.1
      });
      collectPart(propParts, new THREE.SphereGeometry(0.32, 10, 8), '#7fa86a', {
        x: tx - 0.28, y: GROUND + th + 0.12, z: tz + 0.14
      });
    };
    addTree(-width / 2 - 1.4, -depth / 2 - 2.9, 1.5);
    addTree(width / 2 + 1.5, -depth / 2 - 3.4, 1.75);

    // 野花
    const flowerColors = ['#f7f0d4', '#f2c9c0', '#f2d36b', '#d9e8c0'];
    for (let i = 0; i < 26; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const rx = Math.cos(angle) * (width / 2 + 0.55 + Math.random() * 0.9);
      const rz = Math.sin(angle) * (depth / 2 + 0.55 + Math.random() * 0.9);
      if (Math.abs(rx) < width / 2 + 0.2 && Math.abs(rz) < depth / 2 + 0.2) continue;
      collectPart(propParts, new THREE.SphereGeometry(0.045, 6, 4), flowerColors[i % flowerColors.length], {
        x: rx, y: -0.11, z: rz, sy: 0.7
      });
    }

    const propsMesh = staticMesh(propParts, { castShadow: true, receiveShadow: true });
    if (propsMesh) {
      propsMesh.userData.kind = 'props';
      pushMesh(propsMesh);
    }

    const tiles = new THREE.Group();
    tiles.name = 'tiles';
    tiles.position.y = 0.09;
    group.add(tiles);

    const blockers = new THREE.Group();
    blockers.name = 'blockers';
    group.add(blockers);

    this.applySceneModule(group, width, depth);

    group.userData = {
      tiles, blockers, geometries, cols, rows, width, depth,
      textures: [backdrop.material.map]
    };
    return group;
  }

  applySceneModule(group, width, depth) {
    if (!hasScene(this.sceneTheme)) return;
    const decorKinds = new Set(['apron', 'deck', 'frame', 'props']);
    for (const child of group.children) {
      if (decorKinds.has(child.userData.kind)) child.visible = false;
    }
    const module = buildSceneModule(this.sceneTheme, width, depth);
    if (module) group.add(module);
  }

  makeRoadblock(col, row, cols, rows) {
    const group = new THREE.Group();
    const x = (col - (cols - 1) / 2) * PITCH;
    const z = (row - (rows - 1) / 2) * PITCH;
    group.position.set(x, 0.09, z);

    const parts = [];
    const theme = this.sceneTheme;

    if (theme === 'city') {
      addBox(parts, 0.74, 0.035, 0.74, '#4a4e52', 0, 0.018, 0, { radius: 0.03 });
      for (const sx of [-1, 1]) {
        addBox(parts, 0.06, 0.55, 0.06, '#F2F2EA', sx * 0.29, 0.28, 0, { radius: 0.015 });
      }
      for (let i = 0; i < 3; i += 1) {
        addBox(parts, 0.21, 0.14, 0.06, i % 2 === 0 ? '#E8874A' : '#F2F2EA',
          -0.21 + i * 0.21, 0.42, 0, { radius: 0.015 });
      }
      const cone = new THREE.ConeGeometry(0.09, 0.24, 12);
      collectPart(parts, cone, '#E8874A', { x: 0.24, y: 0.14, z: 0.26 });
      addBox(parts, 0.2, 0.03, 0.2, '#3B302A', 0.24, 0.015, 0.26, { radius: 0.01 });
    } else if (theme === 'grass') {
      addBox(parts, 0.74, 0.035, 0.74, '#6E8A4A', 0, 0.018, 0, { radius: 0.03 });
      collectPart(parts, new THREE.CylinderGeometry(0.26, 0.26, 0.5, 14), '#D9B36C', {
        y: 0.28, rz: Math.PI / 2
      });
      for (const bz of [-0.12, 0.12]) {
        collectPart(parts, new THREE.CylinderGeometry(0.265, 0.265, 0.04, 14), '#C49A55', {
          y: 0.28, z: bz, rz: Math.PI / 2
        });
      }
    } else if (theme === 'snow') {
      addBox(parts, 0.74, 0.035, 0.74, '#D7E8F0', 0, 0.018, 0, { radius: 0.03 });
      const balls = [[0.24, 0.16], [0.18, 0.34], [0.13, 0.48]];
      for (const [radius, height] of balls) {
        collectPart(parts, new THREE.SphereGeometry(radius, 12, 9), '#F7FBFC', {
          y: height, z: 0.02, sy: 0.85
        });
      }
      addBox(parts, 0.22, 0.14, 0.22, '#BFE3F0', 0.2, 0.07, -0.18, { radius: 0.04 });
      collectPart(parts, new THREE.ConeGeometry(0.05, 0.16, 6), '#E8874A', {
        y: 0.48, z: 0.16, rx: Math.PI / 2
      });
    } else if (theme === 'mountain' || theme === 'desert' || theme === 'lake') {
      const rockColors = theme === 'desert'
        ? ['#C9A66A', '#B98F5A', '#D9B87C']
        : ['#8A8F7C', '#9A9E8A', '#7C8272'];
      addBox(parts, 0.7, 0.035, 0.7,
        theme === 'desert' ? '#B98F5A' : theme === 'lake' ? '#7FAE8A' : '#7A8A68',
        0, 0.018, 0, { radius: 0.03 });
      if (theme === 'lake') {
        collectPart(parts, new THREE.CylinderGeometry(0.3, 0.3, 0.02, 16), '#7FC4D8', {
          y: 0.012, z: 0
        });
      }
      const rocks = [[-0.16, 0.02, 0.24], [0.15, 0.12, 0.17], [0.02, -0.15, 0.14]];
      rocks.forEach(([x, z, size], i) => {
        collectPart(parts, new THREE.IcosahedronGeometry(size, 0), rockColors[i], {
          x, y: size * 0.65, z, sy: 0.85, ry: i * 0.9
        });
      });
      collectPart(parts, new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), '#6F9A68', {
        x: 0.22, y: 0.15, z: -0.12, rz: 0.25
      });
    } else {
      addBox(parts, 0.74, 0.035, 0.74, '#4a4e52', 0, 0.018, 0, { radius: 0.03 });
      for (let i = 0; i < 3; i += 1) {
        const tire = new THREE.TorusGeometry(0.19, 0.07, 10, 20);
        collectPart(parts, tire, i % 2 === 0 ? '#2f2d2c' : '#3a3836', {
          y: 0.09 + i * 0.115, rx: Math.PI / 2, ry: i * 0.9
        });
        const hub = new THREE.CylinderGeometry(0.065, 0.065, 0.045, 12);
        collectPart(parts, hub, '#c9a227', { y: 0.09 + i * 0.115 });
      }
      const cone = new THREE.ConeGeometry(0.09, 0.24, 12);
      collectPart(parts, cone, '#e8874a', { x: 0.26, y: 0.14, z: 0.24 });
      addBox(parts, 0.2, 0.03, 0.2, '#3b302a', 0.26, 0.015, 0.24, { radius: 0.01 });
    }

    const mesh = staticMesh(parts, { castShadow: true, receiveShadow: true });
    if (mesh) {
      group.add(mesh);
      group.userData.geometries = [mesh.geometry];
    }
    return group;
  }

  fitBoard(cols, rows) {
    this.boardCols = cols;
    this.boardRows = rows;
    const elev = THREE.MathUtils.degToRad(52);
    const vFov = THREE.MathUtils.degToRad(40);
    const aspect = window.innerWidth / window.innerHeight;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const boardWidth = cols * PITCH + 2.2;
    const boardDepth = rows * PITCH + 2.2;
    const distW = (boardWidth / 2) / Math.tan(hFov / 2);
    const projectedDepth = boardDepth * Math.sin(elev) + 1.1;
    const distD = (projectedDepth / 2) / Math.tan(vFov / 2);
    // 分档取景：竖屏尽量铺满宽度；横屏在 HUD 与道具栏之间铺满
    const cells = cols * rows;
    const closeness = aspect < 1
      ? 0.97
      : cells <= 16 ? 1.22 : cells <= 20 ? 1.12 : cells <= 25 ? 1.0 : 0.96;
    const dist = Math.max(distW, distD) * closeness;
    // 整体视线抬高：棋盘在屏幕中下移，给顶部 HUD 让出背景画面
    const viewShift = dist * 0.045;
    this.gameCamPos.set(0, dist * Math.sin(elev) + viewShift, dist * Math.cos(elev));
    this.gameLook.set(0, 0.1 + viewShift, 0);
  }

  setMode(mode) {
    this.mode = mode;
    this.showcaseGroup.visible = mode === 'title';
    if (this.boardStage) this.boardStage.visible = mode === 'game';
    if (this.groundMaterial) {
      this.groundMaterial.color.set(mode === 'game'
        ? (THEME_GROUND[this.sceneTheme] || '#6E7476')
        : '#9CBF7A');
    }
    if (this.flowers) this.flowers.visible = mode !== 'game' || this.sceneTheme === 'grass';
    if (mode === 'game') {
      this.gameLook.set(0, -0.1, 0);
    } else {
      this.orbit = 0.6;
    }
  }

  setBoardStage(stage) {
    if (this.boardStage) this.disposeBoardStage(this.boardStage);
    this.boardStage = stage;
    if (stage) {
      this.world.add(stage);
      stage.visible = this.mode === 'game';
    }
  }

  disposeBoardStage(stage) {
    if (!stage) return;
    if (stage.parent) stage.parent.remove(stage);
    this.backdropMeshes = (this.backdropMeshes || []).filter((mesh) => mesh.parent !== stage);
    for (const geometry of stage.userData.geometries || []) geometry.dispose();
    for (const texture of stage.userData.textures || []) texture.dispose();
    if (this.boardStage === stage) this.boardStage = null;
  }

  shake(amount = 0.05, duration = 0.18) {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  punch(fov = 1.2) {
    this.camera.fov = Math.max(36, this.camera.fov - fov);
    this.fovTarget = 40;
  }

  setQuality(quality) {
    this.quality = quality === 'auto' ? 'high' : quality;
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'low' ? 1.25 : this.quality === 'medium' ? 1.6 : 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = this.quality !== 'low';
    this.sunLight.castShadow = this.quality !== 'low';
    this.sunLight.shadow.mapSize.set(this.quality === 'high' ? 1536 : 1024, this.quality === 'high' ? 1536 : 1024);
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    this.effects?.setPixelRatio(dpr);
    this.resize();
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.mode === 'game') {
      this.fitBoard(this.boardCols, this.boardRows);
      this.camera.position.copy(this.gameCamPos);
      this.lookCurrent.copy(this.gameLook);
    }
  }

  update(dt) {
    this.elapsed += dt;
    const elapsed = this.elapsed;

    for (const cloud of this.clouds) {
      cloud.position.x += cloud.userData.speed * dt;
      if (cloud.position.x > 36) cloud.position.x = -36;
    }

    if (this.rain.visible) {
      const positions = this.rain.geometry.attributes.position.array;
      const speedScale = this.rainSpeedScale || 1;
      for (let i = 0; i < this.rainCount; i += 1) {
        positions[i * 3 + 1] -= this.rainSpeeds[i] * speedScale * dt;
        if (positions[i * 3 + 1] < -0.2) {
          positions[i * 3 + 1] = 13;
          positions[i * 3] = (Math.random() - 0.5) * 18;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 16;
        }
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }

    if (this.stars.visible) {
      this.starMaterial.opacity = this.mood.stars * (0.72 + Math.sin(elapsed * 1.4) * 0.18);
    }

    if (this.showcaseRing) {
      this.showcaseRing.rotation.z = elapsed * 0.22;
      this.showcaseRing.material.opacity = 0.4 + Math.sin(elapsed * 1.6) * 0.14;
    }
    if (this.showcaseCar) {
      this.showcaseCar.rotation.y += dt * 0.38;
    }

    this.effects.update(dt);

    let desired;
    let look;
    if (this.mode === 'title') {
      this.orbit += dt * 0.075;
      const radius = 12.2;
      desired = new THREE.Vector3(
        Math.sin(this.orbit) * radius,
        4.4 + Math.sin(elapsed * 0.4) * 0.12,
        Math.cos(this.orbit) * radius
      );
      look = new THREE.Vector3(0, 1.1, 0);
    } else {
      desired = this.gameCamPos;
      look = this.gameLook;
    }

    const smooth = 1 - Math.exp(-dt * 3.4);
    this.camera.position.lerp(desired, smooth);
    this.lookCurrent.lerp(look, smooth);
    this.camera.lookAt(this.lookCurrent);

    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const amp = this.shakeAmount * Math.max(0, this.shakeTime / 0.18);
      this.camera.position.x += (Math.random() - 0.5) * amp;
      this.camera.position.y += (Math.random() - 0.5) * amp;
      if (this.shakeTime <= 0) this.shakeAmount = 0;
    }

    if (Math.abs(this.camera.fov - this.fovTarget) > 0.01) {
      this.camera.fov += (this.fovTarget - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }

    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
