import * as THREE from 'three';
import { getTier } from '../data/tiers.js';
import { getCarMesh } from './CarFactory.js';
import { getCarMeshFromGLB, hasCar } from './CarAssets.js';
import { tween, easeOutBack, easeOutBounce, easeOutCubic, wait } from '../utils/tween.js';

const PITCH = 1.12;

function makeShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.26)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

const SHADOW_TEXTURE = makeShadowTexture();
const SHADOW_GEOMETRY = new THREE.CircleGeometry(1, 24);
const SHADOW_MATERIAL = new THREE.MeshBasicMaterial({
  map: SHADOW_TEXTURE,
  transparent: true,
  opacity: 0.55,
  depthWrite: false
});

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

    this.carWrap = new THREE.Group();
    this.carMesh = hasCar(tier) ? getCarMeshFromGLB(tier) : getCarMesh(tier);

    const bounds = new THREE.Box3().setFromObject(this.carMesh);
    const size = bounds.getSize(new THREE.Vector3());
    const targetLength = PITCH * this.tierDef.scale;
    const fit = targetLength / Math.max(size.x, size.z, 0.001);
    this.carMesh.scale.setScalar(fit);
    // 几何底部固定在 0.02，按缩放补偿，保证任何尺寸都贴着棋盘
    this.carLift = 0.005 - 0.02 * fit;
    this.carWrap.position.y = this.carLift;

    // 柔和接触阴影：让小车落在草地上而不是浮着
    const shadow = new THREE.Mesh(SHADOW_GEOMETRY, SHADOW_MATERIAL);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(targetLength * 0.46, targetLength * 0.32, 1);
    shadow.position.y = 0.002;
    this.group.add(shadow);

    this.carWrap.add(this.carMesh);
    this.group.add(this.carWrap);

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
    this.carWrap.position.y = this.carLift + Math.sin(elapsed * 1.7 + this.phase) * 0.002;
    this.carWrap.rotation.y = Math.sin(elapsed * 0.6 + this.phase) * 0.02;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.group.parent) this.group.parent.remove(this.group);
    // 共享几何与材质不在此处销毁，避免影响其他方块
  }
}
