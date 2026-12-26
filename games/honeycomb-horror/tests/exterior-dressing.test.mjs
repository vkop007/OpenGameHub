import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
const runtimeURL=new URL('../vendor/three.module.min.js',import.meta.url).href;
registerHooks({resolve(specifier,context,nextResolve){if(specifier==='three')return {url:runtimeURL,shortCircuit:true};if(specifier.startsWith('three/addons/'))return {url:new URL('../vendor/addons/'+specifier.slice('three/addons/'.length),import.meta.url).href,shortCircuit:true};return nextResolve(specifier,context)}});
const THREE=await import(runtimeURL);
const {buildMazeGraph,buildMaze3D,findRoomAt,getDoorWorldFrame,resolvePlayerCollisions,ENTRANCE_KEY,EXIT_KEY,ENTRY_DOOR_DIR,EXIT_DOOR_DIR,HEX_RADIUS,WALL_HEIGHT,WALL_THICKNESS}=await import('../src/maze.js');
const {createDoorVisibility,shouldRenderExterior}=await import('../src/visibility.js');
const {WaterBoundarySystem}=await import('../src/water.js');
const {planFacilityStations,appendUtilityCollider}=await import('../src/room-dressing.js');

function fixture(){
 const graph=buildMazeGraph(),mat=new THREE.MeshStandardMaterial();
 const maze=buildMaze3D(graph,{wall:mat,floor:mat,ceiling:mat,doorLeaf:mat,doorFrame:mat});
 const query=createDoorVisibility(graph,maze.doors,(x,z)=>findRoomAt(x,z,graph),HEX_RADIUS);
 const render=(p,aerial=false)=>shouldRenderExterior(query(p,aerial),p,findRoomAt(p.x,p.z,graph),HEX_RADIUS,WALL_HEIGHT,WALL_THICKNESS);
 const room=graph.rooms.get(ENTRANCE_KEY);
 const cam=room.center.clone();cam.y=1.7;
 const entry=maze.doors.find(d=>d.doorRole==='entry'),exit=maze.doors.find(d=>d.doorRole==='exit');
 return {graph,maze,query,render,room,cam,entry,exit};
}

test('exact sealed 41-room portal hides exterior only from safely enclosed camera',()=>{
 const f=fixture();
 assert.equal(f.query(f.cam).maySeeExterior,false);
 assert.equal(f.render(f.cam),false);
 // Open exterior in an unrelated sealed room cannot reveal it here.
 f.exit.open=true;f.exit.progress=1;
 assert.equal(f.render(f.cam),false);
 // Even the first tiny opening reveals exterior; closing progress too.
 f.entry.open=true;f.entry.progress=0;
 assert.equal(f.render(f.cam),true);
 f.entry.open=false;f.entry.progress=.03;
 assert.equal(f.render(f.cam),true);
 f.entry.progress=0;
 assert.equal(f.render(f.cam),false);
 // Open every interior door connects the sealed entrance room to the open exit.
 for(const d of f.maze.doors)if(!d.isExterior)d.open=true;
 assert.equal(f.render(f.cam),true);
});

test('near exterior wall, narrow doorway seam, aerial, and water viewpoints never suppress exterior',()=>{
 const f=fixture();
 const frame=getDoorWorldFrame(f.room,ENTRY_DOOR_DIR);
 const near=frame.center.clone().addScaledVector(frame.normal,-.10);near.y=1.7;
 assert.ok(findRoomAt(near.x,near.z,f.graph),'radial approximate room overlaps wall seam');
 assert.equal(f.query(near).maySeeExterior,false);
 assert.equal(f.render(near),true,'geometry guard defeats radial false-inside');
 const outside=frame.center.clone().addScaledVector(frame.normal,7.6);outside.y=1.7;
 assert.equal(f.render(outside),true);
 assert.equal(f.render(f.cam,true),true);
 const above=f.cam.clone();above.y=WALL_HEIGHT+.01;assert.equal(f.render(above),true);
 const below=f.cam.clone();below.y=-.21;assert.equal(f.render(below),true);
 const halfway=frame.center.clone().addScaledVector(frame.normal,-.75);halfway.y=1.7;
 assert.equal(f.render(halfway),false,'normally reachable safely enclosed camera remains optimized');
});

test('render-only exterior gate preserves simulation, callbacks, moving crocs and every PointLight',()=>{
 const f=fixture();
 // Standalone actual WaterBoundarySystem with a minimal CPU canvas stub:
 // constructor creates its original procedural normal map without WebGL.
 const prior=globalThis.document;
 globalThis.document={createElement(){return {width:0,height:0,getContext(){return {
   createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(){}
 }}}}};
 try{
  const entryFrame=getDoorWorldFrame(f.graph.rooms.get(ENTRANCE_KEY),ENTRY_DOOR_DIR);
  const exitFrame=getDoorWorldFrame(f.graph.rooms.get(EXIT_KEY),EXIT_DOOR_DIR);
  const materials={forestGround:new THREE.MeshStandardMaterial(),causeway:new THREE.MeshStandardMaterial(),curb:new THREE.MeshStandardMaterial()};
  const make=()=>new WaterBoundarySystem(new THREE.Scene(),entryFrame,exitFrame,materials,(x,z)=>!!findRoomAt(x,z,f.graph));
  const baseline=make(),optimized=make();
  assert.equal(optimized._exteriorStaticMeshes.length,baseline._exteriorStaticMeshes.length);
  assert.ok(optimized._exteriorStaticMeshes.length>10);
  let baseAttack=0,optAttack=0,baseGrowl=0,optGrowl=0;
  for(let i=0;i<125;i++){
   const p=i<45?f.cam:new THREE.Vector3(0,.44,-31);
   const a=baseline.update(.04,p,()=>baseAttack++,()=>baseGrowl++,f.cam,false);
   const b=optimized.update(.04,p,()=>optAttack++,()=>optGrowl++,f.cam,false);
   optimized.setExteriorRendered(false,f.cam);
   assert.deepEqual(a,b);
   assert.ok(optimized._exteriorStaticMeshes.every(x=>!x.mesh.visible));
   assert.ok(optimized.crocodiles.every(x=>!x.root.visible));
   assert.equal(optimized.group.visible,true);
   assert.equal(optimized.exitBeaconLight.visible,baseline.exitBeaconLight.visible);
   assert.equal(optimized.exitBeaconLight.intensity,baseline.exitBeaconLight.intensity);
  }
  assert.deepEqual(optimized.crocodiles.map(c=>[c.root.position.toArray(),c.yaw,c.state,c.attackCooldown,c.growlCooldown]),
   baseline.crocodiles.map(c=>[c.root.position.toArray(),c.yaw,c.state,c.attackCooldown,c.growlCooldown]));
  assert.equal(optAttack,baseAttack);assert.equal(optGrowl,baseGrowl);
  assert.deepEqual(optimized.crocodiles.map(c=>[c.tailSegs?.map(seg=>seg.rotation.y),c.lowerJaw?.rotation.x,c.rippleRing.scale.toArray()]),baseline.crocodiles.map(c=>[c.tailSegs?.map(seg=>seg.rotation.y),c.lowerJaw?.rotation.x,c.rippleRing.scale.toArray()]));
  assert.deepEqual(optimized.waterNormalMap.offset.toArray(),baseline.waterNormalMap.offset.toArray());
  optimized.setExteriorRendered(true,f.cam,true);
  assert.ok(optimized._exteriorStaticMeshes.every(x=>x.mesh.visible===x.visible));
  assert.ok(optimized.crocodiles.every(x=>x.root.visible));
 }finally{globalThis.document=prior}
});

test('hero station plan retains exactly four doors, compact cabinet collision and safe center walkway',()=>{
 const f=fixture(),plans=planFacilityStations(f.graph);
 assert.equal(plans.length,3);
 for(const p of plans){
   const room=f.graph.rooms.get(p.roomKey);
   assert.equal(room.doors.size,4);assert.equal(room.doors.has(p.face),false);
   if(p.utilityT!==null){
    const colliders=[];
    const c=appendUtilityCollider(colliders,p.frame,p.utilityT);
    const clear=room.center.clone();resolvePlayerCollisions(clear,.42,colliders);
    assert.deepEqual(clear.toArray(),room.center.toArray(),'center walking route clear');
    const touching=new THREE.Vector3(c.mx-p.frame.normal.x*.08,1.7,c.mz-p.frame.normal.z*.08);
    const old=touching.clone();resolvePlayerCollisions(touching,.42,colliders);
    assert.ok(touching.distanceTo(old)>.4,'cabinet physical footprint blocks the player');
   }
 }
 const mat=new THREE.MeshStandardMaterial(),mats={wall:mat,floor:mat,ceiling:mat,doorLeaf:mat,doorFrame:mat};
 const original=buildMaze3D(f.graph,mats,null,{facilityMarkers:false});
 const updated=buildMaze3D(f.graph,mats,null,{facilityMarkers:true});
 assert.equal(updated.doors.length,original.doors.length);
 assert.equal(updated.colliders.length,original.colliders.length);
 assert.deepEqual(updated.doors.map(d=>[d.id,d.doorRole]),original.doors.map(d=>[d.id,d.doorRole]));
 assert.equal(updated.group.children.length,original.group.children.length+1,'only one extra instanced fixture housing group');
});

test('verified hero glTF PBR models resolve every local buffer/image beneath game assets',()=>{
 const root=new URL('../',import.meta.url).pathname;
 const m=JSON.parse(readFileSync(resolve(root,'assets/manifest.json'),'utf8'));
 for(const id of ['industrial_pipe_lamp','utility_box_01']){
  const spec=m.models[id];assert.equal(spec.license,'CC0');assert.ok(spec.author);
  const file=resolve(root,spec.path);assert.ok(existsSync(file));
  const gltf=JSON.parse(readFileSync(file,'utf8'));
  for(const uri of [...gltf.buffers,...gltf.images].map(x=>x.uri).filter(Boolean)){
   const resolved=resolve(dirname(file),uri);
   assert.ok(resolved.startsWith(dirname(file)+'/')&&existsSync(resolved),uri);
  }
 }
});
