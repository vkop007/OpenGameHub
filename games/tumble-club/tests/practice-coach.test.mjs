import {test} from "node:test";
import assert from "node:assert/strict";
import {sectorCoach,practiceFeedback} from "../src/game/practiceCoach.ts";
import {practiceOptions,PracticeSession} from "../src/game/practice.ts";
const section=(type,label,zIn,zOut)=>({type,label,zIn,zOut,oz:0,aiEnd:zOut});
const sections=[section("sweep","SWEEPERS",2,-20),section("hammer","HAMMERS",-19,-44),section("climb","THE CLIMB",-44,-80)];
test("coach derives distances and obstacle focus from actual overlap, not target label",()=>{
 const c=sectorCoach(-18,-41,sections);
 assert.equal(c.meters,23);assert.equal(c.title,"HAMMERS");
 assert.deepEqual(c.focus.map(x=>[x.type,x.overlap]),[["hammer",22],["sweep",2]]);
 assert.match(c.tip,/swing/);
 const fake=sectorCoach(5,3,sections);assert.equal(fake.title,"Approach");
 assert.deepEqual(fake.focus,[]);assert.equal(fake.meters,2);
});
test("submeter fragments retain honest approach guidance, no distant hazards",()=>{
 const c=sectorCoach(3,1.5,sections);
 assert.equal(c.title,"Approach");assert.equal(c.focus[0].overlap,.5);
 assert.equal(sectorCoach(-18,-19.5,sections).title,"Approach");
 assert.equal(sectorCoach(Infinity,-15,sections).meters,0);
 assert.equal(sectorCoach(0,0,sections).meters,0);
});
test("briefing persists for selected actual sector through retry and frozen complete",()=>{
 const options=practiceOptions({startZ:7,finishZ:-70,startPositions:[{x:0,y:0,z:6.2,yaw:0}],checkpoints:[{index:1,x:0,y:0,z:-19,yaw:0,label:"Misleading name"},{index:2,x:0,y:0,z:-41,yaw:0,label:"Not hammer"}],sections});
 const selected=options[1];assert.equal(selected.coach.title,"HAMMERS");
 const session=new PracticeSession(selected,options);
 assert.deepEqual(session.view(-28,2,0,0).coach,selected.coach);
 assert.equal(session.observe(1,false,3,0),false);
 assert.equal(session.observe(2,false,4,0),true);
 assert.deepEqual(session.view(-41,10,0,0).coach,selected.coach);
 assert.equal(session.view(-41,10,0,0).elapsed,4);
 assert.deepEqual(new PracticeSession(selected,options).view(-19,0,0,0).coach,selected.coach);
});

test("feedback only uses genuine attempt penalties, not a best or medal",()=>{
 assert.match(practiceFeedback(0,0),/Clean sector/);
 assert.match(practiceFeedback(1,0),/without falls/);
 assert.match(practiceFeedback(0,1),/stop on red/);
 assert.match(practiceFeedback(2,3),/falls and zaps/);
 assert.equal(practiceFeedback(NaN,0),"Sector completed.");
});
