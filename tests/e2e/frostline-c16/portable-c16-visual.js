import * as THREE from 'three';
import {createWorld,buildRoad} from './src/world.js';
import {createCinematic} from './src/cinematic.js';
import {createVehicle} from './src/vehicle.js';
const t0=performance.now(),renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});document.body.appendChild(renderer.domElement);renderer.setSize(480,270,false);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(60,480/270,.42,6000),vehicle=createVehicle({renderer});scene.add(vehicle.root);
const [world,cinema]=await Promise.all([createWorld(scene,{renderer,wayfindingComparison:true,supportFactory:async()=>{await vehicle.ready;return vehicle.createSupportVehicle;}}),createCinematic({THREE,scene,renderer,quality:'medium'}),vehicle.ready]);cinema.applySurfaceSampling?.();
const road=buildRoad(),idx=road.checkpointIndices[1],readyMs=performance.now()-t0,gl=renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info');
const pose=()=>({camera:camera.position.toArray(),cameraQuaternion:camera.quaternion.toArray(),fov:camera.fov,aspect:camera.aspect,rover:vehicle.root.position.toArray(),roverQuaternion:vehicle.root.quaternion.toArray()});
const health=()=>({w:renderer.domElement.width,h:renderer.domElement.height,glError:gl.getError(),contextLost:gl.isContextLost(),pose:pose()});
function setup(view){
 const close=view==='close-sign',w=close?960:480,h=close?540:270,profile='standard',quality='medium';
 const i=view==='bay'?idx-1:idx-7,p=world.route[i],f=road.frame(i),side=view==='bay'?8.7:0;
 const x=p.x+f.nx*side,z=p.z+f.nz*side,y=world.heightAt(x,z);
 vehicle.root.position.set(x,y+.12,z);vehicle.root.rotation.set(0,f.angle,0);vehicle.update({speed:0,steer:0,dt:1/60,throttle:0,brake:1,time:0});
 renderer.domElement.style.width=w+'px';renderer.domElement.style.height=h+'px';if(cinema.resize)cinema.resize(w,h);else renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=close?50:60;camera.updateProjectionMatrix();
 camera.position.set(x-f.tx*8.8,y+3.65,z-f.tz*8.8);camera.lookAt(x+f.tx*7,y+2.3,z+f.tz*7);
 let closeSign=null;if(close){const board=scene.getObjectByName('Human-scale alpine rescue direction sign 02'),face=board?.getObjectByName('Original PBR rescue sign face');if(!face)throw Error('actual source crew board face missing');scene.updateMatrixWorld(true);const center=new THREE.Vector3().setFromMatrixPosition(face.matrixWorld),front=new THREE.Vector3(0,0,1).transformDirection(face.matrixWorld);camera.position.copy(center).addScaledVector(front,7.5).add(new THREE.Vector3(0,.12,0));camera.position.y=Math.max(camera.position.y,world.heightAt(camera.position.x,camera.position.z)+1.3);camera.lookAt(center);closeSign={name:face.name,center:center.toArray(),cameraDistance:camera.position.distanceTo(center),note:'authored controlled close inspection camera, not normal chase gameplay'};}
 camera.updateMatrixWorld(true);cinema.setMissionProfile(profile);world.setMissionProfile(profile);vehicle.setMissionProfile(profile);world.setActiveCheckpoint(1);cinema.setQuality(quality);world.setGraphicsQuality(quality,camera.position);vehicle.setGraphicsQuality(quality);
 world.update(1/60,vehicle.root.position,camera.position);cinema.update(camera,vehicle.root.position,1/60);
 const cp=world.checkpoints[1],stats=world.performanceStats();
 return {view,profile,quality,w,h,vehicle:vehicle.root.position.toArray(),camera:camera.position.toArray(),pose:pose(),objectiveDistance:Math.hypot(x-cp.x,z-cp.z),wayfinding:stats.wayfinding,laybys:{count:stats.laybys.count,openings:stats.laybys.openings,extraGeometry:stats.laybys.extraGeometry,extraTextureAssets:stats.laybys.extraTextureAssets,extraTextureSamples:stats.laybys.extraTextureSamples,physicalLightsAdded:stats.laybys.physicalLightsAdded},roughnessPacking:world.roughnessPackingStats?.(),sky:cinema.photographicSky,colliders:world.colliders.length,closeSign};
}
function variant(enhanced){
 const toggled=world.setWayfindingComparison(enhanced),stats=world.performanceStats(),actual={newSignMeshes:0,visibleLegacyGroups:0,laybyMeshes:0,legacyBanks:0};
 scene.traverse(o=>{if(o.isMesh&&o.visible&&o.material?.name?.startsWith('Frostline wayfinding /'))actual.newSignMeshes++;if(o.isGroup&&o.visible&&o.children.some(c=>c.isMesh&&Math.abs((c.geometry?.parameters?.width||0)-17.4)<1e-4))actual.visibleLegacyGroups++;if(o.isMesh&&o.visible&&o.name.startsWith('Plowed rescue loading lay-by'))actual.laybyMeshes++;if(o.isMesh&&o.visible&&o.name.startsWith('Baseline plow bank'))actual.legacyBanks++;});
 renderer.shadowMap.needsUpdate=true;cinema.sun.shadow.needsUpdate=true;
 return {enhanced,wayfinding:stats.wayfinding,actual,pass:toggled&&stats.wayfinding.enhanced===enhanced&&actual.laybyMeshes===0&&actual.legacyBanks===(enhanced?0:2)&&(enhanced?actual.newSignMeshes>0&&actual.visibleLegacyGroups===0:actual.newSignMeshes===0&&actual.visibleLegacyGroups===6)};
}
function draw(){const start=performance.now();renderer.render(scene,camera);return {submitMs:performance.now()-start,...renderer.info.render,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,...health()};}
function readback(){return renderer.domElement.toDataURL('image/png');}
window.bench={setup,variant,draw,readback,health,readyMs,device:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'unknown',glVersion:gl.getParameter(gl.VERSION)};window.benchReady=true;
