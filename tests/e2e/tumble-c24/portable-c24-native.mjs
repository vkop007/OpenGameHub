import {createRequire} from "node:module";
import fs from "node:fs";import path from "node:path";import http from "node:http";import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";import {createHash} from "node:crypto";
const dir=path.dirname(fileURLToPath(import.meta.url)),require=createRequire(import.meta.url);
const root=path.resolve(process.env.OGH_TUMBLE_ROOT||"apps/web/public/_games/tumble-club/1.25.0"),metadata=path.resolve(process.env.OGH_TUMBLE_MANIFEST||"games/tumble-club/opengamehub.json");
const expectedPath=path.resolve(process.env.OGH_TUMBLE_EXPECTED_MANIFEST||path.join(dir,"portable-c24-expected-manifest.json"));
const out=path.resolve(process.env.OGH_TUMBLE_REPORT_DIR||"tumble-c24-native-report");fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex"),expectedSHA="d93df27f2e7518d0739ef49ded7871ad633aee7a34cba99d5607a0672ad0aea5",entrySHA="6311789aa1a427580d33bcc19687efafb1e06c13585125128419d4e03378edbe",metadataSHA="66202c8e1fb259aef200ecefe665a69fbdf2d1967daa7d4f93b3be7f2f56b660";
const expectedRaw=fs.readFileSync(expectedPath),source=fs.readFileSync(metadata);assert.equal(sha(expectedRaw),expectedSHA);assert.equal(sha(source),metadataSHA);assert.equal(JSON.parse(source).version,"1.25.0");
const expected=JSON.parse(expectedRaw),actual=[];function walk(dir,rel=""){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const r=rel?rel+"/"+ent.name:ent.name;assert(!ent.isSymbolicLink());if(ent.isDirectory())walk(path.join(dir,ent.name),r);else{assert(ent.isFile());actual.push(r)}}}walk(root);
assert.deepEqual(actual.sort(),expected.map(x=>x.path).sort());assert.equal(expected.length,23);const entries=new Map();let bytes=0;
for(const x of expected){assert(!path.isAbsolute(x.path)&&!x.path.split("/").includes(".."));const b=fs.readFileSync(path.join(root,x.path));assert.equal(b.length,x.size,x.path);assert.equal(sha(b),x.sha256,x.path);bytes+=b.length;entries.set(x.path,x);}
assert.equal(bytes,2500468);assert.equal(entries.get("index.html").sha256,entrySHA);
const report={publishedProof:{version:"1.25.0",files:23,bytes,entrySHA,metadataSHA,expectedSHA,allPathSizeSHAExact:true},sandbox:"opaque allow-scripts allow-pointer-lock",viewport:{width:390,height:220,mobile:true,touch:true},method:"Exact standard hosted native actual Tumble compact accessible keyboard focus, trusted native Enter/Space course and mute controls rather than unintended replay, real native Practice select ArrowDown/Start Space, actual live canvas W movement and native focus-shift keyup, native Pause/Resume Space and ordinary P/Escape, native Tour start/abandon, one genuine controlled full ordinary ranked result from real Play then native result Next Enter accurate course change and real title ghost toggles without replay. No full human native race or hardware FPS claim.",proof:{},bridge:[],external:[],errors:[],logs:[],logEvents:[],missing:[],failedRequests:[],httpErrors:[],requests:{},pass:false};
const save=()=>fs.writeFileSync(path.join(out,"strict-keyboard.json"),JSON.stringify(report,null,2)+"\n");save();
if(process.env.OGH_TUMBLE_VERIFY_ONLY==="1"){report.verifyOnly=true;report.preflightPass=true;save();console.log("EXACT C24 PREFLIGHT PASS",report.publishedProof);process.exit(0);}
const {chromium}=require(process.env.OGH_PLAYWRIGHT_MODULE||"playwright");
const wrapper="<!doctype html><html><head><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"></head><body style=\"margin:0;background:#000;overflow:hidden\"><iframe id=\"game\" sandbox=\"allow-scripts allow-pointer-lock\" style=\"border:0;width:100vw;height:100vh;display:block\"></iframe><script>\nwindow.bridgeMessages=[];\nconst game=document.querySelector('#game');\nfunction record(data,via){if(data?.namespace===\"opengamehub:bridge:v1\")window.bridgeMessages.push({via,data});}\nwindow.addEventListener('message',e=>{if(e.source===game.contentWindow)record(e.data,'window')});\ngame.addEventListener('load',()=>{const ch=new MessageChannel();ch.port1.onmessage=e=>record(e.data,'port');ch.port1.start();game.contentWindow.postMessage({namespace:'opengamehub:bridge:v1',type:'BRIDGE_INIT'},'*',[ch.port2]);});\ngame.src='/index.html';\n</script></body></html>\n";
const mime={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".glb":"model/gltf-binary",".gltf":"model/gltf+json",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".woff2":"font/woff2",".md":"text/plain; charset=utf-8",".txt":"text/plain; charset=utf-8"};
const server=http.createServer((req,res)=>{const rel=decodeURIComponent(new URL(req.url,"http://localhost").pathname).replace(/^\/+/,"");if(rel==="wrapper.html"){res.setHeader("Content-Type","text/html; charset=utf-8");return res.end(wrapper);}if(rel==="favicon.ico"){res.statusCode=204;return res.end();}const r=entries.get(rel);if(!r){report.missing.push(req.url);res.statusCode=404;return res.end();}report.requests[rel]=r.size;res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Cross-Origin-Resource-Policy","cross-origin");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Cache-Control","public, max-age=31536000, immutable");res.setHeader("Content-Type",mime[path.extname(rel)]||"application/octet-stream");res.setHeader("Content-Length",r.size);fs.createReadStream(path.join(root,rel)).pipe(res);});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+server.address().port;
let browser,context,page;let diagnosticPhase="core";const partial=setInterval(save,10000);partial.unref();
(async()=>{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
 context=await browser.newContext({viewport:{width:390,height:220},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 await context.addInitScript(()=>{
   let seed=0x5195face;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const native=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window);let hold=true,id=-1;const queued=new Map();
   window.requestAnimationFrame=fn=>{if(!hold)return native(fn);const key=id--;queued.set(key,fn);return key;};window.cancelAnimationFrame=key=>{if(!queued.delete(key))cancel(key);};
   window.__qaClicks=[];window.__qaKeys=[];window.__qaChanges=[];window.addEventListener('click',e=>{const b=e.target?.closest?.('button');if(b)window.__qaClicks.push({trusted:e.isTrusted,detail:e.detail,name:b.getAttribute('aria-label')??b.innerText.trim()});},true);window.addEventListener('change',e=>{if(e.target?.tagName==='SELECT')window.__qaChanges.push({trusted:e.isTrusted,value:e.target.value});},true);for(const type of ['keydown','keyup'])window.addEventListener(type,e=>queueMicrotask(()=>window.__qaKeys.push({type,code:e.code,trusted:e.isTrusted,prevented:e.defaultPrevented,target:e.target?.tagName??null})),true);
   window.__qaStartLive=()=>{hold=false;const callbacks=[...queued.values()];queued.clear();for(const fn of callbacks)native(fn)};window.__qaHold=()=>{hold=true;queued.clear()};
 });
 await context.route('**/*',route=>{const requested=route.request().url();if(requested.startsWith(url+'/')||requested.startsWith('data:')||requested.startsWith('blob:'))return route.continue();report.external.push(requested);return route.abort();});
 page=await context.newPage();page.setDefaultTimeout(30000);
 const indexResponses=[];
 page.on('requestfailed',r=>{report.failedRequests.push({url:r.url(),failure:r.failure()?.errorText??null});save();});
 page.on('response',r=>{
   if(r.status()>=400){report.httpErrors.push({url:r.url(),status:r.status()});save();}
   if(r.url()===url+'/index.html')indexResponses.push((async()=>{
     const h=r.headers(),body=await r.body();
     return {url:r.url(),status:r.status(),size:body.length,sha256:sha(body),headers:h};
   })().catch(e=>({failure:e.message})));
 });

 page.on('pageerror',e=>{report.errors.push(e.message);console.log('ERROR',e.message);save()});
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){report.logs.push(m.text());report.logEvents.push({type:m.type(),text:m.text(),phase:diagnosticPhase});console.log('LOG',m.type(),m.text().slice(0,700));save()}});
 await page.goto(url+'/wrapper.html',{waitUntil:'domcontentloaded',timeout:60000});
 let frame=page.frames().find(f=>f.url()===url+'/index.html');for(let i=0;!frame&&i<120;i++){await new Promise(r=>setTimeout(r,500));frame=page.frames().find(f=>f.url()===url+'/index.html');}
 // New truthful boot may delay constructor while the harness holds RAF.
 // Actual source's existing bounded scheduleBootPaint timer still runs.
 // Do not release early frames or synthesize READY: wait for real title and
 // actual boot shell to be gone, then inspect authoritative bridge.
 assert.ok(frame);await frame.waitForFunction(()=>window.__game?.sim?.racers?.length===8&&!!document.querySelector('.tc-title-card')&&!document.querySelector('.tc-boot-frame'),null,{timeout:180000,polling:100});
 await frame.evaluate(()=>{const g=window.__game;cancelAnimationFrame(g.raf);window.__qaHold();g.quality.index=3;g.applyQuality();});
 assert.equal(await frame.evaluate(()=>self.origin),'null');await page.waitForFunction(()=>window.bridgeMessages.some(x=>x.via==='port'&&x.data.type==='GAME_READY'),null,{timeout:15000});
 
 report.bridge=await page.evaluate(()=>window.bridgeMessages);
 const bootReady=await frame.evaluate(()=>{const g=window.__game;return{mode:g.mode,serial:g.raceSerial,course:g.level.id,racers:g.sim.racers.length,keys:[...g.keys],input:{...g.readInput()},calls:g.renderer.info.render.calls,triangles:g.renderer.info.render.triangles,canvasAriaHidden:document.querySelector('canvas')?.getAttribute('aria-hidden'),bootPanels:document.querySelectorAll('.tc-boot-frame').length,titleButtons:[...document.querySelectorAll('.tc-course-grid button')].map(b=>({text:b.innerText,client:b.clientWidth,scroll:b.scrollWidth,aria:b.getAttribute('aria-label')}))};});
 report.proof.ready={state:bootReady,bridge:report.bridge};save();
 assert.equal(report.bridge.filter(m=>m.via==='port'&&m.data.type==='GAME_READY').length,1);assert.ok(!report.bridge.some(m=>m.data.type==='GAME_ERROR'));
 assert.equal(bootReady.mode,'title');assert.equal(bootReady.serial,0);assert.equal(bootReady.course,'cove');assert.equal(bootReady.racers,8);assert.deepEqual(bootReady.keys,[]);assert.ok(bootReady.input.x===0&&bootReady.input.z===0&&!bootReady.input.jump&&!bootReady.input.dive&&!bootReady.input.kick);
 assert.ok(bootReady.calls>0&&bootReady.triangles>0);assert.equal(bootReady.canvasAriaHidden,'false');assert.equal(bootReady.bootPanels,0);assert.equal(bootReady.titleButtons.length,4);assert.ok(bootReady.titleButtons.some(b=>b.text.includes('Sunset'))&&bootReady.titleButtons.every(b=>b.scroll<=b.client+1));
 assert.equal(indexResponses.length,1);report.servedIndex=(await Promise.all(indexResponses))[0];
 const served=report.servedIndex;assert.equal(served.failure,undefined);assert.equal(served.status,200);assert.equal(served.size,entries.get('index.html').size);assert.equal(served.sha256,entrySHA);
 for(const [key,value] of Object.entries({'access-control-allow-origin':'*','cross-origin-resource-policy':'cross-origin','x-content-type-options':'nosniff','cache-control':'public, max-age=31536000, immutable','content-length':String(entries.get('index.html').size)}))assert.equal(served.headers[key],value,key);
 report.topViewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,touchPoints:navigator.maxTouchPoints,coarse:matchMedia('(pointer:coarse)').matches}));assert.equal(report.topViewport.width,390);assert.equal(report.topViewport.height,220);assert.equal(report.topViewport.dpr,1);assert.ok(report.topViewport.touchPoints>0&&report.topViewport.coarse);
 report.actualViewport=await frame.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,touchPoints:navigator.maxTouchPoints,coarse:matchMedia('(pointer:coarse)').matches,origin:self.origin,glError:window.__game.renderer.getContext().getError(),contextLost:window.__game.renderer.getContext().isContextLost()}));
 assert.equal(report.actualViewport.width,390);assert.equal(report.actualViewport.height,220);assert.equal(report.actualViewport.dpr,1);assert.ok(report.actualViewport.touchPoints>0&&report.actualViewport.coarse);assert.equal(report.actualViewport.origin,'null');assert.equal(report.actualViewport.glError,0);assert.equal(report.actualViewport.contextLost,false);
 save();console.log('SUPPORTED STRICT BRIDGE; ACTUAL VIEWPORT/TOUCH/GL0/EXACT SERVED ENTRY');

 const cdp=await context.newCDPSession(page);
 const wait=(fn,arg=null,ms=15000)=>frame.waitForFunction(fn,arg,{timeout:ms,polling:100});
 const rect=async(selector)=>{const r=await frame.evaluate(sel=>{const o=document.querySelector(sel);if(!o)return null;const q=o.getBoundingClientRect();return {x:q.x,y:q.y,width:q.width,height:q.height,w:innerWidth,h:innerHeight,text:o.innerText??o.textContent};},selector);assert.ok(r&&r.width>0&&r.height>0&&r.x>=-.5&&r.y>=-.5&&r.x+r.width<=r.w+.5&&r.y+r.height<=r.h+.5,JSON.stringify({selector,r}));return r;};
 const button=async(name)=>{
   await wait(n=>{const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase();return [...document.querySelectorAll('button')].some(b=>!b.disabled&&norm(b.getAttribute('aria-label')??b.innerText)===norm(n)&&b.getBoundingClientRect().height>0)},name);
   const r=await frame.evaluate(n=>{const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase();const o=[...document.querySelectorAll('button')].find(b=>!b.disabled&&norm(b.getAttribute('aria-label')??b.innerText)===norm(n)&&b.getBoundingClientRect().height>0);if(!o)return null;const q=o.getBoundingClientRect();return {x:q.x,y:q.y,width:q.width,height:q.height,w:innerWidth,h:innerHeight,name:n};},name);
   assert.ok(r&&r.width>0&&r.height>0&&r.x>=-.5&&r.y>=-.5&&r.x+r.width<=r.w+.5&&r.y+r.height<=r.h+.5,JSON.stringify(r));return r;
 };
 const touch=(type,b=null)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:b?[{x:b.x+b.width/2,y:b.y+b.height/2,id:1}]:[]});
 const tap=async(name)=>{await frame.getByRole('button',{name,exact:true}).scrollIntoViewIfNeeded({timeout:12000});const b=await button(name);await touch('touchStart',b);await touch('touchEnd');return b;};
 await frame.evaluate(()=>{
  const g=window.__game,c={progressRecord:0,ghostAdd:0,splitRecord:0,ghostCapture:0,splitObserve:0};window.__tourCounters=c;
  for(const [o,name,key] of [[g.progression,'record','progressRecord'],[g.ghostRuns,'add','ghostAdd'],[g.splitLibrary,'record','splitRecord'],[g.ghostRecorder,'capture','ghostCapture'],[g.splitRecorder,'observe','splitObserve']]){
   const orig=o[name];if(typeof orig!=='function')throw Error('Record probe missing');o[name]=function(...args){c[key]++;return orig.apply(this,args)};
  }
 });
 const snapshot=()=>frame.evaluate(()=>{
  const g=window.__game,p=g.sim.player;
  let nonfinite=0;for(const b of g.beans){b.root.updateMatrixWorld(true);b.root.traverse(o=>{if(o.isMesh&&!o.matrixWorld.elements.every(Number.isFinite))nonfinite++;});}
  return {glError:g.renderer.getContext().getError(),contextLost:g.renderer.getContext().isContextLost(),mode:g.mode,phase:g.sim.phase,course:g.level.id,paused:g.paused,keys:[...g.keys],input:{...g.readInput()},ghostEnabled:g.ghostEnabled,mute:!!document.querySelector('button[aria-label="Mute"]'),serial:g.raceSerial,time:g.sim.time,cp:p.checkpoint,pos:p.pos.toArray(),respawn:p.respawn.toArray(),groundY:p.groundY,ground:p.ground?.tag??null,grounded:p.grounded,falls:p.splashes,yaw:p.yaw,racers:g.sim.racers.length,visible:g.beans.filter(b=>b.root.visible).length,
   practice:g.practice?.view(p.pos.z,g.sim.time,p.splashes,p.zaps)??null,tour:g.tour?.view()??null,progress:g.progression.snapshot(),ghosts:g.ghostRuns.times(),references:g.splitLibrary.times(),result:g.currentResult??null,split:g.splitResult??null,counters:window.__tourCounters,nonfinite};
 });
 const history=s=>({progress:s.progress,ghosts:s.ghosts,references:s.references});



 const baseline=await snapshot(),empty=history(baseline);
 const glOK=s=>{assert.equal(s.glError,0);assert.equal(s.contextLost,false);assert.equal(s.nonfinite,0);};
 const noRecord=s=>{glOK(s);assert.deepEqual(history(s),empty);assert.equal(s.counters.progressRecord,0);assert.equal(s.counters.ghostAdd,0);assert.equal(s.counters.splitRecord,0);};
 const neutral=s=>{assert.deepEqual(s.keys,[]);assert.equal(s.input.x,0);assert.equal(s.input.z,0);assert.equal(s.input.jump,false);assert.equal(s.input.dive,false);assert.equal(s.input.kick,false);};
 const activate=async(name,key)=>{
  const loc=frame.getByRole('button',{name,exact:true});await loc.scrollIntoViewIfNeeded({timeout:12000});await loc.focus();
  const before=await frame.evaluate(()=>({clicks:window.__qaClicks.length,keys:window.__qaKeys.length,focused:document.activeElement?.getAttribute('aria-label')??document.activeElement?.innerText.trim()}));
  await page.keyboard.press(key);await wait(n=>window.__qaClicks.length>n,before.clicks);
  const r=await frame.evaluate(b=>({clicks:window.__qaClicks.slice(b.clicks),keys:window.__qaKeys.slice(b.keys)}),before);
  (report.proof.actions??=[]).push({requested:name,key,focused:before.focused,...r});save();
  assert.equal(r.clicks.length,1,JSON.stringify({name,r}));const norm=x=>x.trim().replace(/\s+/g,' ');assert.equal(norm(r.clicks[0].name),norm(name));assert.equal(norm(before.focused),norm(name));assert.ok(r.clicks[0].trusted&&r.clicks[0].detail===0);
  const expectedCode=key==='Space'?'Space':'Enter',events=r.keys.filter(x=>x.code===expectedCode);assert.equal(events.length,2,JSON.stringify({name,key,r}));for(const type of ['keydown','keyup'])assert.ok(events.some(x=>x.type===type&&x.trusted&&!x.prevented));
  return{requested:name,key,focused:before.focused,...r};
 };
 noRecord(baseline);assert.equal(baseline.mode,'title');
 await frame.evaluate(()=>{const g=window.__game,orig=g.setMuted.bind(g);window.__qaMuted=[];g.setMuted=m=>{window.__qaMuted.push(m);return orig(m)};});
 const courseAction=await activate('Frostbite','Enter');await wait(()=>window.__game.level.id==='frost'&&window.__game.mode==='title',null,35000);
 const frost=await snapshot();neutral(frost);noRecord(frost);assert.equal(frost.serial,baseline.serial);
 const muteAction=await activate('Mute','Space');await wait(()=>!!document.querySelector('button[aria-label="Unmute"]'));const muted=await snapshot();neutral(muted);noRecord(muted);assert.equal(muted.serial,baseline.serial);
 const unmuteAction=await activate('Unmute','Enter');await wait(()=>!!document.querySelector('button[aria-label="Mute"]'));const unmuted=await snapshot();neutral(unmuted);noRecord(unmuted);assert.equal(unmuted.serial,baseline.serial);
 assert.deepEqual(await frame.evaluate(()=>window.__qaMuted),[true,false]);
 report.proof.title={courseAction,frost,muteAction,muted,unmuteAction,unmuted};save();console.log('ACTUAL NATIVE KEYBOARD COURSE ENTER AND MUTE SPACE/ENTER, NO RACE');
 const practiceOpen=await activate('Practice','Space');await wait(()=>!!document.querySelector('[aria-label="Sector practice"]'));
 const select=frame.locator('select[aria-label="Practice sector"]');await select.focus();
 const choiceStart=await frame.evaluate(()=>({value:document.querySelector('select[aria-label="Practice sector"]').value,changes:window.__qaChanges.length,keys:window.__qaKeys.length,options:[...document.querySelectorAll('select[aria-label="Practice sector"] option')].map(o=>[o.value,o.text])}));
 await page.keyboard.press('ArrowDown');await wait(v=>document.querySelector('select[aria-label="Practice sector"]').value!==v,choiceStart.value);
 const choice=await frame.evaluate(b=>({value:document.querySelector('select[aria-label="Practice sector"]').value,changes:window.__qaChanges.slice(b.changes),keys:window.__qaKeys.slice(b.keys),coach:document.querySelector('[data-practice-coach]')?.innerText}),choiceStart);
 report.proof.choiceObserved={choiceStart,choice};save();
 assert.equal(choice.value,choiceStart.options[1][0]);assert.equal(choice.changes.length,1);assert.ok(choice.changes[0].trusted);const selectEvents=choice.keys.filter(k=>k.code==='ArrowDown');assert.equal(selectEvents.length,2);for(const type of ['keydown','keyup'])assert.ok(selectEvents.some(k=>k.type===type&&k.trusted&&!k.prevented&&k.target==='SELECT'));
 const beforePractice=await snapshot();neutral(beforePractice);noRecord(beforePractice);
 const startAction=await activate('Start practice','Space');await wait(i=>window.__game.practice?.option.startIndex===i,Number(choice.value));
 const practiceStart=await snapshot();assert.equal(practiceStart.racers,1);assert.equal(practiceStart.cp,Number(choice.value));assert.equal(practiceStart.time,0);assert.equal(practiceStart.serial,baseline.serial+1);neutral(practiceStart);noRecord(practiceStart);
 report.proof.practice={practiceOpen,choiceStart,choice,startAction,start:practiceStart};save();console.log('ACTUAL NATIVE PRACTICE SPACE, SELECT ARROWDOWN, START SELECTED SECTOR');
 await frame.evaluate(()=>{const g=window.__game,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};for(let i=0;i<190;i++)g.stepRace(idle);g.snapCamera=true;g.updateVisuals(1/60);g.updateCamera(1/60);g.updateVisuals(0);g.pushHud();g.renderer.render(g.scene,g.camera);});
 await wait(()=>window.__game.sim.phase==='racing');await frame.locator('canvas').click({position:{x:195,y:110}});
 assert.equal(await frame.evaluate(()=>!!document.activeElement?.closest('button,select,input,textarea,a[href],[role=button]')),false);
 const canvasBefore=await snapshot();noRecord(canvasBefore);await page.keyboard.down('KeyW');await wait(()=>window.__game.readInput().z===-1);
 await frame.evaluate(()=>{const g=window.__game;window.__qaStartLive();g.last=performance.now();g.loop(g.last);});
 await wait(t=>window.__game.sim.time>t+.2,canvasBefore.time,35000);
 // Focus transfers via genuine Tab while W is still held, release on the
 // focused actual control must clear the engine key without preventing UI.
 const tabBefore=await frame.evaluate(()=>window.__qaKeys.length);await page.keyboard.press('Tab');await wait(()=>!!document.activeElement?.closest('button,select,input,textarea,a[href],[role=button]'));const tabEvents=await frame.evaluate(n=>window.__qaKeys.slice(n),tabBefore);for(const type of ['keydown','keyup'])assert.ok(tabEvents.some(x=>x.code==='Tab'&&x.type===type&&x.trusted&&!x.prevented));
 const focus=await frame.evaluate(()=>({tag:document.activeElement?.tagName,label:document.activeElement?.getAttribute('aria-label')??document.activeElement?.innerText?.trim(),keyHeld:window.__game.keys.has('KeyW'),events:window.__qaKeys.length}));report.proof.focusObserved={canvasBefore,tabEvents,focus};save();
 assert.ok(focus.keyHeld);await page.keyboard.up('KeyW');await wait(()=>window.__game.readInput().z===0);
 await frame.evaluate(()=>{cancelAnimationFrame(window.__game.raf);window.__qaHold();});
 const canvasAfter=await snapshot();assert.ok(canvasAfter.pos[2]<canvasBefore.pos[2]-.1&&canvasAfter.time>canvasBefore.time+.2);neutral(canvasAfter);noRecord(canvasAfter);
 const release=await frame.evaluate(n=>window.__qaKeys.slice(n),focus.events);assert.ok(release.some(x=>x.code==='KeyW'&&x.type==='keyup'&&x.trusted&&!x.prevented));
 report.proof.focusShift={before:canvasBefore,tabEvents,focus,release,after:canvasAfter};save();console.log('ACTUAL CANVAS W MOVEMENT, TRUSTED TAB FOCUS SHIFT, KEYUP RELEASES WITHOUT PREVENTION');
 const pauseAction=await activate('Pause practice','Space');await wait(()=>window.__game.paused===true);const paused=await snapshot();assert.equal(paused.paused,true);neutral(paused);noRecord(paused);
 const resumeAction=await activate('Resume','Space');await wait(()=>!window.__game.paused);const resumed=await snapshot();assert.equal(resumed.paused,false);neutral(resumed);noRecord(resumed);
 await frame.locator('canvas').click({position:{x:195,y:110}});await page.keyboard.press('KeyP');await wait(()=>window.__game.paused===true);await page.keyboard.press('Escape');await wait(()=>!window.__game.paused);
 const shortcuts=await snapshot();neutral(shortcuts);noRecord(shortcuts);report.proof.pause={pauseAction,paused,resumeAction,resumed,shortcuts};save();console.log('ACTUAL NATIVE SPACE PAUSE/RESUME AND ORIGINAL P/ESCAPE');
 await activate('Pause practice','Space');await wait(()=>window.__game.paused===true);const leave=await activate('Course select','Enter');await wait(()=>window.__game.mode==='title'&&!window.__game.practice);
 const afterPractice=await snapshot();neutral(afterPractice);noRecord(afterPractice);assert.equal(afterPractice.counters.ghostCapture,practiceStart.counters.ghostCapture);assert.equal(afterPractice.counters.splitObserve,practiceStart.counters.splitObserve);
 const tourOpen=await activate('Club Tour','Space');await wait(()=>!!document.querySelector('[aria-label="Club Tour"]'));
 const tourBrief=await rect('[aria-label="Club Tour"]');assert.ok(tourBrief.text.includes('Cove')&&tourBrief.text.includes('Frostbite')&&tourBrief.text.includes('Magma')&&tourBrief.text.includes('24')&&!tourBrief.text.includes('Sunset'));report.proof.tourBrief=tourBrief;save();
 const tourStart=await activate('Start Tour','Space');await wait(()=>window.__game.tour?.view().round===1&&window.__game.mode==='playing'&&window.__game.sim.phase==='countdown');
 const actualTour=await snapshot();assert.equal(actualTour.course,'cove');assert.equal(actualTour.tour.points,0);assert.equal(actualTour.racers,8);neutral(actualTour);noRecord(actualTour);
 const tourPause=await activate('Pause race','Space');await wait(()=>window.__game.paused===true);
 const abandon=await activate('Abandon tour','Enter');await wait(()=>window.__game.mode==='title'&&!window.__game.tour);const afterTour=await snapshot();neutral(afterTour);noRecord(afterTour);assert.equal(afterTour.counters.ghostCapture,afterPractice.counters.ghostCapture);assert.equal(afterTour.counters.splitObserve,afterPractice.counters.splitObserve);
 report.proof.tour={leave,afterPractice,tourOpen,tourStart,actualTour,tourPause,abandon,afterTour};save();console.log('ACTUAL NATIVE TOUR SPACE START/ENTER ABANDON, NO SCORE/RECORD');
 const play=await activate('Play','Enter');await wait(()=>window.__game.mode==='playing'&&window.__game.sim.phase==='countdown');
 const rankedStart=await snapshot();assert.equal(rankedStart.course,'cove');assert.equal(rankedStart.racers,8);assert.equal(rankedStart.cp,0);assert.equal(rankedStart.time,0);assert.equal(rankedStart.serial,afterTour.serial+1);neutral(rankedStart);noRecord(rankedStart);
 const full=await frame.evaluate(()=>{const g=window.__game,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};let seed=0x818511;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);g.sim.autoPlay=true;let steps=0;while(g.sim.phase!=='finished'&&steps<10800){g.stepRace(idle);steps++;}g.sim.autoPlay=false;g.pushHud();return{steps,phase:g.sim.phase,mine:g.sim.results?.find(r=>r.isPlayer),results:g.sim.results?.length};});
 assert.equal(full.phase,'finished');assert.ok(full.mine?.finished&&full.mine.time>0&&full.results===8);await wait(()=>!!document.querySelector('[aria-label="Race results"]'));
 const result=await snapshot();report.proof.resultObserved={full,result};save();glOK(result);assert.equal(result.progress.courses.cove.finishes,1);assert.equal(result.counters.progressRecord,1);assert.equal(result.counters.ghostAdd,1);assert.equal(result.counters.splitRecord,1);assert.equal(result.ghosts.cove,full.mine.time);assert.equal(result.references.cove,full.mine.time);for(const id of ['frost','forge','sunset']){assert.deepEqual(result.progress.courses[id],baseline.progress.courses[id]);assert.equal(result.ghosts[id],undefined);assert.equal(result.references[id],undefined);}
 report.proof.result={play,start:rankedStart,actual:full,state:result};save();console.log('ACTUAL SINGLE CONTROLLED FULL RANKED RESULT FOR NATIVE RESULTS KEYBOARD TEST');
 const next=await activate('Next: Frostbite →','Enter');await wait(()=>window.__game.level.id==='frost'&&window.__game.mode==='title',null,35000);
 const nextState=await snapshot();glOK(nextState);neutral(nextState);assert.equal(nextState.serial,result.serial);assert.deepEqual(history(nextState),history(result));assert.deepEqual(nextState.counters,result.counters);
 const returnCove=await activate('Cove','Space');await wait(()=>window.__game.level.id==='cove'&&window.__game.mode==='title',null,35000);
 const ghostBefore=await snapshot();glOK(ghostBefore);assert.equal(ghostBefore.serial,result.serial);assert.deepEqual(history(ghostBefore),history(result));assert.deepEqual(ghostBefore.counters,result.counters);
 const enable=await activate('Enable session ghost','Enter');await wait(()=>!!document.querySelector('[aria-label="Disable session ghost"]'));const enabled=await snapshot();glOK(enabled);neutral(enabled);assert.equal(enabled.ghostEnabled,true);assert.equal(enabled.serial,result.serial);assert.deepEqual(history(enabled),history(result));assert.deepEqual(enabled.counters,result.counters);
 const disable=await activate('Disable session ghost','Space');await wait(()=>!!document.querySelector('[aria-label="Enable session ghost"]'));const disabled=await snapshot();glOK(disabled);neutral(disabled);assert.equal(disabled.ghostEnabled,false);assert.equal(disabled.serial,result.serial);assert.deepEqual(history(disabled),history(result));assert.deepEqual(disabled.counters,result.counters);
 report.proof.resultActions={next,nextState,returnCove,ghostBefore,enable,enabled,disable,disabled};save();console.log('ACTUAL NATIVE RESULT NEXT ENTER AND GHOST TOGGLE, NO UNWANTED REPLAY');
 const finalFrame=await frame.evaluate(()=>{const g=window.__game;g.snapCamera=true;g.updateVisuals(1/60);g.updateCamera(1/60);g.updateVisuals(0);g.renderer.render(g.scene,g.camera);return{glError:g.renderer.getContext().getError(),lost:g.renderer.getContext().isContextLost(),quality:g.quality.index,draw:{...g.renderer.info.render}};});
 assert.equal(finalFrame.glError,0);assert.equal(finalFrame.lost,false);report.proof.finalFrame=finalFrame;save();
 report.bridge=await page.evaluate(()=>window.bridgeMessages);assert.ok(report.bridge.some(m=>m.via==='port'&&m.data.type==='GAME_READY'));assert.ok(!report.bridge.some(x=>x.data.type==='GAME_ERROR'));assert.deepEqual(report.external,[]);assert.deepEqual(report.errors,[]);assert.deepEqual(report.missing,[]);assert.deepEqual(report.failedRequests,[]);assert.deepEqual(report.httpErrors,[]);assert.equal(report.requests['index.html'],entries.get('index.html').size);assert.deepEqual(report.logEvents,[]);
 report.pass=true;save();console.log('FINAL NATIVE KEYBOARD FOCUS PASS');
})().catch(e=>{report.pass=false;report.failure=e.stack;save();console.error(e);process.exitCode=1;}).finally(async()=>{clearInterval(partial);save();if(context)try{await context.close()}catch{}if(browser)try{await browser.close()}catch{}server.close();});
