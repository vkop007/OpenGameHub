import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { AdaptiveResolution } from '../src/game/quality.ts';
import { batchStaticMeshes, batchCourse } from '../src/game/batching.ts';

test('quality decreases only after sustained slow frame windows, then recovers', () => {
  const g = new AdaptiveResolution();
  for(let i=0;i<160;i++)g.sample(16.7,true);
  assert.equal(g.index,0);
  // Isolated 100ms spikes do not exceed the slow-frame percentile.
  for(let i=0;i<180;i++)g.sample(i%35===0?100:16.7,true);
  assert.equal(g.index,0);
  for(let i=0;i<100;i++)g.sample(34,true);
  assert.equal(g.index,1);
  const reduced = g.pixelRatio(960,540,1.5);
  assert.ok(reduced < 1.5);
  for(let i=0;i<330;i++)g.sample(16.5,true);
  assert.equal(g.index,0);
  assert.equal(g.pixelRatio(960,540,1.5),1.5);
  assert.equal(g.shadowSize,2048);
});

test('inactive/resume intervals and neutral frame budget do not force degradation', () => {
  const g = new AdaptiveResolution();
  for(let i=0;i<400;i++)g.sample(120,false);
  assert.equal(g.index,0);
  for(let i=0;i<200;i++)g.sample(i%50===0?2000:21,true);
  assert.equal(g.index,0);
  g.index=2;
  assert.equal(g.shadowSize,1024);
  g.resetTiming();
  assert.equal(g.index,2);
  const dpr = g.pixelRatio(3840,2160,3);
  assert.ok(3840*2160*dpr*dpr <= 2_450_000 + 1);
});

test('static batching preserves transforms, material, shadows and regional culling', () => {
  const root = new THREE.Group();
  root.position.set(13,0,7);
  const nested = new THREE.Group();
  nested.position.set(3,0,2);
  root.add(nested);
  const geometry = new THREE.BoxGeometry(1,1,1);
  const material = new THREE.MeshStandardMaterial();
  const originals = [];
  for(const z of [0,1,2,40,41,42]){
    const m=new THREE.Mesh(geometry,material);m.position.set(0,1,z);
    m.castShadow=m.receiveShadow=true;nested.add(m);originals.push(m);
  }
  const negative = new THREE.Mesh(geometry,material);negative.scale.x=-1;root.add(negative);
  const transparent = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({transparent:true,opacity:.5}));root.add(transparent);
  const dynamic = new THREE.Group();root.add(dynamic);
  for(let i=0;i<4;i++)dynamic.add(new THREE.Mesh(geometry,material));
  const batch=batchStaticMeshes(root,new Set([dynamic]),20);
  assert.equal(batch.sourceMeshes,6);
  assert.equal(batch.instances.length,2);
  assert.ok(batch.instances.every(m=>m.castShadow&&m.receiveShadow&&m.geometry===geometry&&m.material===material));
  assert.ok(batch.instances.every(m=>m.boundingSphere.radius < 5));
  const matrix = new THREE.Matrix4();
  batch.instances[0].getMatrixAt(0,matrix);
  assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(matrix).toArray(),[3,1,2]);
  assert.ok(originals.every(m=>m.parent===null));
  assert.equal(dynamic.children.length,4);
  assert.equal(negative.parent,root);
  assert.equal(transparent.parent,root);
  batch.dispose();
  assert.equal(batch.instances.length,0);
  assert.equal(dynamic.parent,root);
});

test('every transform/visibility-driven course root is protected', () => {
  const root = new THREE.Group();
  const geometry=new THREE.BoxGeometry(1,1,1), material=new THREE.MeshBasicMaterial();
  const group = () => {const g=new THREE.Group();root.add(g);for(let i=0;i<3;i++)g.add(new THREE.Mesh(geometry,material));return g};
  const moving=group(), pad=group(), sink=group(), see=group(), belt=group(), tile=group(), hammer=group(), bar=group(), piston=group(), wind=group(), vent=group(), column=group(), bumper=group(), watcher=group(), fixed=group();
  const course={group:root,surfaces:[],movers:[{mesh:moving}],pads:[{mesh:pad}],seesaws:[{mesh:see}],sinks:[{mesh:sink}],belts:[{mesh:belt}],walls:[{kind:'piston',mesh:piston}],bars:[{mesh:bar}],hammers:[{group:hammer}],tiles:[{mesh:tile}],winds:[{streaks:wind}],geysers:[{mesh:vent,column}],bumpers:[{mesh:bumper}],rl:{toy:watcher}};
  const batch=batchCourse(course);
  assert.equal(batch.sourceMeshes,3);
  for(const g of [moving,pad,sink,see,belt,tile,hammer,bar,piston,wind,vent,column,bumper,watcher])assert.equal(g.children.length,3);
  assert.equal(fixed.children.length,0);
  batch.dispose();
});

test('different static geometries with compatible layout merge without changing transform or shadows', () => {
  const root = new THREE.Group(), material = new THREE.MeshStandardMaterial();
  const a = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), material);
  const b = new THREE.Mesh(new THREE.SphereGeometry(.5,8,6), material);
  a.position.set(-2,1,0); b.position.set(2,1,0);
  a.castShadow = b.castShadow = true;
  root.add(a,b);
  const result = batchStaticMeshes(root, new Set());
  assert.equal(result.sourceMeshes,2);
  assert.equal(result.merged.length,1);
  const merged = result.merged[0];
  assert.equal(merged.material,material);
  assert.equal(merged.castShadow,true);
  assert.ok(merged.geometry.boundingBox.min.x < -2.4);
  assert.ok(merged.geometry.boundingBox.max.x > 2.4);
  let disposed=false;merged.geometry.addEventListener('dispose',()=>{disposed=true});
  result.dispose();
  assert.equal(disposed,true);
});
