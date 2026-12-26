import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createHiker} from '../src/premium-scenery.js';

test('real Three.js skinned mesh and AnimationMixer transition from idle to speed-scaled walk and stand',()=>{
 const scene=new THREE.Group(),geometry=new THREE.BoxGeometry(.4,1.8,.4),count=geometry.getAttribute('position').count;
 const ix=new Uint16Array(count*4),weights=new Float32Array(count*4);
 for(let i=0;i<count;i++)weights[i*4]=1;
 geometry.setAttribute('skinIndex',new THREE.BufferAttribute(ix,4));geometry.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
 const mesh=new THREE.SkinnedMesh(geometry,new THREE.MeshStandardMaterial()),hip=new THREE.Bone(),hand=new THREE.Bone();
 hip.name='hip';hand.name='hand_R';hand.position.set(.26,.9,0);hip.add(hand);mesh.add(hip);mesh.bind(new THREE.Skeleton([hip,hand]));scene.add(mesh);scene.updateMatrixWorld(true);
 const idle=new THREE.AnimationClip('idle',1,[new THREE.QuaternionKeyframeTrack('hand_R.quaternion',[0,1],[0,0,0,1,0,0,0,1])]);
 const turn=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),.8),walk=new THREE.AnimationClip('walk',1,[new THREE.QuaternionKeyframeTrack('hand_R.quaternion',[0,.5,1],[0,0,0,1,...turn.toArray(),0,0,0,1])]);
 const rig=createHiker({scene,animations:[idle,walk]});assert(rig);
 const handClone=rig.root.getObjectByName('hand_R'),before=handClone.quaternion.clone();
 rig.setMotion('walk',2.32);for(let i=0;i<8;i++)rig.update(.04);
 assert.equal(rig.mode(),'walk');assert(Math.abs(rig.mixer.existingAction(walk).getEffectiveTimeScale()-1.65)<1e-7);
 assert(1-Math.abs(handClone.quaternion.dot(before))>.001);
 assert(rig.getHandPosition(new THREE.Vector3()).toArray().every(Number.isFinite));
 rig.setMotion('stand');rig.update(.1);assert.equal(rig.mode(),'stand');
});
