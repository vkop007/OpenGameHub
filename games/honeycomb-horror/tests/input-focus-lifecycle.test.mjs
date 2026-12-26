import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {bindMouseLook,createUnlockedMouseGesture} from '../src/pointer-input.js';
const main=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const extract=(start,end)=>{const a=main.indexOf(start),b=main.indexOf(end,a);assert(a>=0&&b>a);return main.slice(a,b)};
class Target{
 constructor(){this.listeners=new Map()}
 addEventListener(n,f){if(!this.listeners.has(n))this.listeners.set(n,new Set());this.listeners.get(n).add(f)}
 removeEventListener(n,f){this.listeners.get(n)?.delete(f)}
 fire(n,e={}){for(const f of this.listeners.get(n)||[])f(e)}
}
function actualCallbacks(){
 const host=new Target(),doc=new Target(),canvas=new Target(),hudLight={textContent:'ON'},hudStance={textContent:'Standing',classList:{toggle(){}}};
 host.__READY=true;host.__BOOT_FAILED=false;doc.hidden=false;doc.pointerLockElement=null;doc.getElementById=id=>id==='hud-light'?hudLight:null;
 let activation=0,actions=0,switches=0,resets=0,prompts=0,views=[];
 const player={yaw:0,pitch:0,dead:false,won:false,crouching:false,stance:'walk',wasInWater:false},overlay={style:{display:'none'}},map={style:{display:'none'}},statsBox={style:{display:'none'}};
 const cx=vm.createContext({window:host,document:doc,renderer:{domElement:canvas},audio:{init(){activation++},playFlashlightClick(){switches++}},overlay,player,interact:()=>{actions++},bindMouseLook,Math,hudStance,minimapWrap:map,statsBox,refreshInteractionPrompt:()=>prompts++,resetGame:()=>resets++,setPresetView:k=>views.push(k)});
 const keys=extract('  const keys = {};','\n\n  function applyPlayerCamera()');
 const mouse=extract('  const lookInput=bindMouseLook({','\n\n  // The button remains');
 const keyboard=extract("  window.addEventListener('keydown', (e) => {","  window.addEventListener('resize', () => {");
 const movement=extract('      let moveF = 0, moveR = 0;','      if(waterState.inWater)player.crouching=false;');
 vm.runInContext(`let activePresetView=null,flashlightOn=true,showMinimap=false,postFxEnabled=true,showStats=false;\n${keys}\n${mouse}\n${keyboard}\nglobalThis.read=()=>{${movement}return {moveF,moveR,sprintHeld,keys:{...keys},yaw:player.yaw,flashlightOn,showMinimap,postFxEnabled,showStats};};globalThis.dispose=()=>lookInput.dispose();globalThis.lock=()=>lookInput.requestLock();`,cx);
 const read=()=>({...JSON.parse(JSON.stringify(cx.read())),activation,actions,switches,resets,prompts,views:views.slice(),crouching:player.crouching,stance:player.stance,light:hudLight.textContent,map:map.style.display});
 return {host,doc,canvas,read,down:(code,repeat=false)=>host.fire('keydown',{code,repeat}),up:code=>host.fire('keyup',{code}),mouseDown:(x=0,y=0)=>canvas.fire('mousedown',{button:0,clientX:x,clientY:y}),mouseMove:(x,buttons=1)=>host.fire('mousemove',{clientX:x,clientY:0,buttons,movementX:x,movementY:0}),mouseUp:(x=0)=>host.fire('mouseup',{button:0,clientX:x,clientY:0,target:canvas}),dispose:()=>cx.dispose(),lock:()=>cx.lock()};
}
function assertNeutral(b){const r=b.read();assert.equal(r.moveF,0);assert.equal(r.moveR,0);assert.equal(r.sprintHeld,false);}
for(const [name,event] of [
 ['window blur',b=>b.host.fire('blur')],
 ['actual owned pointer lock release',b=>{b.doc.pointerLockElement=b.canvas;b.doc.fire('pointerlockchange');b.doc.pointerLockElement=null;b.doc.fire('pointerlockchange')}],
])test('actual source callback clears held keyboard on '+name,()=>{
 const b=actualCallbacks();b.down('KeyW');b.down('ShiftLeft');assert.equal(b.read().moveF,1);assert.equal(b.read().sprintHeld,true);event(b);assertNeutral(b);
 b.down('KeyW',true);assertNeutral(b);b.up('KeyW');b.down('KeyD');const r=b.read();assert.equal(r.moveR,1);assert.equal(r.moveF,0);assert.equal(r.sprintHeld,false);b.up('KeyD');assertNeutral(b);b.dispose();
 for(const [target,key] of [[b.host,'blur'],[b.doc,'pointerlockchange']])assert.equal(target.listeners.get(key).size,0);
});
test('actual movement stays continuous while owned and deliberate',()=>{
 const b=actualCallbacks();b.down('KeyW');b.down('ShiftRight');b.down('KeyW',true);b.doc.fire('pointerlockerror');b.doc.pointerLockElement=b.canvas;b.doc.fire('pointerlockchange');
 assert.equal(b.read().moveF,1);assert.equal(b.read().sprintHeld,true);b.up('KeyW');b.up('ShiftRight');assertNeutral(b);b.down('ArrowLeft');assert.equal(b.read().moveR,-1);b.up('ArrowLeft');assertNeutral(b);
});
test('actual prior helper preserves unlocked click, locked look and canceled drag/hover',()=>{
 const b=actualCallbacks();b.mouseDown(0);b.mouseMove(12);b.mouseMove(0);b.mouseUp(0);assert.equal(b.read().actions,0);assert.equal(b.read().yaw,0);
 b.mouseDown();b.host.fire('blur');b.mouseMove(50);b.mouseUp();assert.equal(b.read().actions,0);assert.equal(b.read().yaw,0);
 b.mouseDown();b.mouseMove(2);b.mouseUp(2);assert.equal(b.read().actions,1);
 b.doc.pointerLockElement=b.canvas;b.doc.fire('pointerlockchange');b.mouseDown();b.mouseMove(10);b.mouseUp();assert.equal(b.read().actions,2);assert.ok(Math.abs(b.read().yaw+.022)<1e-10);
});
test('actual keyboard-only ordinary discrete controls preserve behavior, toggles do not repeat',()=>{
 const b=actualCallbacks();b.down('KeyF');assert.equal(b.read().light,'OFF');b.down('KeyF',true);assert.equal(b.read().switches,1);b.up('KeyF');b.down('KeyF');assert.equal(b.read().light,'ON');b.up('KeyF');
 b.down('KeyM');assert.equal(b.read().map,'block');b.up('KeyM');b.down('KeyM');assert.equal(b.read().map,'none');
 b.down('KeyC');assert.equal(b.read().crouching,true);b.up('KeyC');b.down('KeyC');assert.equal(b.read().crouching,false);
 b.down('KeyP');assert.equal(b.read().postFxEnabled,false);b.up('KeyP');b.down('KeyP');assert.equal(b.read().postFxEnabled,true);
 b.down('Backquote');assert.equal(b.read().showStats,true);b.up('Backquote');b.down('Backquote');assert.equal(b.read().showStats,false);
 b.down('Digit2');b.up('Digit2');b.down('Digit0');assert.deepEqual(b.read().views,[2,null]);b.down('KeyR');assert.equal(b.read().resets,1);
 b.host.__BOOT_FAILED=true;const prev=b.read().switches;b.down('KeyF');assert.equal(b.read().switches,prev);
});
test('actual pointer request absence, legacy void, synchronous and async denial do not clear intentional held keys',async()=>{
 const b=actualCallbacks();b.down('KeyW');b.lock();assert.equal(b.read().moveF,1);
 b.canvas.requestPointerLock=()=>{};b.lock();assert.equal(b.read().moveF,1);
 b.canvas.requestPointerLock=()=>{throw Error('denied')};b.lock();assert.equal(b.read().moveF,1);
 b.canvas.requestPointerLock=()=>Promise.reject(Error('denied'));b.lock();await Promise.resolve();assert.equal(b.read().moveF,1);
 const g=createUnlockedMouseGesture();g.begin(0,0);assert.equal(g.move(2,1),null);assert.equal(g.end(2,1,true),true);g.begin(0,0);g.move(8,0);g.move(0,0);assert.equal(g.end(0,0,true),false);
});

test('narrow actual source intentionally has no new visibility subscription or hidden-state policy',()=>{
 const b=actualCallbacks();assert.equal(b.doc.listeners.has('visibilitychange'),false);
 const src=fs.readFileSync(new URL('../src/pointer-input.js',import.meta.url),'utf8');assert(!src.includes('visibilitychange'));assert(!src.includes('doc.hidden'));
});
