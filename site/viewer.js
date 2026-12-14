import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const canvas = document.querySelector('#canvas');
const status = document.querySelector('#status');
const modelCenter = [3.22, 2.55, 2.90];
const planCenter = [5.50, 3.2, 2.10];
const presets = {
  courtyard: { position: [-30, 28, 36], target: modelCenter, height: 15.8, width: 24.6 },
  garden: { position: [-5.63, 1.43, 6.36], target: [-.17, 1.78, 1.76], eyeLevel: true, fov: 54 },
  lobby: { position: [3.48, 1.68, 2.48], target: [10.40, 1.75, 4.50], eyeLevel: true, fov: 52 },
  bar: { position: [9.27, 1.78, 5.94], target: [9.10, 1.98, 9.86], eyeLevel: true, fov: 49 },
  parking: { position: [-2.54, 1.57, 11.23], target: [-.34, 1.42, 11.13], eyeLevel: true, fov: 53 },
  front: { position: [-9.95, 1.32, 10.35], target: [-.90, 2.67, 3.30], eyeLevel: true, fov: 56 },
  footprint: { position: [5.523, 57, 2.157], target: planCenter, height: 20.0, width: 17.0 },
};
try {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(1.6, devicePixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.17;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cbd2c6');
  const overviewCamera = new THREE.OrthographicCamera(-12, 12, 9, -9, .1, 140);
  const walkingCamera = new THREE.PerspectiveCamera(51, 1, .035, 140);
  let camera = overviewCamera;
  let activePreset = presets.courtyard;
  const orbit = new OrbitControls(camera, canvas);
  orbit.minZoom = .66;
  orbit.maxZoom = 4;
  orbit.listenToKeyEvents(canvas);

  scene.add(new THREE.HemisphereLight('#f6f4ea', '#8c8f81', 2.05));
  const sun = new THREE.DirectionalLight('#fff1dc', 2.42);
  sun.position.set(-19, 28, 18);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -29, right: 29, top: 28, bottom: -28, near: .5, far: 55 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = .024;
  sun.shadow.bias = -.0003;
  scene.add(sun);
  for (const x of [8.04, 9.92]) {
    const pendant = new THREE.PointLight('#ffbc68', 4.1, 3.0, 2);
    pendant.position.set(x, 2.40, 9.545);
    scene.add(pendant);
  }

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshBasicMaterial({ color: '#cbd2c6', toneMapped: false }));
  floor.rotation.x = -Math.PI/2;
  floor.position.y = -.38;
  scene.add(floor);
  const shadow = new THREE.Mesh(floor.geometry, new THREE.ShadowMaterial({ opacity: .24 }));
  shadow.rotation.copy(floor.rotation);
  shadow.position.y = -.374;
  shadow.receiveShadow = true;
  scene.add(shadow);

  function draw() { renderer.render(scene, camera); }
  function fit() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const aspect = width / height;
    const halfHeight = Math.max(activePreset.height ?? 15.8, (activePreset.width ?? 24.6) / aspect);
    walkingCamera.aspect = aspect;
    walkingCamera.fov = Math.max(activePreset.fov ?? 52, THREE.MathUtils.radToDeg(2 * Math.atan(.60 / aspect)));
    walkingCamera.updateProjectionMatrix();
    overviewCamera.left = -halfHeight * aspect;
    overviewCamera.right = halfHeight * aspect;
    overviewCamera.top = halfHeight;
    overviewCamera.bottom = -halfHeight;
    overviewCamera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  }
  new ResizeObserver(fit).observe(canvas);
  orbit.addEventListener('change', draw);

  function showView(name) {
    const preset = presets[name];
    activePreset = preset;
    camera = preset.eyeLevel ? walkingCamera : overviewCamera;
    orbit.object = camera;
    orbit.maxPolarAngle = preset.eyeLevel ? Math.PI * .58 : Math.PI * .49;
    orbit.minDistance = preset.eyeLevel ? .7 : 0;
    orbit.maxDistance = 90;
    camera.position.fromArray(preset.position);
    orbit.target.fromArray(preset.target);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    orbit.update();
    fit();
    for (const button of document.querySelectorAll('button[data-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === name));
    }
  }
  for (const button of document.querySelectorAll('button[data-view]')) {
    button.addEventListener('click', () => showView(button.dataset.view));
  }
  const requestedView = new URLSearchParams(location.search).get('view');
  showView(Object.hasOwn(presets, requestedView) ? requestedView : 'courtyard');
  const gltf = await new GLTFLoader().loadAsync('./files/golden-ray-villa.glb?v=recessed-bar');
  gltf.scene.traverse(obj => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  scene.add(gltf.scene);
  renderer.shadowMap.needsUpdate = true;
  fit();
  status.hidden = true;
} catch (error) {
  status.textContent = 'The interactive model couldn’t load. The model files and render are available below.';
  console.error(error);
}
