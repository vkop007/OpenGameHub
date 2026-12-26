import {test} from "node:test";
import assert from "node:assert/strict";
import {planFestival,FestivalArt} from "../src/game/festivalArt.ts";
import * as THREE from "three";
const fixture={startZ:7,finishZ:-220,surfaces:[{x:0,z:-25,w:17,d:65,y:0},{x:3,z:-100,w:18,d:40,y:2}],walls:[{x:11,z:-26,w:2,d:12,amp:2}],bars:[{x:0,z:-20,len:15}]};
test("actual planner stays outside tested course envelope and island reservations",()=>{
 const islands=[{x:-25,z:-18,r:8},{x:27,z:-38,r:9}];
 const p=planFestival(fixture,islands);assert.ok(p.length>=3);assert.ok(p.some(x=>x.hero));
 assert.deepEqual(p,planFestival(fixture,islands));
 for(const a of p){
   assert.ok(Math.abs(a.x)-a.halfX>=a.edge+2.8-1e-8);
   for(const i of islands)assert.ok(Math.hypot(Math.max(0,Math.abs(a.x-i.x)-a.halfX),Math.max(0,Math.abs(a.z-i.z)-a.halfZ))>i.r);
 }
 for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++)assert.ok(Math.abs(p[i].x-p[j].x)>=p[i].halfX+p[j].halfX||Math.abs(p[i].z-p[j].z)>=p[i].halfZ+p[j].halfZ);
});
test("all 3 authored themes create valid local mesh bounds, one pooled crowd instance mesh and quality/visibility teardown",()=>{
 globalThis.document={createElement:()=>({width:256,height:128,getContext:()=>new Proxy({},{get(){return()=>{}},set(){return true}})})};
 const art=new FestivalArt(),scene=new THREE.Scene();scene.add(art.group);
 for(const style of ["cove","frost","forge"]){
   art.dress({...fixture,level:{style}},[]);
   const state=art.snapshot;assert.ok(state.plots.length>=3);assert.ok(state.plots.some(p=>p.visible&&p.hero));assert.ok(state.currentCrowd>=24);
   for(const child of art.group.children){
     const b=new THREE.Box3().setFromObject(child);assert.ok([...b.min.toArray(),...b.max.toArray()].every(Number.isFinite));
     const plot=state.plots.find(p=>p.x===child.position.x&&p.z===child.position.z);assert.ok(plot);
     assert.ok(Math.min(Math.abs(b.min.x),Math.abs(b.max.x))>=plot.edge+1.8,JSON.stringify({style,plot,b}));
     assert.ok(child.children.filter(o=>o.isInstancedMesh).length===1);
   }
   art.update(fixture.startZ,3);assert.ok(art.snapshot.currentCrowd<state.currentCrowd);
   art.update(fixture.startZ,0);assert.equal(art.snapshot.currentCrowd,state.currentCrowd);
   art.update(-9999,0);assert.equal(art.snapshot.currentCrowd,0);
 }
 art.dispose();assert.equal(art.group.parent,null);assert.equal(art.group.children.length,0);
});
