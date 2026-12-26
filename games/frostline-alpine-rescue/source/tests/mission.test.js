import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RescueMission, blankRecords, recordResult, PROFILES, OBJECTIVES } from '../src/mission.js';

const progress = [335,700,1040,1390,1760,2145];
function drive(m, i, overrides={}) {
  return m.step({dt:.016, progress:progress[i], distance:5, crossed:true, speed:15, offRoadDistance:0, ...overrides});
}
function stop(m,i) {
  for(let t=0;t<m.profile.stopSeconds*60+1;t++) {
    m.step({dt:1/60,progress:progress[i],distance:3,crossed:true,speed:.01,offRoadDistance:0});
    if(m.completed>i)break;
  }
}
test('six meaningful sequential objectives and result', () => {
  const m=new RescueMission('standard',progress);
  drive(m,0); assert.equal(m.completed,1);
  drive(m,1); assert.equal(m.completed,1,'driving through crew stop never boards them');
  stop(m,1); assert.equal(m.completed,2);assert.ok(m.crewOnboard);
  stop(m,2); assert.equal(m.completed,3);assert.ok(m.cargoOnboard);
  drive(m,3,{speed:11}); drive(m,4);stop(m,5);
  const r=m.result();
  assert.equal(m.completed,OBJECTIVES.length);
  assert.ok(r.success&&r.crewRescued&&r.cargoDelivered);
  assert.equal(r.medal,'Gold');
  assert.ok(r.score>6000);
});
test('loading must remain stationary; interrupted transfer resets', () => {
  const m=new RescueMission('standard',progress);drive(m,0);
  for(let i=0;i<5;i++)m.step({dt:.2,progress:700,distance:4,speed:0,offRoadDistance:0});
  assert.ok(m.hold>.9&&m.completed===1);
  drive(m,1,{speed:2.5});
  assert.equal(m.hold,0);
  stop(m,1);assert.equal(m.completed,2);
});
test('ice speed limits and shoulder damage depend on actual inputs', () => {
  const safe=new RescueMission('standard',progress);
  const unsafe=new RescueMission('standard',progress);
  for(let i=0;i<200;i++){
    const frame={dt:.05,progress:1160,distance:50,crossed:false,offRoadDistance:0};
    safe.step({...frame,speed:12});
    unsafe.step({...frame,speed:24});
  }
  assert.equal(safe.integrity,100);
  assert.ok(unsafe.integrity < 85);
  unsafe.step({dt:.1,progress:1160,distance:50,speed:5,offRoadDistance:14,collisionDamage:8});
  assert.ok(unsafe.integrity < 80);
});
test('recovery penalties and mission expiry, whiteout profile differs', () => {
  const m=new RescueMission('whiteout',progress);drive(m,0);
  m.recover();assert.equal(Math.round(m.elapsed),10);assert.equal(m.integrity,93);assert.equal(m.completed,1);
  m.elapsed=m.profile.limit-.1;
  m.step({dt:.2,progress:800,distance:2,speed:0,offRoadDistance:0});
  assert.ok(m.done&&!m.success);
  assert.equal(m.result().medal,'Incomplete');assert.equal(m.score,1000);
  assert.ok(PROFILES[1].limit<PROFILES[0].limit&&PROFILES[1].stopSeconds>PROFILES[0].stopSeconds&&PROFILES[1].grip<PROFILES[0].grip);
});
test('session records stay separate by profile, retain best only on success', () => {
  const records=blankRecords();
  const m=new RescueMission('standard',progress);
  drive(m,0);stop(m,1);stop(m,2);drive(m,3,{speed:10});drive(m,4);stop(m,5);
  const r=recordResult(records,m.result());
  assert.ok(r.isNewBest&&r.bestScore>6000&&r.completed===1);
  const oldScore=records.standard.bestScore;
  recordResult(records,{profileId:'standard',success:false,score:1000,elapsed:300,medal:'Incomplete'});
  assert.equal(records.standard.bestScore,oldScore);
  assert.equal(records.standard.attempts,2);
  assert.equal(records.whiteout.completed,0);
});
test('invalid checkpoint route fails early',()=>assert.throws(()=>new RescueMission('standard',[1,2,3]),/six ordered/));
