import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const vendor=new URL('../vendor/',import.meta.url),runtime=new URL('three.module.min.js',vendor).href;
registerHooks({resolve(s,c,next){if(s==='three')return{url:runtime,shortCircuit:true};if(s.startsWith('three/addons/'))return{url:new URL('addons/'+s.slice(13),vendor).href,shortCircuit:true};return next(s,c)}});
const THREE=await import(runtime);
const {createPierDeckGeometry,loadPierDeckMaterial}=await import('../src/pier-deck.js');
const {WaterBoundarySystem}=await import('../src/water.js');
const {buildMazeGraph,findRoomAt,getDoorWorldFrame,ENTRANCE_KEY,EXIT_KEY,ENTRY_DOOR_DIR,EXIT_DOOR_DIR}=await import('../src/maze.js');
const root=new URL('../',import.meta.url),manifest=JSON.parse(readFileSync(new URL('assets/manifest.json',root))),source=manifest.pierDeck;
const graph=buildMazeGraph(),entry=getDoorWorldFrame(graph.rooms.get(ENTRANCE_KEY),ENTRY_DOOR_DIR),exit=getDoorWorldFrame(graph.rooms.get(EXIT_KEY),EXIT_DOOR_DIR),mat=new THREE.MeshStandardMaterial();
function texture(color,width=1024){const t=new THREE.Texture({width,height:1024});t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;}
function world(pierDeck=null){const previous=globalThis.document;globalThis.document={createElement(){return{getContext(){return{createImageData(w,h){return{data:new Uint8ClampedArray(w*h*4)}},putImageData(){}}}}}};try{const w=new WaterBoundarySystem(new THREE.Scene(),entry,exit,{forestGround:mat,causeway:mat,curb:mat,pierDeck},(x,z)=>findRoomAt(x,z,graph));w.scene.updateMatrixWorld(true);return w}finally{globalThis.document=previous}}
test('exact official 540896B CC0 map triplet and original independent packed world pairs stay unchanged',()=>{
 const p=JSON.parse(readFileSync(new URL('assets/PIER_DECK_PROVENANCE.json',root)));
 assert.equal(p.asset,'Wood Planks Grey');assert.equal(p.creator,'Rob Tuytel');assert.equal(p.totalBytes,540896);
 assert.equal(source.repeatMeters,1.5);assert.equal(source.license,'CC0');assert.equal(Object.keys(manifest.textures).length,4);
 const paths=Object.values(source.maps);assert.equal(paths.length,3);
 const sha=(b,a)=>createHash(a).update(b).digest('hex');
 let bytes=0;
 for(const f of p.files){assert.ok(paths.includes(f.path));const b=readFileSync(new URL(f.path,root));assert.equal(b.length,f.bytes);assert.equal(sha(b,'md5'),f.officialMd5);assert.equal(sha(b,'sha256'),f.sha256);bytes+=b.length;}
 assert.equal(bytes,540896);
});
test('material uses native dielectric, original color and normal, shared source rough.G/AO.R, strict all-or-nothing fallback',async()=>{
 const calls=[];const loaded=await loadPierDeckMaterial(THREE,source,(url,color,rX,rY)=>{calls.push([url,color,rX,rY]);return Promise.resolve(texture(color))});
 assert.deepEqual(calls,[[source.maps.map,true,1,1],[source.maps.normalMap,false,1,1],[source.maps.armMap,false,1,1]]);
 assert.ok(loaded.isMeshStandardMaterial);assert.equal(loaded.color.getHex(),0xffffff);assert.equal(loaded.roughness,1);assert.equal(loaded.metalness,0);
 assert.equal(loaded.aoMap,loaded.roughnessMap);assert.equal(loaded.metalnessMap,null);assert.equal(loaded.map.colorSpace,THREE.SRGBColorSpace);assert.equal(loaded.normalMap.colorSpace,THREE.NoColorSpace);
 for(const fail of ['null','wrongSize','reject']){
  let disposed=0,count=0;
  const bad=await loadPierDeckMaterial(THREE,source,(u,c)=>{
   count++;if(u===source.maps.normalMap){if(fail==='null')return null;if(fail==='reject')throw Error('decode failed');}
   const t=texture(c,u===source.maps.normalMap?512:1024);t.addEventListener('dispose',()=>disposed++);return t;
  });
  assert.equal(bad,null);assert.equal(count,3);assert.equal(disposed,fail==='wrongSize'?3:2);
 }
 assert.equal(await loadPierDeckMaterial(THREE,null,()=>{throw Error('unexpected') }),null);
 const stock=world(),fallback=world(null);
 assert.deepEqual(stock.group.children[4].children[0].geometry.attributes.uv.array,fallback.group.children[4].children[0].geometry.attributes.uv.array);
 assert.equal(fallback.group.children[4].children[0].material.color.getHex(),0x2d2219);
});
test('actual constructed deck-only material/UV preserves exact all world geometry, footprint and escape/crocodile classification',async()=>{
 const m=await loadPierDeckMaterial(THREE,source,(_,c)=>texture(c)),a=world(),b=world(m),pa=a.group.children[4],pb=b.group.children[4];
 assert.equal(pa.children.filter(x=>x.isMesh).length,13);assert.equal(pb.children.filter(x=>x.isMesh).length,13);
 const old=pa.children[0].geometry,g=pb.children[0].geometry;
 assert.equal(pb.children[0].material,m);assert.equal(pb.children[0].receiveShadow,pa.children[0].receiveShadow);
 assert.equal(pb.children[1].material.color.getHex(),0x2d2219);assert.equal(pb.children[1].material.map,null);
 assert.deepEqual(old.attributes.position.array,g.attributes.position.array);assert.deepEqual(old.attributes.normal.array,g.attributes.normal.array);assert.deepEqual(old.index.array,g.index.array);assert.deepEqual(old.groups,g.groups);
 old.computeBoundingBox();g.computeBoundingBox();old.computeBoundingSphere();g.computeBoundingSphere();assert.deepEqual(old.boundingBox,g.boundingBox);assert.deepEqual(old.boundingSphere,g.boundingSphere);
 const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv,faces=new Map();let maxPeriodError=0,hand=Infinity;
 for(let i=0;i<p.count;i++){const key=[n.getX(i),n.getY(i),n.getZ(i)].join(',');(faces.get(key)||faces.set(key,[]).get(key)).push(i)}
 for(const [k,ind]of faces){let ud,vd;for(const i of ind)for(const j of ind){const pp=new THREE.Vector3().fromBufferAttribute(p,i),q=new THREE.Vector3().fromBufferAttribute(p,j),du=uv.getX(j)-uv.getX(i),dv=uv.getY(j)-uv.getY(i);if(Math.abs(du)>1e-7&&Math.abs(dv)<1e-7){maxPeriodError=Math.max(maxPeriodError,Math.abs(pp.distanceTo(q)/Math.abs(du)-1.5));ud=q.sub(pp).multiplyScalar(1/du).normalize()}if(Math.abs(dv)>1e-7&&Math.abs(du)<1e-7){maxPeriodError=Math.max(maxPeriodError,Math.abs(pp.distanceTo(q)/Math.abs(dv)-1.5));vd=q.sub(pp).multiplyScalar(1/dv).normalize()}}assert.ok(ud&&vd);hand=Math.min(hand,ud.cross(vd).dot(new THREE.Vector3(...k.split(',').map(Number))))}
 assert.ok(maxPeriodError<1e-6&&hand>.999999);
 let classifications=0;
 for(let along=-3;along<=17;along+=.125)for(let side=-3;side<=3;side+=.125){const pt=exit.center.clone().addScaledVector(exit.normal,along).addScaledVector(exit.tangent,side),classify=w=>[w.isOnExitPier(pt.x,pt.z),w.isOnSolidGround(pt.x,pt.z),w.isInWater(pt.x,pt.z),w.hasReachedExitEscape(pt.x,pt.z)];assert.deepEqual(classify(a),classify(b));classifications++}
 const list=w=>w._exteriorStaticMeshes.map(x=>x.mesh);
 const ma=list(a),mb=list(b);assert.equal(ma.length,mb.length);
 let vertices=0,triangles=0,changedUv=0;
 for(let i=0;i<ma.length;i++){
  const x=ma[i],y=mb[i];assert.deepEqual(x.matrixWorld.elements,y.matrixWorld.elements);
  for(const k of ['position','normal'])assert.deepEqual(x.geometry.attributes[k].array,y.geometry.attributes[k].array);
  assert.deepEqual(x.geometry.index?.array,y.geometry.index?.array);
  if(JSON.stringify(x.geometry.attributes.uv?.array)!==JSON.stringify(y.geometry.attributes.uv?.array)){assert.equal(x,pa.children[0]);assert.equal(y,pb.children[0]);changedUv++}
  vertices+=x.geometry.attributes.position.count;triangles+=(x.geometry.index?.count||x.geometry.attributes.position.count)/3;
 }
 assert.equal(changedUv,1);assert.deepEqual(a.exitBeaconLight.position.toArray(),b.exitBeaconLight.position.toArray());assert.equal(a.exitBeaconLight.intensity,b.exitBeaconLight.intensity);assert.equal(a.crocodiles.length,8);assert.equal(b.crocodiles.length,8);
 let attacksA=0,attacksB=0,growlsA=0,growlsB=0;
 const scenes=[new THREE.Vector3(-72,.44,-6),exit.center.clone().addScaledVector(exit.normal,8.8).setY(1.7),exit.center.clone().addScaledVector(exit.normal,9.6).setY(1.7)];
 for(const pt of scenes)for(let i=0;i<200;i++){
  const wa=a.update(.04,pt,()=>attacksA++,()=>growlsA++,pt),wb=b.update(.04,pt,()=>attacksB++,()=>growlsB++,pt);
  assert.deepEqual(wa,wb);
  for(let c=0;c<8;c++){assert.deepEqual(a.crocodiles[c].root.position.toArray(),b.crocodiles[c].root.position.toArray());assert.equal(a.crocodiles[c].state,b.crocodiles[c].state)}
 }
 assert.equal(attacksA,attacksB);assert.equal(growlsA,growlsB);
 console.log('PIER_DECK_PARITY',JSON.stringify({classifications,maxPeriodError,hand,meshes:ma.length,vertices,triangles,changedUv,pierMeshes:13,deckTriangles:12,crocFrames:600,attacksA,attacksB,growlsA,growlsB}));
});
