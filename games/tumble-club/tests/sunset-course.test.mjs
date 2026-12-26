import {test} from "node:test";
import assert from "node:assert/strict";
import {LEVELS} from "../src/game/levels.ts";
import {ClubTour,TOUR_COURSES} from "../src/game/clubTour.ts";
import {ProgressionStore,COURSE_IDS} from "../src/game/progression.ts";
const finish=(levelId,place,time)=>({levelId,finished:true,place,time,splashes:0,zaps:0});
test("fourth individual course exposes real bounce/treadmill and distinct environment; original tour is fixed",()=>{
 assert.deepEqual(LEVELS.map(l=>l.id),COURSE_IDS);
 assert.deepEqual(TOUR_COURSES,["cove","frost","forge"]);
 const sunset=LEVELS[3];assert.equal(sunset.id,"sunset");
 assert.equal(sunset.theme.id,"sunset");assert.equal(new Set(LEVELS.map(l=>l.theme.id)).size,4);
 assert.deepEqual(sunset.sections,["sweep","bounce","treadmill","walls","climb"]);
 const t=new ClubTour();assert.equal(t.arm("sunset",1),false);assert.equal(t.view().maxPoints,24);
});
test("old version-two progress and legacy bests migrate unchanged, new course records isolated and persisted",()=>{
 const old={cove:{bestTime:42,bestPlace:2,medal:"silver",clean:true,finishes:4},frost:{bestTime:50,bestPlace:1,medal:"gold",clean:false,finishes:2}};
 const m=new Map([["tumble-club-progress-v2",JSON.stringify(old)],["tumble-club-best-v1",JSON.stringify({forge:72})]]);
 const storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
 const p=new ProgressionStore(storage),before=p.snapshot().courses;
 assert.deepEqual(before.cove,old.cove);assert.deepEqual(before.frost,old.frost);
 assert.equal(before.forge.bestTime,72);assert.equal(before.forge.medal,"none");
 assert.deepEqual(before.sunset,{bestTime:null,bestPlace:null,medal:"none",clean:false,finishes:0});
 assert.ok(p.record(1,finish("sunset",1,37.5)));assert.equal(p.record(1,finish("sunset",1,35)),null);
 const after=p.snapshot().courses;for(const id of TOUR_COURSES)assert.deepEqual(after[id],before[id]);
 assert.equal(after.sunset.bestTime,37.5);assert.equal(after.sunset.medal,"gold");assert.equal(after.sunset.finishes,1);
 after.sunset.bestTime=1;assert.equal(p.snapshot().courses.sunset.bestTime,37.5);
 assert.deepEqual(new ProgressionStore(storage).snapshot(),p.snapshot());
});
