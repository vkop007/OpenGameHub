import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const vendor=new URL('../vendor/',import.meta.url),runtime=new URL('three.module.min.js',vendor).href;
registerHooks({resolve(s,c,next){if(s==='three')return{url:runtime,shortCircuit:true};if(s.startsWith('three/addons/'))return{url:new URL('addons/'+s.slice(13),vendor).href,shortCircuit:true};return next(s,c)}});
const THREE=await import(runtime);
const {WaterBoundarySystem}=await import('../src/water.js');
const {buildMazeGraph,findRoomAt,getDoorWorldFrame,ENTRANCE_KEY,EXIT_KEY,ENTRY_DOOR_DIR,EXIT_DOOR_DIR}=await import('../src/maze.js');
const graph=buildMazeGraph(), entry=getDoorWorldFrame(graph.rooms.get(ENTRANCE_KEY),ENTRY_DOOR_DIR), exit=getDoorWorldFrame(graph.rooms.get(EXIT_KEY),EXIT_DOOR_DIR);
const mat=new THREE.MeshStandardMaterial();
function build(){
 const previous=globalThis.document;
 globalThis.document={createElement(){return{getContext(){return{createImageData(w,h){return{data:new Uint8ClampedArray(w*h*4)}},putImageData(){}}}}}};
 try{return new WaterBoundarySystem(new THREE.Scene(),entry,exit,{forestGround:mat,causeway:mat,curb:mat},(x,z)=>findRoomAt(x,z,graph))}
 finally{globalThis.document=previous}
}
const pos=(frame,along,perp=0)=>frame.center.clone().addScaledVector(frame.normal,along).addScaledVector(frame.tangent,perp).setY(1.7);
const finite=values=>assert.ok(values.every(Number.isFinite));
test('actual constructor yields finite world-space basin, static geometry matrices, bounds and intended water/land planes',()=>{
 const w=build();assert.deepEqual(w.basinCenter.toArray(),[-12,0,4]);
 w.scene.updateMatrixWorld(true);
 let meshCount=0;
 w.group.traverse(o=>{finite(o.position.toArray());finite(o.matrixWorld.elements);if(o.isMesh){meshCount++;o.geometry.computeBoundingBox();o.geometry.computeBoundingSphere();const box=new THREE.Box3().setFromObject(o);finite([...box.min.toArray(),...box.max.toArray()]);finite([...o.geometry.boundingSphere.center.toArray(),o.geometry.boundingSphere.radius]);}});
 assert.ok(meshCount>100);
 const [bed,surface,land]=w.group.children;
 assert.deepEqual(bed.position.toArray(),[-12,-2.5,4]);
 assert.deepEqual(surface.position.toArray(),[-12,-.22,4]);
 assert.deepEqual(land.position.toArray(),[-12,.02,4]);
 // Actual mesh raycast: at every sampled radial direction safely inside/outside
 // the authored 80-segment shore, classification and geometry must agree.
 const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
 for(let i=0;i<160;i++){
  const a=i*Math.PI*2/160,organic=1+.055*Math.sin(a*3+.5)+.035*Math.cos(a*5-.7);
  for(const fraction of [.98,1.02]){
   const x=-12+Math.cos(a)*86*organic*fraction,z=4+Math.sin(a)*66*organic*fraction;
   assert.ok(Math.abs(w.getOuterShoreFactor(x,z)-fraction)<1e-12);
   ray.ray.origin.set(x,10,z);
   assert.equal(ray.intersectObject(land).length>0,fraction>1);
   assert.ok(ray.intersectObject(surface).length>0);
  }
 }
});
test('all room centers, safe causeway through shore, dangerous moat and exact designated exit threshold use real physics',()=>{
 const w=build();
 for(const r of graph.rooms.values())assert.ok(w.isOnSolidGround(r.center.x,r.center.z));
 for(let a=0;a<=37;a+=.25){const p=pos(entry,a);assert.ok(w.isOnSolidGround(p.x,p.z),'entry deck must reach land');assert.equal(w.hasReachedExitEscape(p.x,p.z),false)}
 for(const [x,z] of [[95,4],[-110,4],[-12,-80],[-12,88]]){assert.ok(w.getOuterShoreFactor(x,z)>1);assert.ok(w.isOnSolidGround(x,z));}
 for(const [x,z] of [[-72,4],[0,-40],[0,48]])assert.ok(w.isInWater(x,z));
 for(const a of [0,2,9.49,9.51,14.99]){const p=pos(exit,a);assert.ok(w.isOnSolidGround(p.x,p.z));assert.equal(w.hasReachedExitEscape(p.x,p.z),a>=9.5);}
 const side=pos(exit,11,2.5);assert.equal(w.hasReachedExitEscape(side.x,side.z),false);assert.ok(w.isInWater(side.x,side.z));
 // Causeway off-edge is dangerous, not an invisible wall.
 const edge=pos(entry,7.6,2.6);assert.ok(w.isInWater(edge.x,edge.z));
});
test('real crocodile patrol, pursuit and bite callback stay in water, never attack solid shore',()=>{
 const w=build();
 let attacks=0,growls=0;
 const tick=(p,n)=>{for(let i=0;i<n;i++){const result=w.update(.04,p,()=>attacks++,()=>growls++,p);assert.equal(result.inWater,w.isInWater(p.x,p.z));for(const c of w.crocodiles){finite(c.root.position.toArray());assert.ok(w.isInWater(c.root.position.x,c.root.position.z),'croc must not enter forest, room or deck')}}};
 tick(new THREE.Vector3(-110,1.7,4),3000);
 assert.equal(attacks,0);assert.equal(growls,0);assert.ok(w.crocodiles.every(c=>c.state==='patrol'));
 const c=w.crocodiles[0],p=c.root.position.clone();p.y=.44;
 tick(p,60);assert.ok(attacks>0);assert.ok(growls>0);
 const attackBefore=attacks,growlBefore=growls;
 tick(new THREE.Vector3(-110,1.7,4),1000);
 assert.equal(attacks,attackBefore);assert.equal(growls,growlBefore);assert.ok(w.crocodiles.every(c=>c.state==='patrol'));
});
