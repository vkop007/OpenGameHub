import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.min.js';
import {wetField,wetFloorFactors,wetWallFactors,createWetnessTexture,patchWetSurface} from '../src/wet-surfaces.js';
import {patchHorrorAtmosphere,createHorrorAtmosphere} from '../src/horror-atmosphere.js';
import {resolveLocomotion,STANCE} from '../src/locomotion.js';
import {NoiseField,NOISE_PROFILES} from '../src/noise-field.js';
import {HorrorAudio} from '../src/audio.js';

test('original dampness texture is deterministic, seamless, finite and a minority of floor pools',()=>{
 const a=createWetnessTexture(THREE,128),b=createWetnessTexture(THREE,128);
 assert.deepEqual(a.image.data,b.image.data);assert.equal(a.image.width,128);
 assert.equal(a.colorSpace,THREE.NoColorSpace);assert.equal(a.wrapS,THREE.RepeatWrapping);assert.ok(a.generateMipmaps);
 for(const [u,v] of [[.023,.14],[.93,.8],[-.23,2.8],[1.234,-.45]]){
  const x=wetField(u,v),y=wetField(u+1,v-1);
  for(let i=0;i<2;i++){assert.ok(x[i]>=0&&x[i]<=1);assert.ok(Math.abs(x[i]-y[i])<1e-10);}
 }
 let wet=0,pools=0,dry=0,n=0;
 for(let z=0;z<128;z++)for(let x=0;x<128;x++){
  const [f,d]=wetField((x+.5)/128,(z+.5)/128),w=wetFloorFactors(.86*f+.14*d);
  assert.ok(w.wet>=0&&w.wet<=1&&w.pool>=0&&w.pool<=1);
  wet+=w.wet;pools+=w.pool>.5;dry+=w.wet<.05;n++;
 }
 assert.ok(wet/n>.12&&wet/n<.32,'mostly dry authored cobble with localized damp variation');
 assert.ok(pools/n>.04&&pools/n<.20,'a minority of visibly pooled surface');
 assert.ok(dry/n>.32,'large dry patches preserve original material');
 assert.ok(wetWallFactors(.5,.1).wet>.6);
 assert.equal(wetWallFactors(.5,3.9).wet,0);
 a.dispose();b.dispose();
});

test('exact r170 wet PBR patch composes original hook and native atmospheric fog, two material variants',()=>{
 assert.equal(THREE.REVISION,'170');
 const tex=createWetnessTexture(THREE,32),state={value:1},fog=createHorrorAtmosphere(THREE);
 const seep={value:new THREE.Vector2(47.65,11.75)},sedimentMode={value:1};
 const materials=['wall','floor'].map(k=>{
  const m=new THREE.MeshStandardMaterial({roughness:.91,metalness:.06});let hook=0;
  m.onBeforeCompile=()=>hook++;
  assert.ok(patchWetSurface(THREE,m,k,tex,state,k==='floor'?seep:null,k==='floor'?tex:null,sedimentMode));
  assert.ok(patchHorrorAtmosphere(THREE,m,fog));
  const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}};
  m.onBeforeCompile(shader,{});
  assert.equal(hook,1);
  assert.ok(shader.vertexShader.includes('honeyWetWorld'));
  assert.ok(shader.vertexShader.includes('honeyWorldPosition'));
  assert.ok(shader.fragmentShader.includes('#include <roughnessmap_fragment>'));
  assert.ok(shader.fragmentShader.includes('#include <normal_fragment_maps>'));
  assert.ok(shader.fragmentShader.includes('#include <fog_fragment>'));
  assert.equal(shader.uniforms.honeyWetTexture.value,tex);
  assert.equal(shader.uniforms.honeyWetEnabled,state);
  assert.equal(shader.uniforms.honeyWetSeepEnabled.value,k==='floor'?1:0);
  if(k==='floor'){assert.equal(shader.uniforms.honeyWetSeepCenter,seep);assert.equal(shader.uniforms.honeySedimentMap.value,tex);assert.equal(shader.uniforms.honeySedimentEnabled,sedimentMode);}
  else assert.equal(shader.uniforms.honeySedimentEnabled.value,0);
  assert.equal(shader.uniforms.honeyMode,fog.honeyMode);
  assert.equal(m.metalness,.06,'does not fake wet dielectric as metal');
  return m;
 });
 assert.notEqual(materials[0].customProgramCacheKey(),materials[1].customProgramCacheKey());
 assert.ok(materials[0].customProgramCacheKey().includes('honey-atmosphere'));
 assert.equal(patchWetSurface(THREE,new THREE.MeshBasicMaterial(),'floor',tex,state),false);
 tex.dispose();for(const m of materials)m.dispose();
});

test('crouch is slower/quieter/lower, explicitly overrides sprint; original standing and swimming preserved',()=>{
 const walk=resolveLocomotion(false,false,false),sprint=resolveLocomotion(false,true,false);
 const crouch=resolveLocomotion(true,false,false),combined=resolveLocomotion(true,true,false);
 assert.equal(walk.speed,4.4);assert.equal(sprint.speed,6.8);assert.equal(walk.eye,1.7);assert.equal(sprint.eye,1.7);
 assert.equal(walk.step,.48);assert.equal(sprint.step,.34);
 assert.equal(crouch.speed,2.45);assert.equal(crouch.eye,1.12);assert.ok(crouch.step>walk.step);
 assert.equal(crouch.noise,'crouch');assert.deepEqual(crouch,combined);
 const swim=resolveLocomotion(true,false,true),swimSprint=resolveLocomotion(true,true,true);
 assert.equal(swim.stance,'swim');assert.equal(swim.eye,.44);
 assert.equal(swim.noise,'splash');assert.equal(swim.crouching,false);
 assert.equal(swim.speed,STANCE.walk.speed*.38);assert.equal(swimSprint.speed,STANCE.sprint.speed*.38);
 assert.equal(swim.step,.48/.65);assert.equal(swimSprint.step,.34/.65);
});

test('creep has distinct finite logical hearing, closed portal and actual positional cues remain conservative',()=>{
 const graph={rooms:new Map([['a',{}],['b',{}]])};
 const door={roomA:'a',roomB:'b',center:{x:5,z:0},progress:0,isExterior:false};
 const field=new NoiseField(graph,[door]);
 const source={x:0,z:0};
 field.emit('walk',source,'a');assert.ok(field.heardBy('a',{x:2.5,z:0}));
 field.reset();field.emit('crouch',source,'a');
 assert.equal(field.heardBy('a',{x:2.5,z:0}),null,'a quieter route matters beyond close range');
 assert.ok(field.heardBy('a',{x:.6,z:0}),'not silent at very close range');
 field.reset();field.emit('crouch',{x:4.5,z:0},'a');
 assert.equal(field.heardBy('b',{x:5.5,z:0}),null,'closed door attenuates');
 door.progress=1;const heard=field.heardBy('b',{x:5.5,z:0});
 assert.ok(heard&&heard.kind==='crouch');assert.deepEqual(heard.position,{x:5,z:0});
 field.tick(NOISE_PROFILES.crouch.ttl+.01);assert.equal(field.heardBy('a',{x:4.5,z:0}),null);
});

test('original synthesized footstep gain follows quiet, walking, sprinting ordering',()=>{
 const amplitudes=[],oldRandom=Math.random;Math.random=()=>.5;
 try{
  const node=()=>({connect(){},start(){},frequency:{value:0}});
  const audio=Object.create(HorrorAudio.prototype);
  audio.started=true;audio.pinkNoiseBuffer={};audio.masterGain={};
  audio.ctx={currentTime:1,createBufferSource:node,createBiquadFilter:node,
   createGain:()=>({...node(),gain:{setValueAtTime(v){amplitudes.push(v)},exponentialRampToValueAtTime(){}}})};
  audio.playFootstep(true,false,true);audio.playFootstep(true,false,false);audio.playFootstep(true,true,false);
  assert.deepEqual(amplitudes,[.045,.11,.21]);
 }finally{Math.random=oldRandom;}
});
