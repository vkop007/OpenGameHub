import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createContactField,stampNatureContacts,stampStaticContacts} from '../src/contact-field.js';
const field=()=>createContactField({width:64,height:64,minX:-10,minZ:-10,maxX:10,maxZ:10});

test('contact field is deterministic, local and smooth; no change outside footprint',()=>{
  const a=field(),b=field();
  for(const f of [a,b]) assert.ok(f.stamp(0,0,4,2,.55,Math.PI/4));
  assert.deepEqual(a.texture.image.data,b.texture.image.data);
  assert.ok(a.sample(0,0)<.52);
  assert.ok(a.sample(2,2)>a.sample(0,0));
  assert.equal(a.sample(9,9),1);assert.equal(a.sample(12,0),1);
  assert.equal(a.texture.format,THREE.RedFormat);assert.equal(a.stats().textureBytes,4096);
});
test('overlapping analytic contacts are bounded, do not accumulate to black',()=>{
  const a=field();a.stamp(0,0,3,3,.4);const once=a.sample(0,0);
  a.stamp(0,0,3,3,.4);assert.equal(a.sample(0,0),once);
  assert.equal(a.stamp(100,100,2,2,.7),false);assert.equal(a.stamp(0,0,-1,2,.4),false);
  assert.equal(a.stats().stamps,2);
});
test('nature ground field follows actual footprints',()=>{
  const a=field();
  stampNatureContacts(a,[{x:-5,z:0,sx:10,sy:11,sz:11,angle:.3}],[{x:5,z:0,sx:1,sy:1,sz:2,angle:0}]);
  assert.ok(a.sample(-5,0)<.7&&a.sample(5,0)<.7);assert.equal(a.sample(0,8),1);
});
test('static contact ignores floating geometry and hidden mission roots',()=>{
  const a=field(),scene=new THREE.Scene(),group=new THREE.Group(),protectedRoot=new THREE.Group();
  scene.add(group);group.add(protectedRoot);
  const mat=new THREE.MeshStandardMaterial();
  const grounded=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),mat);grounded.position.set(-5,1,0);
  const floating=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),mat);floating.position.set(5,8,0);
  const hiddenLater=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),mat);hiddenLater.position.set(0,1,5);
  group.add(grounded,floating);protectedRoot.add(hiddenLater);
  assert.equal(stampStaticContacts(a,scene,[group],()=>0,[protectedRoot]),1);
  assert.ok(a.sample(-5,0)<.7);assert.equal(a.sample(5,0),1);assert.equal(a.sample(0,5),1);
});
