import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const base = new URL('../site/', import.meta.url);
const code = await readFile(new URL('walk-physics.js',base),'utf8');
const { groundAt, walk, collides } = await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const world = JSON.parse(await readFile(new URL('collision.json',base),'utf8'));
const playerAt=(x,z)=>({x,z,y:groundAt(world,x,z)});
const p=playerAt(-9.61,10.23);
assert(!collides(world,p.x,p.z,p.y+.07,p.y+1.7));
walk(world,p,4.4,-.83);
assert(p.x>-6.0, JSON.stringify(p));
const entrance=playerAt(-8.26,10.71);
walk(world,entrance,4*Math.sin(.91),-4*Math.cos(.91));
assert(entrance.x>-5.2 && entrance.z<8.4, JSON.stringify(entrance));
const wall=playerAt(-8.05,4.5);
walk(world,wall,3,0);
assert(wall.x<-7.25 && wall.x>-8, JSON.stringify(wall));
const gate=playerAt(-8.3,8.27);
walk(world,gate,3,0);
assert(gate.x<-7.12, JSON.stringify(gate));
const lobby=playerAt(1.8,3.41);
walk(world,lobby,2.2,0);
assert(lobby.x>3.3 && lobby.y>=.47, JSON.stringify(lobby));
const intoBar=playerAt(9.46,7.56);
walk(world,intoBar,0,2);
assert(intoBar.z<8.25, JSON.stringify(intoBar));
const gallery=playerAt(7.85,3.09);
walk(world,gallery,5.72,0);
assert(gallery.x>13.4 && gallery.y<.4, JSON.stringify(gallery));
console.log({gateEntry:p,lobby,garden:gallery,collisionAtWall:wall,collisionAtGate:gate});

// Walk through the former wall, cross the new lawn and return up the steps.
walk(world,gallery,6.93,0);
assert(gallery.x>20.44 && gallery.y===.082, JSON.stringify(gallery));
walk(world,gallery,-8.5,0);
assert(gallery.x<12.1 && gallery.y===.48, JSON.stringify(gallery));

// No breaks between wall sections, including the joins at all four corners.
for (let z=-15.2; z<=19.2; z+=.05) {
  assert(collides(world,22.605,z,.15,1.76), 'rear at '+z);
  if(z<7.49 || z>11.2) assert(collides(world,-6.93,z,.15,1.76), 'street at '+z);
}
for (let x=-6.93;x<=22.61;x+=.05) {
  for(const z of [-15.2,19.2]) assert(collides(world,x,z,.15,1.76), 'side at '+x+' / '+z);
}
const sideRun=playerAt(19,3);
walk(world,sideRun,0,-23);
assert(sideRun.z < -14.7 && sideRun.z > -15.2,JSON.stringify(sideRun));
walk(world,sideRun,0,40);
assert(sideRun.z>18.7 && sideRun.z<19.2,JSON.stringify(sideRun));
const backRun=playerAt(19,3);
walk(world,backRun,7,0);
assert(backRun.x>21.2 && backRun.x<21.64,JSON.stringify(backRun));
const outside=playerAt(-9.2,-.16);
walk(world,outside,4,0);
assert(outside.x<-7.20,JSON.stringify(outside));
