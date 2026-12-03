import * as THREE from 'three';
import { SceneManager } from '../../code/src/render/SceneManager.js';
import { GLTFExporter } from './exporters/GLTFExporter.js';

const THEMES = ['grass', 'city', 'lake', 'mountain', 'snow', 'desert'];

window.__GLB_EXPORTS__ = {};
window.__EXPORT_DONE__ = false;
window.__EXPORT_ERROR__ = null;

function stripStage(stage) {
  const remove = [];
  stage.traverse((node) => {
    if (node === stage) return;
    if (node.userData?.kind === 'plates' || node.userData?.kind === 'backdrop' || node.userData?.kind === 'water') {
      remove.push(node);
    } else if (node.name === 'tiles' || node.name === 'blockers') {
      remove.push(node);
    }
  });
  for (const node of remove) node.parent?.remove(node);
}

function toStandard(root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry.deleteAttribute('uv');
    node.geometry.deleteAttribute('uv1');
    if (!node.geometry.attributes.color) {
      const color = Array.isArray(node.material)
        ? node.material[0]?.color
        : node.material?.color;
      const c = color || new THREE.Color(1, 1, 1);
      const count = node.geometry.attributes.position.count;
      const array = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) {
        array[i * 3] = c.r;
        array[i * 3 + 1] = c.g;
        array[i * 3 + 2] = c.b;
      }
      node.geometry.setAttribute('color', new THREE.BufferAttribute(array, 3));
    }
    node.material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 1,
      metalness: 0
    });
  });
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let text = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    text += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(text);
}

async function exportTheme(theme) {
  const sm = Object.create(SceneManager.prototype);
  sm.backdropTint = '#FFFFFF';
  sm.backdropMeshes = [];
  sm.sceneTheme = theme;
  sm.mode = 'game';
  sm.groundMaterial = null;
  sm.flowers = null;

  const stage = sm.createBoardStage(4, 4, theme);
  stripStage(stage);
  toStandard(stage);
  // 根节点 userData 里存着 geometry/texture 引用，导出成 extras 会让 JSON 膨胀十几 MB
  stage.userData = {};
  stage.updateMatrixWorld(true);

  const exporter = new GLTFExporter();
  const buffer = await new Promise((resolve, reject) => {
    exporter.parse(stage, resolve, reject, { binary: true, onlyVisible: false });
  });
  window.__GLB_EXPORTS__[theme] = toBase64(buffer);
  return buffer.byteLength;
}

(async () => {
  try {
    for (const theme of THEMES) {
      const size = await exportTheme(theme);
      console.log('exported', theme, size);
    }
    window.__EXPORT_DONE__ = true;
  } catch (error) {
    console.error(error);
    window.__EXPORT_ERROR__ = String(error?.stack || error);
  }
})();
