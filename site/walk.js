import { daylight } from './daylight.js?v=grounds';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { collides, groundAt, insidePolygon, walk } from './walk-physics.js?v=grounds';
import { createVisitor } from './visitor.js';

const stage = document.querySelector('#walkthrough');
const canvas = document.querySelector('#world');
const enter = document.querySelector('#enter');
const instructions = document.querySelector('#instructions');
const notice = document.querySelector('#notice');
const hint = document.querySelector('#key-hint');
const movementHud = document.querySelector('#movement-hud');
const joystick = document.querySelector('#joystick');
const stick = document.querySelector('#stick');
const viewButton = document.querySelector('#change-view');
const fullscreenButton = document.querySelector('#fullscreen');
const place = document.querySelector('#place');
const touch = matchMedia('(pointer: coarse)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const spawn = { x: -8.26, z: 10.71, yaw: -.91, pitch: .165 };
const player = { x: spawn.x, y: .035, z: spawn.z };
const keys = new Set();
const analog = { x: 0, y: 0 };
const controlledKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','KeyQ','KeyE','ShiftLeft','ShiftRight']);
let world;
let active = false;
let loaded = false;
let chased = false;
let yaw = spawn.yaw;
let pitch = spawn.pitch;
let visibleHeight = player.y;
let locked = false;
let lockPending = false;
let lookPointer = null;
let stickPointer = null;
let elapsedStep = 0;
let facing = yaw;
let lastRegion = '';
let renderFrame = 0;

try {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const software = debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
  const quality = Math.min(touch ? 1.2 : 1.5, devicePixelRatio);
  let motionQuality = quality;
  let lastDraw = 0;
  let lastMotion = 0;
  let restore;
  let fence;
  renderer.setPixelRatio(quality);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#b5cbd0');
  const camera = new THREE.PerspectiveCamera(65, 1, .035, 130);
  camera.rotation.order = 'YXZ';
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 64;
  const shadowPaint = shadowCanvas.getContext('2d');
  const shadowGradient = shadowPaint.createRadialGradient(32, 32, 3, 32, 32, 31);
  shadowGradient.addColorStop(0, 'rgba(26,30,24,.42)');
  shadowGradient.addColorStop(.56, 'rgba(26,30,24,.22)');
  shadowGradient.addColorStop(1, 'rgba(26,30,24,0)');
  shadowPaint.fillStyle = shadowGradient;
  shadowPaint.fillRect(0, 0, 64, 64);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(.75, .61), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -1,
  }));
  contact.rotation.x = -Math.PI / 2;
  contact.visible = false;
  scene.add(contact);

  const visitor = createVisitor();
  visitor.character.visible = false;
  scene.add(visitor.character);
  const focus = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const boom = new THREE.Vector3();

  function resetPlayer() {
    player.x = spawn.x;
    player.z = spawn.z;
    player.y = world ? groundAt(world, player.x, player.z) : .035;
    visibleHeight = player.y;
    yaw = facing = spawn.yaw;
    pitch = spawn.pitch;
    elapsedStep = 0;
    updateCamera(0, 0);
    draw();
  }

  function regionName(x, z) {
    if (x >= 3.24 && x < 13.1 && z > .22 && z < 8.45) return 'Open lobby';
    if (world?.floors.some(surface => {
      if (!surface.name.startsWith('Rear garden lawn')) return false;
      const [x0, x1, z0, z1] = surface.rect;
      return x >= x0 && x <= x1 && z >= z0 && z <= z1;
    })) return 'Rear garden';
    if (x >= -3.78 && x < .21 && z > 7.24 && z < 12.40) return 'Parking';
    if (x > -6.7 && x < 3.3 && z > -.22 && z < 7.25) return 'Courtyard';
    if (z > 7.1 && z < 11.35 && x < .22) return 'Entrance drive';
    return 'Villa grounds';
  }

  function updateCamera(dt, moved) {
    visibleHeight = dt ? THREE.MathUtils.lerp(visibleHeight, player.y, 1 - Math.exp(-dt * 15)) : player.y;
    const inMotion = moved > .00004;
    if (inMotion) elapsedStep += moved * 7.5;
    const bob = inMotion && !reduceMotion ? Math.sin(elapsedStep * 2) * .019 : 0;
    visitor.character.visible = contact.visible = chased;
    if (chased) {
      visitor.character.position.set(player.x, visibleHeight, player.z);
      contact.position.set(player.x, player.y + .009, player.z);
      visitor.character.rotation.y = facing;
      let swing = inMotion && !reduceMotion ? Math.sin(elapsedStep) * .48 : 0;
      visitor.arms[0].rotation.x = swing * .72;
      visitor.arms[1].rotation.x = -swing * .72;
      visitor.legs[0].rotation.x = -swing;
      visitor.legs[1].rotation.x = swing;
      focus.set(player.x, visibleHeight + 1.36, player.z);
      const rise = THREE.MathUtils.clamp(.63 - pitch * 1.23, .22, 1.53);
      boom.set(Math.sin(yaw) * 3.30, rise, Math.cos(yaw) * 3.30);
      let distance = 1;
      for (let t = .12; t <= 1.001; t += .04) {
        eye.copy(focus).addScaledVector(boom, t);
        const underRoof = eye.y > 3.10 && player.y < 1 && insidePolygon(eye.x, eye.z, world.roof);
        if (underRoof || collides(world, eye.x, eye.z, eye.y - .08, eye.y + .08, .14)) {
          distance = Math.max(.08, t - .07);
          break;
        }
      }
      camera.position.copy(focus).addScaledVector(boom, distance);
      camera.lookAt(focus);
    } else {
      camera.position.set(player.x, visibleHeight + 1.66 + bob, player.z);
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
    }
    const region = regionName(player.x, player.z);
    if (region !== lastRegion) {
      place.textContent = region;
      lastRegion = region;
    }
  }

  function fit() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    camera.aspect = width / height;
    camera.fov = width < height ? 74 : 66;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  }
  // Limit outstanding frames on low-power GPUs. The final frame after
  // movement is always rendered at the full display quality.
  function draw(moving = false) {
    if (moving) {
      lastMotion = performance.now();
      clearTimeout(restore);
      restore = setTimeout(() => draw(), 260);
    }
    if (!renderFrame) renderFrame = requestAnimationFrame(() => {
      renderFrame = 0;
      if (fence) {
        if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED && !gl.isContextLost()) {
          draw();
          return;
        }
        gl.deleteSync(fence);
        fence = null;
      }
      const now = performance.now();
      const motion = active && now-lastMotion < 250;
      if (motion && lastDraw && now-lastDraw > 48) {
        motionQuality = Math.max(.55, motionQuality*.8);
      }
      lastDraw = motion ? now : 0;
      const target = motion ? (software ? Math.min(.65, 520/canvas.clientWidth) : motionQuality) : quality;
      if (renderer.getPixelRatio() !== target) {
        renderer.setDrawingBufferSize(canvas.clientWidth, canvas.clientHeight, target);
      }
      renderer.render(scene, camera);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      gl.flush();
    });
  }

  function pause({ release = true } = {}) {
    active = false;
    keys.clear();
    resetStick();
    instructions.hidden = false;
    movementHud.hidden = true;
    joystick.hidden = true;
    stage.classList.remove('playing');
    if (loaded) enter.textContent = 'Continue walking';
    if (release && document.pointerLockElement === canvas) document.exitPointerLock();
  }

  function begin() {
    if (!loaded) return;
    active = true;
    instructions.hidden = true;
    movementHud.hidden = false;
    joystick.hidden = !touch;
    stage.classList.add('playing');
    canvas.focus({ preventScroll: true });
    if (!touch && canvas.requestPointerLock && document.pointerLockElement !== canvas) {
      lockPending = true;
      try {
        const result = canvas.requestPointerLock();
        result?.catch(() => { lockPending = false; updateHint(); });
      } catch {
        lockPending = false;
      }
    }
    updateHint();
  }

  function updateHint() {
    hint.textContent = locked ? 'Esc releases the mouse · R restarts' : 'Drag to look · WASD to move · R restarts';
  }

  function switchView() {
    if (!loaded) return;
    chased = !chased;
    viewButton.setAttribute('aria-pressed', String(chased));
    viewButton.textContent = chased ? 'First person' : 'Third person';
    stage.classList.toggle('chase', chased);
    updateCamera(0, 0);
    draw();
  }

  function look(deltaX, deltaY, sensitivity) {
    yaw -= deltaX * sensitivity;
    pitch = THREE.MathUtils.clamp(pitch - deltaY * sensitivity, -1.22, 1.22);
    updateCamera(0, 0);
    draw(true);
  }

  function resetStick() {
    analog.x = analog.y = 0;
    stickPointer = null;
    stick.style.transform = '';
  }

  function moveStick(event) {
    const { left, top, width, height } = joystick.getBoundingClientRect();
    const radius = Math.min(width, height) * .36;
    let x = (event.clientX - left - width / 2) / radius;
    let y = (event.clientY - top - height / 2) / radius;
    const magnitude = Math.hypot(x, y);
    if (magnitude > 1) { x /= magnitude; y /= magnitude; }
    analog.x = x;
    analog.y = -y;
    stick.style.transform = `translate(${x * radius}px,${y * radius}px)`;
  }

  enter.addEventListener('click', begin);
  viewButton.addEventListener('click', switchView);
  document.querySelector('#controls').addEventListener('click', () => pause());
  document.querySelector('#reset').addEventListener('click', resetPlayer);
  fullscreenButton.hidden = !stage.requestFullscreen;
  fullscreenButton.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch {
      notice.textContent = 'The walkthrough already fills this browser tab.';
    }
  });
  document.addEventListener('fullscreenchange', () => {
    const fullscreen = document.fullscreenElement === stage;
    fullscreenButton.setAttribute('aria-pressed', String(fullscreen));
    fullscreenButton.textContent = fullscreen ? 'Exit fullscreen' : 'Fullscreen';
    fit();
  });
  document.addEventListener('pointerlockchange', () => {
    const held = document.pointerLockElement === canvas;
    lockPending = false;
    if (locked && !held) pause({ release: false });
    locked = held;
    updateHint();
  });
  document.addEventListener('pointerlockerror', () => { lockPending = false; updateHint(); });
  document.addEventListener('mousemove', event => {
    if (active && locked) look(event.movementX, event.movementY, .0022);
  });
  window.addEventListener('keydown', event => {
    if (!active || event.metaKey || event.ctrlKey || event.altKey) return;
    if (controlledKeys.has(event.code)) {
      event.preventDefault();
      keys.add(event.code);
    } else if (!event.repeat && event.code === 'KeyV') switchView();
    else if (!event.repeat && event.code === 'KeyR') resetPlayer();
    else if (!locked && !lockPending && event.code === 'Escape') pause();
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => { keys.clear(); resetStick(); lookPointer = null; });
  canvas.addEventListener('pointerdown', event => {
    if (!active || locked || (event.pointerType === 'mouse' && event.button !== 0) || lookPointer) return;
    lookPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!active || lookPointer?.id !== event.pointerId) return;
    look(event.clientX - lookPointer.x, event.clientY - lookPointer.y, event.pointerType === 'mouse' ? .0034 : .004);
    lookPointer.x = event.clientX;
    lookPointer.y = event.clientY;
  });
  for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(eventName, event => {
      if (lookPointer?.id === event.pointerId) lookPointer = null;
    });
    joystick.addEventListener(eventName, event => {
      if (stickPointer === event.pointerId) resetStick();
    });
  }
  joystick.addEventListener('pointerdown', event => {
    if (!active || stickPointer !== null) return;
    event.preventDefault();
    stickPointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    moveStick(event);
  });
  joystick.addEventListener('pointermove', event => {
    if (stickPointer === event.pointerId) moveStick(event);
  });

  let previousTime = 0;
  function update(time) {
    const dt = Math.min(.085, (time - (previousTime || time)) / 1000);
    previousTime = time;
    if (active) {
      const strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + analog.x;
      const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + analog.y;
      const turn = Number(keys.has('KeyQ')) - Number(keys.has('KeyE'));
      if (turn) yaw += dt * turn * 1.8;
      const scale = dt * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4.25 : 2.65) /
        Math.max(1, Math.hypot(strafe, forward));
      const dx = (strafe * Math.cos(yaw) - forward * Math.sin(yaw)) * scale;
      const dz = (-strafe * Math.sin(yaw) - forward * Math.cos(yaw)) * scale;
      const oldX = player.x;
      const oldZ = player.z;
      if (dx || dz) walk(world, player, dx, dz);
      const moved = Math.hypot(player.x - oldX, player.z - oldZ);
      if (moved > .001) facing = Math.atan2(oldX - player.x, oldZ - player.z);
      if (moved || turn || Math.abs(visibleHeight - player.y) > .001) {
        updateCamera(dt, moved);
        draw(true);
      } else if (chased && visitor.legs[0].rotation.x !== 0) {
        updateCamera(dt, 0);
        draw();
      }
    }
    requestAnimationFrame(update);
  }

  resetPlayer();
  new ResizeObserver(fit).observe(canvas);
  const [collision, model] = await Promise.all([
    fetch('./collision.json?v=grounds').then(response => {
      if (!response.ok) throw new Error('Could not load the walkable surfaces');
      return response.json();
    }),
    new GLTFLoader().loadAsync('./files/golden-ray-villa.glb?v=grounds', progress => {
      if (progress.lengthComputable && progress.total > 0) {
        enter.textContent = `Loading villa… ${Math.min(99, Math.floor(progress.loaded / progress.total * 100))}%`;
      }
    }),
  ]);
  world = collision;
  enter.textContent = 'Preparing daylight…';
  await daylight(renderer,scene,model.scene,touch || software);
  loaded = true;
  resetPlayer();
  fit();
  enter.textContent = 'Start walking';
  enter.disabled = false;
  requestAnimationFrame(update);
} catch (error) {
  enter.textContent = 'Walkthrough unavailable';
  notice.textContent = 'The 3D scene couldn’t load. Open Model & files to try the orbit viewer or download the model.';
  console.error(error);
}
