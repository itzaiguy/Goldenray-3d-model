import { daylight } from './daylight.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const canvas = document.querySelector('#canvas');
const status = document.querySelector('#status');
const modelCenter = [3.22, 2.55, 2.90];
const planCenter = [5.50, 3.2, 2.10];
const presets = {
  courtyard: { position: [-30, 28, 36], target: modelCenter, height: 15.8, width: 24.6 },
  garden: { position: [-5.6, 1.39, 6.9], target: [-.17, 2.55, 1.76], eyeLevel: true, fov: 61 },
  lobby: { position: [3.42, 1.79, 2.18], target: [10.4, 1.67, 4.46], eyeLevel: true, fov: 62 },
  bar: { position: [9.27, 1.78, 5.94], target: [9.10, 1.98, 9.86], eyeLevel: true, fov: 49 },
  parking: { position: [-5.82, 1.48, 8.68], target: [-.34, 1.57, 11.55], eyeLevel: true, fov: 53 },
  front: { position: [-9.95, 1.32, 10.35], target: [-.90, 2.67, 3.30], eyeLevel: true, fov: 56 },
  footprint: { position: [5.523, 57, 2.157], target: planCenter, height: 20.0, width: 17.0 },
};
try {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(1.6, devicePixelRatio));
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

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshBasicMaterial({ color: '#cbd2c6', toneMapped: false }));
  floor.rotation.x = -Math.PI/2;
  floor.position.y = -.38;
  scene.add(floor);
  const shadow = new THREE.Mesh(floor.geometry, new THREE.ShadowMaterial({ opacity: .24 }));
  shadow.rotation.copy(floor.rotation);
  shadow.position.y = -.374;
  shadow.receiveShadow = true;
  scene.add(shadow);

  function draw() {
    floor.visible = shadow.visible = camera === overviewCamera;
    renderer.render(scene, camera);
  }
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
  let switching = false;
  orbit.addEventListener('change', () => { if (!switching) draw(); });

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
    switching = true;
    orbit.update();
    switching = false;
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
  const gltf = await new GLTFLoader().loadAsync('./files/golden-ray-villa.glb?v=daylight');
  await daylight(renderer,scene,gltf.scene,matchMedia('(pointer: coarse)').matches,true);
  fit();
  status.hidden = true;
} catch (error) {
  status.textContent = 'The interactive model couldn’t load. The model files and render are available below.';
  console.error(error);
}

// An optional project archive can be placed beside the hosted downloads.
// A source checkout already contains these files.
const archive = './files/Golden-Ray-Villa-Daylight.zip';
fetch(archive, {method:'HEAD'}).then(response => {
  if (!response.ok || !response.headers.get('content-type')?.includes('zip')) return;
  const link = document.createElement('a');
  link.href = archive;
  link.download = '';
  link.textContent = 'Download project';
  document.querySelector('.files').append(link);
}).catch(() => {});
