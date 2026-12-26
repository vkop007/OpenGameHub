import {test} from "node:test";
import assert from "node:assert/strict";
import {ClubTour} from "../src/game/clubTour.ts";
const result=(levelId,place,time=10,splashes=0,zaps=0)=>({levelId,place,time,splashes,zaps,finished:true});
test("only expected genuine course and current armed run can count, retries reject stale runs",()=>{
 const t=new ClubTour();assert.equal(t.view().round,1);assert.equal(t.view().course,"cove");assert.equal(t.view().points,0);
 assert.equal(t.arm("forge",1),false);assert.equal(t.accept(1,result("cove",1)),false);
 assert.ok(t.arm("cove",1));assert.equal(t.advance(),false);
 assert.ok(t.arm("cove",2));assert.equal(t.accept(1,result("cove",1)),false);assert.equal(t.arm("cove",2),false);
 assert.equal(t.accept(2,{...result("cove",1),finished:false}),false);assert.equal(t.accept(2,result("frost",1)),false);
 assert.ok(t.accept(2,result("cove",1,42.5,2,1)));assert.equal(t.view().points,8);assert.equal(t.view().awaitingNext,true);
 assert.equal(t.accept(2,result("cove",1)),false);assert.equal(t.arm("cove",3),false);assert.equal(t.arm("frost",3),false);
 assert.ok(t.advance());assert.equal(t.advance(),false);assert.equal(t.view().course,"frost");assert.ok(t.arm("frost",3));
});
test("all three genuine finishes generate only the user's own points, aggregate exact, no double count",()=>{
 const t=new ClubTour();
 assert.ok(t.arm("cove",5)&&t.accept(5,result("cove",2,46.5,1,0))&&t.advance());
 assert.ok(t.arm("frost",6)&&t.accept(6,result("frost",8,80,3,0))&&t.advance());
 assert.ok(t.arm("forge",7)&&t.accept(7,result("forge",1,31.25,0,0)));
 const v=t.view();assert.equal(v.complete,true);assert.equal(v.round,3);assert.equal(v.nextCourse,null);assert.equal(v.points,16);assert.equal(v.maxPoints,24);assert.equal(v.elapsed,157.75);assert.equal(v.falls,4);assert.equal(v.zaps,0);
 assert.deepEqual(v.rounds.map(r=>[r.course,r.points]),[["cove",7],["frost",1],["forge",8]]);
 assert.equal(t.advance(),false);assert.equal(t.arm("forge",8),false);assert.equal(t.accept(7,result("forge",1)),false);
 // No mutation of internal accepted rows via view.
 v.rounds[0].points=999;assert.equal(t.view().points,16);
});
test("invalid result cannot score; abandon creates clean separate session",()=>{
 const t=new ClubTour();assert.ok(t.arm("cove",4));
 for(const x of [result("cove",0),result("cove",9),result("cove",1,NaN),result("cove",1,-1),result("cove",1,86400),result("cove",1,10,-1,0),result("cove",1,10,0,Infinity)])assert.equal(t.accept(4,x),false);
 assert.equal(t.view().points,0);assert.ok(t.accept(4,result("cove",3)));
 const newTour=new ClubTour();assert.equal(newTour.view().points,0);assert.equal(newTour.view().round,1);assert.deepEqual(newTour.view().rounds,[]);
 assert.equal(newTour.accept(4,result("cove",3)),false);
});
