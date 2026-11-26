import * as THREE from 'three';
import { getTier } from '../data/tiers.js';
import { getCarMesh, toonMaterial } from './CarFactory.js';
import { tween, easeOutBack, easeOutBounce, easeOutCubic, wait } from '../utils/tween.js';

const PITCH = 1.12;
const materialCache = new Map();
const labelCache = new Map();

function pedestalMaterial(color) {
  if (!materialCache.has(color)) {
    materialCache.set(color, new THREE.MeshToonMaterial({
      color,
      gradientMap: toonMaterial.gradientMap
    }));
  }
  return materialCache.get(color);
}

function labelMaterial(tierDef) {
  if (labelCache.has(tierDef.tier)) return labelCache.get(tierDef.tier);
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 160, 80);
  const round = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  round(6, 10, 148, 60, 18);
  ctx.fillStyle = 'rgba(247, 239, 223, 0.94)';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#3B302A';
  ctx.stroke();
  ctx.fillStyle = '#3B302A';
  ctx.font = 'bold 34px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let label;
  const value = tierDef.value;
  if (value >= 1024 * 1024) label = `${Math.round(value / (1024 * 1024))}M`;
  else if (value > 8192) label = `${Math.round(value / 1024)}K`;
  else label = String(value);
  ctx.fillText(label, 80, 43);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false
  });
  labelCache.set(tierDef.tier, material);
  return material;
}

function pedestalInfo(tier) {
  if (tier <= 6) return { type: 'soil', height: 0.05, color: '#8B6B4A', radius: 0.3 };
  if (tier <= 10) return { type: 'wood', height: 0.085, color: '#A8845C', radius: 0.34 };
  if (tier <= 14) return { type: 'stone', height: 0.115, color: '#C9B79C', radius: 0.37 };
  if (tier <= 18) return { type: 'marble', height: 0.15, color: '#E8E3D6', radius: 0.4 };
  return { type: 'glow', height: 0.18, color: '#DCE6EA', radius: 0.43 };
}

export class TileView {
  constructor(tier, col, row, options = {}) {
    this.tier = tier;
    this.tierDef = getTier(tier);
    this.cols = options.cols || 4;
    this.rows = options.rows || 4;
    this.group = new THREE.Group();
    this.phase = Math.random() * Math.PI * 2;
    this.animating = false;
    this.disposed = false;

    const info = pedestalInfo(tier);
    this.pedestalHeight = info.height;

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(info.radius, info.radius * 1.08, info.height, 20),
      pedestalMaterial(info.color)
    );
    pedestal.position.y = info.height / 2;
    pedestal.castShadow = false;
    pedestal.receiveShadow = true;
    this.group.add(pedestal);

    if (tier >= 11) {
      const ringColor = new THREE.Color(this.tierDef.palette.accent);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(info.radius * 0.94, 0.012, 6, 28),
        new THREE.MeshBasicMaterial({
          color: ringColor,
          transparent: true,
          opacity: tier >= 15 ? 0.85 : 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = info.height + 0.008;
      this.glowRing = ring;
      this.group.add(ring);
    }

    this.carWrap = new THREE.Group();
    this.carWrap.position.y = info.height + 0.005;
    this.carMesh = getCarMesh(tier, { outline: options.outline !== false });
    this.carMesh.scale.setScalar(this.tierDef.scale);
    this.carWrap.add(this.carMesh);
    this.group.add(this.carWrap);

    const label = new THREE.Sprite(labelMaterial(this.tierDef));
    label.scale.set(0.38, 0.19, 1);
    label.position.set(0, 0.1, 0.44);
    this.group.add(label);

    this.setCell(col, row);
    this.canvasY = 0;
  }

  cellToWorld(col, row) {
    const x = (col - (this.cols - 1) / 2) * PITCH;
    const z = (row - (this.rows - 1) / 2) * PITCH;
    return { x, z };
  }

  setCell(col, row) {
    this.col = col;
    this.row = row;
    const { x, z } = this.cellToWorld(col, row);
    this.group.position.x = x;
    this.group.position.z = z;
  }

  slideTo(col, row, duration = 140) {
    const { x, z } = this.cellToWorld(col, row);
    this.col = col;
    this.row = row;
    const fromX = this.group.position.x;
    const fromZ = this.group.position.z;
    return tween(duration, (t) => {
      this.group.position.x = fromX + (x - fromX) * t;
      this.group.position.z = fromZ + (z - fromZ) * t;
    }, easeOutCubic);
  }

  popIn(delay = 0) {
    this.group.scale.setScalar(0.01);
    const run = async () => {
      if (delay) await wait(delay);
      await tween(190, (t) => {
        const s = 0.01 + (1.09 - 0.01) * t;
        this.group.scale.setScalar(s);
      }, easeOutBack);
      await tween(90, (t) => {
        this.group.scale.setScalar(1.09 - 0.09 * t);
      }, easeOutCubic);
    };
    return run();
  }

  dropIn(delay = 0) {
    this.group.position.y = 3.2;
    this.group.scale.setScalar(1);
    const run = async () => {
      if (delay) await wait(delay);
      await tween(360, (t) => {
        this.group.position.y = 3.2 * (1 - t);
      }, easeOutBounce);
    };
    return run();
  }

  async popOut() {
    this.animating = true;
    await tween(160, (t) => {
      this.group.scale.setScalar(Math.max(0.01, 1 - t));
      this.group.rotation.y = t * 1.4;
      this.group.position.y = t * 0.18;
    }, easeOutCubic);
    this.dispose();
  }

  pulse() {
    return tween(180, (t) => {
      const s = 1 + Math.sin(t * Math.PI) * 0.1;
      this.group.scale.setScalar(s);
    }, easeOutCubic);
  }

  update(elapsed) {
    if (this.disposed) return;
    const bob = Math.sin(elapsed * 1.7 + this.phase) * 0.012;
    this.carWrap.position.y = this.pedestalHeight + 0.005 + bob;
    this.carWrap.rotation.y = Math.sin(elapsed * 0.8 + this.phase) * 0.035;
    if (this.glowRing) {
      this.glowRing.material.opacity = 0.45 + Math.sin(elapsed * 2.2 + this.phase) * 0.2;
      this.glowRing.rotation.z = elapsed * 0.35;
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.group.parent) this.group.parent.remove(this.group);
    // 共享几何与材质不在此处销毁，避免影响其他方块
  }
}
