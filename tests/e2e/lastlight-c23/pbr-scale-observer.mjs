// Self-contained fixture-only initialization function; serialize with toString.
// No production source changes, no fallback, no actual browser executed here.
export function installPbrScaleObserver({pbrVariant,expectedBodies,expectedCamera,expectedVaults,expectedPbr,inspectionCamera,requiredMaterial},env=globalThis){
 const variant='candidate'; // Both 1.22 and 1.23 retain exact C22 vault warning art.
 const key='__OGH_CITY_ART_1_9',roles=['map','roughnessMap','emissiveMap'];
 const audit={variant:pbrVariant,pbr:[],pbrMainDraws:[],hookAssigned:false,hookObserved:0,hookRestored:false,bodyCount:0,error:null,bodies:[],unchangedOtherCount:0,camera:null,mainDraws:[],cityBuckets:[],cityMainDraws:[],glContextMatched:false};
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
  let vaultRefs=[],pbrRefs=[];
  let currentInspection=inspectionCamera;
 function vaultMaterial(m){return {type:m.type,color:m.color.getHex(),roughness:m.roughness,metalness:m.metalness,transparent:m.transparent,opacity:m.opacity,vertexColors:m.vertexColors,textureRoles:Object.keys(m).filter(k=>(k==='map'||k.endsWith('Map'))&&m[k]!=null).sort()};}
 function binaryVault(a){const v=a.array,bytes=new Uint8Array(v.buffer,v.byteOffset,v.byteLength);let raw='';for(let i=0;i<bytes.length;i+=0x8000)raw+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return {length:v.length,base64:btoa(raw)};}
 function vaultObserve(group){
  require(expectedVaults.length>0,'actual authored vault plan absent');audit.vaults=[];audit.vaultMainDraws=[];
  for(const [vaultIndex,placement] of expectedVaults.entries()){
   const [x,y,z,w,yaw]=placement;const pose=[x,y+.41,z],capPose=[x,y+.87,z];
   const match=group.children.filter(m=>m.isMesh&&!m.isInstancedMesh&&close(vec(m.position),pose)&&close([m.geometry?.parameters?.width,m.geometry?.parameters?.height,m.geometry?.parameters?.depth],[w,.82,.42]));
   const caps=group.children.filter(m=>m.isMesh&&!m.isInstancedMesh&&close(vec(m.position),capPose)&&close([m.geometry?.parameters?.width,m.geometry?.parameters?.height,m.geometry?.parameters?.depth],[w+.04,.1,.46]));
   require(match.length===1&&caps.length===1,'exact actual vault body/cap identity mismatch '+vaultIndex);const mesh=match[0],cap=caps[0],g=mesh.geometry,capG=cap.geometry,mat=mesh.material,dark=variant==='candidate'?mat[0]:mat,accent=cap.material;
   require((variant==='candidate'?Array.isArray(mat)&&mat.length===2&&mat[1]===accent:!Array.isArray(mat))&&dark!==accent,'actual vault material owner mismatch');
   require(group.children.some(other=>other!==mesh&&other.material===dark),'existing native dark-steel shared owner not observed');
   const darkInfo=vaultMaterial(dark),accentInfo=vaultMaterial(accent);
   require(darkInfo.color===2632755&&near(darkInfo.roughness,.42)&&near(darkInfo.metalness,.82)&&accentInfo.color===15100462&&near(accentInfo.roughness,.48)&&near(accentInfo.metalness,.14)&&[darkInfo,accentInfo].every(m=>m.type==='MeshStandardMaterial'&&!m.transparent&&m.opacity===1&&!m.vertexColors&&m.textureRoles.length===0),'original native vault materials differ');
   require(mesh.castShadow&&mesh.receiveShadow&&mesh.children.length===0&&cap.castShadow&&close(vec(mesh.rotation).slice(0,3),[0,yaw,0])&&close(vec(cap.rotation).slice(0,3),[0,yaw,0])&&close(vec(mesh.scale),[1,1,1])&&close(vec(cap.scale),[1,1,1]),'actual vault/cap native transform changed');
   const attrs=Object.fromEntries(['position','normal','uv'].map(k=>[k,g.getAttribute(k)])),ix=g.getIndex(),groups=g.groups.map(v=>({...v}));
   require(Object.keys(g.attributes).sort().join(',')==='normal,position,uv'&&Object.values(attrs).every(a=>a.array instanceof Float32Array)&&ix.array instanceof Uint16Array,'vault exact buffer types');
   const arrayData=Object.fromEntries(Object.entries(attrs).map(([k,a])=>[k,binaryVault(a)]));arrayData.index=binaryVault(ix);
   const capAttrs=Object.fromEntries(['position','normal','uv'].map(k=>[k,binaryVault(capG.getAttribute(k))]));capAttrs.index=binaryVault(capG.getIndex());
   const box=bounds(array(attrs.position));require(close(box[0],[-w/2,-.41,-.21])&&close(box[1],[w/2,.41,.21]),'actual original vault bounds differ');
   const receipt={vaultIndex,placement,pose:brief(mesh),capPose:brief(cap),dark:darkInfo,accent:accentInfo,vertices:attrs.position.count,triangles:ix.count/3,groups,bounds:box,arrayData,capAttrs,capGroups:capG.groups.map(v=>({...v})),capBounds:bounds(array(capG.getAttribute('position'))),darkShared:true,capAccentShared:variant==='candidate'?mat[1]===cap.material:true};delete receipt.pose.geometry;delete receipt.pose.material;delete receipt.capPose.geometry;delete receipt.capPose.material;
   audit.vaults.push(receipt);vaultRefs.push({mesh,cap,g,capG,mat,dark,accent,attrs,ix,receipt});
   const original=mesh.onBeforeRender;require(typeof original==='function','actual native vault callback absent');const wrapper=function(renderer,scene,camera,geometry,material,drawGroup){if(armed&&camera===mainCamera){try{const ctx=renderer.getContext(),canvas=env.document.getElementById('game-canvas');require(ctx.canvas===canvas&&ctx===canvas.getContext('webgl2')&&geometry===g,'native vault main draw/GL identity mismatch');const slot=material===dark?'dark':material===accent?'paint':'unknown';require(slot!=='unknown','unexpected vault material draw');const groupReceipt=drawGroup?{start:drawGroup.start,count:drawGroup.count,materialIndex:drawGroup.materialIndex}:null;require(exact(groupReceipt,variant==='candidate'?groups[slot==='dark'?0:1]:null),'actual vault group submission changed');audit.vaultMainDraws.push({vaultIndex,slot,group:groupReceipt,geometryIdentity:true,materialIdentity:true});}catch(e){failure(e);}}return Reflect.apply(original,this,arguments);};mesh.onBeforeRender=wrapper;drawRestores.push(()=>{if(mesh.onBeforeRender===wrapper)mesh.onBeforeRender=original;else failure('vault observer replaced before restoration');});
  }
 }
 function vaultFinish(){for(const {mesh,cap,g,capG,mat,accent,attrs,ix,receipt} of vaultRefs){require(mesh.geometry===g&&mesh.material===mat&&cap.geometry===capG&&cap.material===accent&&g.getIndex()===ix&&Object.entries(attrs).every(([k,a])=>g.getAttribute(k)===a&&exact(binaryVault(a),receipt.arrayData[k]))&&exact(binaryVault(ix),receipt.arrayData.index),'actual vault ownership/arrays changed after native render');}if(Number.isInteger(currentInspection.targetVaultIndex)){const target=audit.vaultMainDraws.filter(r=>r.vaultIndex===currentInspection.targetVaultIndex);require(exact(target.map(x=>x.slot).sort(),['dark','paint']),'close target not actually submitted with expected native groups');}}

 // These boxes are authored by exact original addBuilding/addSolidBox calls.
 // Pin all 213 original geometries before the native city owner changes other
 // meshes. Retain and check native attribute, texture, material and source
 // references again after every real main-camera frame.
 function observePbr(args){
  require(pbrVariant==='baseline'||pbrVariant==='candidate','unknown PBR variant');
  const roles=['map','normalMap','roughnessMap'],packed=new Set(['asphalt_roof','concrete_roof','facade_concrete','weathered_metal']),owners=new Map(),textureOwners=new Map(),sources=new Map(),matched=new Set();
  const ordinal=(m,x)=>{if(!m.has(x))m.set(x,m.size);return m.get(x);};
  function texRecord(t,k,role,rep){
   const im=t?.image,dimensions=[im?.naturalWidth||im?.width,im?.naturalHeight||im?.height];
   require(t?.isTexture&&exact(dimensions,[1024,1024])&&t.channel===0&&t.wrapS===1000&&t.wrapT===1000&&t.matrixAutoUpdate&&exact(vec(t.repeat),rep)&&exact(vec(t.offset),[0,0])&&exact(vec(t.center),[0,0])&&t.rotation===0,'actual credited PBR sampler mismatch '+k+' '+role);
   const kind=role==='map'?'diffuse':role==='normalMap'?'normal':'roughness',url=im?.currentSrc||im?.src;
   if(role==='roughnessMap'&&packed.has(k)){require(t.isDataTexture&&t.format===1030&&t.type===1009&&t.flipY===false,'retained native RG8 PBR source mismatch '+k);}
   else{require(!t.isDataTexture&&typeof url==='string'&&new URL(url,env.location.href).pathname.endsWith('/assets/textures/'+k+'/'+kind+'.jpg'),'actual exact credited PBR image mismatch '+k+' '+role);}
   return {dimensions,repeat:vec(t.repeat),offset:vec(t.offset),center:vec(t.center),rotation:t.rotation,channel:t.channel,wrap:[t.wrapS,t.wrapT],filters:[t.minFilter,t.magFilter],colorSpace:t.colorSpace,format:t.format,type:t.type,flipY:t.flipY,anisotropy:t.anisotropy,isDataTexture:!!t.isDataTexture};
  }
  function materialRecord(m,k,rep){return {type:m.type,color:m.color.getHex(),metalness:m.metalness,roughness:m.roughness,normalScale:vec(m.normalScale),opacity:m.opacity,side:m.side,vertexColors:m.vertexColors,transparent:m.transparent,envMapIntensity:m.envMapIntensity,maps:Object.fromEntries(roles.map(role=>[role,texRecord(m[role],k,role,rep)]))};}
  for(const [id,pin]of expectedPbr.entries()){
   const d=pin.dimensions,possible=args.group.children.filter(m=>m.isMesh&&!m.isInstancedMesh&&!matched.has(m)&&close(vec(m.position),pin.pose)&&close(vec(m.quaternion),pin.quaternion)&&close([m.geometry?.parameters?.width,m.geometry?.parameters?.height,m.geometry?.parameters?.depth],[d.width,d.height,d.depth])&&m.material?.map?.image);
   require(possible.length===1,'actual authored PBR native mesh identity mismatch '+id+' '+pin.key);
   const mesh=possible[0],g=mesh.geometry,m=mesh.material;matched.add(mesh);
   require(mesh.children.length===0&&g.type==='BoxGeometry'&&m.isMeshStandardMaterial&&!m.transparent&&!m.vertexColors&&m.side===0&&exact(vec(mesh.scale),pin.scale)&&exact([mesh.castShadow,mesh.receiveShadow],pin.shadows)&&exact(g.groups,pin.groups),'actual native PBR original mesh/geometry/group/pose mismatch '+id);
   const attrs=Object.fromEntries(['position','normal','uv'].map(k=>[k,g.getAttribute(k)])),ix=g.getIndex();
   require(Object.keys(g.attributes).sort().join(',')==='normal,position,uv'&&Object.values(attrs).every(a=>a?.count===24&&a.array instanceof Float32Array)&&ix?.count===36&&ix.array instanceof Uint16Array,'actual stock PBR geometry topology mismatch '+id);
   const sourceFamily=sources.get(pin.key)||roles.map(role=>m[role]?.source);require(roles.every((role,j)=>m[role]?.source&&m[role].source===sourceFamily[j]),'actual shared source PBR owner mismatch '+id);sources.set(pin.key,sourceFamily);
   const nativeShared=pin.key==='asphalt_roof'?args.roofMaterial:pin.key==='weathered_metal'?args.metalMaterial:null;
   if(nativeShared)require(roles.every(role=>m[role]?.source===nativeShared[role]?.source),'actual native existing city/route shared PBR map source changed');
   const materialOwner=ordinal(owners,m),mapRefs=roles.map(role=>m[role]),textureIndices=mapRefs.map(t=>ordinal(textureOwners,t));require(materialOwner===pin.materialOwner&&exact(textureIndices,pin.textureOwners),'actual stock material/texture ownership pattern changed '+id);
   const mat=materialRecord(m,pin.key,pin.repeat),data=Object.fromEntries(Object.entries(attrs).map(([k,a])=>[k,binaryVault(a)]));data.index=binaryVault(ix);
   const receipt={id,key:pin.key,pose:vec(mesh.position),quaternion:vec(mesh.quaternion),scale:vec(mesh.scale),shadows:[mesh.castShadow,mesh.receiveShadow],groups:g.groups.map(x=>({...x})),dimensions:{...g.parameters},materialOwner,textureOwners:textureIndices,sharedSource:true,material:mat,data};
   audit.pbr.push(receipt);pbrRefs.push({mesh,g,m,attrs,ix,mapRefs,sourceFamily,receipt,materialRecord});
   const original=mesh.onBeforeRender;require(typeof original==='function','actual native PBR callback absent');const wrapper=function(renderer,scene,camera,geometry,material,drawGroup){if(armed&&camera===mainCamera){try{const ctx=renderer.getContext(),canvas=env.document.getElementById('game-canvas');require(ctx.canvas===canvas&&ctx===canvas.getContext('webgl2')&&geometry===g&&material===m&&drawGroup==null,'actual native PBR main submission identity mismatch');audit.glContextMatched=true;audit.pbrMainDraws.push({id,key:pin.key,geometryIdentity:true,materialIdentity:true,group:null});}catch(e){failure(e);}}return Reflect.apply(original,this,arguments);};mesh.onBeforeRender=wrapper;drawRestores.push(()=>{if(mesh.onBeforeRender===wrapper)mesh.onBeforeRender=original;else failure('PBR observer replaced before restoration');});
  }
  require(matched.size===expectedPbr.length&&sources.size===6,'incomplete six-map actual native PBR source closure');
  audit.pbrOwners={geometry:new Set(pbrRefs.map(r=>r.g)).size,material:owners.size,textures:textureOwners.size,sourceFamilies:sources.size};require(audit.pbrOwners.geometry===expectedPbr.length,'unexpected shared native stock BoxGeometry');
 }
 function pbrFinish(){
  for(const {mesh,g,m,attrs,ix,mapRefs,sourceFamily,receipt,materialRecord} of pbrRefs){
   require(mesh.geometry===g&&mesh.material===m&&g.getIndex()===ix&&Object.entries(attrs).every(([k,a])=>g.getAttribute(k)===a&&exact(binaryVault(a),receipt.data[k]))&&exact(binaryVault(ix),receipt.data.index)&&['map','normalMap','roughnessMap'].every((role,j)=>m[role]===mapRefs[j]&&m[role].source===sourceFamily[j])&&exact(materialRecord(m,receipt.key,receipt.material.maps.map.repeat),receipt.material)&&exact(vec(mesh.position),receipt.pose)&&exact(vec(mesh.quaternion),receipt.quaternion)&&exact(vec(mesh.scale),receipt.scale)&&exact([mesh.castShadow,mesh.receiveShadow],receipt.shadows)&&exact(g.groups,receipt.groups),'native PBR geometry/UV/material/texture/pose changed during actual native draw');
  }
  require(audit.pbrMainDraws.some(r=>r.key===requiredMaterial),'required close PBR material has no actual native main submission');
  require(new Set(audit.pbrMainDraws.map(r=>r.id)).size===audit.pbrMainDraws.length,'duplicate native PBR submission');
 }

 function before(args){
  require(variant==='baseline'||variant==='candidate','unknown fixture variant');
  const {group,concrete,glass}=args;require(group?.isGroup&&concrete?.isInstancedMesh&&glass?.isInstancedMesh,'actual native city callback shape absent');
  groupRef=group;vaultObserve(group);observePbr(args);const pool=group.children.map(mesh=>({mesh,kind:bodyKind(mesh,concrete,glass)})).filter(x=>x.kind);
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
 function readCamera(expected=expectedCamera){
  require(groupRef?.parent?.isScene,'actual native group not attached to scene');
  const scene=groupRef.parent,found=scene.children.filter(c=>c.isPerspectiveCamera);require(found.length===1,'native main camera identity ambiguous');const c=found[0];
  const eye=vec(c.position),q=vec(c.quaternion),dir=vec(c.getWorldDirection(new c.position.constructor()));
  const d=expected.lookAt.map((x,i)=>x-expected.position[i]),len=Math.hypot(...d);require(close(eye,expected.position)&&close(dir,d.map(x=>x/len),1e-6),'actual authored camera pose/direction mismatch');
  require(near(c.fov,75)&&near(c.aspect,480/270)&&near(c.near,.05)&&near(c.far,900),'actual native lens mismatch');
  return {c,receipt:{position:eye,quaternion:q,direction:dir,fov:c.fov,aspect:c.aspect,near:c.near,far:c.far,projection:Array.from(c.projectionMatrix.elements),matrixWorld:Array.from(c.matrixWorld.elements),sceneFog:{color:scene.fog?.color?.getHex(),density:scene.fog?.density},backgroundIntensity:scene.backgroundIntensity,environmentIntensity:scene.environmentIntensity}};
 }
 let cameraRestore=null;
 env.__qaRouteWallObserver={arm(inspection=inspectionCamera){
  try{require(!finished&&!armed&&audit.hookAssigned&&audit.hookObserved===1&&audit.hookRestored&&audit.bodyCount===expectedBodies.length&&!audit.error,'actual native identity observer incomplete');currentInspection=inspection;audit.mainDraws=[];audit.cityMainDraws=[];audit.vaultMainDraws=[];audit.pbrMainDraws=[];audit.cameraRestored=false;const original=readCamera();mainCamera=original.c;audit.originalCamera=original.receipt;const savedPosition=mainCamera.position.clone(),savedQuaternion=mainCamera.quaternion.clone(),savedFov=mainCamera.fov;cameraRestore=()=>{mainCamera.position.copy(savedPosition);mainCamera.quaternion.copy(savedQuaternion);mainCamera.fov=savedFov;mainCamera.updateProjectionMatrix();mainCamera.updateMatrixWorld(true);const restored=readCamera();require(restored.c===mainCamera&&close(restored.receipt.position,audit.originalCamera.position)&&close(restored.receipt.quaternion,audit.originalCamera.quaternion)&&close(restored.receipt.direction,audit.originalCamera.direction)&&close(restored.receipt.matrixWorld,audit.originalCamera.matrixWorld)&&close(restored.receipt.projection,audit.originalCamera.projection),'original actual inspection camera not restored');audit.cameraRestored=true;};mainCamera.position.set(...currentInspection.position);mainCamera.lookAt(...currentInspection.lookAt);mainCamera.updateMatrixWorld(true);const v=readCamera(currentInspection);audit.camera=v.receipt;armed=true;}catch(e){failure(e);}
 },finish(last=true){
  try{require(armed&&!finished,'actual capture frame was not armed');const v=readCamera(currentInspection);require(v.c===mainCamera&&exact(v.receipt,audit.camera),'native camera changed during actual authored render');require(audit.glContextMatched&&audit.cityMainDraws.length>0,'no actual city main-camera native draw observed');vaultFinish();pbrFinish();
   for(const {mesh,g,m,attrs,ix,receipt,material,binary} of cityRefs){require(mesh.geometry===g&&mesh.material===m&&g.getIndex()===ix&&Object.entries(attrs).every(([k,a])=>g.getAttribute(k)===a&&exact(binary(a),receipt.geometryData[k]))&&exact(binary(ix),receipt.geometryData.index)&&exact(material(m),receipt.material),'city geometry/material changed between actual hook and native render');}
   audit.cityMainDrawCount=new Set(audit.cityMainDraws.map(x=>x.key)).size;
   audit.mainDrawBodyCount=new Set(audit.mainDraws.map(x=>x.bodyIndex)).size;
  }catch(e){failure(e);}
  armed=false;finished=last;try{cameraRestore?.();}catch(e){failure(e);}if(last){for(const restore of drawRestores)restore();drawRestores=[];}return JSON.parse(JSON.stringify(audit));
 },inspect(){return audit;}};
}
