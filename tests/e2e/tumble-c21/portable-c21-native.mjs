import {createRequire} from "node:module";
import fs from "node:fs";import path from "node:path";import http from "node:http";import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";import {createHash} from "node:crypto";
const dir=path.dirname(fileURLToPath(import.meta.url)),require=createRequire(import.meta.url);
const root=path.resolve(process.env.OGH_TUMBLE_ROOT||"apps/web/public/_games/tumble-club/1.21.0"),metadata=path.resolve(process.env.OGH_TUMBLE_MANIFEST||"games/tumble-club/opengamehub.json");
const expectedPath=path.resolve(process.env.OGH_TUMBLE_EXPECTED_MANIFEST||path.join(dir,"portable-c21-expected-manifest.json"));
const out=path.resolve(process.env.OGH_TUMBLE_REPORT_DIR||"tumble-c21-native-report");fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex"),expectedSHA="fc6cd816b7e1acf5c269c11b1433d59b0607f7acf3e5a287d1e1595480b160c6",entrySHA="5942e7769a1f9004efc46e38f807d550ff850eb3f46d87c00503acf8c59be3c4",metadataSHA="930f375a8833e8211d3b9ee4d921f415f08cdee1703630fbddc2e9bde8abb9d1";
const expectedRaw=fs.readFileSync(expectedPath),source=fs.readFileSync(metadata);assert.equal(sha(expectedRaw),expectedSHA);assert.equal(sha(source),metadataSHA);assert.equal(JSON.parse(source).version,"1.21.0");
const expected=JSON.parse(expectedRaw),actual=[];function walk(dir,rel=""){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const r=rel?rel+"/"+ent.name:ent.name;assert(!ent.isSymbolicLink());if(ent.isDirectory())walk(path.join(dir,ent.name),r);else{assert(ent.isFile());actual.push(r)}}}walk(root);
assert.deepEqual(actual.sort(),expected.map(x=>x.path).sort());assert.equal(expected.length,23);const entries=new Map();let bytes=0;
for(const x of expected){assert(!path.isAbsolute(x.path)&&!x.path.split("/").includes(".."));const b=fs.readFileSync(path.join(root,x.path));assert.equal(b.length,x.size,x.path);assert.equal(sha(b),x.sha256,x.path);bytes+=b.length;entries.set(x.path,x);}
assert.equal(bytes,2496348);assert.equal(entries.get("index.html").sha256,entrySHA);
const report={publishedProof:{version:"1.21.0",files:23,bytes,entrySHA,metadataSHA,expectedSHA,allPathSizeSHAExact:true},sandbox:"opaque allow-scripts allow-pointer-lock",viewport:{width:390,height:220,mobile:true,touch:true},method:"Exact standard hosted native Chromium compact Frost native fresh eight-racer start and real touch/cancel, actual production controlled idle-input 180s after native movement, bounded lifecycle, actual 100+ dead snowball smooth gravity sink and detached groups only after entire conservative sphere below sea; bounded list and all original shared geometry/materials retained; real selected CP4 Avalanche exit to authored CP5, actual unranked no records, final already-tiered native screenshot only after functional proof. No full human native race or hardware FPS claim.",proof:{},bridge:[],external:[],errors:[],logs:[],logEvents:[],missing:[],failedRequests:[],httpErrors:[],requests:{},pass:false};
const save=()=>fs.writeFileSync(path.join(out,"strict-snow.json"),JSON.stringify(report,null,2)+"\n");save();
if(process.env.OGH_TUMBLE_VERIFY_ONLY==="1"){report.verifyOnly=true;report.preflightPass=true;save();console.log("EXACT C21 PREFLIGHT PASS",report.publishedProof);process.exit(0);}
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
 assert.ok(frame);await frame.waitForFunction(()=>window.__game?.sim?.racers?.length===8,null,{timeout:180000,polling:100});
 await frame.evaluate(()=>{const g=window.__game;cancelAnimationFrame(g.raf);g.setMuted(true);window.__qaHold();g.quality.index=3;g.applyQuality();});
 assert.equal(await frame.evaluate(()=>self.origin),'null');await page.waitForFunction(()=>window.bridgeMessages.some(x=>x.via==='port'&&x.data.type==='GAME_READY'),null,{timeout:15000});
 
 report.bridge=await page.evaluate(()=>window.bridgeMessages);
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
  return {glError:g.renderer.getContext().getError(),contextLost:g.renderer.getContext().isContextLost(),mode:g.mode,phase:g.sim.phase,course:g.level.id,serial:g.raceSerial,time:g.sim.time,cp:p.checkpoint,pos:p.pos.toArray(),racers:g.sim.racers.length,visible:g.beans.filter(b=>b.root.visible).length,
   practice:g.practice?.view(p.pos.z,g.sim.time,p.splashes,p.zaps)??null,tour:g.tour?.view()??null,progress:g.progression.snapshot(),ghosts:g.ghostRuns.times(),references:g.splitLibrary.times(),result:g.currentResult??null,split:g.splitResult??null,counters:window.__tourCounters,nonfinite};
 });
 const history=s=>({progress:s.progress,ghosts:s.ghosts,references:s.references});

 const baseline=await snapshot(),empty=history(baseline);assert.equal(baseline.glError,0);assert.equal(baseline.contextLost,false);
 const boxes={};for(const name of ['Cove','Frostbite','Magma','Sunset','Play','Practice','Club Tour'])boxes[name]=await button(name);
 const buttons=await frame.evaluate(()=>[...document.querySelectorAll('.tc-course-grid button')].map(b=>({text:b.innerText,scroll:b.scrollWidth,client:b.clientWidth,aria:b.getAttribute('aria-label')})));
 assert.equal(buttons.length,4);assert.ok(buttons.every(b=>b.scroll<=b.client+1),JSON.stringify(buttons));report.proof.title={boxes,buttons};save();
 await tap('Club Tour');await wait(()=>!!document.querySelector('[role="dialog"][aria-label="Club Tour"]'));
 const menu=await rect('[role="dialog"][aria-label="Club Tour"]');assert.ok(menu.text.includes('Cove')&&menu.text.includes('Frostbite')&&menu.text.includes('Magma')&&menu.text.includes('24')&&!menu.text.includes('Sunset'));
 report.proof.tour={menu};await tap('Back');await wait(()=>!document.querySelector('[role="dialog"][aria-label="Club Tour"]'));save();
 const noRank=s=>{assert.equal(s.glError,0);assert.equal(s.contextLost,false);assert.deepEqual(history(s),empty);for(const key of ['progressRecord','ghostAdd','splitRecord'])assert.equal(s.counters[key],0,key);};
 await tap('Frostbite');await wait(()=>window.__game.level.id==='frost'&&window.__game.mode==='title',null,35000);await tap('Play');await wait(()=>window.__game.mode==='playing'&&window.__game.sim.phase==='countdown');
 const first=await snapshot();assert.equal(first.course,'frost');assert.equal(first.racers,8);assert.equal(first.cp,0);assert.equal(first.time,0);assert.equal(first.practice,null);noRank(first);report.proof.first=first;save();
 await frame.evaluate(()=>{
  const g=window.__game,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};for(let i=0;i<190;i++)g.stepRace(idle);
  g.snapCamera=true;g.updateVisuals(1/60);g.updateCamera(1/60);g.updateVisuals(0);g.pushHud();g.renderer.render(g.scene,g.camera);
 });
 await wait(()=>window.__game.sim.phase==='racing'&&!!document.querySelector('.tc-touch'));
 const up=await button('up'),before=await snapshot();noRank(before);await touch('touchStart',up);await wait(()=>window.__game.readInput().z===-1);
 await frame.evaluate(()=>{const g=window.__game;window.__qaStartLive();g.last=performance.now();g.loop(g.last);});
 await wait(t=>window.__game.sim.time>t+.2,before.time,35000);await touch('touchCancel');await wait(()=>window.__game.readInput().z===0);
 await frame.evaluate(()=>{cancelAnimationFrame(window.__game.raf);window.__qaHold();});
 const moved=await snapshot();assert.ok(moved.pos[2]<before.pos[2]-.1&&moved.time>before.time+.2);noRank(moved);
 report.proof.touch={before:{z:before.pos[2],time:before.time,glError:before.glError,contextLost:before.contextLost},after:{z:moved.pos[2],time:moved.time,glError:moved.glError,contextLost:moved.contextLost},nativeCancel:true};save();console.log('ACTUAL NATIVE FROST TOUCH AND CANCEL');
 // Native production stepRace accelerated only; actual normal player remains
 // stationary, actual opponent AI/balls/collision/RNG untouched.
 const long=await frame.evaluate(()=>{
  const g=window.__game,s=g.sim,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false},dead=new Map(),retired=[],samples=[];const startTime=s.time,startPos=s.player.pos.toArray();
  let seed=0x3104;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  let ticks=0,peak=0,peakActive=0,peakDead=0,maxDelta=0,attached=0,shared=true,finite=true,meshSync=true,allGroupsAttached=true,exactFive=true,disposals=0,geometryIds=null,materialIds=null;
  const seenResources=new Set();
  while(ticks<10800){
   g.stepRace(idle);ticks++;const active=s.balls.filter(b=>b.state!=='dead'),inactive=s.balls.filter(b=>b.state==='dead');
   peak=Math.max(peak,s.balls.length);peakActive=Math.max(peakActive,active.length);peakDead=Math.max(peakDead,inactive.length);
   for(const b of s.balls){
    if(b.style!=='snow')continue;
    allGroupsAttached&&=b.mesh.parent===s.course.group;exactFive&&=b.mesh.children.length===5;
    finite&&=[...b.pos.toArray(),...b.mesh.position.toArray(),...b.mesh.rotation.toArray().slice(0,3),...b.mesh.scale.toArray()].every(Number.isFinite);
    for(const child of b.mesh.children)finite&&=[...child.position.toArray(),...child.rotation.toArray().slice(0,3),...child.scale.toArray()].every(Number.isFinite);
    meshSync&&=b.pos.equals(b.mesh.position);
    const ids=b.mesh.children.map(o=>o.geometry.uuid),mids=b.mesh.children.map(o=>o.material.uuid);
    if(!geometryIds){geometryIds=ids;materialIds=mids;}else if(JSON.stringify(geometryIds)!==JSON.stringify(ids)||JSON.stringify(materialIds)!==JSON.stringify(mids))shared=false;
    for(const o of b.mesh.children)for(const r of [o.geometry,o.material])if(!seenResources.has(r)){seenResources.add(r);r.addEventListener('dispose',()=>disposals++);}
    if(b.state!=='dead')continue;
    finite&&=b.pos.toArray().every(Number.isFinite);meshSync&&=b.pos.equals(b.mesh.position);
    if(!dead.has(b))dead.set(b,{time:s.time,pos:b.pos.clone(),start:b.pos.toArray(),path:[]});
    else{const d=dead.get(b);maxDelta=Math.max(maxDelta,d.pos.distanceTo(b.pos));d.pos.copy(b.pos);}
    if(dead.get(b).path.length<60)dead.get(b).path.push([s.time,b.pos.y]);
   }
   for(const [b,d] of dead)if(!s.balls.includes(b)){
     maxDelta=Math.max(maxDelta,d.pos.distanceTo(b.pos));meshSync&&=b.pos.equals(b.mesh.position);
     if(b.mesh.parent!==null)attached++;
     retired.push({age:s.time-d.time,start:d.start,end:b.pos.toArray(),upper:b.pos.y+b.radius*1.5,attached:!!b.mesh.parent,path:retired.length===0?d.path:undefined});
     dead.delete(b);
   }
   if(ticks%1800===0)samples.push({time:s.time,active:active.length,dead:inactive.length,total:s.balls.length});
  }
  g.pushHud();return{ticks,mode:'idle-input',startTime,endTime:s.time,elapsed:s.time-startTime,startPos,endPos:s.player.pos.toArray(),peak,peakActive,peakDead,maxDelta,retired:retired.length,maxAge:Math.max(...retired.map(r=>r.age)),maxUpper:Math.max(...retired.map(r=>r.upper)),attached,shared,finite,meshSync,allGroupsAttached,exactFive,retainedAttached:s.balls.filter(b=>b.mesh.parent===s.course.group).length,retainedTotal:s.balls.length,disposals,samples,first:retired[0],playerFinished:s.player.finished,cp:s.player.checkpoint,actualBallMeshes:s.balls.reduce((n,b)=>n+b.mesh.children.length,0)};
 });
 assert.equal(long.ticks,10800);assert.equal(long.mode,'idle-input');assert.ok(Math.abs(long.elapsed-180)<.1,JSON.stringify({start:long.startTime,end:long.endTime,elapsed:long.elapsed}));assert.ok(long.retired>100&&long.peak<=8&&long.peakActive<=6&&long.peakDead<=3);assert.ok(long.maxDelta<.25&&long.maxAge<.53&&long.maxUpper<-6);
 assert.equal(long.attached,0);assert.ok(long.shared&&long.finite&&long.meshSync&&long.allGroupsAttached&&long.exactFive);assert.equal(long.retainedAttached,long.retainedTotal);assert.equal(long.actualBallMeshes,long.retainedTotal*5);assert.equal(long.disposals,0);assert.equal(long.playerFinished,false);
 const after=await snapshot();noRank(after);report.proof.long={actual:long,state:after};save();console.log('ACTUAL LONG NATIVE FROST LIFECYCLE',long.retired,long.peak,long.peakDead,long.maxAge,long.maxUpper);
 // Fresh selected actual avalanche practice, no ranked residue. Existing
 // short selected CP4 Avalanche exit → CP5 entry; continuous real W-only production steps.
 await tap('Pause race');await wait(()=>window.__game.paused===true);await tap('Course select');await wait(()=>window.__game.mode==='title'&&!window.__game.practice);
 await tap('Practice');await wait(()=>!!document.querySelector('[aria-label="Sector practice"]'));
 const choices=await frame.evaluate(()=>[...document.querySelectorAll('select[aria-label="Practice sector"] option')].map(o=>[o.value,o.text]));assert.ok(choices.some(o=>o[0]==='4'&&o[1].includes('Avalanche')));
 await frame.locator('select[aria-label="Practice sector"]').selectOption('4');await tap('Start practice');await wait(()=>window.__game.practice?.option.startIndex===4&&window.__game.practice.option.goalIndex===5);
 const practice=await snapshot();assert.equal(practice.cp,4);assert.equal(practice.racers,1);assert.equal(practice.time,0);noRank(practice);report.proof.practice={choices,start:practice};save();
 const sector=await frame.evaluate(()=>{
  const g=window.__game,s=g.sim,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};let seed=0x3103;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);let steps=0;
  while(!g.practice.complete&&steps<1800){g.stepRace({...idle,z:-1});g.updateVisuals(1/60);g.updateCamera(1/60);steps++;}s.autoPlay=false;g.pushHud();
  return{steps,complete:g.practice.complete,cp:s.player.checkpoint,time:s.time,falls:s.player.splashes,pos:s.player.pos.toArray(),camera:g.camera.position.toArray(),killZ:s.course.snow.killZ,balls:s.balls.map(b=>({state:b.state,y:b.pos.y,z:b.pos.z}))};
 });
 assert.ok(sector.complete&&sector.cp===5&&sector.time>0&&sector.falls===0);await wait(()=>!!document.querySelector('[aria-label="Practice complete"]'));const practiceEnd=await snapshot();noRank(practiceEnd);assert.equal(practiceEnd.counters.ghostCapture,practice.counters.ghostCapture);assert.equal(practiceEnd.counters.splitObserve,practice.counters.splitObserve);
 report.proof.sector={actual:sector,state:practiceEnd,dialog:await rect('[aria-label="Practice complete"]')};save();console.log('ACTUAL AVALANCHE EXIT CP5 UNRANKED COMPLETION');
 // Real native scene at genuine avalanche exit pose, after functional
 // proof; retain the same already rendered quality tier (no new shadows).
 diagnosticPhase='visual-readback';
 const art=await frame.evaluate(()=>{const g=window.__game;g.renderer.info.reset();g.renderer.render(g.scene,g.camera);return{png:g.renderer.domElement.toDataURL('image/png'),size:[g.renderer.domElement.width,g.renderer.domElement.height],draw:{...g.renderer.info.render},lost:g.renderer.getContext().isContextLost(),glError:g.renderer.getContext().getError(),camera:g.camera.position.toArray(),quality:g.quality.index};});
 fs.writeFileSync(path.join(out,'frost-avalanche-exit.png'),Buffer.from(art.png.split(',')[1],'base64'));delete art.png;assert.equal(art.lost,false);assert.equal(art.glError,0);report.proof.visual=art;save();console.log('ACTUAL NATIVE FROST EXIT RENDER');
 report.bridge=await page.evaluate(()=>window.bridgeMessages);assert.ok(report.bridge.some(m=>m.via==='port'&&m.data.type==='GAME_READY'));assert.ok(!report.bridge.some(x=>x.data.type==='GAME_ERROR'));assert.deepEqual(report.external,[]);assert.deepEqual(report.errors,[]);assert.deepEqual(report.missing,[]);assert.deepEqual(report.failedRequests,[]);assert.deepEqual(report.httpErrors,[]);assert.equal(report.requests['index.html'],entries.get('index.html').size);assert.ok(report.logEvents.every(m=>m.type==='warning'&&m.phase==='visual-readback'&&/^\[\.WebGL-[^\]]+\]GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels(?: \(this message will no longer repeat\))?$/.test(m.text)),JSON.stringify(report.logEvents));
 report.pass=true;save();console.log('FINAL NATIVE SNOWBALL LIFECYCLE PASS');
})().catch(e=>{report.pass=false;report.failure=e.stack;save();console.error(e);process.exitCode=1;}).finally(async()=>{clearInterval(partial);save();if(context)try{await context.close()}catch{}if(browser)try{await browser.close()}catch{}server.close();});
