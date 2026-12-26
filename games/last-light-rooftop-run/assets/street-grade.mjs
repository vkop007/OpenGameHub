// Source-authored city grade visual partition: same non-collidable native plane.
// Blueprint from exact verified1.17 course footprints, unchanged in verified1.18.
// Existing native CC0 asphalt / paver textures, no new images or physics.
import { STREET_PLAN } from './street-plan.mjs';
export const STREET_HOOK='__OGH_STREET_GRADE_1_19';
const BUCKETS=['original','paver','asphalt','paint'];
const srgb=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const near=(x,y)=>Math.abs(x-y)<1e-6;
const bucket=()=>({position:[],normal:[],uv:[],color:[],index:[]});
const rgb={base:[.53,.61,.73],sidewalk:[.73,.76,.81],asphalt:[.54,.56,.60],paint:[155/255,151/255,133/255],original:[1,1,1]};
const edge={base:[38/129,33/104,38/82],sidewalk:[38/129,33/104,38/82],asphalt:[38/90,33/90,38/85],paint:[38/255,33/255,38/255],original:[1,1,1]};
function fade(x,z,precinct){const [x0,z0,x1,z1]=precinct;return Math.max(0,Math.min(1,Math.min(x-x0,x1-x,z-z0,z1-z)/24));}
function append(b,box,precinct,repeat,tile){
 const [x,z,X,Z,kind]=box,i=b.position.length/3;const corners=[[x,z],[x,Z],[X,Z],[X,z]];
 for(const [u,v] of corners){b.position.push(u,0,v);b.normal.push(0,1,0);b.uv.push(u/(tile*repeat[0]),-v/(tile*repeat[1]));const f=kind==='original'?1:fade(u,v,precinct);for(let k=0;k<3;k++)b.color.push(srgb(rgb[kind][k]*f+edge[kind][k]*(1-f)));}
 b.index.push(i,i+1,i+2,i,i+2,i+3);
}
function createNativeGeometry(original,b){const g=original.clone(),attr=original.getAttribute('position').constructor,idx=original.getIndex().constructor;g.setAttribute('position',new attr(new Float32Array(b.position),3));g.setAttribute('normal',new attr(new Float32Array(b.normal),3));g.setAttribute('uv',new attr(new Float32Array(b.uv),2));g.setAttribute('color',new attr(new Float32Array(b.color),3));g.setIndex(new idx(new Uint16Array(b.index),1));g.clearGroups();g.computeBoundingBox();g.computeBoundingSphere();return g}
function repeats(m){
 const [r,n,t]=[m?.map,m?.normalMap,m?.roughnessMap];if(!r?.isTexture||!n?.isTexture||!t?.isTexture)throw Error('missing exact native source roof material maps');const p=r.repeat.toArray();if(p.some(x=>!Number.isFinite(x)||x<=0)||![r,n,t].every(v=>v.repeat.toArray().every((n,i)=>near(n,p[i]))&&v.offset.toArray().every(x=>near(x,0))&&v.center.toArray().every(x=>near(x,0))&&near(v.rotation,0)))throw Error('unexpected native sampler UV matrix');return p;
}
function cloneSurface(source,normalStrength){
 const m=source.clone();m.color.setRGB(1,1,1);m.vertexColors=true;m.roughness=1;m.metalness=0;m.envMapIntensity=.35;m.normalScale.set(normalStrength,normalStrength);m.needsUpdate=true;return m;
}
function checkPlan(plan){const [ox,oz,OX,OZ]=plan.originalGradeBounds;if(ox!==-700||oz!==-820||OX!==700||OZ!==580||plan.precinct.join(',')!=='-210,-460,210,80'||plan.boxes.length!==205||plan.triangles!==410)throw Error('unexpected grade plan');let area=0;for(let i=0;i<plan.boxes.length;i++){const b=plan.boxes[i], [x,z,X,Z,k]=b;if(![x,z,X,Z].every(Number.isFinite)||!Object.hasOwn(rgb,k)||x<ox||X>OX||z<oz||Z>OZ||x>=X||z>=Z)throw Error('grade rectangle');area+=(X-x)*(Z-z);for(const c of plan.boxes.slice(i+1)){if(Math.min(X,c[2])-Math.max(x,c[0])>1e-7&&Math.min(Z,c[3])-Math.max(z,c[1])>1e-7)throw Error('grade rectangles overlap');}}if(Math.abs(area-1400*1400)>.001)throw Error('grade area mismatch');}
export function decorateStreetGrade({group,ground,roofAsphalt,roofPavers,Mesh,Material},plan){
 if(!ground?.isMesh||ground.geometry?.parameters?.width!==1400||ground.geometry?.parameters?.height!==1400||ground.position.x!==0||ground.position.y!==0||ground.position.z!==-120||!near(ground.rotation.x,-Math.PI/2)||ground.rotation.y!==0||ground.rotation.z!==0||ground.scale.toArray().some(v=>!near(v,1))||ground.material?.color?.getHex()!==2498854||!near(ground.material.roughness,.96)||ground.receiveShadow||ground.castShadow||ground.parent!==group)return {status:'fallback',reason:'unapproved original native grade'};
 const resources={materials:[],geometries:[],meshes:[]};let released=false;
 function dispose(abandonGpu=false){if(released)return;released=true;for(const m of resources.meshes)group.remove(m);if(abandonGpu)return;for(const g of resources.geometries)g.dispose();for(const m of resources.materials)m.dispose();} // shared stock textures are never owned/disposed
 try{
  checkPlan(plan);const rr=repeats(roofAsphalt),pr=repeats(roofPavers);if(rr.some(x=>!near(x,5))||pr.some(x=>!near(x,4)))throw Error('unexpected roof repeat');const buckets=Object.fromEntries(BUCKETS.map(k=>[k,bucket()]));
  for(const box of plan.boxes){const k=box.at(-1);const type=k==='base'||k==='sidewalk'?'paver':k;append(buckets[type],box,plan.precinct,type==='asphalt'?rr:type==='paver'?pr:[1,1],type==='asphalt'?4:type==='paver'?4.5:1);}
  const asphalt=cloneSurface(roofAsphalt,.3),paver=cloneSurface(roofPavers,.25),paint=new Material({color:0xffffff,roughness:.95,metalness:0,vertexColors:true});resources.materials.push(asphalt,paver,paint);const mats={original:ground.material,paver,asphalt,paint};
  for(const k of BUCKETS){const b=buckets[k];if(!b.index.length)continue;const geo=createNativeGeometry(ground.geometry,b);resources.geometries.push(geo);const mesh=new Mesh(geo,mats[k]);mesh.name='Street grade / '+k;mesh.receiveShadow=ground.receiveShadow;mesh.castShadow=ground.castShadow;resources.meshes.push(mesh);}
  for(const mesh of resources.meshes)group.add(mesh);group.remove(ground);
  // Atomic commit: original ground is the unique stock per-world plane and
  // its material now belongs exclusively to the outer replacement bucket.
  // Dispose detached unrendered original geometry immediately; transfer the
  // existing grade material to this grade owner until course retirement.
  resources.materials.push(ground.material);
  try { ground.geometry.dispose(); } catch { /* committed ownership cannot roll back */ }
  return {status:'applied',dispose,resources,buckets};
 }catch(e){dispose();if(!group.children.includes(ground))group.add(ground);return {status:'fallback',reason:String(e.message)}}
}

// Native world rebuild detaches its old group. Retire our owned meshes exactly
// once after the next actual grade is submitted. The original roof texture
// templates are shared with gameplay, and are never disposed by this owner.
export function createStreetGradeController(env,{isTerminal=()=>false}={}){
 let state={status:'idle',builds:0,triangles:0,meshObjects:0,logicalBytes:0,sharedNativeMaps:0},previous=null,hook=null,closed=false;
 function getState(){return {...state};}
 function dispose(abandonGpu=false){if(closed)return;closed=true;if(hook&&env[STREET_HOOK]===hook)delete env[STREET_HOOK];env.removeEventListener?.('pagehide',onHide);previous?.dispose(abandonGpu);previous=hook=null;}
 function onHide(e){if(!e.persisted)dispose(isTerminal());}
 function install(){if(closed||hook||env[STREET_HOOK]!==undefined){if(!closed&&!hook)state={...state,status:'fallback',reason:'hook occupied'};return false;}
  hook=args=>{if(closed||isTerminal())return;previous?.dispose();previous=null;const result=decorateStreetGrade(args,STREET_PLAN);
   if(result.status!=='applied'){state={status:'fallback',reason:result.reason,builds:state.builds,triangles:0,meshObjects:0,logicalBytes:0,sharedNativeMaps:0};return;}
   previous=result;const meshes=result.resources.meshes;const logicalBytes=meshes.reduce((n,m)=>n+Object.values(m.geometry.attributes).reduce((s,a)=>s+a.array.byteLength,0)+m.geometry.index.array.byteLength,0);
   const find=k=>meshes.find(m=>m.name==='Street grade / '+k),same=(mesh,mat)=>['map','normalMap','roughnessMap'].filter(k=>mesh?.material[k]&&mesh.material[k]===mat[k]).length;
   state={status:'applied',builds:state.builds+1,triangles:meshes.reduce((n,m)=>n+m.geometry.index.count/3,0),meshObjects:meshes.length,logicalBytes,sharedNativeMaps:same(find('asphalt'),args.roofAsphalt)+same(find('paver'),args.roofPavers),packedNativeRoughness:[find('asphalt')?.material.roughnessMap,find('paver')?.material.roughnessMap].filter(t=>t?.isDataTexture).length};
  };
  env[STREET_HOOK]=hook;env.addEventListener?.('pagehide',onHide);state={...state,status:'ready'};return true;
 }
 return {install,dispose,getState};
}
let controller;
export function installStreetGrade(isTerminal){controller??=createStreetGradeController(globalThis,{isTerminal});return controller.install();}
export function disposeStreetGrade(){controller?.dispose();}
export function getStreetGradeState(){return controller?.getState()??{status:'idle',builds:0};}
