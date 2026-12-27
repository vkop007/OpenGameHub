import * as THREE from 'three';
import {createWorld,buildRoad} from './src/world.js';
import {createCinematic} from './src/cinematic.js';
import {createVehicle} from './src/vehicle.js';
import {FIR_NORMAL_ATTRIBUTE} from './src/fir-lighting.js';

// Read-only actual native shader and draw trace. Calls and arguments unchanged.
const proto=WebGL2RenderingContext.prototype,shaderSources=new WeakMap(),programShaders=new WeakMap(),drawPrograms=new Map();
let activeProgram=null,activeFirCaster=null;const firShadowDraws=[];
for(const [method,observe] of [
 ['shaderSource',(s,src)=>shaderSources.set(s,src)],
 ['attachShader',(p,s)=>{if(!programShaders.has(p))programShaders.set(p,[]);programShaders.get(p).push(s);}],
 ['useProgram',p=>{activeProgram=p;}],
 ['drawElementsInstanced',(mode,count,type,offset,instances)=>{const r=drawPrograms.get(activeProgram)||[];r.push([mode,count,instances]);drawPrograms.set(activeProgram,r);if(activeFirCaster){const src=(programShaders.get(activeProgram)||[]).map(s=>shaderSources.get(s)||'').join('\n');firShadowDraws.push({...activeFirCaster,mode,count,instances,linked:gl.getProgramParameter(activeProgram,gl.LINK_STATUS),depth:src.includes('#define DEPTH_PACKING'),bentAbsent:!src.includes(FIR_NORMAL_ATTRIBUTE)});}}]
]){
 const fn=proto[method];proto[method]=function(...args){const result=fn.apply(this,args);observe(...args);return result;};
}

const start=performance.now(),renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
document.body.appendChild(renderer.domElement);renderer.setSize(480,270,false);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(60,480/270,.42,6000),vehicle=createVehicle({renderer});scene.add(vehicle.root);
const [world,cinema]=await Promise.all([createWorld(scene,{renderer,supportFactory:async()=>{await vehicle.ready;return vehicle.createSupportVehicle;}}),createCinematic({THREE,scene,renderer,quality:'medium'}),vehicle.ready]);cinema.applySurfaceSampling?.();
const road=buildRoad(),roadMesh=scene.getObjectByName('Winter highway'),roadMaterial=roadMesh?.material;
if(roadMaterial?.userData?.shoulderStrength?.value!==1)throw Error('verified 2.21 road shoulder missing');
const cells=[];scene.traverse(o=>{if(o.isInstancedMesh&&o.material.alphaTest===.28&&o.material.alphaToCoverage)cells.push(o);});
if(cells.length!==55||cells.reduce((n,o)=>n+o.count,0)!==1768||new Set(cells.map(o=>o.material)).size!==1)throw Error('exact fir material owner missing');
// Attribute real shadow-depth submissions to the exact fir object using the
// normal Three r187 before/after shadow callbacks. No render input is changed.
for(const cell of cells){
 const before=cell.onBeforeShadow,after=cell.onAfterShadow;
 cell.onBeforeShadow=function(...args){const result=before.apply(this,args),[,object,,,geometry,depthMaterial]=args;
  activeFirCaster={id:object.uuid,geometry:geometry.uuid,index:geometry.index.count,expectedInstances:object.count,castShadow:object.castShadow,depthMaterial:depthMaterial.uuid,depthMapMatches:depthMaterial.map===object.material.map,alpha:depthMaterial.alphaTest,side:depthMaterial.side};return result;};
 cell.onAfterShadow=function(...args){try{return after.apply(this,args);}finally{activeFirCaster=null;}};
}
const material=cells[0].material,enabledCompile=material.onBeforeCompile,enabledKey=material.customProgramCacheKey,stockCompile=THREE.Material.prototype.onBeforeCompile,stockKey=THREE.Material.prototype.customProgramCacheKey;
const gl=renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info'),readyMs=performance.now()-start;
const pose=()=>({camera:camera.position.toArray(),cameraQuaternion:camera.quaternion.toArray(),fov:camera.fov,aspect:camera.aspect,rover:vehicle.root.position.toArray(),roverQuaternion:vehicle.root.quaternion.toArray()});
const health=()=>({glError:gl.getError(),contextLost:gl.isContextLost(),w:renderer.domElement.width,h:renderer.domElement.height,pose:pose()});
const shadowFlags=()=>({rendererEnabled:renderer.shadowMap.enabled,rendererAutoUpdate:renderer.shadowMap.autoUpdate,rendererNeedsUpdate:renderer.shadowMap.needsUpdate,sunCastShadow:cinema.sun.castShadow,sunAutoUpdate:cinema.sun.shadow.autoUpdate,sunNeedsUpdate:cinema.sun.shadow.needsUpdate});
const attrIds=new WeakMap();let nextAttr=0;function attrId(a){if(!attrIds.has(a))attrIds.set(a,++nextAttr);return attrIds.get(a);}
function ownership(){return {cells:cells.map(o=>({id:o.uuid,geometry:o.geometry.uuid,material:o.material.uuid,normal:attrId(o.geometry.attributes.normal),bent:attrId(o.geometry.attributes[FIR_NORMAL_ATTRIBUTE]),stockBytes:o.geometry.attributes.normal.array.byteLength,bentBytes:o.geometry.attributes[FIR_NORMAL_ATTRIBUTE]?.array.byteLength,vertices:o.geometry.attributes.position.count,index:o.geometry.index.count,instances:o.count,shadow:[o.castShadow,o.receiveShadow]})),material:material.uuid,texture:material.map.uuid,alpha:material.alphaTest,alphaToCoverage:material.alphaToCoverage,side:material.side,shadowSide:material.shadowSide};}
function setup(view){
 const profile=view.split('-').at(-1),w=960,h=540,i=road.checkpointIndices[1],p=world.route[i],f=road.frame(i),side=6,along=-5,x=p.x+f.nx*side+f.tx*along,z=p.z+f.nz*side+f.tz*along,y=world.heightAt(x,z);
 vehicle.root.position.set(x,y+.12,z);vehicle.root.rotation.set(0,f.angle,0);vehicle.update({speed:0,steer:0,dt:1/60,throttle:0,brake:1,time:0});
 renderer.domElement.style.width=w+'px';renderer.domElement.style.height=h+'px';if(cinema.resize)cinema.resize(w,h);else renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=60;camera.updateProjectionMatrix();camera.position.set(x-f.tx*8.8,y+3.65,z-f.tz*8.8);camera.lookAt(x+f.tx*7,y+2.3,z+f.tz*7);camera.updateMatrixWorld(true);
 cinema.setMissionProfile(profile);world.setMissionProfile(profile);vehicle.setMissionProfile(profile);world.setActiveCheckpoint(1);cinema.setQuality('medium');world.setGraphicsQuality('medium',camera.position);vehicle.setGraphicsQuality('medium');world.update(1/60,vehicle.root.position,camera.position);cinema.update(camera,vehicle.root.position,1/60);
 scene.updateMatrixWorld(true);const stats=world.performanceStats();return {view,profile,w,h,pose:pose(),owner:ownership(),sky:cinema.photographicSky,scout:world.crewScoutStats(),markers:stats.wayfinding,laybys:stats.laybys,packed:world.roughnessPackingStats(),colliders:world.colliders.length,roadWeather:stats.surfaceDetail.road};
}
let lastEnabled=null;
function variant(enabled){
 // Test-only exact stock material hook versus product hook, same owner, array,
 // texture, shadow bias input, geometry, instances. No mutation in product.
 material.onBeforeCompile=enabled?enabledCompile:stockCompile;
 material.customProgramCacheKey=enabled?enabledKey:stockKey;
 if(lastEnabled!==enabled){material.needsUpdate=true;lastEnabled=enabled;}
 renderer.shadowMap.needsUpdate=true;cinema.sun.shadow.needsUpdate=true;
 return {enabled,pose:pose(),owner:ownership(),roadWeather:world.performanceStats().surfaceDetail.road,shadow:shadowFlags()};
}
function draw(){
 drawPrograms.clear();firShadowDraws.length=0;activeFirCaster=null;
 const frameBefore=renderer.info.render.frame,shadowBefore=shadowFlags();renderer.render(scene,camera);
 const wrapper=renderer.properties.get(material).currentProgram,program=wrapper?.program;
 if(!program)throw Error('actual fir WebGL program missing');
 const attached=programShaders.get(program)||[],sources=attached.map(s=>shaderSources.get(s)||'');
 const vertex=sources.find(s=>s.includes('gl_Position'))||'',fragment=sources.find(s=>s.includes('faceDirection')&&s.includes('dotNL'))||'';
 const alpha=gl.getUniformLocation(program,'alphaTest'),map=gl.getUniformLocation(program,'map');
 const roadWrapper=renderer.properties.get(roadMaterial).currentProgram,roadProgram=roadWrapper?.program,roadStrength=roadProgram&&gl.getUniformLocation(roadProgram,'frostShoulderStrength');
 const firProgram={id:wrapper.id,linked:gl.getProgramParameter(program,gl.LINK_STATUS),log:gl.getProgramInfoLog(program),stockNormal:gl.getAttribLocation(program,'normal'),bentNormal:gl.getAttribLocation(program,FIR_NORMAL_ATTRIBUTE),stockShadowTransform:vertex.includes('transformNormalByInverseViewMatrix( transformedNormal, viewMatrix )'),bentShadowTransform:vertex.includes('transformNormalByInverseViewMatrix( frostFirNormal'),stockVarying:vertex.includes('vNormal = normalize( transformedNormal );'),bentVarying:vertex.includes('vNormal = normalize( frostFirNormal );'),stockDoubleSide:fragment.includes('normal *= faceDirection;'),boundedDirect:fragment.includes('vec3 irradiance = dotNL * directLight.color * 0.60;'),stockDirect:fragment.includes('vec3 irradiance = dotNL * directLight.color;'),alpha:alpha===null?null:gl.getUniform(program,alpha),mapActive:map!==null,draws:(drawPrograms.get(program)||[]).slice()};
 const instancedDraws=[...drawPrograms.entries()].map(([p,rows])=>({kind:p===program?'fir-lighting':(programShaders.get(p)||[]).some(s=>(shaderSources.get(s)||'').includes('#define DEPTH_PACKING'))?'depth':'other',rows}));
 const roadProof={linked:!!roadProgram&&gl.getProgramParameter(roadProgram,gl.LINK_STATUS),strength:roadStrength===null?null:gl.getUniform(roadProgram,roadStrength)};
 return {...renderer.info.render,frameBefore,frameDelta:renderer.info.render.frame-frameBefore,shadowBefore,shadowAfter:shadowFlags(),geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,firProgram,instancedDraws,firShadowDraws:firShadowDraws.slice(),roadProof,...health()};
}
function readback(){return renderer.domElement.toDataURL('image/png');}
window.bench={setup,variant,draw,readback,health,readyMs,device:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'unknown',glVersion:gl.getParameter(gl.VERSION)};window.benchReady=true;
