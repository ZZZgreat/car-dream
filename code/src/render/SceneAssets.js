import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toonMaterial } from './CarFactory.js';

// 场景 GLB：只承载棋盘外观模块（地台/底座/包边/装饰道具），
// 棋格与路障逻辑仍由代码生成。导出基准为 4×4 棋盘，运行时按实际棋盘向外扩展。
const PITCH = 1.12;
const CANON_W = 4 * PITCH + 0.4;
const CANON_D = 4 * PITCH + 0.4;

const loader = new GLTFLoader();
const templates = new Map();
const pending = new Map();
const failed = new Set();

function sceneUrl(theme) {
  return new URL(`assets/scenes/scene_${theme}.glb`, document.baseURI).href;
}

function prepare(root) {
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    const geometry = node.geometry;
    if (!geometry.attributes.color) {
      const color = Array.isArray(node.material)
        ? node.material[0]?.color
        : node.material?.color;
      const c = color || new THREE.Color(1, 1, 1);
      const count = geometry.attributes.position.count;
      const array = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) {
        array[i * 3] = c.r;
        array[i * 3 + 1] = c.g;
        array[i * 3 + 2] = c.b;
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(array, 3));
    }
    node.material = toonMaterial;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  return root;
}

export function loadScene(theme) {
  if (templates.has(theme)) return Promise.resolve(templates.get(theme));
  if (failed.has(theme)) return Promise.resolve(null);
  if (pending.has(theme)) return pending.get(theme);

  const task = new Promise((resolve) => {
    loader.load(
      sceneUrl(theme),
      (gltf) => {
        try {
          const root = prepare(gltf.scene);
          templates.set(theme, root);
          resolve(root);
        } catch (error) {
          console.warn('场景 GLB 解析失败，回退程序化场景', theme, error);
          failed.add(theme);
          resolve(null);
        }
      },
      undefined,
      (error) => {
        console.warn('场景 GLB 加载失败，回退程序化场景', theme, error);
        failed.add(theme);
        resolve(null);
      }
    );
  }).finally(() => pending.delete(theme));

  pending.set(theme, task);
  return task;
}

export async function preloadScenes(themes, timeout = 6000) {
  const list = [...new Set(themes)].filter(Boolean);
  if (!list.length) return;
  let timer = null;
  const timeoutPromise = new Promise((resolve) => {
    timer = setTimeout(resolve, timeout);
  });
  await Promise.race([Promise.allSettled(list.map(loadScene)), timeoutPromise]);
  if (timer) clearTimeout(timer);
}

export function hasScene(theme) {
  return templates.has(theme);
}

export function buildSceneModule(theme, width, depth) {
  const template = templates.get(theme);
  if (!template) return null;
  const group = template.clone(true);
  group.name = `scene_${theme}`;
  group.scale.set(width / CANON_W, 1, depth / CANON_D);
  return group;
}

export function clearSceneAssetCache() {
  for (const template of templates.values()) {
    template.traverse((node) => {
      if (node.isMesh) node.geometry?.dispose();
    });
  }
  templates.clear();
  failed.clear();
}
