import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSnowTracks } from '../src/snow-tracks.js';
import { gridHeightSampler,makeSurfaceProjector } from '../src/surface-projection.js';

test('rendered height projection uses same terrain diagonal and top road/snow-bank triangle',()=>{
  const terrain=gridHeightSampler([0,2],[0,2],new Float32Array([0,1,2,6]));
  assert.equal(terrain(.5,.5),.75);assert.equal(terrain(1.5,1.5),3.75);assert.equal(terrain(-1,0),-Infinity);
  const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([0,3,0,0,4,2,2,5,0],3));
  g.setIndex([0,1,2]);
  const surface=makeSurfaceProjector(terrain,[new THREE.Mesh(g,new THREE.MeshBasicMaterial())],1);
  assert.equal(surface(.5,.5),3.75);assert.equal(surface(1.5,1.5),3.75);assert.equal(surface(2,0),5);
});

test('rear tires emit precisely spaced, grounded paired traces, not stationary marks',()=>{
  const scene=new THREE.Scene(),track=createSnowTracks(scene,{surfaceHeight:(x,z)=>x*.1+z*.02,roadDistance:()=>0,capacity:6,spacing:.5});
  track.record({x:0,z:0},0,0,0,.05);track.record({x:0,z:0},0,0,0,.05);
  assert.equal(track.stats().segments,0);
  track.record({x:0,z:1},0,2,0,.05);
  assert.equal(track.stats().segments,2);assert.equal(track.mesh.geometry.drawRange.count,24);
  const p=track.mesh.geometry.attributes.position.array;
  for(let i=0;i<16;i++){const x=p[i*3],y=p[i*3+1],z=p[i*3+2];assert.ok(Math.abs(y-(x*.1+z*.02+.027))<1e-5);}
  assert.ok(p[0]<-.9&&p[12]>.7);assert.ok(p[2]<-1.4);
  assert.equal(track.stats().drawCalls,1);track.dispose();assert.equal(scene.children.length,0);
});

test('trace ring is fixed, teleport/recovery breaks without connecting, mission reset and Whiteout fade',()=>{
  const scene=new THREE.Scene(),track=createSnowTracks(scene,{surfaceHeight:()=>0,roadDistance:()=>11,capacity:4,spacing:.5});
  for(let z=0;z<8;z++)track.record({x:0,z},0,2,1,.05);
  const stats=track.stats();assert.equal(stats.segments,4);assert.equal(stats.total,14);assert.equal(track.mesh.geometry.drawRange.count,48);
  track.breakTrace();track.record({x:40,z:50},0,0,0,.05);assert.equal(track.stats().total,14);
  track.record({x:40,z:51},0,2,0,.05);assert.equal(track.stats().total,16);
  track.record({x:80,z:90},0,2,0,.05);assert.equal(track.stats().total,16);
  track.setProfile('whiteout');assert.equal(track.stats().lifetime,30);
  for(let i=0;i<130;i++)track.record({x:80,z:90},0,0,0,.25);
  assert.equal(track.stats().drawCalls,0);
  track.reset();assert.equal(track.stats().segments,0);assert.equal(track.stats().total,0);assert.equal(track.mesh.geometry.drawRange.count,0);
  assert.equal(track.stats().bufferBytes,stats.bufferBytes);track.dispose();
});
