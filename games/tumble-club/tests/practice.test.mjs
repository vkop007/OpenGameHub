import {test} from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {practiceOptions,practiceLabel,placePracticeRunner,PracticeSession} from "../src/game/practice.ts";

const course={startZ:7,finishZ:-100,startPositions:[{x:-1.3,y:0,z:6.2,yaw:Math.PI}],
 checkpoints:[{index:1,x:1,y:0,z:-20,yaw:Math.PI,label:"Sweepers"},{index:2,x:0,y:3.2,z:-54,yaw:Math.PI,label:"Ramp"},{index:3,x:2,y:0,z:-80,yaw:Math.PI,label:"Climb"}]};
test("practice options use actual respawn geometry, sorted real checkpoint goal and finish",()=>{
 const choices=practiceOptions({...course,checkpoints:[course.checkpoints[2],course.checkpoints[0],course.checkpoints[1]]});
 assert.equal(choices.length,4);
 assert.deepEqual(choices.map(x=>[x.startIndex,x.goalIndex]),[[0,1],[1,2],[2,3],[3,null]]);
 assert.deepEqual(choices[0].spawn,{x:-1.3,y:0,z:6.2,yaw:Math.PI,groundY:0});
 assert.deepEqual(choices[2].spawn,{x:0,y:3.25,z:-54.6,yaw:Math.PI,groundY:3.2});
 assert.equal(practiceLabel(choices[2]),"CP2 Ramp → CP3 Climb");
 assert.equal(practiceLabel(choices[3]),"CP3 Climb → Finish");
 const close={...course,checkpoints:[{...course.checkpoints[0]},{...course.checkpoints[1],z:-20.5}]};
 assert.ok(practiceOptions(close).every(o=>o.spawn.z>o.goalZ+(o.goalIndex===null?0:.4)));
});
test("solo practice selected nonzero checkpoint uses exact prior respawn, no scene progression write",()=>{
 const base={pos:new THREE.Vector3(),vel:new THREE.Vector3(1,2,4),respawn:new THREE.Vector3(),checkpoint:0,ground:{},groundY:0,grounded:false,yaw:0,respawnYaw:0};
 const other={id:7},sim={course,player:base,racers:[base,other],autoPlay:true};
 const options=practiceOptions(course),choice=options[2];
 assert.equal(placePracticeRunner(sim,{...choice,startIndex:99}),false);assert.equal(sim.racers.length,2);
 assert.equal(placePracticeRunner(sim,choice),true);
 assert.deepEqual(base.pos.toArray(),[0,3.25,-54.6]);assert.deepEqual(base.respawn.toArray(),base.pos.toArray());
 assert.deepEqual(base.vel.toArray(),[0,0,0]);assert.equal(base.checkpoint,2);assert.equal(base.yaw,Math.PI);
 assert.equal(base.groundY,3.2);assert.equal(base.grounded,true);assert.equal(base.ground,null);assert.equal(base.invuln,1.5);
 assert.equal(placePracticeRunner(sim,options[0]),true);assert.equal(base.invuln,0);
 assert.deepEqual(sim.racers,[base]);assert.equal(sim.autoPlay,false);
});
test("practice progress does not complete without a real earned checkpoint event, time stays frozen on success",()=>{
 const options=practiceOptions(course),s=new PracticeSession(options[1],options);
 assert.equal(s.nextStartIndex,2);
 assert.equal(s.view(-100,5,1,2).complete,false);assert.equal(s.view(-100,5,1,2).progress,.98);
 assert.equal(s.observe(1,false,1,0),false);assert.equal(s.observe(2,false,NaN,0),false);
 assert.equal(s.observe(2,false,3.75,0),true);
 assert.equal(s.observe(3,true,9,9),false);
 const v=s.view(-54.2,10,2,1);assert.equal(v.complete,true);assert.equal(v.elapsed,3.75);assert.equal(v.progress,1);
 assert.equal(v.splashes,2);assert.equal(v.zaps,1);
});
test("last sector requires actual finish event and actual valid finish time; retry uses fresh session",()=>{
 const o=practiceOptions(course),s=new PracticeSession(o.at(-1),o);
 assert.equal(s.nextStartIndex,null);
 assert.equal(s.observe(4,false,2,0),false);assert.equal(s.observe(4,true,3,4),false);assert.equal(s.observe(4,true,3,0),false);
 assert.equal(s.observe(3,true,7.8,7.7),true);assert.equal(s.view(-101,8,0,0).elapsed,7.7);
 const retry=new PracticeSession(s.option,o);assert.equal(retry.complete,false);assert.equal(retry.view(s.option.spawn.z,0,0,0).progress,0);
});
