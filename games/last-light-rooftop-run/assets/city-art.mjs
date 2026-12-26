// Authentic city backdrop art for the supplied native renderer. One exact
// hook invokes this module only for original non-collidable skyline towers.
// No player, route, collision, checkpoints, physics or other geometry edits.
import {CITY_STYLES} from './city-art-assets.mjs';
import {verifySkylineBytes} from './scene-profile.mjs';
import {decorateRouteWalls} from './route-walls.mjs';
import {FAR_DISTRICT} from './far-district-plan.mjs';
export const CITY_HOOK='__OGH_CITY_ART_1_9';
export const FLOOR_METRES=3.2;
const bucket=()=>({position:[],normal:[],uv:[],color:[],index:[]});
const hash=(...values)=>{let n=0x811c9dc5;for(const x of values){n=Math.imul(n^(Math.round(x*100)|0),0x01000193);n^=n>>>13}n=Math.imul(n^(n>>>16),0x7feb352d);return (n^(n>>>15))>>>0};
const fraction=n=>(n>>>0)/4294967296;
const extent=m=>[Math.hypot(m[0],m[1],m[2]),Math.hypot(m[4],m[5],m[6]),Math.hypot(m[8],m[9],m[10])];
const sourceStyle=(kind,seed)=>kind==='concrete'?'masonry':seed%3===0?'curtain':'modern';
export function floorCount(height){return Math.max(1,Math.round(height/FLOOR_METRES));}
export function facadeRepeat(width,height,style){return [Math.max(1,Math.round(width/style.bayM))/style.columns,floorCount(height)/style.rows];}
function attr3(a,i){return [a.getX(i),a.getY(i),a.getZ(i)];}
function geometryInfo(geometry){
 const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal'),u=geometry.getAttribute('uv'),idx=geometry.getIndex();
 if(p?.count!==24||n?.count!==24||u?.count!==24||idx?.count!==36||geometry.groups.length!==6||geometry.groups.some(g=>g.count!==6))throw Error('unsupported original skyline cube shape');
 const faces=geometry.groups.map((g,i)=>({id:i,indices:Array.from(idx.array.slice(g.start,g.start+g.count)),normal:attr3(n,idx.array[g.start])}));
 return {p,n,u,faces,geometry};
}
function worldPosition(m,v){return [m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12],m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]];}
function worldNormal(m,n,span){
 // Inverse-transpose of orthogonal rotated/nonuniform scaled instance axes.
 const q=[n[0]/(span[0]*span[0]),n[1]/(span[1]*span[1]),n[2]/(span[2]*span[2])];
 const v=[m[0]*q[0]+m[4]*q[1]+m[8]*q[2],m[1]*q[0]+m[5]*q[1]+m[9]*q[2],m[2]*q[0]+m[6]*q[1]+m[10]*q[2]],l=Math.hypot(...v);return v.map(x=>x/l);
}
function expand(bounds,p){for(let i=0;i<3;i++){bounds.min[i]=Math.min(bounds.min[i],p[i]);bounds.max[i]=Math.max(bounds.max[i],p[i]);}}
function emptyBounds(){return {min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};}
function appendBox(plan,geo,m,color,styleId,seed,{base=false,metal=false}={}){
 const span=extent(m);if(span.some(x=>!Number.isFinite(x)||x<=0))throw Error('invalid original tower transform');
 const ranges=[],bounds=emptyBounds(),style=CITY_STYLES[styleId];
 for(const f of geo.faces){
  const [nx,ny,nz]=f.normal,horizontal=Math.abs(ny)>.5;
  const key=metal?'roofMetal':horizontal?'roof':styleId,b=plan.buckets[key];const start=b.position.length/3;
  const faceWidth=Math.abs(nx)>.5?span[2]:span[0],faceHeight=horizontal?span[2]:span[1];
  const repeat=metal||horizontal?[faceWidth/(metal?3:4),faceHeight/(metal?3:4)]:facadeRepeat(faceWidth,span[1],style);
  // Whole-window/floor shifts keep source map channels registered and
  // floor-to-roof boundaries aligned, but break identical occupancy repetition.
  const uOff=metal||horizontal?fraction(hash(seed,f.id,51)):((hash(seed,f.id,52)%style.columns)/style.columns);
  const vOff=metal||horizontal?fraction(hash(seed,53)):((hash(seed,54)%style.rows)/style.rows);
  const seen=new Map();
  for(const index of f.indices){let dest=seen.get(index);if(dest===undefined){
   dest=b.position.length/3;seen.set(index,dest);const xyz=worldPosition(m,attr3(geo.p,index)),norm=worldNormal(m,attr3(geo.n,index),span);if(base)expand(bounds,xyz);
   b.position.push(...xyz);b.normal.push(...norm);b.uv.push(geo.u.getX(index)*repeat[0]+uOff,geo.u.getY(index)*repeat[1]+vOff);b.color.push(...color);
  }b.index.push(dest);}
  if(base)ranges.push({key,start,end:b.position.length/3,sourceIndices:[...seen.keys()]});
 }
 return {bounds,ranges};
}
// Inset decoration rotated in the exact original footprint and based on
// original matrix top. Original tower remains geometrically unchanged.
function inset(parent,w,h,d,ox=0,oz=0){
 const [pw,ph,pd]=extent(parent);
 if(Math.abs(ox)+w*.5>pw*.5+1e-6||Math.abs(oz)+d*.5>pd*.5+1e-6)throw Error('decorative footprint exceeded');
 const X=[parent[0]/pw,parent[1]/pw,parent[2]/pw],A=[parent[4]/ph,parent[5]/ph,parent[6]/ph],Z=[parent[8]/pd,parent[9]/pd,parent[10]/pd];
 const cy=ph*.5+h*.5+.001, pos=[0,1,2].map(i=>parent[12+i]+X[i]*ox+A[i]*cy+Z[i]*oz);
 return [...X.map(x=>x*w),0,...A.map(x=>x*h),0,...Z.map(x=>x*d),0,...pos,1];
}
function originalColor(mesh,i){const a=mesh.instanceColor?.array;return a?[a[i*3],a[i*3+1],a[i*3+2]]:[1,1,1]}
export function buildCityPlan(concrete,glass){
 const g=geometryInfo(concrete.geometry),c=geometryInfo(glass.geometry);
 const plan={buckets:{modern:bucket(),masonry:bucket(),curtain:bucket(),roof:bucket(),roofMetal:bucket()},baseRecords:[],summary:{baseTowers:0,baseTriangles:0,decorativeSetbacks:0,mechanicalPenthouses:0,rooftopUnits:0,styles:{modern:0,masonry:0,curtain:0},floorCountMin:Infinity,floorCountMax:0,actualFloorMetresMin:Infinity,actualFloorMetresMax:0,footprintViolations:0,baseBounds:emptyBounds()}};
 for(const [kind,mesh,geo] of [['concrete',concrete,g],['glass',glass,c]]){
  const matrices=mesh.instanceMatrix.array;
  for(let i=0;i<mesh.count;i++){
   const m=Array.from(matrices.slice(i*16,i*16+16)),[w,h,d]=extent(m),seed=hash(m[12],m[14],h),style=sourceStyle(kind,seed),color=originalColor(mesh,i),floors=floorCount(h);
   const rec=appendBox(plan,geo,m,color,style,seed,{base:true});
   plan.baseRecords.push({kind,index:i,style,floors,matrix:m,color,ranges:rec.ranges,bounds:rec.bounds});
   const s=plan.summary;s.baseTowers++;s.baseTriangles+=12;s.styles[style]++;s.floorCountMin=Math.min(s.floorCountMin,floors);s.floorCountMax=Math.max(s.floorCountMax,floors);s.actualFloorMetresMin=Math.min(s.actualFloorMetresMin,h/floors);s.actualFloorMetresMax=Math.max(s.actualFloorMetresMax,h/floors);
   expand(s.baseBounds,rec.bounds.min);expand(s.baseBounds,rec.bounds.max);
   // Modest architectural setbacks on taller towers; narrower upper
   // footprint, whole real floor increments, existing warning lights retained.
   if(h>=66&&hash(seed,1)%100<67){
    const capW=w*(.61+.15*fraction(hash(seed,2))),capD=d*(.61+.14*fraction(hash(seed,3))),capH=FLOOR_METRES*(1+(hash(seed,4)%2));
    const cap=inset(m,capW,capH,capD,w*(fraction(hash(seed,5))-.5)*.12,d*(fraction(hash(seed,6))-.5)*.10);
    appendBox(plan,geo,cap,color,style,hash(seed,7));s.decorativeSetbacks++;
    if(h>=105&&hash(seed,8)%100<45){const second=inset(cap,capW*.68,FLOOR_METRES,capD*.70);appendBox(plan,geo,second,color,style,hash(seed,9));s.decorativeSetbacks++}
   }else if(h>=35&&h<83&&hash(seed,10)%100<52){
    const cap=inset(m,w*(.34+.12*fraction(hash(seed,11))),2.5+1.2*fraction(hash(seed,12)),d*(.33+.12*fraction(hash(seed,13))),w*.11,-d*.08);
    appendBox(plan,geo,cap,[1,1,1],style,hash(seed,14),{metal:true});s.mechanicalPenthouses++;
    if(hash(seed,15)%100<50){const unit=inset(m,Math.min(3.2,w*.14),1.15,Math.min(3.3,d*.15),-w*.30,d*.27);appendBox(plan,geo,unit,[1,1,1],style,hash(seed,16),{metal:true});s.rooftopUnits++}
   }else if(h<66&&hash(seed,17)%100<28){const unit=inset(m,Math.min(3.5,w*.18),1.35,Math.min(3.6,d*.20),w*.22,-d*.23);appendBox(plan,geo,unit,[1,1,1],style,hash(seed,18),{metal:true});s.rooftopUnits++}
  }
 }
 const s=plan.summary;s.totalTriangles=Object.values(plan.buckets).reduce((n,b)=>n+b.index.length/3,0);s.drawBatches=Object.values(plan.buckets).filter(b=>b.index.length).length;
 s.geometryBytes=Object.values(plan.buckets).reduce((n,b)=>n+4*(b.position.length+b.normal.length+b.uv.length+b.color.length)+2*b.index.length,0);
 if(s.baseTowers!==concrete.count+glass.count||s.totalTriangles!==s.baseTriangles+12*(s.decorativeSetbacks+s.mechanicalPenthouses+s.rooftopUnits))throw Error('original skyline base count mismatch');
 return plan;
}
// Far-only architecture uses the exact original city cube and existing five
// material buckets. Build into detached arrays, then commit only on full validation.
// Preserve original base records, decoration arrays and their published summary.
function cityFingerprint(records){
 let hash=0x811c9dc5;const s=JSON.stringify(records.map(r=>[r.kind,r.index,r.matrix,r.color]));
 for(let i=0;i<s.length;i++)hash=Math.imul(hash^s.charCodeAt(i),0x01000193);return hash>>>0;
}
function addFarDistrict(plan,concrete){
 const fallback={status:'fallback',buildings:0,addedTriangles:0,addedGeometryBytes:0};
 try{
  if(plan.summary.baseTowers!==159||plan.summary.totalTriangles!==3264||plan.summary.drawBatches!==5||cityFingerprint(plan.baseRecords)!==0x16499c20)throw Error('unrecognized original city layout');
  const geo=geometryInfo(concrete.geometry),extra={buckets:Object.fromEntries(Object.keys(plan.buckets).map(k=>[k,bucket()]))};
  const rects=plan.baseRecords.map(r=>[r.bounds.min[0],r.bounds.min[2],r.bounds.max[0],r.bounds.max[2]]),placed=[],ids=new Set();let setbacks=0;
  const gap=(a,b)=>Math.hypot(Math.max(a[0]-b[2],b[0]-a[2],0),Math.max(a[1]-b[3],b[1]-a[3],0));
  for(const [id,x,z,w,h,d,style,r,g,b,cap] of FAR_DISTRICT){
   const rect=[x-w/2,z-d/2,x+w/2,z+d/2],color=[r,g,b];
   if(ids.has(id)||![x,z,w,h,d,...color].every(Number.isFinite)||w<=0||h<=0||d<=0||color.some(v=>v<0||v>1)||!CITY_STYLES[style]||typeof cap!=='boolean')throw Error('invalid far district record');
   if(rect[0]<-700||rect[2]>700||rect[1]<-820||rect[3]>580||!(rect[2]<=-215||rect[3]<=-470)||rects.some(v=>gap(rect,v)<8)||placed.some(v=>gap(rect,v)<12))throw Error('far district footprint unsafe');
   const m=[w,0,0,0,0,h,0,0,0,0,d,0,x,h/2,z,1],seed=hash(x,z,h);
   appendBox(extra,geo,m,color,style,seed);if(cap){appendBox(extra,geo,inset(m,w*.67,FLOOR_METRES,d*.72),color,style,hash(seed,7));setbacks++;}
   placed.push(rect);ids.add(id);
  }
  const totals={triangles:0,bytes:0,vertices:0};
  const combined={};
  for(const [key,old] of Object.entries(plan.buckets)){
   const b=extra.buckets[key],offset=old.position.length/3,vertices=b.position.length/3;
   if(!old.index.length||offset+vertices>65535||b.index.some(i=>!Number.isInteger(i)||i<0||i>=vertices))throw Error('unexpected far geometry budget');
   totals.triangles+=b.index.length/3;totals.vertices+=vertices;totals.bytes+=4*(b.position.length+b.normal.length+b.uv.length+b.color.length)+2*b.index.length;
   combined[key]={position:old.position.concat(b.position),normal:old.normal.concat(b.normal),uv:old.uv.concat(b.uv),color:old.color.concat(b.color),index:old.index.concat(b.index.map(i=>i+offset))};
  }
  if(placed.length!==24||setbacks!==9||totals.triangles!==396||totals.vertices!==792||totals.bytes!==37224)throw Error('unexpected far district budget');
  plan.buckets=combined;
  return {status:'applied',buildings:placed.length,setbacks,addedTriangles:totals.triangles,addedVertices:totals.vertices,addedGeometryBytes:totals.bytes,combinedTriangles:plan.summary.totalTriangles+totals.triangles,combinedGeometryBytes:plan.summary.geometryBytes+totals.bytes,addedMeshBuckets:0,addedMaterials:0,addedTextures:0};
 }catch(error){return {...fallback,reason:String(error?.message||'far district unavailable')};}
}
function nativeGeometry(source,b){
 const g=source.clone(),attr=source.getAttribute('position').constructor,idx=source.getIndex().constructor;
 g.setAttribute('position',new attr(new Float32Array(b.position),3));g.setAttribute('normal',new attr(new Float32Array(b.normal),3));g.setAttribute('uv',new attr(new Float32Array(b.uv),2));g.setAttribute('color',new attr(new Float32Array(b.color),3));
 if(b.position.length/3>65535)throw Error('unexpected skyline index budget');g.setIndex(new idx(new Uint16Array(b.index),1));g.clearGroups();g.computeBoundingBox();g.computeBoundingSphere();return g;
}
function makeTexture(nativeReference,image,srgb){
 if(!nativeReference||!image||image.width!==512||image.height!==512)throw Error('invalid native facade texture input');
 const t=new nativeReference.constructor(image);t.wrapS=nativeReference.wrapS;t.wrapT=nativeReference.wrapT;t.minFilter=nativeReference.minFilter;t.magFilter=nativeReference.magFilter;t.anisotropy=Math.min(8,nativeReference.anisotropy||1);t.colorSpace=srgb?nativeReference.colorSpace:'';t.flipY=nativeReference.flipY;t.repeat.set(1,1);t.offset.set(0,0);t.needsUpdate=true;return t;
}
function facadeMaterial(original,images,style,resources){
 const mat=original.clone(),ref=original.map;if(!ref)throw Error('missing native facade material');resources.materials.push(mat);
 function tex(role,srgb){const t=makeTexture(ref,images[role],srgb);resources.textures.push(t);return t;}
 mat.map=tex('color',true);const arm=tex('arm',false);mat.aoMap=arm;mat.roughnessMap=arm;mat.metalnessMap=arm;mat.aoMapIntensity=1;mat.roughness=1;mat.metalness=1;mat.normalMap=tex('normal',false);mat.normalScale.set(style.normalStrength,style.normalStrength);
 mat.emissiveMap=images.emission?tex('emission',true):null;mat.emissive.setHex(images.emission?0xffffff:0);mat.emissiveIntensity=style.emissiveIntensity;mat.envMapIntensity=style.envMapIntensity;mat.color.setHex(0xffffff);mat.vertexColors=true;mat.needsUpdate=true;return mat;
}
function surfaceMaterial(source,resources){
 const m=source.clone();resources.materials.push(m);m.vertexColors=false;
 for(const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap'])if(m[k]){const t=m[k].clone();t.repeat.set(1,1);t.offset.set(0,0);t.needsUpdate=true;m[k]=t;resources.textures.push(t);}
 m.needsUpdate=true;return m;
}
export function decorateNativeSkyline({group,concrete,glass,roofMaterial,metalMaterial,Mesh},images){
 const plan=buildCityPlan(concrete,glass),farDistrict=addFarDistrict(plan,concrete),resources={geometries:[],materials:[],textures:[],meshes:[]};let released=false;
 // A terminal pagehide abandons GPU handles with the dying document. A restored
 // context cannot delete the previous generation's native GPU objects.
 function dispose(abandonGpu=false){if(released)return;released=true;for(const mesh of resources.meshes)group.remove(mesh);if(abandonGpu)return;for(const geo of resources.geometries)geo.dispose();for(const mat of resources.materials)mat.dispose();for(const tex of resources.textures)tex.dispose();}
 try{
  for(const [key,b] of Object.entries(plan.buckets))if(b.index.length){
   const mats=key==='roof'?surfaceMaterial(roofMaterial,resources):key==='roofMetal'?surfaceMaterial(metalMaterial,resources):facadeMaterial(key==='masonry'?concrete.material:glass.material,images[key],CITY_STYLES[key],resources);
   const geom=nativeGeometry(concrete.geometry,b);resources.geometries.push(geom);const mesh=new Mesh(geom,mats);mesh.name='City skyline / '+key;mesh.receiveShadow=true;mesh.castShadow=false;resources.meshes.push(mesh);
  }
  // Atomic replacement only after all native geometry/material construction.
  for(const mesh of resources.meshes)group.add(mesh);group.remove(concrete,glass);
  // All new backdrop source materials now exist. Native route bodies are
  // still unrendered and uniquely owned; use existing materials only.
  let routeWalls;
  try{const liveFacades=new Map(resources.meshes.map(mesh=>[mesh.name.split(' / ')[1],mesh.material]));
   routeWalls=decorateRouteWalls({group,concrete,glass},liveFacades);
  }catch(error){routeWalls={status:'fallback',reason:String(error?.message||'native route facade unavailable'),bodies:0};}
  return {summary:plan.summary,dispose,baseRecords:plan.baseRecords,routeWalls,farDistrict};
 }catch(error){dispose();if(!group.children.includes(concrete))group.add(concrete);if(!group.children.includes(glass))group.add(glass);throw error;}
}

// Only fixed local assets; validated before native engine import. No fetch
// interception, no alternative external URLs, original fallback on any miss.
export function createCityArtController(env,{timeoutMs=12000,isTerminal=()=>false}={}){
 let state=Object.freeze({status:'pending',reason:null}),promise=null,previous=null,hook=null,abort=null,closed=false;
 const onPageHide=event=>{if(!event.persisted)dispose(isTerminal())};
 const set=o=>state=Object.freeze({...state,...o});const getState=()=>state;
 function dispose(abandonGpu=false){closed=true;try{abort?.abort()}catch{}if(hook&&env[CITY_HOOK]===hook)delete env[CITY_HOOK];env.removeEventListener?.('pagehide',onPageHide);previous?.dispose(abandonGpu);previous=null;hook=null;}
 async function decode(buffer,signal){
  const url=env.URL.createObjectURL(new env.Blob([buffer],{type:'image/png'})),image=new env.Image();let cancel;
  try{await new Promise((resolve,reject)=>{cancel=()=>{image.onload=null;image.onerror=null;image.src='';reject(Error('city art cancelled'))};if(signal.aborted){cancel();return;}signal.addEventListener('abort',cancel,{once:true});image.onload=resolve;image.onerror=()=>reject(Error('facade image decode failed'));image.src=url});if(image.naturalWidth!==512||image.naturalHeight!==512)throw Error('facade image dimensions');return image;}
  finally{if(cancel)signal.removeEventListener('abort',cancel);image.onload=null;image.onerror=null;env.URL.revokeObjectURL(url);}
 }
 async function prepareImpl(){
  if(closed)return set({status:'fallback',reason:'city art closed'});
  if(typeof env.fetch!=='function'||typeof env.Image!=='function'||typeof env.AbortController!=='function'||!env.URL?.createObjectURL)return set({status:'fallback',reason:'city art preflight unavailable'});
  abort=new env.AbortController();const signal=abort.signal,nativeFetch=env.fetch;let timer;
  async function preload(){const images={};await Promise.all(Object.entries(CITY_STYLES).map(async([key,style])=>{images[key]={};await Promise.all(Object.entries(style.maps).map(async([role,spec])=>{const r=await Reflect.apply(nativeFetch,env,[spec.url,{signal}]);if(!r.ok)throw Error('facade asset unavailable');const bytes=await r.arrayBuffer();if(!(await verifySkylineBytes(bytes,spec,env.crypto)))throw Error('facade asset corrupt');if(signal.aborted)throw Error('city art cancelled');images[key][role]=await decode(bytes,signal)}))}));return images;}
  try{
   const deadline=new Promise((_,reject)=>{timer=env.setTimeout(()=>{abort?.abort();reject(Error('city art preflight timed out'))},timeoutMs)});
   const images=await Promise.race([preload(),deadline]);if(closed)return set({status:'fallback',reason:'city art closed'});
   hook=args=>{
    if(closed)return;previous?.dispose();previous=null;
    try{const result=decorateNativeSkyline(args,images);previous={dispose:result.dispose};set({status:'applied',reason:null,summary:result.summary,routeWalls:result.routeWalls,farDistrict:result.farDistrict});}
    catch{set({status:'fallback',reason:'native city art unavailable'});}
   };
   if(env[CITY_HOOK]){hook=null;return set({status:'fallback',reason:'city art hook already occupied'});}
   env[CITY_HOOK]=hook;if(env[CITY_HOOK]!==hook)throw Error('city art hook unavailable');
   env.addEventListener?.('pagehide',onPageHide);return set({status:'ready',reason:null});
  }catch(error){try{abort?.abort()}catch{}if(hook&&env[CITY_HOOK]===hook)delete env[CITY_HOOK];hook=null;return set({status:'fallback',reason:String(error?.message||'city art unavailable')});}
  finally{env.clearTimeout(timer);abort=null;}
 }
 function prepare(){if(!promise)promise=prepareImpl();return promise;}
 return {prepare,getState,dispose};
}
let terminalCheck=()=>false;
const controller=typeof window==='undefined'?null:createCityArtController(window,{isTerminal:()=>terminalCheck()});
export function prepareCityArt(isTerminal){if(typeof isTerminal==='function')terminalCheck=isTerminal;return controller?.prepare()??Promise.resolve({status:'fallback'});}
export function getCityArtState(){return controller?.getState()??{status:'fallback',reason:'no browser'};}
export function disposeCityArt(){controller?.dispose();}
