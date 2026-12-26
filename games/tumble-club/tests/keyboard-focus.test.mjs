import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import {isNativeControl} from "../src/game/keyboardFocus.ts";
const read=p=>fs.readFileSync(new URL(p,import.meta.url),"utf8"),engine=read("../src/game/render.ts"),view=read("../src/components/GameView.tsx");
const native=engine.slice(engine.indexOf("private handleKey(e: KeyboardEvent, down: boolean)"),engine.indexOf("\n  setVirtual("));
const react=view.slice(view.indexOf("const onKey = (e: KeyboardEvent) => {"),view.indexOf('    window.addEventListener("keydown", onKey);'));
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
const GameInput=new Function("isNativeControl","sfx","calls",compile("class Input{"+native+"}\nreturn Input;")); 
const reactFn=new Function("isNativeControl","gameRef","hud","practiceMenu","tourMenu","setPracticeMenu","setTourMenu","togglePause","continueTour","restart","play",compile(react+"\nreturn onKey;"));
function fixture(phase="title",opts={}){
 const calls=[],sfx={unlock:()=>calls.push("unlock")},Input=GameInput(isNativeControl,sfx,calls),api=new Input();
 Object.assign(api,{paused:!!opts.paused,keys:new Set(),input:{jumpPressed:false,dive:false,kick:false}});
 const gameRef={current:api};
 const onKey=reactFn(isNativeControl,gameRef,{phase,practice:opts.practice,tour:opts.tour},!!opts.practiceMenu,!!opts.tourMenu,v=>calls.push("practiceMenu "+v),v=>calls.push("tourMenu "+v),()=>calls.push("pause"),()=>calls.push("advance"),()=>calls.push("restart"),()=>calls.push("play"));
 const event=(code,ui=false,down=true)=>{
  let prevented=0;const html={closest:()=>ui?html:null},e={code,repeat:false,target:html,preventDefault:()=>prevented++};
  api.handleKey(e,down);if(down)onKey(e);
  return {prevented,calls:[...calls],keys:[...api.keys],input:{...api.input}};
 };
 return{api,event,onKey,gameRef,calls};
}
test("focus target helper handles native control descendants and ordinary canvas/body",()=>{
 const control={},buttonChild={closest:s=>{assert.ok(s.includes("button")&&s.includes("select")&&s.includes("textarea")&&s.includes("[role=button]"));return control;}};
 assert.equal(isNativeControl(buttonChild),true);assert.equal(isNativeControl({closest:()=>null}),false);assert.equal(isNativeControl(null),false);assert.equal(isNativeControl({}),false);
});
test("actual production keyboard handler never steals focused Enter/Space/arrows/typing or queues game keys",()=>{
 const cases=[
  ["title","Enter",{}],["title","Space",{}],["title","Enter",{practiceMenu:true}],["title","Space",{tourMenu:true}],
  ["title","ArrowDown",{practiceMenu:true}],["title","ArrowUp",{practiceMenu:true}],["title","Space",{practiceMenu:true}],
  ["finished","Enter",{}],["finished","Space",{}],["finished","Enter",{tour:{awaitingNext:true}}],["finished","Enter",{practice:{complete:true}}],
  ["racing","Space",{}],["racing","Space",{paused:true}],["racing","KeyW",{}],["racing","KeyP",{}],
 ];
 for(const [phase,code,opts] of cases){
  const f=fixture(phase,opts);for(const down of [true,false]){
   const r=f.event(code,true,down);assert.equal(r.prevented,0,phase+":"+code);assert.deepEqual(r.calls,[]);assert.deepEqual(r.keys,[]);assert.deepEqual(r.input,{jumpPressed:false,dive:false,kick:false});
  }
 }
});
test("actual production canvas/body Enter, movement, action and pause shortcuts are retained",()=>{
 let f=fixture("title");assert.deepEqual(f.event("Enter").calls,["unlock","play"]);
 f=fixture("finished");assert.deepEqual(f.event("Enter").calls,["unlock","play"]);
 f=fixture("finished",{tour:{awaitingNext:true}});assert.deepEqual(f.event("Enter").calls,["unlock","advance"]);
 f=fixture("finished",{practice:{complete:true}});assert.deepEqual(f.event("Enter").calls,["unlock","restart"]);
 for(const code of ["KeyW","ArrowUp","Space","ShiftLeft","KeyK"]){
  f=fixture("racing");const down=f.event(code);assert.ok(down.keys.includes(code));assert.deepEqual(down.calls,["unlock"]);
  const up=f.event(code,false,false);assert.deepEqual(up.keys,[]);
 }
 f=fixture("racing");assert.deepEqual(f.event("Escape").calls,["pause"]);
 f=fixture("racing");assert.deepEqual(f.event("KeyP").calls,["pause"]);
 f=fixture("title",{practiceMenu:true});assert.deepEqual(f.event("Escape").calls,["practiceMenu false","tourMenu false"]);
});
test("actual production held canvas keyup clears after focus shift without cancelling native action",()=>{
 for(const code of ["KeyW","ArrowUp","Space","ShiftLeft","KeyK"]){
  const f=fixture("racing");f.event(code);assert.ok(f.api.keys.has(code));const up=f.event(code,true,false);
  assert.equal(up.prevented,0);assert.equal(f.api.keys.has(code),false);
 }
});

test("boot still installs no UI shortcuts before READY and stale callback ignores a released Game",()=>{
 assert.ok(view.includes("if(!bootReady)return;")&&view.includes("if(!gameRef.current||e.repeat) return;"));
 const f=fixture("title");f.gameRef.current=null;
 for(const code of ["Enter","KeyP","Escape","Space","ArrowUp","KeyW"]){
  let prevented=0;f.onKey({code,repeat:false,target:{closest:()=>null},preventDefault:()=>prevented++});
  assert.equal(prevented,0);assert.deepEqual(f.calls,[]);assert.deepEqual([...f.api.keys],[]);
 }
});
