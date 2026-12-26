import {createRequire} from "node:module";
import fs from "node:fs";import path from "node:path";import http from "node:http";import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";import {createHash} from "node:crypto";
const dir=path.dirname(fileURLToPath(import.meta.url)),require=createRequire(import.meta.url);
const root=path.resolve(process.env.OGH_TUMBLE_ROOT||"apps/web/public/_games/tumble-club/1.24.0"),metadata=path.resolve(process.env.OGH_TUMBLE_MANIFEST||"games/tumble-club/opengamehub.json");
const expectedPath=path.resolve(process.env.OGH_TUMBLE_EXPECTED_MANIFEST||path.join(dir,"portable-c23-expected-manifest.json"));
const out=path.resolve(process.env.OGH_TUMBLE_REPORT_DIR||"tumble-c23-native-report");fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex"),expectedSHA="e1aad90d1c06be01e4051cb9dc63bb7a26390e6cac8525ef19659561ed617cd7",entrySHA="13f30eb55f8c4e48458e338e8df3ab020252d0af7a21b3de2c49cf9a866d9be7",metadataSHA="c46fc7f133ec154ba08ca8759c69e475176b365f8f28a1fc16ba71d7419f79ad";
const expectedRaw=fs.readFileSync(expectedPath),source=fs.readFileSync(metadata);assert.equal(sha(expectedRaw),expectedSHA);assert.equal(sha(source),metadataSHA);assert.equal(JSON.parse(source).version,"1.24.0");
const expected=JSON.parse(expectedRaw),actual=[];function walk(dir,rel=""){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const r=rel?rel+"/"+ent.name:ent.name;assert(!ent.isSymbolicLink());if(ent.isDirectory())walk(path.join(dir,ent.name),r);else{assert(ent.isFile());actual.push(r)}}}walk(root);
assert.deepEqual(actual.sort(),expected.map(x=>x.path).sort());assert.equal(expected.length,23);const entries=new Map();let bytes=0;
for(const x of expected){assert(!path.isAbsolute(x.path)&&!x.path.split("/").includes(".."));const b=fs.readFileSync(path.join(root,x.path));assert.equal(b.length,x.size,x.path);assert.equal(sha(b),x.sha256,x.path);bytes+=b.length;entries.set(x.path,x);}
assert.equal(bytes,2500546);assert.equal(entries.get("index.html").sha256,entrySHA);
const report={publishedProof:{version:"1.24.0",files:23,bytes,entrySHA,metadataSHA,expectedSHA,allPathSizeSHAExact:true},sandbox:"opaque allow-scripts allow-pointer-lock",viewport:{width:390,height:220,mobile:true,touch:true},method:"Exact standard hosted native compact truthful static+React loading, trusted early input with no game/control/READY, real source constructor and first native render only then authoritative GAME_READY, actual fresh Play and real live UP/cancel. Native genuine WEBGL_lose_context event, owned Game disposal once, distinct context alert and latest authentic bridge replay; actual separate unavailable-WebGL constructor failure, no fake READY or automatic retry; separate pre-engine native document cancellation. Test-only scheduling/font holds only in browser harness (not published runtime), preserve actual source font load and native render. No physical hardware or boot-speed claim.",proof:{},bridge:[],external:[],errors:[],logs:[],logEvents:[],missing:[],failedRequests:[],httpErrors:[],requests:{},pass:false};
const save=()=>fs.writeFileSync(path.join(out,"strict-boot.json"),JSON.stringify(report,null,2)+"\n");save();
if(process.env.OGH_TUMBLE_VERIFY_ONLY==="1"){report.verifyOnly=true;report.preflightPass=true;save();console.log("EXACT C23 PREFLIGHT PASS",report.publishedProof);process.exit(0);}
const {chromium}=require(process.env.OGH_PLAYWRIGHT_MODULE||"playwright");
const wrapper="<!doctype html><html><head><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"></head><body style=\"margin:0;background:#000;overflow:hidden\"><iframe id=\"game\" sandbox=\"allow-scripts allow-pointer-lock\" style=\"border:0;width:100vw;height:100vh;display:block\"></iframe><script>\nwindow.bridgeMessages=[];\nconst game=document.querySelector('#game');\nfunction record(data,via){if(data?.namespace===\"opengamehub:bridge:v1\")window.bridgeMessages.push({via,data});}\nwindow.addEventListener('message',e=>{if(e.source===game.contentWindow)record(e.data,'window')});\ngame.addEventListener('load',()=>{const ch=new MessageChannel();ch.port1.onmessage=e=>record(e.data,'port');ch.port1.start();game.contentWindow.postMessage({namespace:'opengamehub:bridge:v1',type:'BRIDGE_INIT'},'*',[ch.port2]);});\ngame.src='/index.html';\n</script></body></html>\n";
const mime={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".glb":"model/gltf-binary",".gltf":"model/gltf+json",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".woff2":"font/woff2",".md":"text/plain; charset=utf-8",".txt":"text/plain; charset=utf-8"};
const server=http.createServer((req,res)=>{const rel=decodeURIComponent(new URL(req.url,"http://localhost").pathname).replace(/^\/+/,"");if(rel==="wrapper.html"){res.setHeader("Content-Type","text/html; charset=utf-8");return res.end(wrapper);}if(rel==="favicon.ico"){res.statusCode=204;return res.end();}const r=entries.get(rel);if(!r){report.missing.push(req.url);res.statusCode=404;return res.end();}report.requests[rel]=r.size;res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Cross-Origin-Resource-Policy","cross-origin");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Cache-Control","public, max-age=31536000, immutable");res.setHeader("Content-Type",mime[path.extname(rel)]||"application/octet-stream");res.setHeader("Content-Length",r.size);fs.createReadStream(path.join(root,rel)).pipe(res);});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+server.address().port;
let browser;const contexts=[];let diagnosticPhase="startup";const partial=setInterval(save,10000);partial.unref();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const near=(n,v,t=.5)=>Math.abs(n-v)<=t;
async function begin(mode){
 const context=await browser.newContext({viewport:{width:390,height:220},deviceScaleFactor:1,isMobile:true,hasTouch:true});contexts.push(context);
 await context.addInitScript(({mode})=>{
  if(location.pathname!=='/index.html')return;
  let rng=0x5195face;Math.random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
  const originalGet=HTMLCanvasElement.prototype.getContext,contexts=new Set(),attempts=[];
  HTMLCanvasElement.prototype.getContext=function(kind,...args){
   if(/^webgl/.test(String(kind))){
    attempts.push(String(kind));if(mode==='failure')return null;
    const result=originalGet.call(this,kind,...args);if(result)contexts.add(result);return result;
   }
   return originalGet.call(this,kind,...args);
  };
  const inputs=[];for(const type of ['keydown','keyup','pointerdown','pointerup','click'])window.addEventListener(type,e=>{queueMicrotask(()=>inputs.push({type,code:e.code??null,pointerType:e.pointerType??null,trusted:e.isTrusted,prevented:e.defaultPrevented,target:e.target?.tagName??null}));},true);
  let fontCalls=0,releaseFonts=()=>{};
  if(mode!=='failure'&&document.fonts){
   const nativeLoad=document.fonts.load.bind(document.fonts);const gate=new Promise(r=>{releaseFonts=r});
   Object.defineProperty(document.fonts,'load',{configurable:true,value:(...args)=>{fontCalls++;return gate.then(()=>nativeLoad(...args));}});
  }
  let bootHold=mode!=='failure',gameHold=mode==='success',serial=-10000;
  const raf=window.requestAnimationFrame.bind(window),cancelRaf=window.cancelAnimationFrame.bind(window),timer=window.setTimeout.bind(window),clearTimer=window.clearTimeout.bind(window);
  const bootFrames=new Map(),bootTimers=new Map(),gameFrames=new Map(),nativeRafs=new Map(),nativeTimers=new Map();
  const hasBootCanvas=()=>!!document.querySelector('canvas')&&!!document.querySelector('.tc-boot-frame[data-boot-state="loading"]');
  window.requestAnimationFrame=fn=>{
   if(bootHold&&hasBootCanvas()){const id=serial--;bootFrames.set(id,fn);return id;}
   if(!bootHold&&gameHold&&contexts.size){const id=serial--;gameFrames.set(id,fn);return id;}
   return raf(fn);
  };
  window.cancelAnimationFrame=id=>{if(bootFrames.delete(id)||gameFrames.delete(id))return;if(nativeRafs.has(id)){cancelRaf(nativeRafs.get(id));nativeRafs.delete(id);return;}cancelRaf(id);};
  window.setTimeout=(fn,delay,...args)=>{
   if(bootHold&&delay===50&&hasBootCanvas()&&typeof fn==='function'){const id=serial--;bootTimers.set(id,{fn,args,delay});return id;}
   return timer(fn,delay,...args);
  };
  window.clearTimeout=id=>{if(bootTimers.delete(id))return;if(nativeTimers.has(id)){clearTimer(nativeTimers.get(id));nativeTimers.delete(id);return;}clearTimer(id);};
  const releaseFrames=queue=>{for(const [id,fn] of [...queue]){queue.delete(id);const current=raf(t=>{nativeRafs.delete(id);fn(t)});nativeRafs.set(id,current);}};
  window.__qaReleaseFonts=()=>releaseFonts();
  window.__qaReleaseBoot=()=>{
   bootHold=false;releaseFrames(bootFrames);
   for(const [id,{fn,args,delay}] of [...bootTimers]){bootTimers.delete(id);const current=timer(()=>{nativeTimers.delete(id);fn(...args)},delay);nativeTimers.set(id,current);}
  };
  window.__qaStartLive=()=>{gameHold=false;releaseFrames(gameFrames);};
  window.__qaHoldLive=()=>{gameHold=true;gameFrames.clear();};
  window.__qaBootStats=()=>({fontCalls,bootHold,gameHold,heldBootFrames:bootFrames.size,heldBootTimers:bootTimers.size,heldGameFrames:gameFrames.size,webglAttempts:[...attempts],uniqueWebGLContexts:contexts.size,inputs:[...inputs]});
 },{mode});
 await context.route('**/*',route=>{const requestUrl=route.request().url();if(requestUrl.startsWith(url+'/')||requestUrl.startsWith('data:')||requestUrl.startsWith('blob:'))return route.continue();report.external.push({mode,url:requestUrl});return route.abort();});
 const page=await context.newPage();page.setDefaultTimeout(30000);const served=[];
 page.on('requestfailed',r=>{report.failedRequests.push({mode,url:r.url(),failure:r.failure()?.errorText??null});save();});
 page.on('response',r=>{if(r.status()>=400){report.httpErrors.push({mode,url:r.url(),status:r.status()});save();}if(r.url()===url+'/index.html')served.push((async()=>{const h=r.headers(),b=await r.body();return{status:r.status(),size:b.length,sha256:sha(b),headers:h};})().catch(e=>({failure:e.message})));});
 page.on('pageerror',e=>{report.errors.push({mode,text:e.message});save();});
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){report.logEvents.push({mode,phase:diagnosticPhase,type:m.type(),text:m.text()});console.log('CONSOLE',mode,diagnosticPhase,m.type(),m.text().slice(0,450));save();}});
 await page.goto(url+'/wrapper.html',{waitUntil:'domcontentloaded',timeout:60000});
 let frame=page.frames().find(f=>f.url()===url+'/index.html');for(let i=0;!frame&&i<120;i++){await sleep(500);frame=page.frames().find(f=>f.url()===url+'/index.html');}
 assert.ok(frame);await frame.waitForFunction(()=>!!window.__qaBootStats,null,{timeout:15000,polling:100});
 assert.equal(served.length,1);const index=await served[0];assert.equal(index.failure,undefined);assert.equal(index.status,200);assert.equal(index.size,entries.get('index.html').size);assert.equal(index.sha256,entrySHA);
 for(const [key,value] of Object.entries({'access-control-allow-origin':'*','cross-origin-resource-policy':'cross-origin','x-content-type-options':'nosniff','cache-control':'public, max-age=31536000, immutable','content-length':String(entries.get('index.html').size)}))assert.equal(index.headers[key],value,key);
 const top=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,touchPoints:navigator.maxTouchPoints,coarse:matchMedia('(pointer:coarse)').matches}));
 const inside=await frame.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,touchPoints:navigator.maxTouchPoints,coarse:matchMedia('(pointer:coarse)').matches,origin:self.origin}));
 for(const v of [top,inside])assert.ok(v.width===390&&v.height===220&&v.dpr===1&&v.touchPoints>0&&v.coarse,JSON.stringify(v));assert.equal(inside.origin,'null');
 report.proof[mode]={transport:{index,top,inside}};save();
 return{mode,context,page,frame,cdp:await context.newCDPSession(page)};
}
const wait=(frame,fn,arg=null,ms=18000)=>frame.waitForFunction(fn,arg,{timeout:ms,polling:100});
const bridge=(page)=>page.evaluate(()=>window.bridgeMessages);
async function loading(frame){
 return frame.evaluate(()=>{
  const box=document.querySelector('.tc-boot-card'),status=box?.getAttribute('role'),shell=document.querySelector('.tc-boot-frame'),r=box?.getBoundingClientRect();
  return {status,text:box?.innerText,phase:shell?.dataset.bootState,live:box?.getAttribute('aria-live'),canvas:document.querySelectorAll('canvas').length,controls:document.querySelectorAll('button,input,select,a,[tabindex="0"]').length,game:!!window.__game,title:!!document.querySelector('.tc-title-card'),rect:r?{x:r.x,y:r.y,w:r.width,h:r.height,vw:innerWidth,vh:innerHeight}:null,stats:window.__qaBootStats()};
 });
}
function assertLoading(s,canvas){
 assert.equal(s.status,'status');assert.equal(s.phase,'loading');assert.equal(s.live,'polite');assert.ok(s.text.includes('Preparing Tumble Club')&&s.text.includes('Loading the course and graphics'));
 assert.equal(s.controls,0);assert.equal(s.canvas,canvas);assert.equal(s.game,false);assert.equal(s.title,false);assert.equal(s.stats.uniqueWebGLContexts,0);assert.deepEqual(s.stats.webglAttempts,[]);
 const r=s.rect;assert.ok(r&&r.x>=0&&r.y>=0&&r.x+r.w<=r.vw+.5&&r.y+r.h<=r.vh+.5);
}
async function earlyInput({page,frame,cdp}){
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:110,id:1}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await frame.locator('.tc-boot-frame').click({position:{x:2,y:2}});await page.keyboard.press('Enter');await page.keyboard.press('KeyW');await page.keyboard.press('Space');await page.keyboard.press('ArrowUp');await page.keyboard.press('Tab');
}
async function rectButton(frame,name){
 const loc=frame.getByRole('button',{name,exact:true});await loc.scrollIntoViewIfNeeded({timeout:12000});const r=await loc.boundingBox();assert.ok(r&&r.width>0&&r.height>0&&r.x>=-.5&&r.y>=-.5&&r.x+r.width<=390.5&&r.y+r.height<=220.5,JSON.stringify(r));return r;
}
async function touch(cdp,type,r=null){await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:r?[{x:r.x+r.width/2,y:r.y+r.height/2,id:1}]:[]});}
async function screenshot(f,name){const p=await f.cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true}),b=Buffer.from(p.data,'base64');assert.ok(b.length>1000);assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(b.subarray(12,16).toString('ascii'),'IHDR');assert.equal(b.readUInt32BE(16),390);assert.equal(b.readUInt32BE(20),220);fs.writeFileSync(path.join(out,name),b);(report.proof[f.mode].screenshots??=[]).push({phase:diagnosticPhase,filename:name,bytes:b.length,sha256:sha(b),width:390,height:220});save();}
async function clickButton(f,name){const r=await rectButton(f.frame,name);await touch(f.cdp,'touchStart',r);await touch(f.cdp,'touchEnd');return r;}
const state=frame=>frame.evaluate(()=>{const g=window.__game,gl=g?.renderer.getContext();return{game:!!g,mode:g?.mode??null,phase:g?.sim.phase??null,serial:g?.raceSerial??null,course:g?.level.id??null,keys:g?.keys.size??null,input:g?{...g.readInput()}:null,time:g?.sim.time??null,pos:g?.sim.player.pos.toArray()??null,racers:g?.sim.racers.length??0,mute:document.querySelector('button[aria-label="Mute"]')!==null,title:!!document.querySelector('.tc-title-card'),controls:document.querySelectorAll('button,input,select').length,render:g?{...g.renderer.info.render}:null,canvas:g?[g.renderer.domElement.width,g.renderer.domElement.height]:null,glError:gl?.getError()??null,contextLost:gl?.isContextLost()??null,stats:window.__qaBootStats()};});
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
 diagnosticPhase='static-loading';const success=await begin('success'),{frame,page,cdp}=success;
 await wait(frame,()=>window.__qaBootStats().fontCalls===2&&!document.querySelector('canvas')&&!!document.querySelector('.tc-boot-frame[data-boot-state="loading"]'));
 const staticBefore=await loading(frame);assertLoading(staticBefore,0);await earlyInput(success);const staticAfter=await loading(frame);assertLoading(staticAfter,0);assert.deepEqual(await bridge(page),[]);
 assert.ok(staticAfter.stats.inputs.some(x=>x.trusted&&x.type==='keydown'&&x.code==='Enter'&&!x.prevented));
 await screenshot(success,'boot-static.png');report.proof.success.static={before:staticBefore,after:staticAfter,bridge:await bridge(page)};save();console.log('ACTUAL STATIC PRE-FONT LOADING, EARLY TRUSTED INPUT NO GAME/READY');
 diagnosticPhase='react-loading';await frame.evaluate(()=>window.__qaReleaseFonts());
 await wait(frame,()=>!!document.querySelector('canvas')&&window.__qaBootStats().heldBootFrames>0&&window.__qaBootStats().heldBootTimers>0);
 const reactBefore=await loading(frame);assertLoading(reactBefore,1);await earlyInput(success);const reactAfter=await loading(frame);assertLoading(reactAfter,1);
 assert.deepEqual(await bridge(page),[]);assert.ok(reactAfter.stats.inputs.filter(x=>x.type==='keydown'&&x.code==='Enter'&&x.trusted&&!x.prevented).length>=2);
 await screenshot(success,'boot-react.png');report.proof.success.react={before:reactBefore,after:reactAfter,bridge:await bridge(page)};save();console.log('ACTUAL REACT LOADING, CANVAS RETAINED, NO INTERACTIVE TITLE OR QUEUED INPUT');
 diagnosticPhase='actual-ready';await frame.evaluate(()=>window.__qaReleaseBoot());
 await wait(frame,()=>window.__game?.sim?.racers?.length===8&&!!document.querySelector('.tc-title-card'),null,180000);
 await page.waitForFunction(()=>window.bridgeMessages.some(x=>x.via==='port'&&x.data.type==='GAME_READY'),null,{timeout:15000,polling:100});
 const ready=await state(frame),messages=await bridge(page);assert.equal(ready.mode,'title');assert.equal(ready.serial,0);assert.equal(ready.course,'cove');assert.equal(ready.racers,8);assert.equal(ready.keys,0);assert.ok(ready.input.x===0&&ready.input.z===0&&!ready.input.jump&&!ready.input.dive&&!ready.input.kick);
 assert.ok(ready.title&&ready.mute&&ready.controls>0&&ready.render.calls>0&&ready.render.triangles>0&&ready.canvas[0]>0&&ready.canvas[1]>0&&ready.stats.uniqueWebGLContexts===1);assert.equal(ready.glError,0);assert.equal(ready.contextLost,false);
 assert.equal(messages.filter(m=>m.via==='port'&&m.data.type==='GAME_READY').length,1);assert.ok(!messages.some(m=>m.data.type==='GAME_ERROR'));
 assert.equal(await frame.evaluate(()=>document.querySelectorAll('.tc-boot-frame').length),0);
 const titleButtons=await frame.evaluate(()=>[...document.querySelectorAll('.tc-course-grid button')].map(b=>({text:b.innerText,scroll:b.scrollWidth,client:b.clientWidth,aria:b.getAttribute('aria-label')})));
 assert.equal(titleButtons.length,4);assert.ok(titleButtons.some(b=>b.text.includes('Sunset'))&&titleButtons.every(b=>b.scroll<=b.client+1),JSON.stringify(titleButtons));
 report.proof.success.ready={actual:ready,bridge:messages,titleButtons};save();console.log('ACTUAL ONE REAL GAME CONSTRUCTION FIRST RENDER THEN READY ORIGINAL FOUR-COURSE TITLE');
 await clickButton(success,'Club Tour');await wait(frame,()=>!!document.querySelector('[role="dialog"][aria-label="Club Tour"]'));
 const tour=await frame.evaluate(()=>{const e=document.querySelector('[role="dialog"][aria-label="Club Tour"]'),r=e.getBoundingClientRect();return{text:e.innerText,rect:{x:r.x,y:r.y,w:r.width,h:r.height,vw:innerWidth,vh:innerHeight}};});
 assert.ok(tour.text.includes('Cove')&&tour.text.includes('Frostbite')&&tour.text.includes('Magma')&&tour.text.includes('24')&&!tour.text.includes('Sunset'));assert.ok(tour.rect.x>=-.5&&tour.rect.y>=-.5&&tour.rect.x+tour.rect.w<=tour.rect.vw+.5&&tour.rect.y+tour.rect.h<=tour.rect.vh+.5);
 await clickButton(success,'Back');await wait(frame,()=>!document.querySelector('[role="dialog"][aria-label="Club Tour"]'));report.proof.success.tour=tour;save();
 // The pre-boot test keys were released; only new actual native Play and
 // touch input may drive the original game.
 diagnosticPhase='native-control';await frame.evaluate(()=>{const g=window.__game;cancelAnimationFrame(g.raf);window.__qaHoldLive();g.quality.index=3;g.applyQuality();});
 await clickButton(success,'Play');await wait(frame,()=>window.__game.mode==='playing'&&window.__game.sim.phase==='countdown');
 const started=await state(frame);assert.equal(started.serial,1);assert.equal(started.time,0);assert.equal(started.keys,0);
 await frame.evaluate(()=>{const g=window.__game,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};for(let i=0;i<190;i++)g.stepRace(idle);g.snapCamera=true;g.updateVisuals(1/60);g.updateCamera(1/60);g.updateVisuals(0);g.pushHud();g.renderer.render(g.scene,g.camera);});
 await wait(frame,()=>window.__game.sim.phase==='racing'&&!!document.querySelector('.tc-touch'));
 const up=await rectButton(frame,'up'),before=await state(frame);assert.equal(before.glError,0);assert.equal(before.contextLost,false);
 await touch(cdp,'touchStart',up);await wait(frame,()=>window.__game.readInput().z===-1);
 await frame.evaluate(()=>{const g=window.__game;window.__qaStartLive();g.last=performance.now();g.loop(g.last);});
 await wait(frame,t=>window.__game.sim.time>t+.2,before.time,35000);await touch(cdp,'touchCancel');await wait(frame,()=>window.__game.readInput().z===0);
 await frame.evaluate(()=>{cancelAnimationFrame(window.__game.raf);window.__qaHoldLive();});
 const moved=await state(frame);assert.ok(moved.pos[2]<before.pos[2]-.1&&moved.time>before.time+.2);assert.equal(moved.input.z,0);assert.equal(moved.glError,0);assert.equal(moved.contextLost,false);
 report.proof.success.native={started,before,moved,nativeCancel:true};save();console.log('ACTUAL NEW PLAY AND REAL NATIVE TOUCH/CANCEL AFTER READY');
 diagnosticPhase='context-loss';
 await frame.evaluate(()=>{
  const g=window.__game,gl=g.renderer.getContext(),ext=gl.getExtension('WEBGL_lose_context');if(!ext)throw Error('WEBGL_lose_context unavailable');
  window.__qaDisposed=0;const dispose=g.dispose.bind(g);g.dispose=()=>{window.__qaDisposed++;return dispose();};
  window.__qaLostEvent=null;g.renderer.domElement.addEventListener('webglcontextlost',e=>{window.__qaLostEvent={trusted:e.isTrusted,status:e.statusMessage??'',lost:gl.isContextLost()};});
  ext.loseContext();
 });
 await wait(frame,()=>!!window.__qaLostEvent&&document.querySelector('.tc-boot-frame')?.dataset.bootState==='error'&&!window.__game);
 await page.waitForFunction(()=>window.bridgeMessages.some(x=>x.via==='port'&&x.data.type==='GAME_ERROR'),null,{timeout:15000,polling:100});
 const lost=await frame.evaluate(()=>{const box=document.querySelector('.tc-boot-card')?.getBoundingClientRect();return{rect:box?{x:box.x,y:box.y,w:box.width,h:box.height,vw:innerWidth,vh:innerHeight}:null,error:document.querySelector('[role="alert"]')?.innerText,role:document.querySelector('.tc-boot-card')?.getAttribute('role'),controls:document.querySelectorAll('button,input,select').length,canvas:document.querySelectorAll('canvas').length,game:!!window.__game,disposeCount:window.__qaDisposed,event:window.__qaLostEvent,stats:window.__qaBootStats()};});
 assert.ok(lost.error.includes('Graphics interrupted')&&lost.error.includes('Please restart Tumble Club.'));assert.equal(lost.role,'alert');assert.ok(lost.rect&&lost.rect.x>=0&&lost.rect.y>=0&&lost.rect.x+lost.rect.w<=lost.rect.vw+.5&&lost.rect.y+lost.rect.h<=lost.rect.vh+.5);assert.equal(lost.controls,0);assert.equal(lost.canvas,1);assert.equal(lost.game,false);assert.equal(lost.disposeCount,1);assert.ok(lost.event.trusted&&lost.event.lost);
 const afterLost=await bridge(page);assert.equal(afterLost.filter(x=>x.via==='port'&&x.data.type==='GAME_READY').length,1);const errors=afterLost.filter(x=>x.via==='port'&&x.data.type==='GAME_ERROR');assert.equal(errors.length,1);assert.equal(errors[0].data.payload.message,"Tumble Club's graphics context was interrupted. Please restart the game.");
 await page.evaluate(()=>{const game=document.querySelector('#game'),ch=new MessageChannel();window.lateMessages=[];ch.port1.onmessage=e=>window.lateMessages.push(e.data);ch.port1.start();game.contentWindow.postMessage({namespace:'opengamehub:bridge:v1',type:'BRIDGE_INIT'},'*',[ch.port2]);});
 await page.waitForFunction(()=>window.lateMessages.length===1,null,{timeout:5000,polling:100});const late=await page.evaluate(()=>window.lateMessages);assert.equal(late[0].type,'GAME_ERROR');assert.deepEqual(late[0].payload,errors[0].data.payload);
 await earlyInput(success);const stable=await frame.evaluate(()=>({game:!!window.__game,disposeCount:window.__qaDisposed,phase:document.querySelector('.tc-boot-frame')?.dataset.bootState,attempts:window.__qaBootStats().webglAttempts.length}));assert.deepEqual(stable,{game:false,disposeCount:1,phase:'error',attempts:lost.stats.webglAttempts.length});
 report.proof.success.contextLoss={actual:lost,bridge:afterLost,late,stable};save();await screenshot(success,'boot-context-error.png');console.log('ACTUAL TRUSTED CONTEXT LOSS, ONE OWNED DISPOSAL, DISTINCT ERROR AND LATEST AUTHENTIC REPLAY');
 await success.context.close();
 // New real native document with WebGL context unavailable; no successful
 // Game constructed in this branch, actual source constructor throws.
 diagnosticPhase='init-failure';const failure=await begin('failure');
 await wait(failure.frame,()=>document.querySelector('.tc-boot-frame')?.dataset.bootState==='error',null,90000);
 await failure.page.waitForFunction(()=>window.bridgeMessages.some(x=>x.via==='port'&&x.data.type==='GAME_ERROR'),null,{timeout:15000,polling:100});
 const fail=await failure.frame.evaluate(()=>{const box=document.querySelector('.tc-boot-card')?.getBoundingClientRect();return{rect:box?{x:box.x,y:box.y,w:box.width,h:box.height,vw:innerWidth,vh:innerHeight}:null,error:document.querySelector('[role="alert"]')?.innerText,role:document.querySelector('.tc-boot-card')?.getAttribute('role'),controls:document.querySelectorAll('button,input,select').length,game:!!window.__game,stats:window.__qaBootStats()};});
 assert.ok(fail.error.includes("Tumble Club couldn't start")&&fail.error.includes('WebGL 2'));assert.equal(fail.role,'alert');assert.ok(fail.rect&&fail.rect.x>=0&&fail.rect.y>=0&&fail.rect.x+fail.rect.w<=fail.rect.vw+.5&&fail.rect.y+fail.rect.h<=fail.rect.vh+.5);assert.equal(fail.controls,0);assert.equal(fail.game,false);assert.equal(fail.stats.uniqueWebGLContexts,0);assert.deepEqual(fail.stats.webglAttempts,['webgl2','webgl2']);
 const failBridge=await bridge(failure.page);assert.ok(!failBridge.some(m=>m.data.type==='GAME_READY'));const init=failBridge.filter(x=>x.via==='port'&&x.data.type==='GAME_ERROR');assert.equal(init.length,1);assert.equal(init[0].data.payload.message,"Tumble Club could not initialize WebGL graphics. Enable hardware acceleration, use a WebGL 2 compatible browser, or restart the game.");
 await earlyInput(failure);await sleep(300);const failStable=await failure.frame.evaluate(()=>({attempts:window.__qaBootStats().webglAttempts.length,game:!!window.__game,phase:document.querySelector('.tc-boot-frame')?.dataset.bootState}));assert.deepEqual(failStable,{attempts:2,game:false,phase:'error'});
 report.proof.failure.actual={state:fail,bridge:failBridge,stable:failStable};save();await screenshot(failure,'boot-init-error.png');console.log('ACTUAL UNAVAILABLE WEBGL CONSTRUCTOR FAILURE, NO READY OR RETRY');
 await failure.context.close();
 // Native cancellation before any engine construction: remove pending real
 // document, no claim React unmount callback was observable during teardown.
 diagnosticPhase='cancel-before-construction';const cancel=await begin('cancel');
 await wait(cancel.frame,()=>window.__qaBootStats().fontCalls===2&&!document.querySelector('canvas'));
 await cancel.frame.evaluate(()=>window.__qaReleaseFonts());
 await wait(cancel.frame,()=>!!document.querySelector('canvas')&&window.__qaBootStats().heldBootFrames>0&&window.__qaBootStats().heldBootTimers>0);
 const pending=await loading(cancel.frame);assertLoading(pending,1);assert.deepEqual(await bridge(cancel.page),[]);
 await cancel.page.evaluate(()=>document.querySelector('#game').remove());
 await sleep(300);assert.equal(cancel.page.frames().length,1);assert.deepEqual(await bridge(cancel.page),[]);
 report.proof.cancel.actual={pending,frameRemoved:true,lateBridge:[]};save();console.log('ACTUAL NATIVE PRE-ENGINE DOCUMENT CANCEL, NO LATE READY');
 await cancel.context.close();
 assert.deepEqual(report.external,[]);assert.deepEqual(report.missing,[]);assert.deepEqual(report.failedRequests,[]);assert.deepEqual(report.httpErrors,[]);assert.deepEqual(report.errors,[]);
 const initLogs=report.logEvents.filter(x=>x.mode==='failure'&&x.phase==='init-failure');
 assert.ok(initLogs.some(x=>x.type==='error'&&/^THREE\.WebGLRenderer: THREE\.WebGLRenderer: Error creating WebGL context\.$/.test(x.text)));
 assert.ok(initLogs.some(x=>x.type==='error'&&/^Tumble Club failed to start Error: THREE\.WebGLRenderer: Error creating WebGL context\.(?:\n[\s\S]*)?$/.test(x.text)));
 assert.ok(report.logEvents.every(x=>(x.mode==='success'&&x.phase==='context-loss'&&x.type==='warning'&&x.text==='WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost')||(x.mode==='failure'&&x.phase==='init-failure'&&x.type==='error'&&(/^THREE\.WebGLRenderer: THREE\.WebGLRenderer: Error creating WebGL context\.$/.test(x.text)||/^Tumble Club failed to start Error: THREE\.WebGLRenderer: Error creating WebGL context\.(?:\n[\s\S]*)?$/.test(x.text)))),JSON.stringify(report.logEvents));
 assert.equal(report.requests['index.html'],entries.get('index.html').size);report.pass=true;save();console.log('FINAL NATIVE TRUTHFUL BOOT LIFECYCLE PASS');
}catch(e){report.pass=false;report.failure=e.stack??String(e);save();console.error(e);process.exitCode=1;}
finally{clearInterval(partial);save();for(const context of contexts)try{await context.close()}catch{}if(browser)try{await browser.close()}catch{}server.close();}
