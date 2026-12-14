import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The game and inspection cameras share one set of material and daylight settings.
export async function daylight(renderer, scene, hotel, mobile, overview = false) {
  const [sky,court,lounge] = await Promise.all([
    new THREE.TextureLoader().loadAsync('./environment/garden.jpg'),
    probe('court'),probe('lounge')
  ]);
  sky.colorSpace = THREE.SRGBColorSpace;
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = scene.environment = sky;
  scene.backgroundIntensity = 1.05;
  scene.environmentIntensity = .35;
  scene.backgroundRotation.y = scene.environmentRotation.y = -1.55;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  scene.add(new THREE.HemisphereLight('#e3efff', '#ffeeda', 2.00));
  const sun = new THREE.DirectionalLight('#fff1db', 3.35);
  sun.target.position.set(7.7, 1, 2);
  sun.position.set(-9.3, 24, 14);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {left:-24.6,right:24.6,bottom:-19.5,top:21,near:1,far:60});
  const res = Math.min(mobile ? 2048 : 4096, renderer.capabilities.maxTextureSize);
  sun.shadow.mapSize.set(res,res);
  sun.shadow.normalBias = .011;
  sun.shadow.bias = -.00008;
  scene.add(sun,sun.target);
  for (const x of [8.04, 9.92]) {
    const lamp = new THREE.PointLight('#ffbb67', 3.8, 2.7);
    lamp.position.set(x, 2.40, 9.545);
    scene.add(lamp);
  }

  const windowBoxes = [];
  const done = new Set();
  hotel.updateMatrixWorld(true);
  hotel.traverse(object => {
    if (object.name.startsWith('Pleated_room_curtains')) {
      windowBoxes.push(new THREE.Box3().setFromObject(object));
    }
    if (!object.isMesh) return;
    const m = object.material;
    object.castShadow = object.receiveShadow = true;
    if (done.has(m)) return;
    done.add(m);
    for (const tex of [m.map,m.normalMap]) {
      if (tex) tex.anisotropy = Math.min(mobile ? 1 : 4,renderer.capabilities.getMaxAnisotropy());
    }
    // Keep indirect light soft, with extra contrast near reveals and in corners.
    const leaf = m.name.startsWith('Tropical foliage');
    if (m.name.startsWith('Cool grey')) {
      m.color.lerp(new THREE.Color('#dde2e5'), .4);
    }
    if (m.name.startsWith('Exposed red')) m.color.multiply(new THREE.Color('#efdbde'));
    if (m.name.startsWith('Warm white')) m.normalScale.setScalar(.18);
    if (m.name.startsWith('Black outdoor')) m.color.set('#484347');
    if (m.name.startsWith('Dark entrance')) m.color.multiply(new THREE.Color(1.2,1.26,1.36));
    if (m.name.startsWith('Olive lounge')) m.color.set('#e5da94');
    if (m.name.startsWith("Fine lawn")) object.castShadow=false;
    if (m.name.startsWith('Walnut |')) m.color.multiplyScalar(1.31);
    if (leaf) m.side=THREE.DoubleSide;
    const polished = /Sand-colored|Warm limestone|Deep walnut|Walnut \|/.test(m.name);
    m.onBeforeCompile = shader => {
      if (polished) finish(shader,lounge,'floor');
      if (m.name.startsWith('Warm white')) {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
          '#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.8),0.58);');
      }
      shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>',
        THREE.ShaderChunk.aomap_fragment.replace('reflectedLight.indirectDiffuse *= ambientOcclusion;',
        `ambientOcclusion = pow(ambientOcclusion, 1.16);
        reflectedLight.indirectDiffuse *= ambientOcclusion * mix(vec3(1.03,0.98,0.94),vec3(0.94,0.99,1.05),ambientOcclusion);
        reflectedLight.directDiffuse *= 0.75 + 0.25 * ambientOcclusion;
        reflectedLight.indirectSpecular *= ambientOcclusion;`));
      // Indirect fill from the two open ends of the covered lobby.
      shader.vertexShader = 'varying vec3 villaPosition;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvillaPosition=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader = 'varying vec3 villaPosition;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>', `
          vec3 p = villaPosition;
          float lobby = smoothstep(2.85,3.3,p.x)*(1.-smoothstep(12.7,13.1,p.x))*
            smoothstep(-.06,.42,p.z)*(1.-smoothstep(8.18,8.6,p.z))*(1.-smoothstep(3.1,3.3,p.y));
          vec3 n = inverseTransformDirection(normal,viewMatrix);
          float fromGarden = max(0.,.55-.45*n.x)*exp(-.24*abs(p.x-3.));
          float fromRear = max(0.,.55+.45*n.x)*exp(-.29*abs(13.-p.x));
          outgoingLight += lobby*(fromGarden+fromRear)*ambientOcclusion*
            (.74*diffuseColor.rgb+.018)*vec3(1.,1.05,1.12);
          outgoingLight += vec3(.004,.005,.007);
          #include <opaque_fragment>`);
      if (leaf) shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
        `outgoingLight += diffuseColor.rgb * vec3(0.32,0.38,0.12) * ambientOcclusion;
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => leaf ? 'foliage' : m.name.startsWith('Warm white') ? 'white' : polished ? 'stone' : 'daylight';
  });
  const setting = new THREE.Group();
  scene.add(setting);
  planting(hotel,scene,setting);
  batch(hotel);
  scene.add(hotel);
  const pane = new THREE.MeshStandardMaterial({
    color: '#465963', metalness:.68, roughness:.09, transparent:true, opacity:.29,
    depthWrite:false, envMapIntensity:1.5
  });
  const outside = pane.clone();
  pane.onBeforeCompile = shader => finish(shader,court,'glass');
  for (const bounds of windowBoxes) {
    const s=bounds.getSize(new THREE.Vector3());
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(s.x,s.y),pane);
    bounds.getCenter(glass.position);
    const rear = glass.position.z < -5;
    glass.position.z = rear ? bounds.min.z-.02 : bounds.max.z+.02;
    if (rear) glass.rotation.y=Math.PI;
    if (rear || glass.position.x>3) glass.material=outside;
    scene.add(glass);
  }
  {
    const source = [...done].find(m => m.name === 'Warm aged courtyard concrete');
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(88,88),new THREE.MeshStandardMaterial({
      map:source.map, normalMap:source.normalMap, color:'#a59f93', roughness:.92
    }));
    const uv=floor.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*18,uv.getY(i)*18);
    floor.rotation.x=-Math.PI/2;
    floor.position.y=-.049;
    floor.receiveShadow=true;
    setting.add(floor);
    if (!overview) scene.fog=new THREE.FogExp2('#deebf2',.009);
  }
  renderer.shadowMap.needsUpdate=true;
  return setting;
}

// Local box projection keeps window and floor highlights tied to the building.
// Cube faces were captured inside this scene. Sampling is view dependent.
async function probe(prefix) {
  const files = Array.from({length:6},(_,i) => './environment/'+prefix+i+'.jpg');
  const map = await new THREE.CubeTextureLoader().loadAsync(files);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
function finish(shader, map, mode) {
  const glass = mode === 'glass';
  shader.uniforms.room = {value:map};
  shader.vertexShader = 'varying vec3 roomPoint;\n' + shader.vertexShader.replace(
    '#include <project_vertex>',
    '#include <project_vertex>\nroomPoint = (modelMatrix * vec4(transformed,1.)).xyz;');
  shader.fragmentShader = 'uniform samplerCube room; varying vec3 roomPoint;\n'+ shader.fragmentShader.replace(
    '#include <opaque_fragment>',`
      vec3 view = normalize(roomPoint - cameraPosition);
      vec3 worldN = inverseTransformDirection(normal,viewMatrix);
      vec3 direction = reflect(view,worldN);
      vec3 extentMin = ${glass?'vec3(-6.6,-0.05,-1.3)':'vec3(2.8,0.45,0.06)'};
      vec3 extentMax = ${glass?'vec3(3.5,6.6,9.7)':'vec3(13.8,3.21,8.6)'};
      vec3 origin = ${glass?'vec3(-1.66,2.,0.28)':'vec3(6.47,1.57,4.32)'};
      vec3 t = max((extentMax-roomPoint)/direction,(extentMin-roomPoint)/direction);
      float dist = max(.05,min(t.x,min(t.y,t.z)));
      vec3 sampleRay = roomPoint+direction*dist-origin;
      float fresnel = pow(1.-clamp(dot(-view,worldN),0.,1.),4.);
      vec3 localLight = textureLod(room, sampleRay, ${glass?'0.7':'3.2'}).rgb;
      ${glass?
       'outgoingLight = localLight * vec3(.86,.95,1.0); diffuseColor.a = .115 + .34*fresnel;':
       'float strength = smoothstep(.5,.92,worldN.y)*smoothstep(2.7,3.8,roomPoint.x); outgoingLight += strength * (.095+.42*fresnel)*localLight;'}
      #include <opaque_fragment>`);
}

// Reuse the villa's tropical plants to frame the driveway and soften the
// skyline behind the parking trellis. These are outside the walking routes.
function planting(hotel,scene,setting) {
  function place(prefix,base,x,y,z,scale,angle) {
    const group = new THREE.Group();
    group.position.set(x,y,z);
    group.rotation.y=angle;
    group.scale.setScalar(scale);
    for (const node of hotel.children) {
      if (!node.name.startsWith(prefix)) continue;
      const copy=node.clone();
      copy.position.sub(new THREE.Vector3(...base));
      group.add(copy);
    }
    scene.add(group);
  }
  const tree=[-6.48,.015,1.44], palm=[-6.39,.05,5.31], frangipani=[-6.42,.152,3.44];
  place('Bamboo',[-9.59,.015,4.5],-7.74,-.16,12.67,1.3,.38);
  place('Frangipani',frangipani,-7.29,.12,12.02,1.18,2.92);
  place('Side_garden_shade_tree',tree,-6.47,.12,12.4,1.5,.96);
  place('Street-side_young_palm',[-7.51,.28,5.91],-7.33,.18,11.97,1.54,.52);
  scene = setting;
  // Background planting beyond the green wall, outside the site.
  place('Mature_palm',palm,25,-.04,-5.7,1.22,.42);
  place('Frangipani',frangipani,24.7,-.04,-3.65,1.12,2.1);
  place('Side_garden_shade_tree',tree,25.3,-.04,9.8,1.43,2.87);
  place('Mature_palm',palm,24.72,-.04,11.4,1.28,-1.27);
  place('Mature_palm',palm,-1.6,-.04,15.2,1.4,-1.0);
  place('Side_garden_shade_tree',tree,-3.6,-.04,15.2,1.13,1.85);
  place('Frangipani',frangipani,-.9,-.04,14.9,1.15,-.4);
  place('Side_garden_shade_tree',tree,-16,-.04,9,1.62,2.2);
  place('Mature_palm',palm,-17,-.04,5.4,1.68,.83);
  place('Frangipani',frangipani,-16.3,-.04,13.9,1.36,2.1);
}

// Batch the small architectural parts by material and zone. Keep individual
// objects in the downloadable GLB for editing and retain zone-level culling.
function batch(hotel) {
  const groups = new Map();
  hotel.traverse(o=>{
    if(!o.isMesh || o.geometry.attributes.position.count>1800 || o.matrixWorld.determinant()<0) return;
    const {x,z}=o.getWorldPosition(new THREE.Vector3());
    const key=[o.material.uuid,Math.floor(x/8),Math.floor(z/8),
      ...Object.entries(o.geometry.attributes).map(([k,v])=>k+v.array.constructor.name)].join(':');
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(o);
  });
  for (const items of groups.values()) {
    if (items.length<3) continue;
    const merged=mergeGeometries(items.map(o=>o.geometry.clone().applyMatrix4(o.matrixWorld)));
    if(!merged) continue;
    const mesh = new THREE.Mesh(merged,items[0].material);
    mesh.castShadow=mesh.receiveShadow=true;
    hotel.add(mesh);
    for(const o of items) o.removeFromParent();
  }
}
