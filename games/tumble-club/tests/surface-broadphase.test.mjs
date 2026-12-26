import {test} from "node:test";
import assert from "node:assert/strict";
import {SurfaceBroadphase} from "../src/game/surfaceBroadphase.ts";

const make=(id,z,d=2,kind="box")=>({id,z,d,kind,x:0,w:3,y:0,active:true});
const actual=(s,z,pad)=>Math.abs(z-s.z)<=s.d/2+pad;
test("conservative padded closed interval and source order at all signed bucket edges",()=>{
 const src=[make("boundary",-12,1),make("near",-12.6,2),make("long",0,30),make("start",12.1,.1),make("tiny",0,0)];
 const idx=new SurfaceBroadphase(src,[]);
 for(let z=-32;z<32;z+=.03125)for(const pad of [0,.1,.234,.25]){
  const candidates=idx.candidates(z,pad);
  assert.deepEqual(candidates.filter(s=>actual(s,z,pad)),src.filter(s=>actual(s,z,pad)));
 }
 for(const z of [-24,-12,0,12,24,12.1+.05+.25,-12-.5-.25]){
  assert.deepEqual(idx.candidates(z,.25).filter(s=>actual(s,z,.25)),src.filter(s=>actual(s,z,.25)));
 }
});
test("declared movers and moving kind are candidates even after arbitrary z movement",()=>{
 const m=make("a",-5,1,"moving"),d=make("b",-6,4),s=make("c",24,4);
 const entries=[m,s,d],idx=new SurfaceBroadphase(entries,[d]);
 m.z=24;d.z=24;
 assert.deepEqual(idx.candidates(24,.234),[m,s,d]);
 m.z=1500;d.z=1500;assert.deepEqual(idx.candidates(1500,.234),[m,d]);
 assert.deepEqual(idx.candidates(-1500,.1),[m,d]);
});
test("nonfinite/oversized queries or altered source count conservatively fall back to original scan",()=>{
 const src=[make("a",0,3),make("b",32,2)],idx=new SurfaceBroadphase(src,[]);
 assert.equal(idx.candidates(NaN,.1),src);assert.equal(idx.candidates(0,.251),src);assert.equal(idx.candidates(1,NaN),src);
 assert.equal(idx.candidates(0,-1),src);
 src.push(make("new",0,2));assert.equal(idx.candidates(0,.1),src);
 const huge=[make("huge",0,1e9)];assert.equal(new SurfaceBroadphase(huge,[]).candidates(0,.1),huge);
 const invalid=make("weird",NaN,2);const fallback=new SurfaceBroadphase([invalid],[]);assert.deepEqual(fallback.candidates(3,.2),[invalid]);
});
test("spatial candidates reduce far static list work while preserving equal-height stable order",()=>{
 const src=Array.from({length:120},(_,i)=>make(String(i),-5*i,2));
 const dynamic=make("moving",0,3,"moving");
 src.splice(2,0,dynamic);
 const idx=new SurfaceBroadphase(src,[dynamic]);
 for(let z=-610;z<0;z+=1.1){
  const actualOrder=idx.candidates(z,.234).filter(s=>actual(s,z,.234));
  assert.deepEqual(actualOrder,src.filter(s=>actual(s,z,.234)));
 }
 assert.ok(idx.stats.maxCandidates<12);assert.ok(idx.stats.candidateReferences<500);
});
