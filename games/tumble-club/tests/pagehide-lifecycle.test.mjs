import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import {createBootSession} from "../src/game/bootLifecycle.ts";
const view=fs.readFileSync(new URL("../src/components/GameView.tsx",import.meta.url),"utf8");
const start=view.indexOf("const onPageHide=(event:PageTransitionEvent)=>"),end=view.indexOf("\n",start);
assert.ok(start>=0&&end>start);
const literal=view.slice(start,end);
const pageHide=new Function("session",ts.transpileModule(literal+"\nreturn onPageHide;",{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText);
function fixture(){
 let run=null;const events=[],game={dispose:()=>events.push("dispose")};
 const session=createBootSession({schedule:fn=>{events.push("schedule");run=fn;return()=>events.push("cancel")},construct:()=>{events.push("construct");return game},publish:()=>events.push("publish"),clear:()=>events.push("clear"),bridge:{ready:()=>events.push("ready"),error:()=>events.push("error")}});
 const onPageHide=pageHide(session);session.start();return{session,events,run:()=>run(),hide:persisted=>onPageHide({persisted})};
}
test("actual pagehide listener is installed and removed with original boot effect",()=>{
 assert.ok(view.includes('window.addEventListener("pagehide",onPageHide);'));
 assert.ok(view.includes('window.removeEventListener("pagehide",onPageHide);'));
});
test("terminal document hide cancels pending construction; persisted bfcache hide does not",()=>{
 const f=fixture();f.hide(true);assert.equal(f.session.phase(),"loading");assert.deepEqual(f.events,["schedule"]);
 f.hide(false);assert.equal(f.session.phase(),"disposed");f.run();f.hide(false);f.session.dispose();
 assert.deepEqual(f.events,["schedule","cancel"]);assert.equal(f.session.getGame(),null);
});
test("persisted ready pagehide retains original live Game; terminal pagehide releases exactly once",()=>{
 const f=fixture();f.run();f.hide(true);assert.equal(f.session.phase(),"ready");assert.ok(f.session.getGame());
 assert.deepEqual(f.events,["schedule","construct","publish","ready"]);
 f.hide(false);f.hide(false);f.session.dispose();assert.equal(f.session.phase(),"disposed");assert.equal(f.session.getGame(),null);
 assert.deepEqual(f.events,["schedule","construct","publish","ready","clear","dispose"]);
});
test("native terminal context error then pagehide/unmount cannot double release or emit late READY",()=>{
 const f=fixture();f.run();f.session.contextLost();f.hide(false);f.session.dispose();
 assert.deepEqual(f.events,["schedule","construct","publish","ready","clear","dispose","error"]);assert.equal(f.session.getGame(),null);
});
