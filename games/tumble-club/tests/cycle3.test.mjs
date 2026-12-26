import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgressionStore, medalForPlace } from '../src/game/progression.ts';
import { GhostRecorder,GhostLibrary,sampleGhost,GHOST_MAX_SECONDS } from '../src/game/ghost.ts';
const finish=(patch={})=>({levelId:'cove',finished:true,time:60,place:8,splashes:1,zaps:0,...patch});

test('opaque storage fallback preserves faster best, rank medal and clean run after repeats and course changes',()=>{
  const denied={getItem(){throw new DOMException('Storage denied','SecurityError')},setItem(){throw new Error('denied')}};
  const s=new ProgressionStore(denied);
  assert.equal(s.sessionOnly,true);
  const first=s.record(1,finish());
  assert.equal(first.newBest,true);assert.equal(first.medal,'bronze');
  const slower=s.record(2,finish({time:75,place:3,splashes:0}));
  assert.equal(slower.newBest,false);assert.equal(slower.previousBest,60);
  assert.equal(slower.bestTime,60);assert.equal(slower.delta,15);
  assert.equal(slower.newMedal,true);assert.equal(slower.bestMedal,'silver');assert.equal(slower.newClean,true);
  const tie=s.record(3,finish({time:60,place:4}));
  assert.equal(tie.newBest,false);assert.equal(tie.newMedal,false);assert.equal(tie.bestMedal,'silver');
  const faster=s.record(4,finish({time:52,place:1,splashes:0}));
  assert.equal(faster.newBest,true);assert.equal(faster.delta,-8);assert.equal(faster.bestMedal,'gold');
  const different=s.record(5,finish({levelId:'frost',time:81,place:3}));
  assert.equal(different.newBest,true);
  const snapshot=s.snapshot();
  assert.deepEqual(snapshot.courses.cove,{bestTime:52,bestPlace:1,medal:'gold',clean:true,finishes:4});
  assert.equal(snapshot.courses.frost.medal,'silver');assert.equal(snapshot.courses.forge.finishes,0);
  snapshot.courses.cove.bestTime=999;
  assert.equal(s.snapshot().courses.cove.bestTime,52);
});

test('invalid, unfinished and duplicate result events never grant progress',()=>{
  const s=new ProgressionStore();
  for(const patch of [{finished:false},{time:0},{time:NaN},{time:Infinity},{place:0},{place:9},{splashes:-1},{zaps:.2},{levelId:'fake'}]){
    assert.equal(s.record(1,finish(patch)),null);
  }
  assert.equal(s.snapshot().courses.cove.finishes,0);
  assert.ok(s.record(1,finish()));
  assert.equal(s.record(1,finish({time:43,place:1})),null);
  assert.equal(s.record(0,finish()),null);
  assert.equal(s.snapshot().courses.cove.bestTime,60);
  assert.equal(s.record(2,finish({time:60})).newBest,false);
  assert.equal(s.snapshot().courses.cove.finishes,2);
  assert.deepEqual([1,2,3,4,8,9].map(medalForPlace),['gold','silver','silver','bronze','bronze','none']);
});

test('optional local storage migrates legacy time and falls back in session on quota failure',()=>{
  const data=new Map([['tumble-club-best-v1',JSON.stringify({cove:72,fake:1,frost:-5})]]);
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const s=new ProgressionStore(storage);
  assert.equal(s.sessionOnly,false);assert.equal(s.snapshot().courses.cove.bestTime,72);
  assert.equal(s.snapshot().courses.cove.medal,'none');
  assert.equal(s.record(1,finish({time:75,place:1})).newBest,false);
  const restored=new ProgressionStore(storage);
  assert.equal(restored.snapshot().courses.cove.medal,'gold');
  assert.equal(restored.snapshot().courses.cove.bestTime,72);
  const broken=new ProgressionStore({getItem:()=>null,setItem(){throw new DOMException('Quota','QuotaExceededError')}});
  assert.equal(broken.sessionOnly,false);
  assert.equal(broken.record(1,finish()).bestTime,60);
  assert.equal(broken.sessionOnly,true);assert.equal(broken.record(2,finish({time:77})).bestTime,60);
});

test('ghost fixed sample interpolation handles yaw wrap, reset discontinuity and bounded duration',()=>{
  const rec=new GhostRecorder();
  rec.capture(0,{x:0,y:0,z:0,yaw:Math.PI-.1},true);
  rec.capture(.05,{x:.5,y:0,z:0,yaw:Math.PI},false); // not sampled
  rec.capture(.1,{x:1,y:0,z:0,yaw:-Math.PI+.1});
  rec.capture(.2,{x:21,y:7,z:-40,yaw:0},true,true);
  rec.capture(.3,{x:22,y:7,z:-40,yaw:0},true);
  const clip=rec.finish(.3);
  assert.ok(clip);assert.equal(clip.count,4);
  const out={x:0,y:0,z:0,yaw:0};
  assert.equal(sampleGhost(clip,.05,out),true);assert.ok(Math.abs(out.x-.5)<1e-6);
  assert.ok(Math.abs(Math.abs(out.yaw)-Math.PI)<1e-5);
  sampleGhost(clip,.15,out);assert.ok(Math.abs(out.x-1)<1e-5);
  sampleGhost(clip,.21,out);assert.ok(out.x>21&&out.x<22);
  assert.equal(sampleGhost(clip,.31,out),false);
  rec.reset();assert.equal(rec.finish(.3),null);
  rec.capture(0,{x:0,y:0,z:0,yaw:0},true);rec.capture(GHOST_MAX_SECONDS+1,{x:1,y:0,z:0,yaw:0});
  assert.equal(rec.finish(GHOST_MAX_SECONDS+1),null);
});

test('ghost records are per-course, fastest successful clip only, memory bounded',()=>{
  const record=new GhostRecorder(),library=new GhostLibrary();
  const make=(duration)=>{
    record.reset();
    for(let i=0;i<=duration*60;i++){
      const t=i/60;
      record.capture(t,{x:0,y:0,z:-t*8,yaw:Math.PI},i===duration*60);
    }
    return record.finish(duration);
  };
  const slow=make(10),fast=make(9),other=make(14);
  assert.ok(slow&&fast&&other);assert.ok(slow.frames.byteLength<3000);
  assert.equal(library.add('cove',slow),true);assert.equal(library.add('cove',slow),false);
  assert.equal(library.add('cove',fast),true);assert.equal(library.add('cove',slow),false);
  assert.equal(library.add('frost',other),true);assert.equal(library.add('forge',null),false);
  assert.deepEqual(library.times(),{cove:9,frost:14});
  assert.equal(library.get('cove'),fast);
  const long=make(480);assert.ok(long);assert.ok(long.frames.byteLength<=116000);
});
