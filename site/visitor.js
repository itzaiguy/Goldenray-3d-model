import * as THREE from 'three';

export function createVisitor() {
  const character = new THREE.Group();
  const fabric = new THREE.MeshStandardMaterial({ color: '#657d5b', roughness: .92 });
  const pants = new THREE.MeshStandardMaterial({ color: '#2d373b', roughness: .93 });
  const leather = new THREE.MeshStandardMaterial({ color: '#38322d', roughness: .83 });
  const skin = new THREE.MeshStandardMaterial({ color: '#ba8463', roughness: .78 });
  const hair = new THREE.MeshStandardMaterial({ color: '#35291f', roughness: .85 });
  function piece(parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const ball = new THREE.SphereGeometry(1, 18, 12);
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const limb = new THREE.CapsuleGeometry(.068, .30, 5, 10);
  piece(character, ball, fabric, 0, 1.165, .014, .214, .298, .132);
  piece(character, ball, pants, 0, .938, .015, .170, .106, .111);
  piece(character, ball, skin, 0, 1.421, 0, .056, .077, .054);
  piece(character, ball, skin, 0, 1.585, 0, .115, .150, .111);
  piece(character, ball, hair, 0, 1.657, .022, .116, .094, .104);
  piece(character, ball, skin, 0, 1.57, -.104, .026, .032, .025);
  const arms = [];
  const legs = [];
  for (const direction of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(direction * .193, 1.315, .010);
    arm.rotation.z = direction * .15;
    character.add(arm);
    piece(arm, limb, fabric, 0, -.106, 0, .92, .64, 1.01);
    piece(arm, limb, skin, 0, -.266, 0, .71, .47, .80);
    piece(arm, ball, skin, 0, -.39, -.016, .047, .058, .037);
    arms.push(arm);
    const leg = new THREE.Group();
    leg.position.set(direction * .088, .94, .014);
    character.add(leg);
    piece(leg, limb, pants, 0, -.445, 0, 1.06, 1.94, 1.12);
    piece(leg, cube, leather, 0, -.875, -.038, .135, .089, .237);
    legs.push(leg);
  }
  return { character, arms, legs };
}
