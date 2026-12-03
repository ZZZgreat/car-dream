import * as THREE from 'three';
import { getCarMesh } from './CarFactory.js';
import { getCarMeshFromGLB, hasCar } from './CarAssets.js';

let renderer = null;
let scene = null;
let camera = null;
const cache = new Map();

function ensure() {
  if (renderer) return true;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power'
    });
    renderer.setPixelRatio(1);
    renderer.setSize(256, 256);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x000000, 0);

    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x8b6b4a, 1.1));
    const dir = new THREE.DirectionalLight(0xffe9c4, 1.8);
    dir.position.set(2.4, 4, 3);
    scene.add(dir);

    camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.set(1.55, 1.15, 2.15);
    camera.lookAt(0, 0.26, 0);
    return true;
  } catch (error) {
    console.warn('车辆缩略图渲染器初始化失败', error);
    renderer = null;
    return false;
  }
}

export function getThumbnail(tier) {
  if (cache.has(tier)) return Promise.resolve(cache.get(tier));
  if (!ensure()) return Promise.resolve(null);

  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      try {
        const car = hasCar(tier) ? getCarMeshFromGLB(tier) : getCarMesh(tier, { outline: true });
        car.scale.setScalar(1.5);
        scene.add(car);
        renderer.clear();
        renderer.render(scene, camera);
        const url = renderer.domElement.toDataURL('image/png');
        scene.remove(car);
        cache.set(tier, url);
        resolve(url);
      } catch (error) {
        console.warn('生成缩略图失败', tier, error);
        resolve(null);
      }
    });
  });
}

export function clearThumbnailCache() {
  cache.clear();
  if (renderer) {
    renderer.dispose();
    renderer = null;
    scene = null;
    camera = null;
  }
}
