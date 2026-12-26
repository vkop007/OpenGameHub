import {test} from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {routeTelemetry,checkpointState,findFlagAnchors,RouteWayfinding} from "../src/game/routeWayfinding.ts";

const checkpoints=[{index:1,x:0,y:0,z:-20,yaw:Math.PI,label:"Sweepers"},{index:2,x:0,y:3,z:-50,yaw:Math.PI,label:"Ball Ramp"},{index:3,x:0,y:0,z:-80,yaw:Math.PI,label:"Climb"}];
test("actual checkpoint index and signed distance drive route status, not geometric position",()=>{
  const course={checkpoints,startZ:7,finishZ:-100};
  const under=routeTelemetry(course,0,-25);
  assert.equal(under.cleared,0);assert.equal(under.next,"Sweepers");assert.equal(under.signedMeters,-5);assert.equal(under.ticks[0].cleared,false);
  const saved=routeTelemetry(course,1,-22);
  assert.equal(saved.nextIndex,2);assert.equal(saved.next,"Ball Ramp");assert.equal(saved.signedMeters,28);
  assert.ok(saved.ticks.every((t,i)=>i===0?t.cleared:!t.cleared));assert.ok(saved.ticks[0].fraction<saved.ticks[1].fraction);
  assert.equal(routeTelemetry(course,3,-90).next,null);assert.equal(routeTelemetry(course,NaN,0).cleared,0);
  assert.equal(checkpointState(2,1,true),"next");assert.equal(checkpointState(1,1,true),"cleared");assert.equal(checkpointState(3,1,true),"future");assert.equal(checkpointState(1,0,false),"future");assert.equal(checkpointState(1,1,false),"cleared");
});
test("real Three model topology, precise legacy flag selection, bounded stateful instancing + reset/disposal",()=>{
  globalThis.document={createElement:()=>({width:256,height:128,getContext:()=>new Proxy({},{get(){return()=>{}},set(){return true}})})};
  const root=new THREE.Group(),mat=new THREE.MeshStandardMaterial();
  for(const cp of checkpoints){
    const g=new THREE.Group();g.position.set(cp.index%2?8:-8,cp.y,cp.z);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,3.2,8),mat);pole.position.y=1.6;
    const flag=new THREE.Mesh(new THREE.ConeGeometry(.55,1.1,4),mat);flag.position.y=2.7;
    const ball=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),mat);ball.position.y=3.25;
    g.add(pole,flag,ball);root.add(g);
  }
  // A same-z unrelated prop must never be hidden.
  const other=new THREE.Group();other.position.z=-20;other.add(new THREE.Mesh(new THREE.BoxGeometry(),mat));root.add(other);
  const course={checkpoints,group:root,startZ:7,finishZ:-100};
  const anchors=findFlagAnchors(course);assert.equal(anchors.length,3);assert.ok(!anchors.some(a=>a.old===other));
  const visual=new RouteWayfinding();
  assert.equal(visual.pole.geometry.index.count+visual.cloth.geometry.index.count,396);
  assert.equal(visual.pole.geometry.attributes.position.count,232);
  assert.ok(visual.cloth.geometry.attributes.normal.array.every(Number.isFinite));
  visual.dress(course);assert.ok(anchors.every(a=>!a.old.visible));assert.ok(other.visible);
  visual.update(true,0,5);assert.deepEqual(visual.snapshot,{matched:3,visible:[1,2,3],next:1,badge:true,flags:3});
  const prev=visual.cloth.instanceColor.array.slice(0,9);
  visual.update(true,1,-24);assert.equal(visual.snapshot.next,2);assert.equal(visual.snapshot.badge,true);
  assert.notDeepEqual(visual.cloth.instanceColor.array.slice(0,9),prev);
  visual.update(true,1,-1000);assert.equal(visual.snapshot.flags,0);assert.equal(visual.snapshot.badge,false);
  visual.reset();assert.equal(visual.snapshot.flags,0);assert.equal(visual.snapshot.next,null);
  visual.update(false,0,5);assert.equal(visual.snapshot.next,null);assert.equal(visual.snapshot.badge,false);
  visual.dispose();assert.ok(anchors.every(a=>a.old.visible));assert.equal(visual.group.children.length,0);
});
