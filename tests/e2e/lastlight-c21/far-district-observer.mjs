// Self-contained fixture-only initialization function; serialize with toString.
// No production source changes, no fallback, no actual browser executed here.
export function installFarDistrictObserver({variant,expectedBodies,expectedCamera},env=globalThis){
 const key='__OGH_CITY_ART_1_9',roles=['map','roughnessMap','emissiveMap'];
 const audit={variant,hookAssigned:false,hookObserved:0,hookRestored:false,bodyCount:0,error:null,bodies:[],unchangedOtherCount:0,camera:null,mainDraws:[],cityBuckets:[],cityMainDraws:[],glContextMatched:false};
 const failure=(message)=>{audit.error??=String(message?.message||message);};
 const require=(truth,reason)=>{if(!truth)throw Error(reason);};
 const near=(a,b,e=2e-6)=>typeof a==='number'&&typeof b==='number'&&Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=e;
 const close=(a,b,e=2e-6)=>a.length===b.length&&a.every((x,i)=>near(x,b[i],e));
 const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const vec=o=>o.toArray();
 const sameSource=(m,t)=>m&&t&&m!==t&&roles.every(k=>m[k]?.source&&m[k].source===t[k]?.source);
 const array=g=>Array.from(g.array);
 const triSet=ix=>Array.from({length:ix.length/3},(_,i)=>ix.slice(i*3,i*3+3).join(',')).sort();
 const bounds=(p)=>{const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<p.length;i++) {lo[i%3]=Math.min(lo[i%3],p[i]);hi[i%3]=Math.max(hi[i%3],p[i]);}return [lo,hi];};
 function brief(m){const g=m.geometry;return {position:vec(m.position),rotation:vec(m.rotation),scale:vec(m.scale),visible:m.visible,castShadow:m.castShadow,receiveShadow:m.receiveShadow,geometry:g,material:m.material};}
 function bodyKind(m,concrete,glass){
  if(!m?.isMesh||m.isInstancedMesh||Array.isArray(m.material))return null;
  const a=sameSource(m.material,concrete.material),b=sameSource(m.material,glass.material);
  require(!(a&&b),'ambiguous original facade source identity');return a?'concrete':b?'glass':null;
 }
 let groupRef=null,bodyRefs=[],cityRefs=[],drawRestores=[],mainCamera=null,armed=false,finished=false;
 function before(args){
  require(variant==='baseline'||variant==='candidate','unknown fixture variant');
  const {group,concrete,glass}=args;require(group?.isGroup&&concrete?.isInstancedMesh&&glass?.isInstancedMesh,'actual native city callback shape absent');
  groupRef=group;const pool=group.children.map(mesh=>({mesh,kind:bodyKind(mesh,concrete,glass)})).filter(x=>x.kind);
  require(pool.length===expectedBodies.length,'actual original body count mismatch');const used=new Set();
  const rows=expectedBodies.map(e=>{
   const match=pool.filter(x=>!used.has(x.mesh)&&x.kind===e.kind&&close(vec(x.mesh.position),e.center)&&close([x.mesh.geometry?.parameters?.width,x.mesh.geometry?.parameters?.height,x.mesh.geometry?.parameters?.depth],e.size));require(match.length===1,'actual body identity mismatch '+JSON.stringify(e));const {mesh,kind}=match[0];used.add(mesh);
   const g=mesh.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal'),u=g.getAttribute('uv'),ix=g.getIndex();
   require(p?.count===24&&n?.count===24&&u?.count===24&&ix?.count===36&&g.groups.length===6&&!g.getAttribute('color'),'actual stock body topology mismatch');
   require(mesh.castShadow&&mesh.receiveShadow&&mesh.children.length===0&&close(vec(mesh.rotation).slice(0,3),[0,0,0])&&close(vec(mesh.scale),[1,1,1]),'actual stock transform/shadow mismatch');
   const repeats=[Math.max(1,Math.round(Math.max(e.size[0],e.size[2])/10)),Math.max(2,Math.round(e.size[1]/10))];
   require(roles.every(k=>exact(vec(mesh.material[k].repeat),repeats)),'original texture repeat mismatch');
   return {mesh,kind,expected:e,b:brief(mesh),g,p,n,u,ix,pa:p.array,na:n.array,ua:u.array,ia:ix.array,positions:array(p),normals:array(n),oldUv:array(u),oldIx:array(ix),oldGroups:g.groups.map(x=>({...x})),oldMaterial:mesh.material,oldMap:mesh.material.map,oldRough:mesh.material.roughnessMap,oldEmission:mesh.material.emissiveMap,repeats};
  });
  const others=group.children.filter(m=>!used.has(m)&&m!==concrete&&m!==glass).map(mesh=>({mesh,b:brief(mesh),geometryPosition:mesh.geometry?.getAttribute?.('position'),geometryIndex:mesh.geometry?.getIndex?.()}));
  return {rows,others,args};
 }
 function after(s){
  const facadeMeshes=s.args.group.children.filter(m=>m.name?.startsWith('City skyline / '));
  const materials=new Map(facadeMeshes.map(m=>[m.name.split(' / ')[1],m.material]));
  require(facadeMeshes.length===5,'actual city mesh bucket count mismatch');require(new Set(facadeMeshes.map(m=>m.geometry)).size===5&&new Set(facadeMeshes.map(m=>m.material)).size===5,'actual city geometry/material owner identity mismatch');
  const roles=['map','normalMap','aoMap','roughnessMap','metalnessMap','emissiveMap'];
  audit.cityTextureCount=new Set(facadeMeshes.flatMap(m=>roles.map(k=>m.material[k]).filter(t=>t?.isTexture))).size;
  const binary=a=>{const v=a.array,bytes=new Uint8Array(v.buffer,v.byteOffset,v.byteLength);let raw='';for(let i=0;i<bytes.length;i+=0x8000)raw+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return {length:v.length,base64:btoa(raw)};};
  function texture(t){if(!t)return null;const im=t.image;return {size:[im?.width??0,im?.height??0],format:t.format,type:t.type,colorSpace:t.colorSpace,wrap:[t.wrapS,t.wrapT],filters:[t.minFilter,t.magFilter],anisotropy:t.anisotropy,repeat:vec(t.repeat),offset:vec(t.offset),flipY:t.flipY};}
  function material(m){return {type:m.type,color:m.color.getHex(),emissive:m.emissive.getHex(),emissiveIntensity:m.emissiveIntensity,envMapIntensity:m.envMapIntensity,roughness:m.roughness,metalness:m.metalness,aoMapIntensity:m.aoMapIntensity,normalScale:vec(m.normalScale),vertexColors:m.vertexColors,transparent:m.transparent,opacity:m.opacity,side:m.side,mapRoles:Object.fromEntries(roles.map(k=>[k,texture(m[k])])),sameMapRoles:roles.flatMap((k,i)=>roles.slice(i+1).filter(j=>m[k]&&m[k]===m[j]).map(j=>[k,j]))};}
  for(const mesh of facadeMeshes){
   const key=mesh.name.split(' / ')[1],g=mesh.geometry,m=mesh.material,attrs=Object.fromEntries(['position','normal','uv','color'].map(k=>[k,g.getAttribute(k)])),ix=g.getIndex();
   require(mesh.isMesh&&!mesh.isInstancedMesh&&!Array.isArray(m)&&mesh.receiveShadow&&!mesh.castShadow&&g.groups.length===0&&ix.array instanceof Uint16Array,'actual city bucket shape mismatch');
   require(Object.values(attrs).every(a=>a.array instanceof Float32Array),'actual city vertex buffer type mismatch');
   const data=Object.fromEntries(Object.entries(attrs).map(([k,a])=>[k,binary(a)]));data.index=binary(ix);
   const roofSource=key==='roof'?s.args.roofMaterial:key==='roofMetal'?s.args.metalMaterial:null;if(roofSource)require(roles.every(k=>!roofSource[k]||m[k]?.source===roofSource[k].source),'actual original shared roof texture source changed');
   const receipt={key,sharedRoofSource:!!roofSource,vertexCount:attrs.position.count,triangles:ix.count/3,groups:g.groups.length,geometryData:data,material:material(m),pose:{position:vec(mesh.position),rotation:vec(mesh.rotation),scale:vec(mesh.scale),visible:mesh.visible,receiveShadow:mesh.receiveShadow,castShadow:mesh.castShadow}};
   audit.cityBuckets.push(receipt);cityRefs.push({mesh,g,m,attrs,ix,receipt,material,binary});
   const original=mesh.onBeforeRender;require(typeof original==='function','native city mesh onBeforeRender absent');
   const wrapper=function(renderer,scene,camera,geometry,material,drawGroup){if(armed&&camera===mainCamera){try{const ctx=renderer.getContext(),canvas=env.document.getElementById('game-canvas');require(ctx.canvas===canvas&&ctx===canvas.getContext('webgl2'),'city draw non-game GL');require(geometry===g&&material===m&&drawGroup==null,'actual city bucket draw geometry/material/group mismatch');audit.glContextMatched=true;audit.cityMainDraws.push({key,geometryIdentity:true,materialIdentity:true,group:null});}catch(e){failure(e);}}return Reflect.apply(original,this,arguments);};
   mesh.onBeforeRender=wrapper;drawRestores.push(()=>{if(mesh.onBeforeRender===wrapper)mesh.onBeforeRender=original;else failure('native city observer replaced before restoration');});
  }

  require(materials.has('modern')&&materials.has('masonry')&&materials.has('curtain'),'actual C9 live facade materials missing');
  require(s.others.every(({mesh,b,geometryPosition,geometryIndex})=>s.args.group.children.includes(mesh)&&mesh.geometry===b.geometry&&mesh.material===b.material&&exact(vec(mesh.position),b.position)&&exact(vec(mesh.rotation),b.rotation)&&exact(vec(mesh.scale),b.scale)&&(!mesh.geometry||mesh.geometry.getAttribute('position')===geometryPosition&&mesh.geometry.getIndex()===geometryIndex)),'non-route original sibling changed');
  audit.unchangedOtherCount=s.others.length;
  for(const [bodyIndex,r] of s.rows.entries()){
   const {mesh,g,p,n,u,ix,b,expected:e}=r;
   require(s.args.group.children.includes(mesh)&&mesh.geometry===g&&g.getAttribute('position')===p&&g.getAttribute('normal')===n&&g.getAttribute('uv')===u&&g.getIndex()===ix&&p.array===r.pa&&n.array===r.na&&u.array===r.ua&&ix.array===r.ia,'native body geometry/attribute/buffer identity changed');
   require(exact(array(p),r.positions)&&exact(array(n),r.normals)&&exact(vec(mesh.position),b.position)&&exact(vec(mesh.rotation),b.rotation)&&exact(vec(mesh.scale),b.scale)&&mesh.visible===b.visible&&mesh.castShadow===b.castShadow&&mesh.receiveShadow===b.receiveShadow,'native body pose/vertices/normals/shadow changed');
   const uv=array(u),indices=array(ix),groups=g.groups.map(x=>({...x})),color=g.getAttribute('color');
   const capIds=new Set(r.oldIx.filter(i=>Math.abs(r.normals[i*3+1])===1));require(capIds.size===8,'unexpected cap topology');
   require([...capIds].every(i=>uv[i*2]===r.oldUv[i*2]&&uv[i*2+1]===r.oldUv[i*2+1]),'original cap UV changed');
   require(exact(triSet(indices),triSet(r.oldIx)),'native oriented triangle multiset changed');
   let sideStyle=null,liveMapRoles=0;
   {
    require(Array.isArray(mesh.material)&&mesh.material.length===2&&mesh.material[1]===r.oldMaterial,'actual candidate cap material identity changed');
    require(mesh.material[1].map===r.oldMap&&mesh.material[1].roughnessMap===r.oldRough&&mesh.material[1].emissiveMap===r.oldEmission,'actual original cap maps changed');
    sideStyle=[...materials.entries()].find(([k,v])=>v===mesh.material[0])?.[0];require(sideStyle===e.style,'actual body uses unexpected C9 side style');
    const live=materials.get(sideStyle);require(live.vertexColors===true&&live.transparent===false&&live.map?.isTexture&&live.normalMap?.isTexture&&live.aoMap?.isTexture&&live.roughnessMap===live.aoMap&&live.metalnessMap===live.aoMap,'live C9 PBR map identity/roles invalid');
    liveMapRoles=['map','normalMap','aoMap','roughnessMap','metalnessMap'].filter(k=>mesh.material[0][k]===live[k]).length;
    require(exact(groups,[{start:0,count:24,materialIndex:0},{start:24,count:12,materialIndex:1}]),'actual two native material groups absent');
    require(indices.slice(0,24).every(i=>r.normals[i*3+1]===0)&&indices.slice(24).every(i=>capIds.has(i)),'actual side/cap triangle group mismatch');
    require(color?.count===24&&color.itemSize===3&&array(color).every(x=>x===1),'actual constant native vertex color absent');
    for(const g0 of r.oldGroups){
     const ids=[...new Set(r.oldIx.slice(g0.start,g0.start+g0.count))];if(capIds.has(ids[0]))continue;
     const vals=ids.map(i=>uv[i*2+1]);require(near((Math.max(...vals)-Math.min(...vals))*e.styleRows,e.floors,1e-5),'actual wall floor UV scale mismatch');
    }
   }
   const record={bodyIndex,center:e.center,size:e.size,kind:r.kind,positions:r.positions,normals:r.normals,originalUv:r.oldUv,originalIndex:r.oldIx,originalGroups:r.oldGroups,originalRepeat:r.repeats,localBounds:bounds(r.positions),geometryIdentity:true,poseIdentity:true,triangleMultisetExact:true,capUvExact:true,sideStyle,liveMapRoles,groups,uv,indices,colorCount:color?.count??0,capMaterialIdentity:true};
   audit.bodies.push(record);
   const original=mesh.onBeforeRender;require(typeof original==='function','native mesh onBeforeRender absent');
   const wrapper=function(renderer,scene,camera,geometry,material,drawGroup){
    if(armed&&camera===mainCamera){
     try{
      const ctx=renderer.getContext();const canvas=env.document.getElementById('game-canvas');require(ctx.canvas===canvas&&ctx===canvas.getContext('webgl2'),'non-game GL context supplied native draw');
      audit.glContextMatched=true;
      const slot=material===mesh.material[0]?'side':material===r.oldMaterial?'cap':'unknown';
      require(geometry===g&&slot!=='unknown','actual native material or geometry submission mismatch');
      const groupReceipt=drawGroup?{start:drawGroup.start,count:drawGroup.count,materialIndex:drawGroup.materialIndex}:null;
      require(exact(groupReceipt,slot==='side'?groups[0]:groups[1]),'actual native main draw group mismatch');
      audit.mainDraws.push({bodyIndex,slot,geometryIdentity:true,group:groupReceipt});
     }catch(e){failure(e);}
    }
    return Reflect.apply(original,this,arguments);
   };
   mesh.onBeforeRender=wrapper;drawRestores.push(()=>{if(mesh.onBeforeRender===wrapper)mesh.onBeforeRender=original;else failure('native mesh observer replaced before restoration');});
   bodyRefs.push(mesh);
  }
  audit.bodyCount=audit.bodies.length;require(audit.bodyCount===expectedBodies.length,'native body observation incomplete');
 }
 // The real city controller verifies assignment identity. Leave native hook
 // installed normally and intercept only its first subsequent invocation.
 require(!Object.hasOwn(env,key),'unexpected preoccupied native city hook');
 Object.defineProperty(env,key,{configurable:true,enumerable:true,get(){return undefined;},set(fn){
  Object.defineProperty(env,key,{configurable:true,enumerable:true,writable:true,value:fn});
  audit.hookAssigned=true;queueMicrotask(()=>{
   if(env[key]!==fn||typeof fn!=='function'){failure('native city hook assignment changed before observation');return;}
   const wrapper=function(args){
    env[key]=fn;audit.hookRestored=env[key]===fn;audit.hookObserved++;
    let capture;try{capture=before(args);}catch(e){failure(e);}
    const result=Reflect.apply(fn,this,arguments);
    if(capture)try{after(capture);}catch(e){failure(e);}
    return result;
   };env[key]=wrapper;
  });
 }});
 function readCamera(){
  require(groupRef?.parent?.isScene,'actual native group not attached to scene');
  const scene=groupRef.parent,found=scene.children.filter(c=>c.isPerspectiveCamera);require(found.length===1,'native main camera identity ambiguous');const c=found[0];
  const eye=vec(c.position),q=vec(c.quaternion),dir=vec(c.getWorldDirection(new c.position.constructor()));
  const d=expectedCamera.lookAt.map((x,i)=>x-expectedCamera.position[i]),len=Math.hypot(...d);require(close(eye,expectedCamera.position)&&close(dir,d.map(x=>x/len),1e-6),'actual authored camera pose/direction mismatch');
  require(near(c.fov,75)&&near(c.aspect,480/270)&&near(c.near,.05)&&near(c.far,900),'actual native lens mismatch');
  return {c,receipt:{position:eye,quaternion:q,direction:dir,fov:c.fov,aspect:c.aspect,near:c.near,far:c.far,projection:Array.from(c.projectionMatrix.elements),matrixWorld:Array.from(c.matrixWorld.elements),sceneFog:{color:scene.fog?.color?.getHex(),density:scene.fog?.density},backgroundIntensity:scene.backgroundIntensity,environmentIntensity:scene.environmentIntensity}};
 }
 env.__qaRouteWallObserver={arm(){
  try{require(!finished&&!armed&&audit.hookAssigned&&audit.hookObserved===1&&audit.hookRestored&&audit.bodyCount===expectedBodies.length&&!audit.error,'actual native identity observer incomplete');const v=readCamera();mainCamera=v.c;audit.camera=v.receipt;armed=true;}catch(e){failure(e);}
 },finish(){
  try{require(armed&&!finished,'actual capture frame was not armed');const v=readCamera();require(v.c===mainCamera&&exact(v.receipt,audit.camera),'native camera changed during actual authored render');require(audit.glContextMatched&&audit.cityMainDraws.length>0,'no actual city main-camera native draw observed');
   for(const {mesh,g,m,attrs,ix,receipt,material,binary} of cityRefs){require(mesh.geometry===g&&mesh.material===m&&g.getIndex()===ix&&Object.entries(attrs).every(([k,a])=>g.getAttribute(k)===a&&exact(binary(a),receipt.geometryData[k]))&&exact(binary(ix),receipt.geometryData.index)&&exact(material(m),receipt.material),'city geometry/material changed between actual hook and native render');}
   audit.cityMainDrawCount=new Set(audit.cityMainDraws.map(x=>x.key)).size;
   audit.mainDrawBodyCount=new Set(audit.mainDraws.map(x=>x.bodyIndex)).size;
  }catch(e){failure(e);}
  armed=false;finished=true;for(const restore of drawRestores)restore();drawRestores=[];return audit;
 },inspect(){return audit;}};
}
