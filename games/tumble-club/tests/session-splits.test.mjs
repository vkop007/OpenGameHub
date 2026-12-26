import {test} from "node:test";
import assert from "node:assert/strict";
import {SplitRecorder,SessionSplitLibrary,summarizeSplits,formatSplitDelta,MAX_SPLITS} from "../src/game/sessionSplits.ts";
const make=(time,points)=>({time,total:points.length-1,splits:points});

test("records exact actual checkpoint advances, skips stay unavailable, same/invalid/decreasing never fabricate",()=>{
  const r=new SplitRecorder();r.reset(4);
  assert.equal(r.observe(0,0),false);
  assert.equal(r.observe(1,3.25),true);assert.equal(r.observe(1,4),false);
  assert.equal(r.observe(5,5),false);assert.equal(r.observe(2,NaN),false);
  assert.equal(r.observe(2,1),false);assert.equal(r.observe(3,8),true);
  assert.equal(r.observe(2,9),false);assert.equal(r.observe(4,10),true);
  assert.equal(r.finish(9),null);assert.equal(r.finish(NaN),null);
  const run=r.finish(12);assert.deepEqual(run.splits,[0,3.25,null,8,10]);
  assert.ok(Object.isFrozen(run)&&Object.isFrozen(run.splits));
  r.reset(4);assert.deepEqual(r.snapshot().splits,[0,null,null,null,null]);assert.equal(r.live(null,0),null);
  r.reset(MAX_SPLITS+1);assert.equal(r.snapshot().total,0);assert.equal(r.finish(10),null);
});

test("only fastest valid completed course run owns immutable reference; slower/ties/abandoned never replace",()=>{
  const store=new SessionSplitLibrary(),first=make(12,[0,3,6,9]);
  assert.equal(store.record("cove",first,false),false);assert.equal(store.get("cove"),null);
  assert.equal(store.record("cove",first,true),true);
  first.splits[1]=99;assert.equal(store.get("cove").splits[1],3);
  assert.equal(store.record("cove",make(13,[0,2,6,8]),true),false);
  assert.equal(store.record("cove",make(12,[0,2,5,8]),true),false);
  const frozen=store.get("cove",3);assert.equal(frozen.time,12);
  assert.equal(store.get("cove",4),null);assert.equal(store.get("frost"),null);
  assert.equal(store.record("cove",make(11,[0,2,null,8]),true),true);
  assert.equal(frozen.time,12);assert.equal(store.get("cove").time,11);
  assert.equal(store.record("forge",make(21,[0,9,15]),true),true);
  assert.equal(store.get("forge").time,21);
  assert.equal(store.record("frost",make(4,[0,3,2]),true),false);
  assert.equal(store.record("unknown",make(4,[0,2]),true),false);
  assert.equal(store.record("frost",make(4,[0,NaN]),true),false);
  assert.equal(store.record("frost",make(4,[0,5]),true),false);
  assert.deepEqual(store.times(),{cove:11,forge:21});
  assert.equal(new SessionSplitLibrary().get("cove"),null);
});
test("cumulative and sector comparison only at matching exact points, missing adjacent sectors remain null",()=>{
  const ref=make(14,[0,3,6,9,12]),run=make(13,[0,2.5,null,9.1,11]);
  const s=summarizeSplits("cove",run,ref);
  assert.deepEqual([s.compared,s.ahead,s.behind,s.tied],[3,2,1,0]);
  assert.equal(s.rows[0].delta,-.5);assert.equal(s.rows[0].sectorDelta,-.5);
  assert.equal(s.rows[1].time,null);assert.equal(s.rows[1].delta,null);
  assert.ok(Math.abs(s.rows[2].delta-.1)<1e-9);assert.equal(s.rows[2].sectorDelta,null);
  assert.equal(s.rows[3].delta,-1);assert.ok(Math.abs(s.rows[3].sectorDelta+1.1)<1e-9);
  const missing=summarizeSplits("cove",make(14,[0,3,6,9,12]),make(15,[0,3,null,10,12.001]));
  assert.equal(missing.compared,3);assert.equal(missing.tied,2);assert.equal(missing.rows[1].outcome,"missing");
  assert.equal(missing.rows[2].sectorDelta,null);
  assert.equal(summarizeSplits("cove",run,null).compared,0);
  assert.equal(summarizeSplits("cove",run,make(13,[0,NaN,null,8,11])).referenceTime,null);
  assert.equal(formatSplitDelta(-.42),"−0.42s");assert.equal(formatSplitDelta(.42),"+0.42s");
  assert.equal(formatSplitDelta(-.001),"0.00s");assert.equal(formatSplitDelta(null),"—");
});
test("live split respects real event age and frozen reference, missing/reference/tie and reset",()=>{
  const r=new SplitRecorder();r.reset(3);
  const ref=make(20,[0,5,null,15]);
  assert.equal(r.live(ref,5),null);
  r.observe(1,4);const a=r.live(ref,4.2);
  assert.equal(a.delta,-1);assert.equal(a.outcome,"ahead");assert.equal(a.sectorDelta,-1);assert.equal(a.referenceTime,20);
  assert.equal(r.live(null,4.3).outcome,"baseline");
  assert.equal(r.live(ref,6.5),null);r.observe(2,10);
  assert.equal(r.live(ref,10).outcome,"missing");
  r.observe(3,15.001);
  assert.equal(r.live(ref,15.1).outcome,"tie");assert.equal(r.live(ref,15.1).sectorDelta,null);
  assert.equal(r.live(ref,14),null);r.reset(3);assert.equal(r.live(ref,15.1),null);
});
