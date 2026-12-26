import {test} from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {FestivalArt,festivalFar} from "../src/game/festivalArt.ts";
import {MechanicalArt,hardwareVisible} from "../src/game/mechanicalArt.ts";

test("festival coarse LOD switches with stable two-threshold hysteresis",()=>{
 assert.equal(festivalFar(69.99,false),false);
 assert.equal(festivalFar(70,false),true);
 assert.equal(festivalFar(65,true),true);
 assert.equal(festivalFar(58,true),false);
 assert.equal(festivalFar(59,false),false);
 assert.equal(festivalFar(Infinity,true),false);
});
test("each authored far stand retains finite outline and submits a fraction of the full triangles",()=>{
 globalThis.document={createElement:()=>({width:256,height:128,getContext:()=>new Proxy({},{get(){return()=>{}},set(){return true}})})};
 const art=new FestivalArt();
 for(const style of ["cove","frost","forge"]){
   art.dress({startZ:7,finishZ:-242,level:{style},surfaces:[{x:0,z:-120,w:17,d:250,y:0}],walls:[],bars:[]},[]);
   assert.equal(art.snapshot.plots.length,4);
   for(const p of art.snapshot.plots){
     assert.ok(p.farTriangles<p.fullTriangles*.6,JSON.stringify({style,p}));
     assert.equal(p.drawMeshes,p.far?2:5);
     const model=art.group.children.find(o=>o.position.x===p.x&&o.position.z===p.z);
     const crowd=model.children.find(o=>o.isInstancedMesh),far=model.children.find(o=>o.name==="Festival distant silhouette");
     const near=model.children.filter(o=>o.isMesh&&o!==far&&o!==crowd);
     assert.equal(near.length,4);assert.ok(near.every(o=>o.visible===!p.far));assert.equal(far.visible,p.far);
     assert.equal(far.castShadow,false);assert.ok(far.geometry.boundingBox);
     const detailed=near[0].geometry.boundingBox.clone();
     for(const o of near.slice(1)){o.geometry.computeBoundingBox();detailed.union(o.geometry.boundingBox);}
     const coarse=far.geometry.boundingBox;
     assert.ok(coarse.max.y>=detailed.max.y-.3&&coarse.min.y>=detailed.min.y-.15);
     assert.ok(coarse.max.x<=detailed.max.x+.25&&coarse.min.x>=detailed.min.x-.25);
   }
   const p=art.snapshot.plots[0],farPlayer=p.z+74;
   art.update(farPlayer,0);
   assert.equal(art.snapshot.plots[0].far,true);
   art.update(p.z+64,0);assert.equal(art.snapshot.plots[0].far,true);
   art.update(p.z+57,0);assert.equal(art.snapshot.plots[0].far,false);
 }
 art.dispose();
});
test("hardware LOD uses quality budgets and hysteresis",()=>{
 assert.equal(hardwareVisible(49,0,false),false);
 assert.equal(hardwareVisible(48,0,false),true);
 assert.equal(hardwareVisible(52,0,true),true);
 assert.equal(hardwareVisible(55,0,true),false);
 assert.equal(hardwareVisible(33,3,true),false);
 assert.equal(hardwareVisible(26,3,false),true);
 assert.equal(hardwareVisible(NaN,3,true),false);
});
test("procedural hardware attaches to real moving parent types, shares geometry and remains outside deck top",()=>{
 const art=new MechanicalArt();
 for(const style of ["cove","frost","forge"]){
   const mover=(tag,w,d,z)=>({tag,w,d,z,baseZ:z,mesh:new THREE.Group()});
   const movers=[mover("slider1",6.6,6,-185),mover("lift",6,6,-191),mover("pairL",3.4,5.2,-197),mover("pairR",3.4,5.2,-197),mover("slider2",5.2,5.2,-202),mover("unrelated",3,3,-3)];
   const seesaws=[mover("seesaw",6,18,-30)];
   const pivot=new THREE.Group(),swing=new THREE.Group();pivot.add(swing);pivot.userData.swing=swing;
   const post=new THREE.Group(),c={level:{style},startZ:7,movers,seesaws,hammers:[{group:pivot,z:-66}],bumpers:[{mesh:post,z:-115}]};
   art.dress(c);assert.equal(art.snapshot.length,8);
   assert.equal(movers[5].mesh.children.length,0);
   assert.equal(movers[2].mesh.children[0].geometry,movers[3].mesh.children[0].geometry);
   assert.equal(swing.children.length,1);assert.equal(post.children.length,1);
   for(const e of art.snapshot){
     assert.ok(e.triangles<=1200&&e.triangles>0,JSON.stringify(e));
     assert.ok([...e.bounds.min,...e.bounds.max].every(Number.isFinite));
     if(e.kind==="platform"){assert.ok(e.bounds.max[1]<-.35);assert.ok(e.bounds.min[1]>=-1.16);}
     if(e.kind==="hammer"){assert.ok(e.bounds.min[2]>=-1.02&&e.bounds.max[2]<=1.02);}
     if(e.kind==="bumper"){assert.ok(e.bounds.max[1]<1.65);assert.ok(e.bounds.min[0]>=-1.2&&e.bounds.max[0]<=1.2);}
   }
   art.update(-197,0);assert.ok(art.snapshot.filter(e=>e.kind==="platform").every(e=>e.visible));assert.equal(swing.children[0].visible,false);
   const mesh=movers[2].mesh.children[0],v0=mesh.getWorldPosition(new THREE.Vector3());
   movers[2].mesh.position.set(2,3,4);const v1=mesh.getWorldPosition(new THREE.Vector3());
   assert.deepEqual(v1.sub(v0).toArray(),[2,3,4]);
   assert.equal(mesh.castShadow,false);assert.equal(mesh.receiveShadow,true);
   art.dispose();assert.equal(swing.children.length,0);assert.equal(post.children.length,0);
   assert.ok(movers.every(s=>s.mesh.children.length===0));
 }
});
