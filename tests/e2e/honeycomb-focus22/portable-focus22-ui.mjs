/** Future isolated actual browser focus gate for an approved C23-based source.
 * Do not run this against production or claim gameplay/native renderer. Exact
 * source hashes must be pinned for the future frozen candidate. No synthetic
 * Window/Document focus/visibility/lock events; no GL context created. */
import fs from 'node:fs';
import http from 'node:http';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const rootPath=process.env.OGH_HONEYCOMB_ROOT||'apps/web/public/_games/honeycomb-horror/1.0.22';
const paths={main:process.env.OGH_FOCUS_MAIN||rootPath+'/src/main.js',pointer:process.env.OGH_FOCUS_POINTER||rootPath+'/src/pointer-input.js'};
const pins={main:'5b5753158ebc24a03e06a70d0bebd7b8d86c797d148a218dfb6be029443fd455',pointer:'e30fbb42ff5eb61447bc6433b7b37dc61d0a3cf9fa620963705912303cf7dbfe'};
const sha=b=>createHash('sha256').update(b).digest('hex');
const source={};for(const k of Object.keys(paths)){assert(paths[k]&&/^[0-9a-f]{64}$/.test(pins[k]||''),'future exact candidate path and hash required: '+k);source[k]=fs.readFileSync(paths[k],'utf8');assert.equal(sha(source[k]),pins[k]);}
function extract(text,start,end){const a=text.indexOf(start),b=text.indexOf(end,a);assert(a>=0&&b>a);return text.slice(a,b);}
const main=source.main;
const keys=extract(main,'  const keys = {};','\n\n  function applyPlayerCamera()');
const mouse=extract(main,'  const lookInput=bindMouseLook({','\n\n  // The button remains');
const keyboard=extract(main,"  window.addEventListener('keydown', (e) => {","  window.addEventListener('resize', () => {");
const movement=extract(main,'      let moveF = 0, moveR = 0;','      if(waterState.inWater)player.crouching=false;');
assert(mouse.includes('onFocusReset:clearHeldKeys'));assert(keyboard.includes('if(e.repeat&&!keys[e.code])return;'));
const root='<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{width:100vw;height:calc(100vh - 36px);border:0;display:block}button{height:36px}</style><button id="parent-focus">Other controls</button><iframe id="game" sandbox="allow-scripts allow-pointer-lock" src="/child"></iframe>';
const child='<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#dbeafe}#game-surface{width:100%;height:90px;background:#93c5fd}button{height:40px}</style><button id="focus-child">Game controls</button><button id="lock">Focus mouse</button><canvas id="game-surface"></canvas><script type="module" src="/fixture.mjs"></script>';
const fixture=`import {bindMouseLook} from '/pointer-input.js';
window.__READY=true;window.__BOOT_FAILED=false;const player={yaw:0,pitch:0,dead:false,won:false};
const overlay={style:{display:'none'}},activePresetView=null,renderer={domElement:document.getElementById('game-surface')};
let activations=0,gestureActions=0;const audio={init(){activations++}},interact=()=>gestureActions++;
let glAttempts=0;const originalContext=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){if(/^webgl/.test(kind)){glAttempts++;throw Error('noGL fixture');}return Reflect.apply(originalContext,this,[kind,...args]);};
const events=[];const note=e=>events.push({type:e.type,code:e.code??null,repeat:e.repeat??false,trusted:e.isTrusted,hidden:document.hidden,lock:document.pointerLockElement===renderer.domElement});
for(const name of ['blur','focus','keydown','keyup','mousedown','mousemove','mouseup'])window.addEventListener(name,note,true);
for(const name of ['visibilitychange','pointerlockchange'])document.addEventListener(name,note,true);
${keys}\n${mouse}\n${keyboard}
document.getElementById('lock').addEventListener('click',()=>lookInput.requestLock());
window.readFocus=()=>{${movement}return {moveF,moveR,sprintHeld,keys:{...keys},yaw:player.yaw,events:events.slice(),activations,gestureActions,glAttempts,lock:document.pointerLockElement===renderer.domElement,origin:self.origin};};
`;
if(process.argv.includes('--verify-only')){console.log(JSON.stringify({verifyOnly:true,sourcePins:pins,fixtureSha:sha(fixture),scope:'No browser opened; exact source callbacks extracted'}));process.exit(0);}
const report={sourcePins:pins,scope:'Browser trusted UI input fixture with actual source callbacks, no game renderer or gameplay. Parent focus click and actual browser lock/visibility events, no synthetic focus/lock events.',cases:[],errors:[],warnings:[],failed:[],httpErrors:[],missing:[],remote:[],pass:false};
const out=process.env.OGH_FOCUS_REPORT||'focus-ui-report.json',save=()=>fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
const routes={'/':root,'/child':child,'/fixture.mjs':fixture,'/pointer-input.js':source.pointer,'/other':'<!doctype html><title>Other browser tab</title><button id=other-focus>Other tab</button>'};
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://localhost').pathname;if(p==='/favicon.ico'){res.writeHead(204);return res.end()}if(!(p in routes)){report.missing.push(p);res.writeHead(404);return res.end()}res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Cross-Origin-Resource-Policy','cross-origin');res.setHeader('Content-Type',p.includes('.js')||p.includes('.mjs')?'application/javascript; charset=utf-8':'text/html; charset=utf-8');res.end(routes[p]);});await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
const {chromium}=require(process.env.OGH_PLAYWRIGHT_MODULE||'playwright');
let browser;try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-gpu','--disable-webgl']});const ctx=await browser.newContext({viewport:{width:640,height:360}});
 await ctx.route('**/*',r=>{if(!r.request().url().startsWith(url+'/')){report.remote.push(r.request().url());return r.abort();}return r.continue()});
 const register=page=>{page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());if(m.type()==='warning')report.warnings.push(m.text());});page.on('requestfailed',r=>report.failed.push(r.url()));page.on('response',r=>{if(r.status()>=400)report.httpErrors.push({url:r.url(),status:r.status()});});};
 const page=await ctx.newPage();register(page);
 await page.goto(url);const frame=page.frames().find(f=>f.parentFrame());await frame.waitForFunction(()=>typeof window.readFocus==='function');const snap=()=>frame.evaluate(()=>window.readFocus());const focus=()=>frame.locator('#focus-child').click();
 const read=async(name,predicate)=>{const v=await snap();report.cases.push({name,...v});save();assert.equal(v.glAttempts,0);assert.equal(v.origin,'null');assert(predicate(v),name+': '+JSON.stringify(v));};
 await focus();await page.keyboard.down('w');await page.keyboard.down('Shift');await read('actual trusted focused held move+sprint',v=>v.moveF===1&&v.sprintHeld&&v.events.some(e=>e.type==='keydown'&&e.code==='KeyW'&&e.trusted));
 await page.locator('#parent-focus').click();await read('actual trusted window blur cancels held move and sprint before keyup',v=>v.moveF===0&&v.moveR===0&&!v.sprintHeld&&v.events.some(e=>e.type==='blur'&&e.trusted));
 await page.keyboard.up('Shift');await focus();await page.keyboard.down('w');await read('actual orphaned native repeated key remains neutral',v=>v.moveF===0&&v.events.some(e=>e.type==='keydown'&&e.code==='KeyW'&&e.repeat&&e.trusted));
 await page.keyboard.up('w');await page.keyboard.down('d');await read('actual fresh deliberate key after focus returns',v=>v.moveF===0&&v.moveR===1&&v.events.some(e=>e.type==='keydown'&&e.code==='KeyD'&&!e.repeat&&e.trusted));await page.keyboard.up('d');
 // Actual new unlocked mouse release semantics, no target/action simulation:
 // a drag that returns to the same pixel cannot become a click.
 const box=await frame.locator('#game-surface').boundingBox();assert.ok(box&&box.width>80&&box.height>40);
 const cx=box.x+box.width/2,cy=box.y+box.height/2;
 const beforeDrag=await snap();await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+18,cy);await page.mouse.move(cx,cy);await page.mouse.up();
 await read('actual native unlocked drag-return is not a click',v=>v.gestureActions===beforeDrag.gestureActions&&Math.abs(v.yaw-beforeDrag.yaw)<1e-8&&['mousedown','mousemove','mouseup'].every(t=>v.events.slice(beforeDrag.events.length).some(e=>e.type===t&&e.trusted)));
 const beforeClick=await snap();await page.mouse.click(cx,cy);
 await read('actual native unlocked short same-canvas click acts exactly once',v=>v.gestureActions===beforeClick.gestureActions+1&&['mousedown','mouseup'].every(t=>v.events.slice(beforeClick.events.length).some(e=>e.type===t&&e.trusted)));
 const beforeCancel=await snap();await page.mouse.move(cx,cy);await page.mouse.down();
 // DOM focus call invokes a real browser focus transition (not claimed as
 // a trusted click or synthetic dispatch); held native gesture must cancel.
 await page.locator('#parent-focus').evaluate(e=>e.focus());await frame.waitForFunction(n=>window.readFocus().events.slice(n).some(e=>e.type==='blur'&&e.trusted),beforeCancel.events.length,{timeout:5000,polling:100});
 await page.mouse.up();
 await read('actual browser focus loss cancels pending native gesture',v=>v.gestureActions===beforeCancel.gestureActions&&Math.abs(v.yaw-beforeCancel.yaw)<1e-8&&v.events.slice(beforeCancel.events.length).some(e=>e.type==='mousedown'&&e.trusted)&&v.events.slice(beforeCancel.events.length).some(e=>e.type==='blur'&&e.trusted));
 // Native owned lock acquisition is trusted click. Native exit API delivers a
 // real document lockchange (not claimed trusted Escape gesture).
 const lockStart=await snap();report.lockEventReceipts={beforeAcquire:lockStart};save();
 await frame.locator('#lock').click();report.lockEventReceipts.afterAcquireRequest=await snap();save();
 try{await frame.waitForFunction(n=>{const v=window.readFocus();return v.lock&&v.events.slice(n).some(e=>e.type==='pointerlockchange'&&e.trusted&&e.lock);},lockStart.events.length,{timeout:10000,polling:100});}catch(error){report.lockEventReceipts.acquireWaitFailed=await snap();save();throw error;}
 const acquired=await snap();report.lockEventReceipts.acquired=acquired;save();
 await page.keyboard.down('w');await read('actual owned pointer lock and held move',v=>v.lock&&v.moveF===1&&v.events.slice(acquired.events.length).some(e=>e.type==='keydown'&&e.code==='KeyW'&&e.trusted&&!e.repeat));
 const held=await snap();report.lockEventReceipts.beforeRelease=held;save();
 await frame.evaluate(()=>document.exitPointerLock());report.lockEventReceipts.afterReleaseRequest=await snap();save();
 try{await frame.waitForFunction(n=>{const v=window.readFocus();return !v.lock&&v.events.slice(n).some(e=>e.type==='pointerlockchange'&&e.trusted&&!e.lock);},held.events.length,{timeout:10000,polling:100});}catch(error){report.lockEventReceipts.releaseWaitFailed=await snap();save();throw error;}
 report.lockEventReceipts.released=await snap();save();await read('actual owned pointer lock release cancels held move before keyup',v=>!v.lock&&v.moveF===0&&v.moveR===0&&!v.sprintHeld&&Object.keys(v.keys).length===0&&v.events.slice(held.events.length).some(e=>e.type==='pointerlockchange'&&e.trusted&&!e.lock)&&!v.events.slice(acquired.events.length).some(e=>e.type==='keyup'&&e.code==='KeyW'));await page.keyboard.up('w');
 await focus();await page.keyboard.down('ArrowUp');
 const other=await ctx.newPage();register(other);await other.goto(url+'/other');await other.bringToFront();await other.locator('#other-focus').click();
 // Some software/headless configurations may not expose real visibility
 // transitions. If absent this strict conditional gate reports HOLD, not a
 // synthetic visibilitychange fallback.
 await frame.waitForFunction(()=>document.hidden&&window.readFocus().events.some(e=>e.type==='visibilitychange'&&e.trusted&&e.hidden),{},{timeout:8000,polling:100});await read('actual hidden document clears held movement',v=>v.moveF===0&&v.moveR===0&&!v.sprintHeld);
 await other.keyboard.up('ArrowUp');await page.bringToFront();await other.close();await focus();await page.keyboard.down('ArrowLeft');await read('actual fresh move after visibility returns',v=>v.moveF===0&&v.moveR===-1);await page.keyboard.up('ArrowLeft');
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.warnings,[]);assert.deepEqual(report.failed,[]);assert.deepEqual(report.remote,[]);assert.deepEqual(report.httpErrors,[]);assert.deepEqual(report.missing,[]);report.pass=true;save();console.log('ACTUAL FOCUS UI PASS',report.cases.length);
}catch(e){report.failure=String(e.stack||e);save();process.exitCode=1;}finally{await browser?.close();server.close();}
