import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonMaterial } from './CarFactory.js';

// GLB 车辆资产：加载后把材质基础色烘进顶点色，合并成单网格，
// 统一使用 CarFactory 的三渲二材质，与程序化车辆完全同源。
const loader = new GLTFLoader();
const geometryCache = new Map();
const pending = new Map();
const failed = new Set();

function glbUrl(tier) {
  const name = `car_t${String(tier).padStart(2, '0')}.glb`;
  return new URL(`assets/cars/${name}`, document.baseURI).href;
}

function bakePrimitive(mesh, geometry) {
  const color = mesh.material?.color || new THREE.Color(1, 1, 1);
  const count = geometry.attributes.position.count;
  const array = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    array[i * 3] = color.r;
    array[i * 3 + 1] = color.g;
    array[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(array, 3));
  return geometry;
}

function extractGeometry(root) {
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    const source = node.geometry;
    let geometry = source.index ? source.toNonIndexed() : source.clone();
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
    }
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    geometry.applyMatrix4(node.matrixWorld);
    bakePrimitive(node, geometry);
    parts.push(geometry);
  });
  if (!parts.length) return null;
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) return null;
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

export function loadCar(tier) {
  if (geometryCache.has(tier)) return Promise.resolve(geometryCache.get(tier));
  if (failed.has(tier)) return Promise.resolve(null);
  if (pending.has(tier)) return pending.get(tier);

  const task = new Promise((resolve) => {
    loader.load(
      glbUrl(tier),
      (gltf) => {
        try {
          const geometry = extractGeometry(gltf.scene);
          if (!geometry) throw new Error('empty car glb');
          geometryCache.set(tier, geometry);
          resolve(geometry);
        } catch (error) {
          console.warn('车辆 GLB 解析失败，回退程序化模型', tier, error);
          failed.add(tier);
          resolve(null);
        }
      },
      undefined,
      (error) => {
        console.warn('车辆 GLB 加载失败，回退程序化模型', tier, error);
        failed.add(tier);
        resolve(null);
      }
    );
  }).finally(() => pending.delete(tier));

  pending.set(tier, task);
  return task;
}

export async function preloadCars(tiers, timeout = 4000) {
  const list = [...new Set(tiers)].filter((tier) => tier >= 1 && tier <= 20);
  if (!list.length) return;
  let timer = null;
  const timeoutPromise = new Promise((resolve) => {
    timer = setTimeout(resolve, timeout);
  });
  await Promise.race([Promise.allSettled(list.map(loadCar)), timeoutPromise]);
  if (timer) clearTimeout(timer);
}

export function getCarMeshFromGLB(tier) {
  const geometry = geometryCache.get(tier);
  const group = new THREE.Group();
  if (!geometry) return group;
  const mesh = new THREE.Mesh(geometry, toonMaterial);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.renderOrder = 1;
  group.add(mesh);
  return group;
}

export function hasCar(tier) {
  return geometryCache.has(tier);
}

export function clearCarAssetCache() {
  for (const geometry of geometryCache.values()) geometry.dispose();
  geometryCache.clear();
  failed.clear();
}
