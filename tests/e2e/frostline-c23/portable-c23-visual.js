import * as THREE from 'three';
import {createWorld,buildRoad} from './src/world.js';
import {createCinematic} from './src/cinematic.js';
import {createVehicle} from './src/vehicle.js';
const start=performance.now(),renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});document.body.appendChild(renderer.domElement);renderer.setSize(480,270,false);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(60,480/270,.42,6000),vehicle=createVehicle({renderer});scene.add(vehicle.root);
const [world,cinema]=await Promise.all([createWorld(scene,{renderer,supportFactory:async()=>{await vehicle.ready;return vehicle.createSupportVehicle;}}),createCinematic({THREE,scene,renderer,quality:'medium'}),vehicle.ready]);cinema.applySurfaceSampling?.();
const road=buildRoad(),roadMesh=scene.getObjectByName('Winter highway'),material=roadMesh?.material,uniform=material?.userData?.shoulderStrength;
if(!uniform||uniform.value!==1)throw Error('exact source shoulder material missing');
const gl=renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info'),readyMs=performance.now()-start;
const pose=()=>({camera:camera.position.toArray(),cameraQuaternion:camera.quaternion.toArray(),fov:camera.fov,aspect:camera.aspect,rover:vehicle.root.position.toArray(),roverQuaternion:vehicle.root.quaternion.toArray()});
const health=()=>({glError:gl.getError(),contextLost:gl.isContextLost(),w:renderer.domElement.width,h:renderer.domElement.height,pose:pose()});
// Actual authored road ribbon positions, projected through the exact
// controlled camera. Only fully clipped-in polygons are returned; no claim
// of visibility after depth occlusion by shrubs, props, rover or foreground.
function projectedShoulder(w,h){
 const pos=roadMesh.geometry.attributes.position,rows=pos.count/7;
 if(!Number.isInteger(rows)||rows!==world.route.length)throw Error('actual road ribbon row topology changed');
 const offsets=[-7.3,-5.2,-2,0,2,5.2,7.3];
 function at(row,s){let j=0;while(j<offsets.length-2&&s>offsets[j+1])j++;const t=(s-offsets[j])/(offsets[j+1]-offsets[j]),a=new THREE.Vector3().fromBufferAttribute(pos,row*7+j),b=new THREE.Vector3().fromBufferAttribute(pos,row*7+j+1),v=a.lerp(b,t).applyMatrix4(roadMesh.matrixWorld).project(camera);return {x:(v.x+1)*w/2,y:(1-v.y)*h/2,z:v.z,inside:Math.abs(v.x)<=1&&Math.abs(v.y)<=1&&v.z>=-1&&v.z<=1};}
 const regions={changedShoulder:[],finalJoin:[],centralLane:[]};
 for(let i=0;i<rows-1;i++)for(const [key,ranges] of [['changedShoulder',[[-7.2,-5.256],[5.256,7.2]]],['finalJoin',[[-7.2,-6.35],[6.35,7.2]]],['centralLane',[[-5.1,5.1]]]])for(const [a,b] of ranges){const q=[at(i,a),at(i,b),at(i+1,b),at(i+1,a)];if(q.every(x=>x.inside))regions[key].push(q.map(p=>[p.x,p.y]));}
 return {scope:'actual source projected ribbon polygons fully inside frustum; excludes clipped segments, no depth occlusion guarantee',...regions};
}
function setup(view){
 const bay=view.startsWith('bay'),profile=view.endsWith('nightfall')?'nightfall':view.endsWith('whiteout')?'whiteout':'standard',w=bay?960:480,h=bay?540:270,i=road.checkpointIndices[1],p=world.route[i],f=road.frame(i),side=bay?6:0,along=bay?-5:-10,x=p.x+f.nx*side+f.tx*along,z=p.z+f.nz*side+f.tz*along,y=world.heightAt(x,z);
 vehicle.root.position.set(x,y+.12,z);vehicle.root.rotation.set(0,f.angle,0);vehicle.update({speed:0,steer:0,dt:1/60,throttle:0,brake:1,time:0});
 renderer.domElement.style.width=w+'px';renderer.domElement.style.height=h+'px';if(cinema.resize)cinema.resize(w,h);else renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=60;camera.updateProjectionMatrix();camera.position.set(x-f.tx*8.8,y+3.65,z-f.tz*8.8);camera.lookAt(x+f.tx*7,y+2.3,z+f.tz*7);camera.updateMatrixWorld(true);
 cinema.setMissionProfile(profile);world.setMissionProfile(profile);vehicle.setMissionProfile(profile);world.setActiveCheckpoint(1);cinema.setQuality('medium');world.setGraphicsQuality('medium',camera.position);vehicle.setGraphicsQuality('medium');world.update(1/60,vehicle.root.position,camera.position);cinema.update(camera,vehicle.root.position,1/60);
 scene.updateMatrixWorld(true);const stats=world.performanceStats();return {view,profile,w,h,pose:pose(),projectedShoulder:projectedShoulder(w,h),sky:cinema.photographicSky,scout:world.crewScoutStats(),markers:stats.wayfinding,laybys:stats.laybys,packed:world.roughnessPackingStats(),colliders:world.colliders.length,roadWeather:stats.surfaceDetail.road};
}
const shadowFlags=()=>({rendererEnabled:renderer.shadowMap.enabled,rendererAutoUpdate:renderer.shadowMap.autoUpdate,rendererNeedsUpdate:renderer.shadowMap.needsUpdate,sunCastShadow:cinema.sun.castShadow,sunAutoUpdate:cinema.sun.shadow.autoUpdate,sunNeedsUpdate:cinema.sun.shadow.needsUpdate});
function variant(enabled){uniform.value=enabled?1:0;renderer.shadowMap.needsUpdate=true;cinema.sun.shadow.needsUpdate=true;return {enabled,strength:uniform.value,pose:pose(),geometryId:roadMesh.geometry.uuid,materialId:material.uuid,roadWeather:world.performanceStats().surfaceDetail.road,shadow:shadowFlags()};}
function draw(){const frameBefore=renderer.info.render.frame,shadowBefore=shadowFlags();renderer.render(scene,camera);
 // r187 actual WebGLProgram owned by the exact road material. Read-only
 // driver link status and actual uploaded scalar after its real draw.
 const wrapper=renderer.properties.get(material).currentProgram,program=wrapper?.program;
 if(!program)throw Error('actual road material WebGL program missing');
 const location=gl.getUniformLocation(program,'frostShoulderStrength');
 if(location===null)throw Error('actual linked shoulder uniform missing');
 const roadProgram={id:wrapper.id,linked:gl.getProgramParameter(program,gl.LINK_STATUS),shoulderStrength:gl.getUniform(program,location)};
 return {...renderer.info.render,frameBefore,frameDelta:renderer.info.render.frame-frameBefore,shadowBefore,shadowAfter:shadowFlags(),geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,roadProgram,...health()};}
function readback(){return renderer.domElement.toDataURL('image/png');}
window.bench={setup,variant,draw,readback,health,readyMs,device:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'unknown',glVersion:gl.getParameter(gl.VERSION)};window.benchReady=true;
