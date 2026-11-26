import * as THREE from 'three';
import { clamp } from '../utils/tween.js';

function makeCircleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class EffectSystem {
  constructor(scene, quality = 'high') {
    this.scene = scene;
    this.maxParticles = quality === 'low' ? 110 : 220;
    this.particles = [];
    this.rings = [];
    this.texture = makeCircleTexture();

    const geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(this.maxParticles * 3);
    this.colors = new Float32Array(this.maxParticles * 3);
    this.alphas = new Float32Array(this.maxParticles);
    this.sizes = new Float32Array(this.maxParticles);
    for (let i = 0; i < this.maxParticles; i += 1) {
      this.positions[i * 3 + 1] = -999;
      this.particles.push({ life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, gravity: 2.4 });
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.texture },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aAlpha;
        attribute float aSize;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uPixelRatio;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (420.0 / max(0.2, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.01) discard;
          gl_FragColor = vec4(vColor, tex.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  setPixelRatio(ratio) {
    this.material.uniforms.uPixelRatio.value = Math.min(ratio, 2);
  }

  burst(position, color, count = 12, options = {}) {
    const {
      speed = 1.2,
      size = 0.18,
      gravity = 2.2,
      life = 0.55,
      spread = 0.16
    } = options;
    const c = new THREE.Color(color);
    const particles = this.particles;
    let spawned = 0;
    for (let i = 0; i < particles.length && spawned < count; i += 1) {
      const p = particles[i];
      if (p.life > 0) continue;
      const angle = Math.random() * Math.PI * 2;
      const up = 0.35 + Math.random() * 0.9;
      const radial = Math.random() * speed;
      p.life = life * (0.7 + Math.random() * 0.6);
      p.maxLife = p.life;
      p.vx = Math.cos(angle) * radial;
      p.vz = Math.sin(angle) * radial;
      p.vy = up * speed;
      p.gravity = gravity;
      const idx = i;
      this.positions[idx * 3] = position.x + (Math.random() - 0.5) * spread;
      this.positions[idx * 3 + 1] = position.y + Math.random() * spread;
      this.positions[idx * 3 + 2] = position.z + (Math.random() - 0.5) * spread;
      this.colors[idx * 3] = clamp(c.r + (Math.random() - 0.5) * 0.18, 0, 1);
      this.colors[idx * 3 + 1] = clamp(c.g + (Math.random() - 0.5) * 0.18, 0, 1);
      this.colors[idx * 3 + 2] = clamp(c.b + (Math.random() - 0.5) * 0.18, 0, 1);
      this.alphas[idx] = 1;
      this.sizes[idx] = size * (0.7 + Math.random() * 0.8);
      spawned += 1;
    }
    this.markDirty();
  }

  ring(position, color, options = {}) {
    const scale = options.scale || 1;
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const geometry = new THREE.RingGeometry(0.28 * scale, 0.34 * scale, 32);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(position);
    mesh.position.y += 0.04;
    this.scene.add(mesh);
    this.rings.push({ mesh, life: 0.55, maxLife: 0.55 });
  }

  markDirty() {
    const geometry = this.points.geometry;
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.aColor.needsUpdate = true;
    geometry.attributes.aAlpha.needsUpdate = true;
    geometry.attributes.aSize.needsUpdate = true;
  }

  update(dt) {
    const particles = this.particles;
    let changed = false;
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      changed = true;
      if (p.life <= 0) {
        this.alphas[i] = 0;
        this.positions[i * 3 + 1] = -999;
        continue;
      }
      this.positions[i * 3] += p.vx * dt;
      this.positions[i * 3 + 1] += p.vy * dt;
      this.positions[i * 3 + 2] += p.vz * dt;
      p.vy -= p.gravity * dt;
      this.alphas[i] = clamp(p.life / p.maxLife, 0, 1);
    }
    if (changed) this.markDirty();

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const ring = this.rings[i];
      ring.life -= dt;
      const t = 1 - Math.max(0, ring.life) / ring.maxLife;
      ring.mesh.scale.setScalar(1 + t * 3.4);
      ring.mesh.material.opacity = 0.85 * (1 - t);
      if (ring.life <= 0) {
        this.scene.remove(ring.mesh);
        ring.mesh.geometry.dispose();
        ring.mesh.material.dispose();
        this.rings.splice(i, 1);
      }
    }
  }

  clear() {
    for (const ring of this.rings) {
      this.scene.remove(ring.mesh);
      ring.mesh.geometry.dispose();
      ring.mesh.material.dispose();
    }
    this.rings.length = 0;
    for (let i = 0; i < this.particles.length; i += 1) {
      this.particles[i].life = 0;
      this.alphas[i] = 0;
      this.positions[i * 3 + 1] = -999;
    }
    this.markDirty();
  }
}
