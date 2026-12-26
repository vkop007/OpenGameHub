// Fix one existing CC0 source interpretation: Fern 02 is a 2×2 showcase
// of four separately authored ferns, not a four-plant prop. Choose one
// original mesh at each already-authored noncollidable decorative placement.
// No asset bytes, source geometry/material, parent pose, route or physics edit.
export const FERN_HOOK='__OGH_FERN_VARIANT_1_14';
const FOOTPRINT=.9;
const VARIANTS=Object.freeze({
  fern_02_a:Object.freeze({positions:544,indices:2352,grid:[0,0,1.0000001192092896]}),
  fern_02_b:Object.freeze({positions:1660,indices:7152,grid:[0,0,0]}),
  fern_02_c:Object.freeze({positions:1568,indices:6744,grid:[1.0000009536743164,0,0]}),
  fern_02_d:Object.freeze({positions:565,indices:2448,grid:[1,0,0.9999995827674866]})
});
const NAMES=Object.freeze(Object.keys(VARIANTS));
// Exact existing authored noncollidable plant placements (x,y,z,yaw,scale)
// across all three courses. Unrecognized placements keep original native clone.
export const FERN_PLACEMENTS=Object.freeze([
 [6.2,30.7,3.5,.5,1.15],[6.2,30.7,-3.5,2.1,1.05],[-4.2,34.2,-121.5,.3,1.2],[2.8,34.2,-121.5,1.9,1.15],[-5.8,56,-236.5,.7,1.3],[5.8,56,-236.5,2.4,1.3],
 [-6.8,36,-18,.6,1.25],[6.8,36,-18,2.2,1.25],[-4.2,44,-208,.9,1.2],[4.2,44,-208,2.1,1.2],[-5.8,68,-280.5,.7,1.3],[5.8,68,-280.5,2.4,1.3],
 [-6.8,54,4,.4,1.3],[6.8,54,4,2.2,1.3],[-6,82,-348.5,.7,1.35],[6,82,-348.5,2.4,1.35]
].map(Object.freeze));
const placementKey=a=>a.join('|'),PLACEMENTS=new Set(FERN_PLACEMENTS.map(placementKey));
const close=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1e-6;
const matches=(v,a)=>v&&[v.x,v.y,v.z].every((x,i)=>close(x,a[i]));
export function variantForPlacement(args){
 if(!Array.isArray(args)||args.length!==5||!args.every(Number.isFinite)||!PLACEMENTS.has(placementKey(args)))return null;
 let h=0x811c9dc5;for(const n of args){h=Math.imul(h^(Math.round(n*100)|0),0x01000193);h^=h>>>13;}h=Math.imul(h^(h>>>16),0x85ebca6b);return NAMES[(h>>>0)%NAMES.length];
}
function sourceMatches(scene){
 if(!scene?.isGroup||scene.children.length!==4||new Set(scene.children.map(m=>m.name)).size!==4)return false;
 return scene.children.every(m=>{
  const v=VARIANTS[m.name],g=m.geometry,p=g?.getAttribute?.('position'),n=g?.getAttribute?.('normal'),u=g?.getAttribute?.('uv'),idx=g?.getIndex?.(),mat=m.material;
  return !!v&&m.isMesh&&!m.isSkinnedMesh&&!m.isInstancedMesh&&m.children.length===0&&!m.morphTargetInfluences&&p?.count===v.positions&&p.itemSize===3&&n?.count===v.positions&&u?.count===v.positions&&idx?.count===v.indices&&matches(m.position,v.grid)&&matches(m.scale,[1,1,1])&&matches(m.rotation,[0,0,0])&&mat?.isMeshStandardMaterial&&mat.name==='fern_02'&&mat.alphaTest===.5&&mat.transparent===false&&mat.side===2&&!!mat.map&&!!mat.normalMap&&!!mat.roughnessMap&&m.castShadow===true&&m.receiveShadow===true;
 });
}
export function applyFernVariant({key,model,x,y,z,yaw,scale,collidable,Box3,Vector3}){
 const pose=[x,y,z,yaw,scale],name=variantForPlacement(pose);const reject=reason=>({applied:false,reason,pose});
 if(key!=='prop_plant'||collidable!==false||!name)return reject('unapproved noncollidable placement');
 if(typeof Box3!=='function'||typeof Vector3!=='function'||!model?.isGroup||model.name!=='prop_plant'||model.children.length!==1)return reject('unexpected original model group');
 const original=model.children[0];if(!sourceMatches(original))return reject('unexpected authored fern showcase');
 let mesh=null;try{
  const source=original.children.find(m=>m.name===name);mesh=source.clone(true);
  if(mesh.geometry!==source.geometry||mesh.material!==source.material)throw Error('native source references changed');
  // The source nodes have identity rotation/scale and only display-sheet
  // translation. Remove that showcase offset; keep exact fern geometry.
  mesh.position.set(0,0,0);mesh.scale.setScalar(1);mesh.updateMatrixWorld(true);
  const raw=new Box3().setFromObject(mesh,true),size=raw.getSize(new Vector3()),factor=FOOTPRINT/Math.max(size.x,size.z);
  if(!Number.isFinite(factor)||factor<=0||!Number.isFinite(size.y)||size.y<=0)throw Error('invalid source bounds');
  mesh.scale.setScalar(factor);mesh.updateMatrixWorld(true);
  const scaled=new Box3().setFromObject(mesh,true),center=scaled.getCenter(new Vector3());mesh.position.set(-center.x,-scaled.min.y,-center.z);mesh.updateMatrixWorld(true);
  const exact=new Box3().setFromObject(mesh,true),corrected=exact.getSize(new Vector3());
  if(!close(Math.max(corrected.x,corrected.z),FOOTPRINT)||!close(exact.min.y,0)||corrected.y<=0||!close(exact.getCenter(new Vector3()).x,0)||!close(exact.getCenter(new Vector3()).z,0)||mesh.castShadow!==source.castShadow||mesh.receiveShadow!==source.receiveShadow)throw Error('unexpected corrected bounds');
  // Atomic visual-only replacement of this freshly cloned decorative group.
  // Original source template/mesh/material are not disposed or altered.
  model.add(mesh);model.remove(original);
  if(model.children.length!==1||model.children[0]!==mesh)throw Error('native clone replacement failed');
  return {applied:true,pose,name,factor,localSize:[corrected.x,corrected.y,corrected.z],sourceTriangles:source.geometry.index.count/3,sourceShared:true};
 }catch(e){if(mesh?.parent===model)try{model.remove(mesh)}catch{}if(original.parent!==model)try{model.add(original)}catch{}return reject(String(e?.message||e).slice(0,120));}
}
export function createFernController(env=globalThis){
 const results=new Map();let hook=null,closed=false;
 const onHide=e=>{if(!e.persisted)dispose()};
 const getState=()=>{const records=[...results.values()].map(r=>({...r,pose:[...r.pose],...(r.localSize?{localSize:[...r.localSize]}:{})}));return {status:closed?'closed':hook?'installed':'inactive',observed:records.length,appliedCount:records.filter(r=>r.applied).length,records};};
 function dispose(){closed=true;if(hook&&env[FERN_HOOK]===hook)delete env[FERN_HOOK];env.removeEventListener?.('pagehide',onHide);hook=null;}
 function install(){if(closed||hook||env[FERN_HOOK]!==undefined)return getState();hook=args=>{if(closed||args?.key!=='prop_plant')return;const r=applyFernVariant(args);results.set(placementKey(r.pose),r);};try{env[FERN_HOOK]=hook;if(env[FERN_HOOK]!==hook)throw Error('hook unavailable');env.addEventListener?.('pagehide',onHide);}catch{if(env[FERN_HOOK]===hook)delete env[FERN_HOOK];hook=null;}return getState();}
 return {install,getState,dispose};
}
const controller=typeof window==='undefined'?null:createFernController(window);
export const installFernVariants=()=>controller?.install();
export const getFernVariantState=()=>controller?.getState()??{status:'inactive',observed:0,appliedCount:0,records:[]};
export const disposeFernVariants=()=>controller?.dispose();
