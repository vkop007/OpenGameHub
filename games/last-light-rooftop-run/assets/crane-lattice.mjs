// Exact CC0 Tevy v2 derivative, normalized to four original decorative crane
// envelopes. Native world owns its original mesh objects, pivot and route.
// A single optional decoded source is reused, never collidable.
export const CRANE_HOOK='__OGH_CRANE_LATTICE_1_17';
export const CRANE_ASSET='./assets/models/tower_crane/tower-crane-native-envelope-lod2.glb';
export const CRANE_BYTES=634932;
export const CLOSE_CRANES=Object.freeze([[-22,62,-176,.55],[-14,58,-140,.25],[-16,68,-156,.35],[18,72,-172,-.55]].map(Object.freeze));
const KEY='tower-crane_body2', close=(a,b)=>Math.abs(a-b)<1e-6;
const same=(v,a)=>v&&v.toArray().length===a.length&&v.toArray().every((n,i)=>close(n,a[i]));
const exactPose=p=>Array.isArray(p)&&CLOSE_CRANES.some(q=>q.every((n,i)=>p[i]===n)&&p.length===q.length);
const identity=o=>same(o.position,[0,0,0])&&same(o.scale,[1,1,1])&&Math.abs(o.quaternion.x)<1e-6&&Math.abs(o.quaternion.y)<1e-6&&Math.abs(o.quaternion.z)<1e-6&&close(o.quaternion.w,1);
const imageSize=(t,w,h)=>t?.isTexture&&t.image?.width===w&&t.image?.height===h&&!t.flipY;
function validateMesh(o,name,count,tri,bounds) {
  if(!o?.isMesh||o.name!==name||o.children.length||!identity(o)||!o.geometry?.isBufferGeometry)return false;
  const g=o.geometry,attr=g.attributes;
  if(attr.position?.count!==count||attr.normal?.count!==count||attr.uv?.count!==count||g.index?.count!==tri*3||g.groups.length||attr.position.itemSize!==3||attr.normal.itemSize!==3||attr.uv.itemSize!==2)return false;
  g.computeBoundingBox();const box=g.boundingBox,actual=[...box.min.toArray(),...box.max.toArray()];
  return actual.every((n,i)=>Number.isFinite(n)&&close(n,bounds[i]));
}
export function validateCraneSource(gltf){
  const scene=gltf?.scene;if(!scene?.isGroup||scene.children.length!==2||gltf.animations?.length||!identity(scene))return null;
  const [mast,jib]=scene.children;
  if(!validateMesh(mast,'CraneFixedMastNormalized',6448,3256,[-.9888807535,0,-.9888807535,.9888807535,1,.9888807535])||!validateMesh(jib,'CraneSlewingLattice',7312,3692,[-.9838234186,.00108245818,-30,.9836000204,1.75,8]))return null;
  const m=mast.material; if(m!==jib.material||!m?.isMeshStandardMaterial||m.name!==KEY||m.side!==2||m.transparent||m.alphaTest!==0||m.metalness!==0||!close(m.roughness,1)||!same(m.color,[1,1,1])||!imageSize(m.map,512,512)||!imageSize(m.roughnessMap,256,256)||m.roughnessMap!==m.metalnessMap||m.map.colorSpace!=='srgb'||m.roughnessMap.colorSpace!=='')return null;
  return {mast,jib,material:m};
}
// On terminal pagehide the dying document owns GPU reclamation; do not dispatch
// stale native disposal listeners into a restored WebGL context.
function disposeSource(gltf,abandonGpu=false){const geometries=new Set(),materials=new Set(),textures=new Set();gltf?.scene?.traverse?.(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});if(!abandonGpu){for(const x of geometries)x.dispose();for(const x of materials)x.dispose();}for(const x of textures){if(!abandonGpu)x.dispose();x.image?.close?.();}}
function stockBox(o,s){const a=o.geometry?.parameters;return o.isMesh===true&&a&&close(a.width,s[0])&&close(a.height,s[1])&&close(a.depth,s[2])&&same(o.scale,[1,1,1]);}
export function applyCraneLattice({pose,mast,jib,source}){
  if(!source||!exactPose(pose))return false;
  const [x,h,z,yaw]=pose, pivot=jib?.parent;
  if(!mast||!jib||!pivot?.isGroup||!same(pivot.position,[x,h,z])||!close(pivot.rotation.y,yaw)||!same(mast.position,[x,h/2,z])||!same(jib.position,[0,.9,-11])||!stockBox(mast,[2.2,h,2.2])||!stockBox(jib,[2,1.8,38])||mast.material!==jib.material)return false;
  const before={mg:mast.geometry,jg:jib.geometry,material:mast.material,mp:mast.position.clone(),ms:mast.scale.clone(),jp:jib.position.clone(),js:jib.scale.clone()};
  try{mast.geometry=source.mast.geometry;jib.geometry=source.jib.geometry;mast.material=jib.material=source.material;mast.position.set(x,0,z);mast.scale.set(1,h,1);jib.position.set(0,0,0);}
  catch{mast.geometry=before.mg;jib.geometry=before.jg;mast.material=jib.material=before.material;mast.position.copy(before.mp);mast.scale.copy(before.ms);jib.position.copy(before.jp);jib.scale.copy(before.js);return false;}
  // Original native boxes/material created solely for this decorative crane.
  // They have not yet been rendered. The shared CC0 source is never disposed
  // when switching courses; native world.clear merely detaches old groups.
  for(const v of [before.mg,before.jg,before.material])try{v.dispose();}catch{}
  return true;
}
export function createCraneController(env=globalThis,{timeoutMs=10000,isTerminal=()=>false}={}){
  let state='idle',source=null,decoded=null,installed=false,disposed=false,preparation=null,controller=null;const records=new Map();
  const hook=asyncOrPlacement=>asyncOrPlacement?.phase==='prepare'?prepare(asyncOrPlacement.loader):place(asyncOrPlacement);
  function prepare(loader){
    if(preparation)return preparation;
    if(disposed||!loader?.parseAsync||!env.fetch)return Promise.resolve(false);
    state='loading';controller=new AbortController();let timer;
    const load=(async()=>{const rsp=await env.fetch(CRANE_ASSET,{signal:controller.signal});if(!rsp.ok)throw Error('asset response');const bytes=await rsp.arrayBuffer();if(bytes.byteLength!==CRANE_BYTES)throw Error('asset size');const gltf=await loader.parseAsync(bytes,'');if(state!=='loading'||disposed){disposeSource(gltf);return false;}const valid=validateCraneSource(gltf);if(!valid){disposeSource(gltf);throw Error('source validation');}decoded=gltf;source=valid;state='ready';return true;})();
    preparation=Promise.race([load,new Promise(resolve=>{timer=setTimeout(()=>{if(state==='loading')state='fallback';controller.abort();resolve(false);},timeoutMs);})]).catch(()=>{if(state==='loading')state='fallback';return false;}).finally(()=>clearTimeout(timer));
    return preparation;
  }
  function place(args){if(disposed||state!=='ready'||!args||args.phase!=='placement'||!exactPose(args.pose))return false;const applied=applyCraneLattice({...args,source});if(applied)records.set(args.pose.join(','),{pose:[...args.pose],applied,mastTriangles:3256,jibTriangles:3692,sourceShared:args.mast.geometry===source.mast.geometry&&args.jib.geometry===source.jib.geometry&&args.mast.material===source.material&&args.jib.material===source.material});return applied;}
  function pagehide(e){if(!e.persisted)dispose(isTerminal());}
  function install(){if(disposed||env[CRANE_HOOK])return false;env[CRANE_HOOK]=hook;installed=true;env.addEventListener?.('pagehide',pagehide);return true;}
  function dispose(abandonGpu=false){if(disposed)return;disposed=true;controller?.abort();if(installed&&env[CRANE_HOOK]===hook)delete env[CRANE_HOOK];env.removeEventListener?.('pagehide',pagehide);if(decoded)disposeSource(decoded,abandonGpu);decoded=source=null;state='disposed';records.clear();}
  function getState(){return {status:state,appliedCount:records.size,records:[...records.values()].map(r=>({...r,pose:[...r.pose]}))};}
  return {install,dispose,getState};
}
let controller;
export function installCraneLattice(isTerminal){controller??=createCraneController(globalThis,{isTerminal});return controller.install();}
export function disposeCraneLattice(){controller?.dispose();}
export function getCraneLatticeState(){return controller?.getState()??{status:'idle',appliedCount:0,records:[]};}
