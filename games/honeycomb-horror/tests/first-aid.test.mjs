import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {NoiseField,NOISE_PROFILES} from '../src/noise-field.js';
const runtimeURL=new URL('../vendor/three.module.min.js',import.meta.url).href;
registerHooks({resolve(s,c,n){return s==='three'?{url:runtimeURL,shortCircuit:true}:n(s,c)}});
const THREE=await import(runtimeURL);
const {buildMazeGraph,buildMaze3D,findRoomAt,resolvePlayerCollisions,WALL_THICKNESS,HEX_RADIUS}=await import('../src/maze.js');
const {AID_ROOM,FIRST_AID,planFirstAidStation,canTargetFirstAid,tryUseFirstAid,resetFirstAid,createFirstAidStation}=await import('../src/first-aid.js');
function mockPlayer(station,health=55){
 const pos=station.frame.center.clone().addScaledVector(station.frame.normal,-2.12);
 pos.y=1.7;
 const delta=station.target.clone().sub(pos);
 return {pos,yaw:Math.atan2(-delta.x,-delta.z),pitch:Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),health,dead:false,won:false,wasInWater:false};
}

test('curated medical station is one solid wall opposite pump and cannot overlap any doorway',()=>{
 const graph=buildMazeGraph(),station=planFirstAidStation(graph),room=graph.rooms.get(AID_ROOM);
 assert.equal(graph.rooms.size,41);assert.ok([...graph.rooms.values()].every(r=>r.doors.size===4));
 assert.equal(station.roomKey,AID_ROOM);assert.equal(station.face,0);assert.equal(room.doors.has(0),false);
 assert.equal(findRoomAt(station.target.x,station.target.z,graph).key,AID_ROOM);
 const queue=['11,2'],seen=new Set(queue);
 for(let i=0;i<queue.length;i++){const r=graph.rooms.get(queue[i]);for(const d of r.doors){const n=r.neighbors[d];if(n&&!seen.has(n)){seen.add(n);queue.push(n);}}}
 assert.equal(seen.size,41);assert.ok(seen.has(AID_ROOM));
 room.doors.add(0);assert.equal(planFirstAidStation(graph),null);
});

test('near same-room gaze is revalidated; distant, wrong direction, exterior, swimming, dead, won and invalid players rejected',()=>{
 const st=planFirstAidStation(buildMazeGraph()),p=mockPlayer(st);
 assert.equal(canTargetFirstAid(st,p,AID_ROOM),true);
 assert.equal(canTargetFirstAid(st,p,'6,1'),false);
 assert.equal(canTargetFirstAid(st,p,undefined),false);
 assert.equal(canTargetFirstAid(st,{...p,yaw:p.yaw+Math.PI},AID_ROOM),false);
 assert.equal(canTargetFirstAid(st,{...p,pos:p.pos.clone().addScaledVector(st.frame.normal,-3)},AID_ROOM),false);
 for(const flag of ['dead','won','wasInWater'])assert.equal(canTargetFirstAid(st,{...p,[flag]:true},AID_ROOM),false);
 assert.equal(canTargetFirstAid(st,{...p,yaw:NaN},AID_ROOM),false);
 // A crouching player looking slightly upward can still interact.
 const low={...p,pos:p.pos.clone()};low.pos.y=1.2;
 const v=st.target.clone().sub(low.pos);low.pitch=Math.atan2(v.y,Math.hypot(v.x,v.z));
 assert.equal(canTargetFirstAid(st,low,AID_ROOM),true);
});

test('single physical case heals precisely up to 35, never at full health, never multiple times, no mode or oxygen side effect',()=>{
 const station={...planFirstAidStation(buildMazeGraph()),box:{visible:true}},p=mockPlayer(station);
 p.oxygen=37;p.crouching=true;
 resetFirstAid(station);
 assert.equal(tryUseFirstAid(station,p,AID_ROOM,false),0);
 assert.equal(tryUseFirstAid(station,p,'6,1',true),0);
 assert.equal(tryUseFirstAid(station,p,AID_ROOM,true),35);
 assert.equal(p.health,90);assert.equal(p.oxygen,37);assert.equal(p.crouching,true);
 assert.equal(station.used,true);assert.equal(station.lastHeal,35);assert.equal(station.box.visible,false);
 p.health=44;assert.equal(tryUseFirstAid(station,p,AID_ROOM,true),0);assert.equal(p.health,44);
 resetFirstAid(station);assert.equal(station.used,false);assert.equal(station.lastHeal,0);assert.equal(station.box.visible,true);
 p.health=100;assert.equal(tryUseFirstAid(station,p,AID_ROOM,true),0);assert.equal(station.used,false);
 p.health=92;assert.equal(tryUseFirstAid(station,p,AID_ROOM,true),8);assert.equal(p.health,100);
 resetFirstAid(station);p.health=0;assert.equal(tryUseFirstAid(station,p,AID_ROOM,true),0);
});

test('mount and portable case remain behind existing player collision shell; unchanged maze layout and no custom collision',()=>{
 const graph=buildMazeGraph(),mat=new THREE.MeshStandardMaterial();
 const maze=buildMaze3D(graph,{wall:mat,floor:mat,ceiling:mat,doorLeaf:mat,doorFrame:mat});
 const count=maze.colliders.length,scene=new THREE.Scene();
 const model=new THREE.Group(),caseMesh=new THREE.Mesh(new THREE.BoxGeometry(.525481,.350169,.097512),mat);
 caseMesh.position.y=.350169/2;model.add(caseMesh);
 const before=globalThis.document;
 globalThis.document={createElement(){return {width:0,height:0,getContext(){return new Proxy({}, {get(o,k){return typeof o[k]==='undefined'?()=>{}:o[k]}});}};}};
 try{
  const station=createFirstAidStation(scene,graph,model,mat);assert.ok(station);
  scene.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(station.root),normal=station.frame.normal,center=station.frame.center;
  // This real face is north-facing; every mesh must remain within wall inset
  // .43m, while a .42m radius player stops at .66m from wall center.
  assert.equal(normal.z,-1);
  assert.ok(bounds.min.z>=center.z+WALL_THICKNESS*.5-.001);
  assert.ok(bounds.max.z<center.z+.441);
  const p=center.clone().addScaledVector(normal,-.30);p.y=1.7;
  resolvePlayerCollisions(p,.42,maze.colliders);
  assert.ok(p.z>=center.z+WALL_THICKNESS*.5+.42-1e-6);
  assert.equal(maze.colliders.length,count);
  assert.equal(station.box.visible,true);resetFirstAid(station);
  assert.ok(station.root.children.length>=7);
 }finally{globalThis.document=before;}
});

test('medical handling has finite short quieter hearing, closed neighboring door does not transmit a credible player cue',()=>{
 const graph=buildMazeGraph(),room=graph.rooms.get(AID_ROOM),other=room.neighbors[2],p=room.center;
 const doors=[{roomA:AID_ROOM,roomB:other,center:p.clone().add(new THREE.Vector3(2,0,0)),isExterior:false,progress:0}];
 const field=new NoiseField(graph,doors);
 assert.ok(NOISE_PROFILES.aid.range<NOISE_PROFILES.doorQuiet.range);
 assert.ok(NOISE_PROFILES.aid.strength<NOISE_PROFILES.doorQuiet.strength);
 field.emit('aid',p,AID_ROOM);
 assert.ok(field.heardBy(AID_ROOM,{x:p.x+1,z:p.z}));
 assert.equal(field.heardBy(other,{x:p.x+2,z:p.z}),null);
 field.tick(1);assert.equal(field.heardBy(AID_ROOM,p),null);
});

test('exact authored CC0 medical asset closure and all 41 coefficient-optimized JPEG output hashes remain intact',()=>{
 const assets=new URL('../assets/',import.meta.url);
 const manifest=JSON.parse(readFileSync(new URL('manifest.json',assets)));
 const med=manifest.models.medical_box;
 assert.equal(med.author,'Ulan Cabanilla');assert.equal(med.license,'CC0');assert.equal(med.source,'https://polyhaven.com/a/medical_box');
 const dir=new URL('models/medical_box/',assets),gltf=JSON.parse(readFileSync(new URL('medical_box_1k.gltf',dir)));
 for(const entry of [...gltf.buffers,...gltf.images]){assert.ok(entry.uri&&!entry.uri.includes('..')&&!entry.uri.includes(':'));assert.ok(readFileSync(new URL(entry.uri,dir)).length>0);}
 const jpeg=JSON.parse(readFileSync(new URL('JPEG_OPTIMIZATION.json',assets)));assert.equal(jpeg.files.length,41);assert.equal(jpeg.savedBytes,2297981);
 for(const f of jpeg.files){const b=readFileSync(new URL(f.path,assets));assert.equal(b.length,f.chosenBytes);assert.equal(createHash('sha256').update(b).digest('hex'),f.chosenSHA256);}
});
