import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
const vendor=new URL('../vendor/',import.meta.url),runtime=new URL('three.module.min.js',vendor).href;
registerHooks({resolve(s,c,next){if(s==='three')return{url:runtime,shortCircuit:true};if(s.startsWith('three/addons/'))return{url:new URL('addons/'+s.slice(13),vendor).href,shortCircuit:true};return next(s,c)}});
const THREE=await import(runtime),{createCausewayDeckGeometry,WaterBoundarySystem}=await import('../src/water.js');
const {buildMazeGraph,findRoomAt,getDoorWorldFrame,ENTRANCE_KEY,EXIT_KEY,ENTRY_DOOR_DIR,EXIT_DOOR_DIR}=await import('../src/maze.js');
const dimensions=[4.7,2.5,36];
test('exact causeway BoxGeometry retains positions, normals, topology, groups and bounds, changes only UV density and not orientation',()=>{
 const stock=new THREE.BoxGeometry(...dimensions),scaled=createCausewayDeckGeometry(...dimensions);
 assert.equal(stock.attributes.position.count,scaled.attributes.position.count);assert.equal(stock.index.count,scaled.index.count);
 for(const a of ['position','normal'])assert.deepEqual(scaled.attributes[a].array,stock.attributes[a].array);
 assert.deepEqual(scaled.index.array,stock.index.array);assert.deepEqual(scaled.groups,stock.groups);
 stock.computeBoundingBox();scaled.computeBoundingBox();stock.computeBoundingSphere();scaled.computeBoundingSphere();
 assert.deepEqual(scaled.boundingBox,stock.boundingBox);assert.deepEqual(scaled.boundingSphere,stock.boundingSphere);
 const normal=stock.attributes.normal,old=stock.attributes.uv,uv=scaled.attributes.uv;
 for(let i=0;i<old.count;i++){const [w,h,l]=dimensions,du=Math.abs(normal.getX(i))>.5?l:w,dv=Math.abs(normal.getY(i))>.5?l:h;assert.ok(Math.abs(uv.getX(i)-old.getX(i)*du/3)<1e-6);assert.ok(Math.abs(uv.getY(i)-old.getY(i)*dv/3)<1e-6)}
});
test('actual all six BoxGeometry faces achieve isotropic physical three meters per original UV tile, same as room floor',()=>{
 const [w,h,l]=dimensions,geo=createCausewayDeckGeometry(...dimensions),n=geo.attributes.normal,uv=geo.attributes.uv,p=geo.attributes.position;
 const tiles=new Map();
 for(let i=0;i<n.count;i++){const key=[n.getX(i),n.getY(i),n.getZ(i)].join(',');(tiles.get(key)||tiles.set(key,[]).get(key)).push(i)}
 assert.equal(tiles.size,6);
 for(const inds of tiles.values()){
  assert.equal(inds.length,4);
  const covered=new Set();
  for(const i of inds)for(const j of inds){const a=new THREE.Vector3().fromBufferAttribute(p,i),b=new THREE.Vector3().fromBufferAttribute(p,j),du=Math.abs(uv.getX(i)-uv.getX(j)),dv=Math.abs(uv.getY(i)-uv.getY(j));
   if(du>0&&dv===0){assert.ok(Math.abs(a.distanceTo(b)/du-3)<1e-6);covered.add('U')}
   if(dv>0&&du===0){assert.ok(Math.abs(a.distanceTo(b)/dv-3)<1e-6);covered.add('V')}
  }
  assert.equal(covered.size,2);
 }
 const manifest=JSON.parse(readFileSync(new URL('../assets/manifest.json',import.meta.url),'utf8'));
 assert.equal(manifest.textures.cobblestone_05.repeatMeters,3);assert.equal(manifest.textures.cobblestone_05.license,'CC0');
});
test('actual WaterBoundarySystem deck keeps exact shared PBR material, mesh count, physical extent and unchanged causeway/escape classification',()=>{
 const previous=globalThis.document;globalThis.document={createElement(){return{getContext(){return{createImageData(w,h){return{data:new Uint8ClampedArray(w*h*4)}},putImageData(){}}}}}};
 try{
  const graph=buildMazeGraph(),entry=getDoorWorldFrame(graph.rooms.get(ENTRANCE_KEY),ENTRY_DOOR_DIR),exit=getDoorWorldFrame(graph.rooms.get(EXIT_KEY),EXIT_DOOR_DIR),mat=new THREE.MeshStandardMaterial(),world=new WaterBoundarySystem(new THREE.Scene(),entry,exit,{forestGround:mat,causeway:mat,curb:mat},(x,z)=>findRoomAt(x,z,graph));
  const causeway=world.group.children[3],deck=causeway.children[0];
  assert.equal(causeway.children.length,7);assert.equal(deck.material,mat);assert.equal(deck.receiveShadow,true);assert.equal(deck.castShadow,false);assert.deepEqual(deck.geometry.parameters,{width:4.7,height:2.5,depth:36,widthSegments:1,heightSegments:1,depthSegments:1});assert.deepEqual(deck.position.toArray(),[0,-1.23,18]);
  world.scene.updateMatrixWorld(true);const top=deck.localToWorld(new THREE.Vector3(0,1.25,0));assert.ok(Math.abs(top.y-.02)<1e-10);
  for(const a of [0,2,7.6,18,36])for(const t of [-2.34,0,2.34]){const p=entry.center.clone().addScaledVector(entry.normal,a).addScaledVector(entry.tangent,t);assert.ok(world.isOnEntryCauseway(p.x,p.z)&&world.isOnSolidGround(p.x,p.z));assert.equal(world.hasReachedExitEscape(p.x,p.z),false)}
  const beyond=entry.center.clone().addScaledVector(entry.normal,7.6).addScaledVector(entry.tangent,2.36);assert.equal(world.isOnEntryCauseway(beyond.x,beyond.z),false);
  const escape=exit.center.clone().addScaledVector(exit.normal,10);assert.ok(world.hasReachedExitEscape(escape.x,escape.z)&&world.isOnSolidGround(escape.x,escape.z));
  assert.equal(world.crocodiles.length,8);
 }finally{globalThis.document=previous}
});
