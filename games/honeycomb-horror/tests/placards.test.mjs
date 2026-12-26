import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
const runtimeURL=new URL('../vendor/three.module.min.js',import.meta.url).href;
registerHooks({resolve(s,c,n){return s==='three'?{url:runtimeURL,shortCircuit:true}:n(s,c)}});
const THREE=await import(runtimeURL);
const {buildMazeGraph,buildMaze3D,DOOR_HEIGHT,WALL_HEIGHT}=await import('../src/maze.js');
const {planDoorPlacards,createDoorPlacards,PLACARD_ROLES,PLACARD_HEIGHT,PLACARD_FACE_HEIGHT}=await import('../src/door-placards.js');
const makeMaze=()=>{
 const g=buildMazeGraph(),material=new THREE.MeshStandardMaterial(),m=buildMaze3D(g,{wall:material,floor:material,ceiling:material,doorLeaf:material,doorFrame:material});
 return {g,m,material};
};

test('placards faithfully classify every actual water outlet, two entry sides, one land exit, no interior/wrong role',()=>{
 const {g,m}=makeMaze(),plans=planDoorPlacards(m.doors);
 assert.equal(g.rooms.size,41);assert.ok([...g.rooms.values()].every(r=>r.doors.size===4));
 // Existing randomized-sort maze can produce 26 or 28 water outlets
 // across V8 versions; derive from real role doors, never hardcode them.
 const water=m.doors.filter(d=>d.isExterior&&d.doorRole==='water').length;
 assert.equal(plans.length,water+3);
 assert.equal(plans.filter(p=>p.role==='water').length,water);
 assert.equal(plans.filter(p=>p.role==='entry').length,2);
 assert.equal(plans.filter(p=>p.role==='exit').length,1);
 for(const p of plans){
  const d=m.doors.find(x=>x.id===p.doorId);
  assert.ok(d.isExterior);assert.equal(d.doorRole,p.role);
  const expected=d.normal.clone().multiplyScalar(p.side);
  assert.ok(p.front.distanceTo(expected)<1e-6);
  assert.ok(new THREE.Vector3(0,0,1).applyAxisAngle(new THREE.Vector3(0,1,0),p.yaw).distanceTo(expected)<1e-6);
  const delta=p.face.clone().sub(d.center);assert.ok(Math.abs(delta.dot(expected)-.300)<1e-6);
  assert.equal(p.face.y,PLACARD_HEIGHT);assert.equal(p.center.y,PLACARD_HEIGHT);
  assert.ok(p.role==='entry'||p.side===-1);
  // Mounted plate stays entirely above existing latch/header and below rim.
  assert.ok(p.center.y-(PLACARD_FACE_HEIGHT+.045)/2>DOOR_HEIGHT+.05+.09);
  assert.ok(p.center.y+(PLACARD_FACE_HEIGHT+.045)/2<WALL_HEIGHT-.30);
 }
 assert.ok(PLACARD_ROLES.water.footer.includes('NOT AN EXIT'));
 assert.ok(PLACARD_ROLES.entry.title==='FOREST'&&PLACARD_ROLES.exit.title==='WEST PIER');
});

test('four actual instanced fixed placard batches, no extra lights/shadow casters, no door/collision mutation, finite bounds',()=>{
 const {m,material}=makeMaze(),scene=new THREE.Scene();
 const oldCount=m.colliders.length,states=m.doors.map(d=>[d.open,d.progress,d.doorRole]);
 const prior=globalThis.document;
 globalThis.document={createElement(){return {width:0,height:0,getContext(){return new Proxy({
   createLinearGradient(){return {addColorStop(){}}},
   measureText(s){return {width:s.length*40}}
 },{get(o,k){return typeof o[k]==='undefined'?()=>{}:o[k]}});}};}};
 try{
  const signs=createDoorPlacards(scene,m.doors,material);
  assert.ok(signs.root.isGroup);assert.equal(signs.root.children.length,4);
  let triangles=0,count=0;
  for(const o of signs.root.children){
    assert.ok(o.isInstancedMesh);assert.equal(o.castShadow,false);assert.equal(o.receiveShadow,true);
    assert.ok(o.boundingSphere?.radius>0&&Number.isFinite(o.boundingSphere.radius));
    assert.ok(o.boundingBox?.max.toArray().every(Number.isFinite));
    assert.equal(o.material.emissive.getHex(),0);
    if(o.material!==material){assert.equal(o.material.map.colorSpace,THREE.SRGBColorSpace);assert.ok(o.material.roughness>=.8);assert.ok(o.material.map.isCanvasTexture);}
    triangles+=o.geometry.index.count/3*o.count;count+=o.count;
  }
  assert.equal(count,signs.plans.length*2);
  assert.equal(triangles,signs.plans.length*14);
  assert.equal(m.colliders.length,oldCount);
  assert.deepEqual(m.doors.map(d=>[d.open,d.progress,d.doorRole]),states);
  assert.equal(scene.children.filter(o=>o.isLight).length,0);
 }finally{globalThis.document=prior;}
});

// Local early guard for the actual discovery schema's control limits; root
// also runs validateManifest from the platform itself before publication.
test('OpenGameHub manifest control labels satisfy actual registry length/count rules',()=>{
 const m=JSON.parse(readFileSync(new URL('../opengamehub.json',import.meta.url)));
 assert.ok(Array.isArray(m.controls)&&m.controls.length<=15);
 assert.ok(m.controls.every(c=>typeof c==='string'&&c.trim().length>0&&c.length<=64));
});
