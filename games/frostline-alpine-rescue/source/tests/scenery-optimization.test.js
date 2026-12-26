import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { batchStaticScenery, treeTier, distanceToHorizontalBounds } from '../src/scenery-optimization.js';

test('static world-space batching preserves positions, bounds, triangle count and shared material',()=>{
  const scene=new THREE.Scene(), group=new THREE.Group(), material=new THREE.MeshStandardMaterial({color:0xff9900});
  group.position.set(110,2,14);group.rotation.y=.33;scene.add(group);
  const a=new THREE.Mesh(new THREE.BoxGeometry(2,3,4),material);
  const b=new THREE.Mesh(new THREE.BoxGeometry(1,2,3),material);
  a.position.set(1,0,0);a.rotation.x=.2;b.position.set(4,1,3);b.scale.set(1.2,1,.8);
  for(const m of [a,b]){m.castShadow=true;m.receiveShadow=true;group.add(m)}
  scene.updateMatrixWorld(true);
  const before=new THREE.Box3().setFromObject(group,true);
  const expected=a.geometry.index.count+b.geometry.index.count;
  const stats=batchStaticScenery(scene,[group]);
  assert.equal(stats.sourceMeshes,2);assert.equal(stats.outputMeshes,1);assert.equal(stats.removedDrawables,1);
  const batch=scene.children.find(x=>x.name.startsWith('Static scenery'));
  assert.ok(batch);assert.equal(batch.material,material);assert.equal(batch.geometry.index.count,expected);
  assert.ok(batch.castShadow&&batch.receiveShadow);
  scene.updateMatrixWorld(true);
  const after=new THREE.Box3().setFromObject(batch,true);
  assert.ok(before.min.distanceTo(after.min)<1e-4&&before.max.distanceTo(after.max)<1e-4);
  material.emissive.setHex(0x00ff00);assert.equal(batch.material.emissive.getHex(),0x00ff00);
});
test('protected mission roots, transparent/instanced and negative transform meshes remain untouched',()=>{
  const scene=new THREE.Scene(),group=new THREE.Group(),dynamic=new THREE.Group();
  const mat=new THREE.MeshStandardMaterial(),transparent=new THREE.MeshStandardMaterial({transparent:true});
  scene.add(group);group.add(dynamic);
  for(let i=0;i<3;i++)dynamic.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),mat));
  const a=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),transparent),b=a.clone();
  const neg=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),mat);neg.scale.x=-1;
  const inst=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),mat,2);
  group.add(a,b,neg,inst);
  const stats=batchStaticScenery(scene,[group],{excluded:[dynamic]});
  assert.equal(stats.sourceMeshes,0);assert.equal(dynamic.children.length,3);
  dynamic.visible=false;assert.equal(group.children.length,5);
});
test('spatial tile partitioning keeps distant meshes independently cullable',()=>{
  const scene=new THREE.Scene(),group=new THREE.Group(),mat=new THREE.MeshStandardMaterial();
  scene.add(group);
  for(const x of [1,3,201,203]){const m=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),mat);m.position.x=x;group.add(m)}
  const stats=batchStaticScenery(scene,[group],{tileSize:96});
  assert.equal(stats.batches,2);assert.equal(stats.removedDrawables,2);
});
test('tree LOD threshold hysteresis preserves near-detail and prevents rapid switching',()=>{
  assert.equal(treeTier('medium',90,true),'near');
  assert.equal(treeTier('near',170,true),'near');
  assert.equal(treeTier('medium',170,true),'medium');
  assert.equal(treeTier('near',190,true),'medium');
  assert.equal(treeTier('medium',80,false),'medium');
  assert.equal(treeTier('medium',530,false),'ultra');
  assert.equal(treeTier('ultra',480,false),'ultra');
  assert.equal(treeTier('ultra',460,false),'medium');
  assert.equal(treeTier('medium',170,true,'high'),'near');
  assert.equal(treeTier('medium',170,true,'low'),'medium');
  assert.equal(treeTier('medium',600,false,'high'),'medium');
  assert.equal(distanceToHorizontalBounds({minX:0,maxX:10,minZ:0,maxZ:20},{x:8,z:9}),0);
  assert.equal(distanceToHorizontalBounds({minX:0,maxX:10,minZ:0,maxZ:20},{x:13,z:24}),5);
});
