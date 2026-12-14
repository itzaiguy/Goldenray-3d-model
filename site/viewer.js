import { daylight } from './daylight.js?v=grounds';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const canvas = document.querySelector('#canvas');
const status = document.querySelector('#status');
const modelCenter = [6.0, 2.15, 2.00];
const planCenter = [6.0, 3.2, 2.0];
const presets = {
  courtyard: { position: [-30, 28, 36], target: modelCenter, height: 17.6, width: 26.2 },
  garden: { position: [-5.6, 1.39, 6.9], target: [-.17, 2.55, 1.76], eyeLevel: true, fov: 61 },
  lobby: { position: [3.42, 1.79, 2.18], target: [10.4, 1.67, 4.46], eyeLevel: true, fov: 62 },
  bar: { position: [9.27, 1.78, 5.94], target: [9.10, 1.98, 9.86], eyeLevel: true, fov: 49 },
  parking: { position: [-5.82, 1.48, 8.68], target: [-.34, 1.57, 11.55], eyeLevel: true, fov: 53 },
  front: { position: [-9.95, 1.32, 10.35], target: [-.90, 2.67, 3.30], eyeLevel: true, fov: 56 },
  street: { position: [-12.2, 1.64, -7.1], target: [-6.78, 1.47, .72], eyeLevel:true, fov:48 },
  rear: { position: [13.47, 1.80, .91], target: [21.47, 1.29, 4.68], eyeLevel:true, fov:61 },
  perimeter: { position: [-6, 47, -36], target: modelCenter, height: 21.2, width: 24.0 },
  footprint: { position: [6.0, 57, 2.05], target: planCenter, height: 21.7, width: 18.8 },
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

  let setting;
  function draw() {
    if (setting) setting.visible = camera === walkingCamera;
    floor.visible = shadow.visible = camera === overviewCamera;
    renderer.render(scene, camera);
  }
  function fit() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const aspect = width / height;
    // Leave the wall corners clear of wrapped camera controls on small screens.
    const navHeight = document.querySelector('.stage nav').offsetHeight + 16;
    const extraTop = Math.max(0, navHeight - height*.08);
    const usable = Math.max(.5, 1 - extraTop / height);
    const halfHeight = Math.max((activePreset.height ?? 17.6) / usable, (activePreset.width ?? 26.2) / aspect);
    const lift = halfHeight * (1 - usable);
    walkingCamera.aspect = aspect;
    walkingCamera.fov = Math.max(activePreset.fov ?? 52, THREE.MathUtils.radToDeg(2 * Math.atan(.60 / aspect)));
    walkingCamera.updateProjectionMatrix();
    overviewCamera.left = -halfHeight * aspect;
    overviewCamera.right = halfHeight * aspect;
    overviewCamera.top = halfHeight + lift;
    overviewCamera.bottom = -halfHeight + lift;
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
  const gltf = await new GLTFLoader().loadAsync('./files/golden-ray-villa.glb?v=grounds');
  setting = await daylight(renderer,scene,gltf.scene,matchMedia('(pointer: coarse)').matches,true);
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
