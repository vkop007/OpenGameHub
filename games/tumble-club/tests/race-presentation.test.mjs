import {test} from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {RacePresentation,startSignal,signalCount,boundedConfettiCount,finishAge,settledFinish} from "../src/game/racePresentation.ts";

test("race lights follow only the real phase/clock",()=>{
  assert.equal(startSignal("title","countdown",3,0),"idle");
  for(const [seconds,label,lamps] of [[3,"three",1],[2.00000001,"three",1],[2,"two",2],[1,"one",3],[.0001,"one",3]]){
    const s=startSignal("playing","countdown",seconds,0);
    assert.equal(s,label);assert.equal(signalCount(s),lamps);
  }
  assert.equal(startSignal("playing","racing",0,0),"go");
  assert.equal(startSignal("playing","racing",0,1.19),"go");
  assert.equal(startSignal("playing","racing",0,1.2),"off");
  assert.equal(startSignal("playing","finished",0,.2),"off");
  assert.equal(startSignal("playing","countdown",NaN,0),"three");
  assert.equal(finishAge(false,0,1),-1);
  assert.equal(finishAge(true,5,4),-1);
  assert.equal(finishAge(true,5,5.7),.7000000000000002);
  assert.equal(finishAge(true,NaN,6),-1);
  assert.equal(settledFinish(true,true,.159,2.733),true);
  assert.equal(settledFinish(false,true,.1,3),false);
  assert.equal(settledFinish(true,false,.1,3),false);
  assert.equal(settledFinish(true,true,2,3),false);
  assert.equal(settledFinish(true,true,.1,.4),false);
  assert.equal(settledFinish(true,true,NaN,3),false);
});
test("actual Three.js bounded instanced finish presentation, deterministic under replay and quality/reduced motion",()=>{
  const p=new RacePresentation(), scene=new THREE.Scene();scene.add(p.group);
  const args=["playing","racing",0,0,6.2,false,0,-208.5,6.7,8,2,false];
  const update=(age,quality=0,reduce=false,place=1)=>p.update("playing","finished",0,49+age,-212,true,49,-208.5,6.7,place,quality,reduce);
  p.update(...args);assert.deepEqual(p.snapshot,{signal:"go",housings:true,lights:true,confetti:0});
  update(1,0,false,1); const high=p.confetti.count;assert.ok(high>100&&high<=144);assert.ok(p.confetti.visible);
  const matrix=p.confetti.instanceMatrix.array.slice(0,high*16);
  assert.ok(matrix.every(Number.isFinite));assert.equal(p.confetti.castShadow,false);
  assert.equal(p.housing.visible,false);
  update(1,2);assert.ok(p.confetti.count>20&&p.confetti.count<=56);
  update(1,1);assert.ok(p.confetti.count>50&&p.confetti.count<=96);
  update(1,0,true);assert.equal(p.confetti.count,0);assert.equal(p.confetti.visible,false);
  p.reset();assert.equal(p.confetti.count,0);assert.equal(p.housing.visible,true);
  update(1,0,false,1);assert.equal(p.confetti.count,high);
  assert.deepEqual(p.confetti.instanceMatrix.array.slice(0,high*16),matrix);
  update(4.1);assert.equal(p.confetti.count,0);assert.equal(p.confetti.visible,false);
  p.update("playing","racing",0,35,-40,false,0,-208.5,6.7,1,2,false);
  assert.equal(p.confetti.visible,false);assert.equal(p.housing.visible,false);
  assert.equal(boundedConfettiCount(0,true),0);assert.equal(boundedConfettiCount(2,false),56);assert.equal(boundedConfettiCount(3,false),40);
  assert.equal(p.group.children.length,3);
  p.dispose();assert.equal(p.group.parent,null);assert.equal(p.group.children.length,0);
});
