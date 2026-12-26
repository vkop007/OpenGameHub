import test from 'node:test';
import assert from 'node:assert/strict';
import { floorOpticalDepth, clippedLampDepth, createHorrorAtmosphere, patchHorrorAtmosphere, createFlashlightCookie } from '../src/horror-atmosphere.js';
import * as THREE from '../vendor/three.module.min.js';

test('ground mist analytic integration matches sampled exponential height profile',()=>{
 const a=1.7,b=.04,d=5.5,density=.105,base=.16,falloff=1.8;
 const exact=floorOpticalDepth(a,b,d,density,base,falloff);
 let sampled=0;const n=100000;
 for(let i=0;i<n;i++){
  const y=a+(b-a)*(i+.5)/n;
  sampled+=density*Math.exp(-falloff*(y-base))*d/n;
 }
 assert.ok(Math.abs(exact-sampled)<1e-5);
 assert.equal(floorOpticalDepth(1,1,0,density,base,falloff),0);
 assert.ok(floorOpticalDepth(.1,.1,d,density,base,falloff)>floorOpticalDepth(2,2,d,density,base,falloff));
});
test('lamp segment respects opaque rendered depth and entrance wall half-plane',()=>{
 const from=[0,0,0],center=[0,0,5],to=[0,0,10],radius=2,density=.1;
 assert.ok(Math.abs(clippedLampDepth(from,to,center,radius,density)-.4)<1e-9);
 assert.equal(clippedLampDepth(from,[0,0,2],center,radius,density),0);
 assert.ok(Math.abs(clippedLampDepth(from,to,center,radius,density,[0,0,5],[0,0,1])-.2)<1e-9);
 assert.equal(clippedLampDepth(from,[0,0,4],center,radius,density,[0,0,5],[0,0,1]),0);
 assert.equal(clippedLampDepth([0,0,0],[0,1,0],center,radius,density),0);
});
test('r170 shader patch retains native fog and composes prior material hook',()=>{
 assert.equal(THREE.REVISION,'170');
 const state=createHorrorAtmosphere(THREE);
 const m=new THREE.MeshStandardMaterial();let called=0;
 m.onBeforeCompile=()=>{called++};
 const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}};
 assert.equal(patchHorrorAtmosphere(THREE,m,state),true);
 m.onBeforeCompile(shader,{});
 assert.equal(called,1);
 assert.ok(shader.fragmentShader.includes('#include <fog_fragment>'));
 assert.ok(shader.fragmentShader.includes('honeyLampTau'));
 assert.equal(shader.uniforms.honeyMode,state.honeyMode);
 assert.ok(m.customProgramCacheKey().includes('honey-atmosphere-r170-v1'));
 assert.equal(patchHorrorAtmosphere(THREE,new THREE.MeshBasicMaterial(),state),false);
 const noFog=new THREE.MeshStandardMaterial({fog:false});
 assert.equal(patchHorrorAtmosphere(THREE,noFog,state),false);
});


test('original flashlight cookie remains finite, softly attenuates cone edge and is deterministic',()=>{
 const a=createFlashlightCookie(THREE,64),b=createFlashlightCookie(THREE,64);
 assert.equal(a.image.width,64);assert.equal(a.image.height,64);
 assert.equal(a.colorSpace,THREE.NoColorSpace);
 assert.deepEqual(a.image.data,b.image.data);
 const data=a.image.data,center=4*(32*64+32),corner=4*(2*64+2),near=4*(32*64+12);
 assert.ok(data[center]>240 && data[near]>190 && data[corner]===0);
 assert.ok(data.every((value,i)=>i%4!==3||value===255));
 a.dispose();b.dispose();
});
