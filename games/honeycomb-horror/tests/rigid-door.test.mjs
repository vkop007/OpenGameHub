import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
const vendor=new URL('../vendor/',import.meta.url),runtime=new URL('three.module.min.js',vendor).href;
registerHooks({resolve(s,c,next){if(s==='three')return{url:runtime,shortCircuit:true};if(s.startsWith('three/addons/'))return{url:new URL('addons/'+s.slice(13),vendor).href,shortCircuit:true};return next(s,c)}});
const THREE=await import(runtime),{GLTFLoader}=await import(new URL('addons/loaders/GLTFLoader.js',vendor).href),{mergeGeometries}=await import(new URL('addons/utils/BufferGeometryUtils.js',vendor).href);
const {mergeKnownRigidDoor}=await import('../src/rigid-door.js');
const {buildMazeGraph,buildMaze3D,findRoomAt,ENTRANCE_KEY,HEX_RADIUS,updateDoors,setDoorImmediate}=await import('../src/maze.js');
const {commandDoor}=await import('../src/door-motion.js');
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=readFileSync(new URL('../assets/models/wooden_horror_door/wooden_horror_door.glb',import.meta.url));
const expectedHash='5edd4febd08a8c44da230915931dd2b01c2d7add70699644d397bfb899cf0e8b';
const imageHashes=[];
globalThis.self=globalThis;
globalThis.ProgressEvent=class{constructor(type,init){this.type=type;Object.assign(this,init)}};
// CPU geometry/animation tests only. Read actual embedded JPEG dimensions from
// source SOF, preserve actual blob hashes, no fake GPU/pixel fidelity assertion.
globalThis.createImageBitmap=async blob=>{
 const bytes=Buffer.from(await blob.arrayBuffer());assert.equal(bytes.readUInt16BE(0),0xffd8);
 imageHashes.push(hash(bytes));
 let p=2;
 while(p<bytes.length){
  if(bytes[p++]!==0xff)throw Error('JPEG marker');
  while(bytes[p]===0xff)p++;
  const marker=bytes[p++];if(marker===0xd9||marker===0xda)break;
  const len=bytes.readUInt16BE(p);
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker))return {width:bytes.readUInt16BE(p+5),height:bytes.readUInt16BE(p+3),close(){}};
  p+=len;
 }
 throw Error('JPEG SOF missing');
};
const gltf=await new GLTFLoader().parseAsync(source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength),'');
const result=mergeKnownRigidDoor(gltf,THREE,mergeGeometries);
const meshes=root=>{const a=[];root.traverse(o=>{if(o.isMesh)a.push(o)});return a};
const byName=root=>new Map(meshes(root).map(o=>[o.name,o]));
const posA=new THREE.Vector3(),posB=new THREE.Vector3(),normalA=new THREE.Vector3(),normalB=new THREE.Vector3(),matA=new THREE.Matrix3(),matB=new THREE.Matrix3();
function poseCompare(a,b,mapping){
 a.updateMatrixWorld(true);b.updateMatrixWorld(true);
 const am=byName(a),bm=byName(b);
 let compared=0,maxP=0,maxN=0;
 for(const group of mapping){
  const merged=bm.get(group.mesh);
  assert.ok(merged);
  const bgeo=merged.geometry;
  matB.getNormalMatrix(merged.matrixWorld);
  for(const part of group.parts){
   const original=am.get(part.source),ageo=original.geometry;
   assert.equal(merged.material,original.material);
   matA.getNormalMatrix(original.matrixWorld);
   for(let i=0;i<part.vertices;i++){
    const j=part.voff+i;
    posA.fromBufferAttribute(ageo.attributes.position,i).applyMatrix4(original.matrixWorld);
    posB.fromBufferAttribute(bgeo.attributes.position,j).applyMatrix4(merged.matrixWorld);
    normalA.fromBufferAttribute(ageo.attributes.normal,i).applyNormalMatrix(matA);
    normalB.fromBufferAttribute(bgeo.attributes.normal,j).applyNormalMatrix(matB);
    maxP=Math.max(maxP,posA.distanceTo(posB));
    maxN=Math.max(maxN,normalA.distanceTo(normalB));
    assert.equal(ageo.attributes.uv.getX(i),bgeo.attributes.uv.getX(j));
    assert.equal(ageo.attributes.uv.getY(i),bgeo.attributes.uv.getY(j));
    compared++;
   }
   for(let i=0;i<part.indices;i++)assert.equal(bgeo.index.getX(part.ioff+i),ageo.index.getX(i)+part.voff);
  }
 }
 assert.ok(compared>10000);assert.ok(maxP<1e-5,'world transformed position error '+maxP);assert.ok(maxN<1e-5,'world transformed normal error '+maxN);
}
test('exact allowlisted source GLB, original embedded JPEG bytes, topology and animation tracks retained',()=>{
 assert.equal(hash(source),expectedHash);assert.equal(THREE.REVISION,'170');
 const jsonLen=source.readUInt32LE(12),g=JSON.parse(source.subarray(20,20+jsonLen)),bin=source.subarray(28+jsonLen);
 assert.deepEqual(imageHashes.sort(),g.images.map(im=>{const b=g.bufferViews[im.bufferView],o=b.byteOffset||0;return hash(bin.subarray(o,o+b.byteLength))}).sort());
 assert.ok(result.merged,result.reason);assert.equal(meshes(gltf.scene).length,89);assert.equal(meshes(result.gltf.scene).length,8);
 assert.equal(result.gltf.animations,gltf.animations);assert.equal(result.report.sourceTriangles,17428);assert.equal(result.report.mergedTriangles,17428);
});
test('all exact static door poses and 15 source animation tracks preserve UVs, material, indices, transformed positions and normals',()=>{
 const a=gltf.scene.clone(true),b=result.gltf.scene.clone(true);
 const mixerA=new THREE.AnimationMixer(a),mixerB=new THREE.AnimationMixer(b);
 const actions=[mixerA.clipAction(gltf.animations[0]),mixerB.clipAction(result.gltf.animations[0])];
 for(const action of actions)action.setLoop(THREE.LoopOnce,1).play().clampWhenFinished=true;
 for(const t of [0,.12,.24,.6,1.2,1.8,2.3]){mixerA.setTime(t);mixerB.setTime(t);poseCompare(a,b,result.report.mapping)}
});
test('source guard on altered track, transparent material, reflected leaf and missing leaf returns original without mutation',()=>{
 const mutateCases=[g=>{g.animations=[g.animations[0].clone()];g.animations[0].tracks.pop()},g=>{const m=meshes(g.scene)[0];m.material=m.material.clone();m.material.transparent=true},g=>{meshes(g.scene)[0].scale.x*=-1},g=>{meshes(g.scene)[0].removeFromParent()}];
 for(const mutate of mutateCases){const g={...gltf,scene:gltf.scene.clone(true),animations:gltf.animations};mutate(g);const n=meshes(g.scene).length;const rejected=mergeKnownRigidDoor(g,THREE,mergeGeometries);assert.equal(rejected.merged,false);assert.equal(rejected.gltf,g);assert.equal(meshes(g.scene).length,n)}
});
test('actual maze BuildMaze3D reuses merged geometry across portals, retains collision, proxy raycast and real normal/gentle/reversal/reset state',()=>{
 const graph=buildMazeGraph(),m=new THREE.MeshStandardMaterial(),materials={wall:m,floor:m,ceiling:m,doorLeaf:m,doorFrame:m};
 const a=buildMaze3D(graph,materials,gltf),b=buildMaze3D(graph,materials,result.gltf);
 assert.equal(a.doors.length,b.doors.length);assert.equal(a.colliders.length,b.colliders.length);
 for(let i=0;i<a.doors.length;i++){const x=a.doors[i],y=b.doors[i];assert.equal(x.id,y.id);assert.deepEqual(x.center.toArray(),y.center.toArray());assert.deepEqual(x.normal.toArray(),y.normal.toArray());assert.equal(meshes(y.doorModel).length,8);assert.ok(meshes(y.doorModel).every(o=>!o.castShadow&&o.receiveShadow));}
 assert.equal(new Set(b.doors.map(d=>meshes(d.doorModel)[0].geometry)).size,1);
 const ca=a.colliders.map(c=>[c.ax,c.az,c.bx,c.bz,c.halfThick,c.doorRef?.id]),cb=b.colliders.map(c=>[c.ax,c.az,c.bx,c.bz,c.halfThick,c.doorRef?.id]);assert.deepEqual(ca,cb);
 const da=a.doors.find(d=>d.doorRole==='entry'),db=b.doors.find(d=>d.doorRole==='entry');
 for(const c of [{open:true,gentle:false,n:19},{open:false,gentle:true,n:9},{open:true,gentle:true,n:37},{open:false,gentle:false,n:31}]){
  commandDoor(da,c.open,c.gentle);commandDoor(db,c.open,c.gentle);
  for(let i=0;i<c.n;i++){updateDoors(a.doors,.05);updateDoors(b.doors,.05);assert.equal(da.progress,db.progress);assert.equal(da.open,db.open)}
  a.group.updateMatrixWorld(true);b.group.updateMatrixWorld(true);poseCompare(da.doorModel,db.doorModel,result.report.mapping);
 }
 for(const open of [true,false]){
  setDoorImmediate(da,open);setDoorImmediate(db,open);a.group.updateMatrixWorld(true);b.group.updateMatrixWorld(true);
  for(const side of [-1,1]){
   const p=da.center.clone().addScaledVector(da.normal,2.4*side).setY(1.7),look=da.center.clone().addScaledVector(da.normal,-side).setY(1.33);
   const ray=new THREE.Raycaster(p,look.sub(p).normalize(),0,4.2);
   assert.deepEqual(ray.intersectObject(da.leaf).map(h=>h.distance),ray.intersectObject(db.leaf).map(h=>h.distance));assert.ok(ray.intersectObject(da.leaf).length);
  }
 }
});
