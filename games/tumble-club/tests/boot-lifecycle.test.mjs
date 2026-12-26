import test from 'node:test';import assert from 'node:assert/strict';
import {createBootSession,scheduleBootPaint} from '../src/game/bootLifecycle.ts';
import {GameLifecycleBridge,GRAPHICS_ERROR,CONTEXT_ERROR,BRIDGE_NAMESPACE} from '../src/game/bridge.ts';
function fakeHost(hidden=false){
 let key=0,ms=0;const raf=new Map(),timers=new Map();
 return {hidden:()=>hidden,requestAnimationFrame(fn){raf.set(++key,fn);return key;},cancelAnimationFrame(id){raf.delete(id);},setTimeout(fn,d){timers.set(++key,{fn,at:ms+d});return key;},clearTimeout(id){timers.delete(id);},
 frame(){const list=[...raf.entries()];raf.clear();for(const [,fn]of list)fn(ms);},advance(t){ms+=t;const due=[...timers].filter(([,x])=>x.at<=ms);for(const [k,x]of due)if(timers.delete(k))x.fn();},
 pending(){return{raf:raf.size,timers:timers.size};}};
}
function fixture(opts={}){
 const host=fakeHost(opts.hidden),sent=[],states=[],errors=[],published=[],cleared=[];let created=0,disposed=0,gameRef=null,session;
 const bridge={ready:()=>sent.push('READY'),error:lost=>sent.push(lost?'CONTEXT_ERROR':'ERROR')};
 const g={dispose(){disposed++;}};
 session=createBootSession({schedule:fn=>scheduleBootPaint(fn,host),construct(){created++;opts.inside?.({session,g});if(opts.fail)throw Error('failed');return opts.empty?null:g;},isContextLost:()=>!!opts.lost,publish(x){gameRef=x;published.push(x);},clear(x){if(gameRef===x)gameRef=null;cleared.push(x);},onState:x=>states.push(x.phase),onError:x=>errors.push(x),bridge});
 return {host,session,sent,states,errors,published,cleared,g,stats:()=>({created,disposed,gameRef})};
}
test('actual construction is not called until bounded scheduler, never publishes early; two frame opportunity',()=>{
 const f=fixture();f.session.start();f.session.start();assert.equal(f.session.getGame(),null);assert.equal(f.stats().created,0);f.host.frame();assert.equal(f.stats().created,0);assert.deepEqual(f.sent,[]);assert.equal(f.session.phase(),'loading');f.host.frame();assert.equal(f.stats().created,1);assert.equal(f.session.getGame(),f.g);assert.deepEqual(f.sent,['READY']);assert.deepEqual(f.states,['ready']);assert.deepEqual(f.host.pending(),{raf:0,timers:0});f.host.advance(1000);assert.equal(f.stats().created,1);
});
test('visible RAF stalled bounded timeout wakes once, no fake ready before actual construct',()=>{
 const f=fixture();f.session.start();f.host.advance(49);assert.equal(f.stats().created,0);f.host.advance(1);assert.equal(f.stats().created,1);f.host.frame();f.host.frame();assert.equal(f.stats().created,1);assert.deepEqual(f.sent,['READY']);
});
test('hidden document uses task fallback not throttled RAF',()=>{
 const f=fixture({hidden:true});f.session.start();assert.deepEqual(f.host.pending(),{raf:0,timers:1});f.host.advance(0);assert.deepEqual(f.sent,['READY']);assert.equal(f.stats().created,1);
});
test('context loss before scheduled startup cancels all work and never constructs',()=>{
 const f=fixture();f.session.start();f.session.contextLost();f.session.contextLost();f.host.frame();f.host.frame();f.host.advance(1000);assert.equal(f.stats().created,0);assert.equal(f.session.getGame(),null);assert.deepEqual(f.sent,['CONTEXT_ERROR']);assert.deepEqual(f.states,['error']);
});
test('context loss synchronously inside constructor discards returned object and does not ready',()=>{
 const f=fixture({inside:({session})=>session.contextLost()});f.session.start();f.host.advance(50);assert.equal(f.stats().created,1);assert.equal(f.stats().disposed,1);assert.equal(f.session.getGame(),null);assert.equal(f.published.length,0);assert.deepEqual(f.sent,['CONTEXT_ERROR']);f.session.dispose();assert.equal(f.stats().disposed,1);
});
test('constructor throws once, generic error, never retry',()=>{
 const f=fixture({fail:true});f.session.start();f.host.advance(50);f.session.start();f.host.advance(100);assert.equal(f.stats().created,1);assert.equal(f.session.getGame(),null);assert.deepEqual(f.sent,['ERROR']);assert.equal(f.errors.length,1);assert.deepEqual(f.states,['error']);
});
test('context already lost after returned Game prevents publishing READY and disposes once',()=>{
 const f=fixture({lost:true});f.session.start();f.host.advance(50);assert.equal(f.stats().disposed,1);assert.equal(f.published.length,0);assert.deepEqual(f.sent,['CONTEXT_ERROR']);
});
test('ready then actual context lost cleans old game once and bridge receives legitimate later error',()=>{
 const f=fixture();f.session.start();f.host.frame();f.host.frame();f.session.contextLost();f.session.contextLost();assert.equal(f.session.getGame(),null);assert.equal(f.stats().gameRef,null);assert.equal(f.stats().disposed,1);assert.deepEqual(f.sent,['READY','CONTEXT_ERROR']);assert.deepEqual(f.states,['ready','error']);f.session.dispose();assert.equal(f.stats().disposed,1);
});
test('unmount before startup cancels and never produces terminal error or ready',()=>{
 const f=fixture();f.session.start();f.host.frame();f.session.dispose();f.host.frame();f.host.advance(100);assert.equal(f.stats().created,0);assert.deepEqual(f.sent,[]);assert.equal(f.session.phase(),'disposed');assert.deepEqual(f.host.pending(),{raf:0,timers:0});
});
test('unmount inside synchronous constructor discards newly returned resource once',()=>{
 const f=fixture({inside:({session})=>session.dispose()});f.session.start();f.host.advance(50);assert.equal(f.stats().disposed,1);assert.deepEqual(f.sent,[]);assert.equal(f.published.length,0);
});
test('normal ready unmount releases precisely once, no invented error',()=>{
 const f=fixture();f.session.start();f.host.advance(50);f.session.dispose();f.session.dispose();f.session.contextLost();assert.equal(f.stats().disposed,1);assert.equal(f.stats().gameRef,null);assert.deepEqual(f.sent,['READY']);assert.equal(f.session.getGame(),null);
});
test('source actual lifecycle bridge authentic late host init replays latest state only',()=>{
 const delivered=[],portSent=[],parent={postMessage:(m)=>delivered.push(m)},fake={parent,addEventListener(t,h){this.handler=h},removeEventListener(){}},bridge=new GameLifecycleBridge(fake),host=fakeHost(),session=createBootSession({schedule:fn=>scheduleBootPaint(fn,host),construct:()=>({dispose(){}}),bridge});
 session.start();host.advance(50);session.contextLost();const port={start(){},close(){},postMessage(m){portSent.push(m);}};
 fake.handler({source:{},data:{namespace:BRIDGE_NAMESPACE,type:'BRIDGE_INIT'},ports:[port]});assert.equal(portSent.length,0);
 fake.handler({source:parent,data:{namespace:BRIDGE_NAMESPACE,type:'BRIDGE_INIT'},ports:[port]});assert.equal(portSent.length,1);assert.equal(portSent[0].type,'GAME_ERROR');assert.equal(portSent[0].payload.message,CONTEXT_ERROR);assert.deepEqual(delivered.map(x=>x.type),['GAME_READY','GAME_ERROR']);
});
test('scheduling failure is one actual boot error; no constructor or retry',()=>{
 let starts=0,errors=0,states=[];const session=createBootSession({schedule(){throw Error('scheduler');},construct(){starts++;return{}},bridge:{ready(){throw Error('false ready');},error(){errors++;}},onState:x=>states.push(x.phase)});
 session.start();session.start();assert.equal(starts,0);assert.equal(errors,1);assert.deepEqual(states,['error']);
});
test('failed publication releases returned engine exactly once and no ready',()=>{
 let disposed=0,cleared=0,errors=0,ready=0;const host=fakeHost(),session=createBootSession({schedule:f=>scheduleBootPaint(f,host),construct:()=>({dispose(){disposed++;}}),publish(){throw Error('publish failed')},clear(){cleared++;},bridge:{ready(){ready++;},error(){errors++;}}});
 session.start();host.advance(50);assert.equal(session.getGame(),null);assert.equal(disposed,1);assert.equal(cleared,1);assert.equal(errors,1);assert.equal(ready,0);session.dispose();assert.equal(disposed,1);
});

test('partial visible scheduler error cancels already armed fallback timer and reports actual error',()=>{
 const host=fakeHost();host.requestAnimationFrame=()=>{throw Error("RAF unavailable")};const states=[],errors=[];
 const session=createBootSession({schedule:fn=>scheduleBootPaint(fn,host),construct(){throw Error("unexpected construction")},bridge:{ready(){throw Error("unexpected ready")},error(){errors.push(true)}},onState:x=>states.push(x)});
 session.start();assert.deepEqual(host.pending(),{raf:0,timers:0});host.advance(1000);assert.deepEqual(errors,[true]);assert.deepEqual(states,[{phase:"error",contextLost:false}]);
});
test('context loss during context inspection cannot publish returned candidate, correct detail',()=>{
 const host=fakeHost(),states=[],actions=[];let session;
 session=createBootSession({schedule:fn=>scheduleBootPaint(fn,host),construct:()=>({dispose:()=>actions.push("dispose")}),isContextLost:()=>{session.contextLost();return false},publish:()=>actions.push("publish"),bridge:{ready:()=>actions.push("ready"),error:v=>actions.push(v?"context-error":"init-error")},onState:x=>states.push(x)});
 session.start();host.advance(50);assert.deepEqual(actions,["context-error","dispose"]);assert.deepEqual(states,[{phase:"error",contextLost:true}]);assert.equal(session.getGame(),null);
});
test('ownership clear failure cannot prevent one disposal or terminal UI error',()=>{
 const host=fakeHost(),states=[],actions=[];const session=createBootSession({schedule:fn=>scheduleBootPaint(fn,host),construct:()=>({dispose:()=>actions.push("dispose")}),clear(){throw Error("clear failed")},onError:()=>actions.push("clear-error"),bridge:{ready:()=>actions.push("ready"),error:v=>actions.push(v?"context-error":"init-error")},onState:x=>states.push(x)});
 session.start();host.advance(50);session.contextLost();session.dispose();assert.deepEqual(actions,["ready","clear-error","dispose","context-error"]);assert.deepEqual(states,[{phase:"ready"},{phase:"error",contextLost:true}]);
});
