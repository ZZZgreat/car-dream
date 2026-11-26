import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectSystem } from './Effects.js';
import { collectPart, getCarMesh, mergeParts, toonMaterial } from './CarFactory.js';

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

export class SceneManager {
  constructor(canvas, quality = 'auto') {
    this.canvas = canvas;
    this.quality = quality === 'auto' ? 'high' : quality;
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.mode = 'title';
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
    if (flowers) this.scene.add(flowers);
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
    const car = getCarMesh(tier, { outline: true });
    car.scale.setScalar(2.15);
    car.rotation.y = 0.5;
    car.position.y = 0.49;
    this.showcaseGroup.add(car);
    this.showcaseCar = car;
  }

  setMood(moodName) {
    const mood = MOODS[moodName] || MOODS.day;
    this.mood = mood;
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

  createBoardStage(cols, rows) {
    const width = cols * PITCH + 0.4;
    const depth = rows * PITCH + 0.4;
    const group = new THREE.Group();
    const geometries = [];

    const baseGeo = new RoundedBoxGeometry(width, 0.2, depth, 4, 0.1);
    const base = new THREE.Mesh(baseGeo, new THREE.MeshToonMaterial({
      color: 0xb9a98e,
      gradientMap: toonMaterial.gradientMap
    }));
    base.position.y = -0.1;
    base.receiveShadow = true;
    group.add(base);
    geometries.push(baseGeo);

    const plateParts = [];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const x = (col - (cols - 1) / 2) * PITCH;
        const z = (row - (rows - 1) / 2) * PITCH;
        const color = (col + row) % 2 === 0 ? '#D8CBB4' : '#CDBEA5';
        const plate = new RoundedBoxGeometry(0.96, 0.035, 0.96, 2, 0.05);
        collectPart(plateParts, plate, color, { x, y: 0.018, z });
      }
    }
    const plates = staticMesh(plateParts, { receiveShadow: true });
    if (plates) {
      group.add(plates);
      geometries.push(plates.geometry);
    }

    const borderParts = [];
    const bw = width + 0.16;
    const bd = depth + 0.16;
    addBox(borderParts, bw, 0.12, 0.12, '#8B6B4A', 0, 0.04, bd / 2, { radius: 0.04 });
    addBox(borderParts, bw, 0.12, 0.12, '#8B6B4A', 0, 0.04, -bd / 2, { radius: 0.04 });
    addBox(borderParts, 0.12, 0.12, bd, '#8B6B4A', bw / 2, 0.04, 0, { radius: 0.04 });
    addBox(borderParts, 0.12, 0.12, bd, '#8B6B4A', -bw / 2, 0.04, 0, { radius: 0.04 });

    const postXs = [-1, 0, 1];
    for (const px of postXs) {
      for (const side of [-1, 1]) {
        addBox(borderParts, 0.12, 0.55, 0.12, '#7C5E40', px * (bw / 2 - 0.1), 0.2, side * (bd / 2 + 0.16), { radius: 0.03 });
        addBox(borderParts, 0.12, 0.55, 0.12, '#7C5E40', side * (bw / 2 + 0.16), 0.2, px * (bd / 2 - 0.1), { radius: 0.03 });
      }
    }
    for (const side of [-1, 1]) {
      addBox(borderParts, bw + 0.2, 0.05, 0.05, '#A8845C', 0, 0.42, side * (bd / 2 + 0.16), { radius: 0.02 });
      addBox(borderParts, 0.05, 0.05, bd + 0.2, '#A8845C', side * (bw / 2 + 0.16), 0.42, 0, { radius: 0.02 });
    }
    const border = staticMesh(borderParts, { castShadow: true });
    if (border) {
      group.add(border);
      geometries.push(border.geometry);
    }

    const tiles = new THREE.Group();
    tiles.position.y = 0.038;
    group.add(tiles);

    const blockers = new THREE.Group();
    group.add(blockers);

    group.userData = { tiles, blockers, geometries, cols, rows, width, depth };
    return group;
  }

  makeRoadblock(col, row, cols, rows) {
    const group = new THREE.Group();
    const x = (col - (cols - 1) / 2) * PITCH;
    const z = (row - (rows - 1) / 2) * PITCH;
    group.position.set(x, 0.04, z);

    const barGeo1 = new RoundedBoxGeometry(0.82, 0.12, 0.12, 2, 0.03);
    const barMat = new THREE.MeshToonMaterial({ color: 0xa8845c, gradientMap: toonMaterial.gradientMap });
    const bar1 = new THREE.Mesh(barGeo1, barMat);
    bar1.position.y = 0.36;
    bar1.rotation.z = Math.PI / 4;
    bar1.castShadow = true;
    group.add(bar1);

    const bar2 = new THREE.Mesh(barGeo1, barMat);
    bar2.position.y = 0.36;
    bar2.rotation.z = -Math.PI / 4;
    bar2.castShadow = true;
    group.add(bar2);

    const postGeo = new RoundedBoxGeometry(0.09, 0.52, 0.09, 2, 0.02);
    const postMat = new THREE.MeshToonMaterial({ color: 0x7c5e40, gradientMap: toonMaterial.gradientMap });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(side * 0.36, 0.22, 0);
      post.castShadow = true;
      group.add(post);
    }

    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffb46b })
    );
    lamp.position.set(0, 0.52, 0.02);
    group.add(lamp);

    group.userData.geometries = [barGeo1, postGeo];
    return group;
  }

  fitBoard(cols, rows) {
    this.boardCols = cols;
    this.boardRows = rows;
    const elev = THREE.MathUtils.degToRad(52);
    const vFov = THREE.MathUtils.degToRad(40);
    const aspect = window.innerWidth / window.innerHeight;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const boardWidth = cols * PITCH + 1.6;
    const boardDepth = rows * PITCH + 1.6;
    const distW = (boardWidth / 2) / Math.tan(hFov / 2);
    const projectedDepth = boardDepth * Math.sin(elev) + 1.2;
    const distD = (projectedDepth / 2) / Math.tan(vFov / 2);
    const dist = Math.max(distW, distD) * 1.1;
    this.gameCamPos.set(0, dist * Math.sin(elev), dist * Math.cos(elev));
    this.gameLook.set(0, -0.45, 0);
  }

  setMode(mode) {
    this.mode = mode;
    this.showcaseGroup.visible = mode === 'title';
    if (this.boardStage) this.boardStage.visible = mode === 'game';
    if (mode === 'game') {
      this.gameLook.set(0, -0.45, 0);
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
    for (const geometry of stage.userData.geometries || []) geometry.dispose();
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
