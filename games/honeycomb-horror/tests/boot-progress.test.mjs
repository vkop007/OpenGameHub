import test from 'node:test';
import assert from 'node:assert/strict';
import {createBootProgress,yieldBootTask} from '../src/boot-progress.js';

function fixture(){
 const names=['boot-loading','boot-phase','boot-detail','boot-step','boot-count','mission-briefing','start-btn'];
 const elements=Object.fromEntries(names.map(id=>[id,{dataset:{},textContent:'',hidden:id==='mission-briefing'||id==='boot-count',disabled:id==='start-btn'}]));
 const bars=Array.from({length:5},()=>({dataset:{}}));
 elements['boot-loading'].querySelectorAll=()=>bars;
 const doc={getElementById:id=>elements[id]},host={__READY:false,__BOOT_FAILED:false};
 const boot=createBootProgress(doc,host);return {elements,bars,host,boot};
}
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return{resolve,reject,promise};};

test('real phases monotonic and never advance via elapsed time/skip; disabled until actual graphics ready',async()=>{
 const {elements:e,bars,host,boot}=fixture();
 assert.equal(boot.snapshot().phase,'startup');assert.equal(e['boot-step'].textContent,'Stage 1 / 5');assert.equal(e['start-btn'].disabled,true);
 assert.equal(boot.setPhase('assets',2),false);assert.equal(boot.finish(),false);
 await yieldBootTask();assert.equal(boot.snapshot().phase,'startup');
 assert.equal(boot.setPhase('lighting'),true);assert.equal(boot.setPhase('startup'),false);
 assert.deepEqual(bars.map(b=>b.dataset.state),['complete','current','waiting','waiting','waiting']);
 assert.equal(boot.setPhase('assets',2),true);assert.equal(e['boot-count'].textContent,'0 / 2 asset groups prepared');
 assert.equal(boot.setPhase('assembly'),false);
 const a=deferred(),b=deferred();const aTask=boot.trackGroup(a.promise),bTask=boot.trackGroup(b.promise);
 await yieldBootTask();assert.equal(boot.snapshot().completed,0);
 b.resolve('model');assert.equal(await bTask,'model');assert.equal(boot.snapshot().completed,1);
 assert.equal(e['boot-count'].textContent,'1 / 2 asset groups prepared');
 assert.equal(boot.setPhase('assets',2),true);assert.equal(boot.snapshot().completed,1);assert.equal(boot.setPhase('assets',3),false);
 a.resolve('textures');assert.equal(await aTask,'textures');assert.equal(e['boot-count'].textContent,'2 / 2 asset groups prepared');
 assert.equal(boot.setPhase('assembly'),true);assert.equal(e['boot-count'].hidden,true);
 assert.equal(boot.setPhase('graphics'),true);assert.equal(boot.finish(),false);assert.equal(e['start-btn'].disabled,true);
 host.__READY=true;assert.equal(boot.finish(),true);assert.equal(boot.snapshot().phase,'ready');
 assert.equal(e['boot-loading'].hidden,true);assert.equal(e['mission-briefing'].hidden,false);assert.equal(e['start-btn'].disabled,false);assert.equal(e['start-btn'].textContent,'Enter the Forest');
 assert.equal(boot.setPhase('lighting'),false);assert.equal(boot.finish(),false);
});

test('critical rejected loader group never becomes prepared or triggers ready; failure cannot be overwritten',async()=>{
 const {boot,host,elements:e}=fixture();boot.setPhase('lighting');boot.setPhase('assets',2);
 const fail=Error('local asset corrupt');await assert.rejects(boot.trackGroup(Promise.reject(fail)),err=>err===fail);
 assert.equal(boot.snapshot().completed,0);assert.equal(boot.setPhase('assembly'),false);
 const pending=deferred();const task=boot.trackGroup(pending.promise);host.__BOOT_FAILED=true;
 pending.resolve('late');assert.equal(await task,'late');assert.equal(boot.snapshot().completed,0);
 host.__READY=true;assert.equal(boot.finish(),false);assert.equal(e['start-btn'].disabled,true);assert.equal(e['mission-briefing'].hidden,true);assert.equal(boot.setPhase('graphics'),false);
});

test('disabled diagnostic asset groups and inspect single model use real resolved promise count; progress cannot overcount',async()=>{
 const {boot,host,elements:e}=fixture();boot.setPhase('lighting');boot.setPhase('assets',1);
 assert.equal(await boot.trackGroup(Promise.resolve(null)),null);assert.equal(await boot.trackGroup(Promise.resolve('extra')),'extra');
 assert.equal(boot.snapshot().completed,1);assert.equal(e['boot-count'].textContent,'1 / 1 asset groups prepared');
 boot.setPhase('assembly');boot.setPhase('graphics');host.__READY=true;assert.equal(boot.finish(),true);
});
