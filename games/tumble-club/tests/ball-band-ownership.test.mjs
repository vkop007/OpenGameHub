import test from "node:test";
import assert from "node:assert/strict";
import {buildSync} from "esbuild";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const bundle=buildSync({stdin:{contents:'export * as THREE from "three";export {createBallMesh,createSnowballMesh,disposeBallBands} from "./src/game/course.ts";export {RaceSim} from "./src/game/sim.ts";',resolveDir:root,sourcefile:"ball-band-fixture.ts",loader:"ts"},bundle:true,format:"esm",platform:"node",write:false,logLevel:"silent"});
const {THREE,createBallMesh,createSnowballMesh,disposeBallBands,RaceSim}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const events=r=>{let n=0;r.addEventListener("dispose",()=>n++);return()=>n;};
const observes=g=>g.children.flatMap(m=>[events(m.geometry),events(m.material)]);
// Snow production bump-texture fixture requires a canvas only for texture creation.
if(!globalThis.document)globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},fillRect(){},fillText(){},stroke(){},beginPath(){},arc(){},fill(){}})})};
test("beachball bands are unique and dispose exactly once without shared base or material",()=>{
  const a=createBallMesh(1),b=createBallMesh(1),[base,one,two]=a.children;
  assert.equal(base.geometry,b.children[0].geometry);assert.equal(one.material,b.children[1].material);
  assert.notEqual(one.geometry,b.children[1].geometry);assert.notEqual(two.geometry,b.children[2].geometry);
  const n=observes(a),live=observes(b);disposeBallBands(a);disposeBallBands(a);
  assert.deepEqual(n.map(f=>f()),[0,0,1,0,1,0]);assert.deepEqual(live.map(f=>f()),[0,0,0,0,0,0]);
});
test("snowballs have no owned beachball bands and never dispose shared assets",()=>{
  const snow=createSnowballMesh(1.5),counts=observes(snow);disposeBallBands(snow);disposeBallBands(snow);
  assert.ok(counts.length>0);assert.ok(counts.every(n=>n()===0));
});
test("actual clearBallMeshes detaches both kinds and is idempotent",()=>{
  const group=new THREE.Group(),beach=createBallMesh(1),snow=createSnowballMesh(1.5),counts=observes(beach),other=observes(snow);group.add(beach,snow);
  const sim={course:{group},balls:[{mesh:beach},{mesh:snow}]};RaceSim.prototype.clearBallMeshes.call(sim);RaceSim.prototype.clearBallMeshes.call(sim);
  assert.deepEqual(sim.balls,[]);assert.equal(beach.parent,null);assert.equal(snow.parent,null);
  assert.deepEqual(counts.map(f=>f()),[0,0,1,0,1,0]);assert.ok(other.every(f=>f()===0));
});
