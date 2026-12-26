import {createRequire} from "node:module";
import fs from "node:fs";import path from "node:path";import http from "node:http";import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";import {createHash} from "node:crypto";
const dir=path.dirname(fileURLToPath(import.meta.url)),require=createRequire(import.meta.url);
const root=path.resolve(process.env.OGH_TUMBLE_ROOT||"apps/web/public/_games/tumble-club/1.22.0"),metadata=path.resolve(process.env.OGH_TUMBLE_MANIFEST||"games/tumble-club/opengamehub.json");
const expectedPath=path.resolve(process.env.OGH_TUMBLE_EXPECTED_MANIFEST||path.join(dir,"portable-c22-expected-manifest.json"));
const out=path.resolve(process.env.OGH_TUMBLE_REPORT_DIR||"tumble-c22-native-report");fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex"),expectedSHA="8ac6066415e04920bb70c8ef53c577b82b2695f0ec5bad1bb56e52e6c63a26e2",entrySHA="4a2ece0e1d30b0eeead63e3b878d765fc2c6945329377ddec3d8c0f7923cd8fc",metadataSHA="6e50e77bcf05bcd638d1db30e57dcd3638aac479a1ba04e3048006288d7e3646";
const expectedRaw=fs.readFileSync(expectedPath),source=fs.readFileSync(metadata);assert.equal(sha(expectedRaw),expectedSHA);assert.equal(sha(source),metadataSHA);assert.equal(JSON.parse(source).version,"1.22.0");
const expected=JSON.parse(expectedRaw),actual=[];function walk(dir,rel=""){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const r=rel?rel+"/"+ent.name:ent.name;assert(!ent.isSymbolicLink());if(ent.isDirectory())walk(path.join(dir,ent.name),r);else{assert(ent.isFile());actual.push(r)}}}walk(root);
assert.deepEqual(actual.sort(),expected.map(x=>x.path).sort());assert.equal(expected.length,23);const entries=new Map();let bytes=0;
for(const x of expected){assert(!path.isAbsolute(x.path)&&!x.path.split("/").includes(".."));const b=fs.readFileSync(path.join(root,x.path));assert.equal(b.length,x.size,x.path);assert.equal(sha(b),x.sha256,x.path);bytes+=b.length;entries.set(x.path,x);}
assert.equal(bytes,2496570);assert.equal(entries.get("index.html").sha256,entrySHA);
const report={publishedProof:{version:"1.22.0",files:23,bytes,entrySHA,metadataSHA,expectedSHA,allPathSizeSHAExact:true},sandbox:"opaque allow-scripts allow-pointer-lock",viewport:{width:390,height:220,mobile:true,touch:true},method:"Exact standard hosted native compact Frost selected actual CP3 Avalanche practice with authored real ramp support, genuine live UP/cancel/retry, actual controlled production CP4 no rank records; native fresh ranked ordinary8 from true start, production AI actually earns CP3, controlled real backward-right/lateral input causes genuine fall, actual corrected raised respawn retains CP3 and lands on actual snow-up ramp, genuine CP4 advance with no extra falls or premature record. Original gate/geometry unchanged, no teleport or checkpoint injection, not full human native race or hardware FPS claim.",proof:{},bridge:[],external:[],errors:[],logs:[],logEvents:[],missing:[],failedRequests:[],httpErrors:[],requests:{},pass:false};
const save=()=>fs.writeFileSync(path.join(out,"strict-spawn.json"),JSON.stringify(report,null,2)+"\n");save();
if(process.env.OGH_TUMBLE_VERIFY_ONLY==="1"){report.verifyOnly=true;report.preflightPass=true;save();console.log("EXACT C22 PREFLIGHT PASS",report.publishedProof);process.exit(0);}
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
  return {glError:g.renderer.getContext().getError(),contextLost:g.renderer.getContext().isContextLost(),mode:g.mode,phase:g.sim.phase,course:g.level.id,serial:g.raceSerial,time:g.sim.time,cp:p.checkpoint,pos:p.pos.toArray(),respawn:p.respawn.toArray(),groundY:p.groundY,ground:p.ground?.tag??null,grounded:p.grounded,falls:p.splashes,yaw:p.yaw,racers:g.sim.racers.length,visible:g.beans.filter(b=>b.root.visible).length,
   practice:g.practice?.view(p.pos.z,g.sim.time,p.splashes,p.zaps)??null,tour:g.tour?.view()??null,progress:g.progression.snapshot(),ghosts:g.ghostRuns.times(),references:g.splitLibrary.times(),result:g.currentResult??null,split:g.splitResult??null,counters:window.__tourCounters,nonfinite};
 });
 const history=s=>({progress:s.progress,ghosts:s.ghosts,references:s.references});


 const baseline=await snapshot(),empty=history(baseline);
 const noRank=s=>{assert.equal(s.glError,0);assert.equal(s.contextLost,false);assert.equal(s.nonfinite,0);assert.deepEqual(history(s),empty);for(const key of ['progressRecord','ghostAdd','splitRecord'])assert.equal(s.counters[key],0,key);};
 noRank(baseline);
 const titleButtons=await frame.evaluate(()=>[...document.querySelectorAll('.tc-course-grid button')].map(b=>({text:b.innerText,scroll:b.scrollWidth,client:b.clientWidth,aria:b.getAttribute('aria-label')})));
 assert.equal(titleButtons.length,4);assert.ok(titleButtons.some(b=>b.text.includes('Sunset'))&&titleButtons.every(b=>b.scroll<=b.client+1),JSON.stringify(titleButtons));report.proof.titleButtons=titleButtons;save();
 await tap('Frostbite');await wait(()=>window.__game.level.id==='frost'&&window.__game.mode==='title',null,35000);
 await tap('Practice');await wait(()=>!!document.querySelector('[aria-label="Sector practice"]'));
 const choices=await frame.evaluate(()=>[...document.querySelectorAll('select[aria-label="Practice sector"] option')].map(o=>[o.value,o.text]));assert.ok(choices.some(o=>o[0]==='3'&&o[1].includes('Avalanche')));
 await frame.locator('select[aria-label="Practice sector"]').selectOption('3');await tap('Start practice');
 await wait(()=>window.__game.practice?.option.startIndex===3&&window.__game.practice.option.goalIndex===4);
 const first=await snapshot();assert.equal(first.cp,3);assert.equal(first.racers,1);assert.equal(first.time,0);assert.ok(Math.abs(first.pos[0])<1e-8&&Math.abs(first.pos[2]+37)<1e-8&&Math.abs(first.yaw-Math.PI)<1e-8&&Math.abs(first.pos[1]-.85)<1e-8&&Math.abs(first.groundY-.8)<1e-8);noRank(first);
 const authored=await frame.evaluate(()=>{
  const g=window.__game,c=g.sim.course,cp=c.checkpoints.find(x=>x.index===3),r=c.surfaces.find(x=>x.tag==='snow-up'),p=g.sim.player,z=p.pos.z,t=Math.max(0,Math.min(1,(z-r.z0)/(r.z1-r.z0)));
  return{gate:{x:cp.x,y:cp.y,z:cp.z,yaw:cp.yaw,respawnGroundY:cp.respawnGroundY},ramp:{id:r.id,tag:r.tag,y0:r.y0,y1:r.y1,z0:r.z0,z1:r.z1,topAtSpawn:r.y0+(r.y1-r.y0)*t},anchor:g.practice.option.spawn,actual:p.pos.toArray()};
 });
 assert.equal(authored.gate.x,0);assert.equal(authored.gate.y,0);assert.ok(Math.abs(authored.gate.z+36.4)<1e-8&&Math.abs(authored.ramp.topAtSpawn-.8)<1e-8&&Math.abs(authored.actual[1]-authored.ramp.topAtSpawn-.05)<1e-8);
 report.proof.authored={choices,first,authored};save();console.log('ACTUAL SELECTED CP3 REAL RAMP SUPPORT');
 await frame.evaluate(()=>{
  const g=window.__game,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};for(let i=0;i<190;i++)g.stepRace(idle);
  g.snapCamera=true;g.updateVisuals(1/60);g.updateCamera(1/60);g.updateVisuals(0);g.pushHud();g.renderer.render(g.scene,g.camera);
 });
 await wait(()=>window.__game.sim.phase==='racing'&&!!document.querySelector('.tc-touch'));
 const up=await button('up'),before=await snapshot();
 // The fixed 190 idle steps include nine actual racing ticks. The existing
 // ramp acceleration moves the grounded player slightly uphill even with no
 // directional input. Test actual current support, not the original anchor.
 const rampAtTouch=authored.ramp,currentZ=before.pos[2],rampT=(currentZ-rampAtTouch.z0)/(rampAtTouch.z1-rampAtTouch.z0);
 const currentTop=rampAtTouch.y0+(rampAtTouch.y1-rampAtTouch.y0)*Math.max(0,Math.min(1,rampT));
 report.proof.preTouch={fixedIdleSteps:190,before,currentTop,rampT,sourceSpawnY:authored.anchor.y,sourceSpawnGroundY:authored.anchor.groundY};save();
 noRank(before);assert.equal(before.phase,'racing');assert.equal(before.cp,3);assert.equal(before.racers,1);assert.equal(before.ground,'snow-up');assert.equal(before.grounded,true);assert.equal(before.falls,0);
 assert.ok(Math.abs(before.time-.15)<1e-8&&Math.abs(before.pos[0]-authored.anchor.x)<1e-8&&currentZ<authored.anchor.z&&Math.abs(currentZ-authored.anchor.z)<.05&&rampT>=0&&rampT<=1&&Math.abs(currentTop-before.pos[1])<1e-8&&Math.abs(currentTop-before.groundY)<1e-8,JSON.stringify(report.proof.preTouch));
 console.log('ACTUAL SETTLED RAMP SUPPORT AT CURRENT Z',JSON.stringify({time:before.time,pos:before.pos,ground:before.ground,currentTop}));
 await touch('touchStart',up);await wait(()=>window.__game.readInput().z===-1);
 await frame.evaluate(()=>{const g=window.__game;window.__qaStartLive();g.last=performance.now();g.loop(g.last);});
 await wait(t=>window.__game.sim.time>t+.2,before.time,35000);await touch('touchCancel');await wait(()=>window.__game.readInput().z===0);
 await frame.evaluate(()=>{cancelAnimationFrame(window.__game.raf);window.__qaHold();});
 const moved=await snapshot();assert.ok(moved.pos[2]<before.pos[2]-.1&&moved.pos[1]>before.pos[1]+.1&&moved.time>before.time+.2);assert.equal(moved.falls,0);noRank(moved);
 report.proof.touch={before,after:moved,nativeCancel:true};save();console.log('ACTUAL LIVE NATIVE UPHILL MOVEMENT + CANCEL');
 await tap('Pause practice');await wait(()=>window.__game.paused===true);await tap('Restart sector');await wait(()=>!window.__game.paused&&window.__game.sim.phase==='countdown'&&window.__game.practice?.option.startIndex===3);
 const retry=await snapshot();assert.equal(retry.cp,3);assert.equal(retry.time,0);assert.deepEqual(retry.pos,first.pos);noRank(retry);report.proof.retry=retry;save();
 const practice=await frame.evaluate(()=>{
  const g=window.__game,s=g.sim,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};let seed=3301^0x8a155;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  s.autoPlay=true;let steps=0;while(!g.practice.complete&&steps<3600){g.stepRace(idle);steps++;}s.autoPlay=false;g.pushHud();return{steps,complete:g.practice.complete,cp:s.player.checkpoint,falls:s.player.splashes,time:s.time,pos:s.player.pos.toArray()};
 });
 assert.ok(practice.complete&&practice.cp===4&&practice.falls===0&&practice.time>0);
 await wait(()=>!!document.querySelector('[aria-label="Practice complete"]'));const practiceEnd=await snapshot();noRank(practiceEnd);assert.equal(practiceEnd.counters.ghostCapture,first.counters.ghostCapture);assert.equal(practiceEnd.counters.splitObserve,first.counters.splitObserve);
 report.proof.practice={actual:practice,state:practiceEnd,dialog:await rect('[aria-label="Practice complete"]')};save();console.log('ACTUAL SELECTED AVALANCHE CP3→CP4 ZERO FALLS NO RECORDS');
 await tap('Course select');await wait(()=>window.__game.mode==='title'&&!window.__game.practice);await tap('Play');await wait(()=>window.__game.mode==='playing'&&window.__game.sim.phase==='countdown');
 const rankedStart=await snapshot();assert.equal(rankedStart.course,'frost');assert.equal(rankedStart.racers,8);assert.equal(rankedStart.cp,0);assert.equal(rankedStart.time,0);assert.equal(rankedStart.practice,null);noRank(rankedStart);
 const rankedEntry=await frame.evaluate(()=>{
  const g=window.__game,s=g.sim,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};let seed=3301^0x8a155;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  s.autoPlay=true;let steps=0;while(s.player.checkpoint<3&&steps<7200){g.stepRace(idle);steps++;}s.autoPlay=false;g.pushHud();return{steps,time:s.time,cp:s.player.checkpoint,pos:s.player.pos.toArray(),respawn:s.player.respawn.toArray(),falls:s.player.splashes};
 });
 assert.equal(rankedEntry.cp,3);assert.ok(Math.abs(rankedEntry.respawn[1]-.85)<1e-8);const rankedEntryState=await snapshot();noRank(rankedEntryState);assert.equal(rankedEntryState.cp,3);report.proof.rankedEntry={start:rankedStart,actual:rankedEntry,state:rankedEntryState};save();console.log('ACTUAL FRESH NORMAL GRID EARNS REAL CP3');
 const fallen=await frame.evaluate(()=>{
  const g=window.__game,s=g.sim,p=s.player,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};const before=p.splashes;let steps=0;
  while(steps<600&&p.splashes===before&&p.checkpoint===3){g.stepRace({...idle,x:1,z:steps<90?1:0});steps++;}
  g.pushHud();return{steps,time:s.time,cp:p.checkpoint,pos:p.pos.toArray(),respawn:p.respawn.toArray(),falls:p.splashes,before};
 });
 assert.equal(fallen.cp,3);assert.equal(fallen.falls,fallen.before+1);assert.ok(Math.abs(fallen.pos[1]-1)<1e-8&&Math.abs(fallen.pos[2]+37)<1e-8);
 const fallState=await snapshot();noRank(fallState);report.proof.fall={actual:fallen,state:fallState};save();console.log('ACTUAL RANKED FALL RETAINS CP3 AND SAFE RAMP RESPAWN');
 const recovery=await frame.evaluate(()=>{
  const g=window.__game,s=g.sim,p=s.player,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};s.autoPlay=true;let steps=0,landing=null;
  while(p.checkpoint<4&&steps<3600){g.stepRace(idle);steps++;if(p.grounded&&!landing)landing={time:s.time,pos:p.pos.toArray(),tag:p.ground?.tag};}
  s.autoPlay=false;g.pushHud();return{steps,cp:p.checkpoint,falls:p.splashes,time:s.time,landing,pos:p.pos.toArray()};
 });
 assert.equal(recovery.cp,4);assert.equal(recovery.falls,fallen.falls);assert.equal(recovery.landing?.tag,'snow-up');assert.ok(Math.abs(recovery.landing.pos[1]-.8)<1e-8);
 const end=await snapshot();noRank(end);assert.ok(end.counters.ghostCapture>first.counters.ghostCapture&&end.counters.splitObserve>first.counters.splitObserve);
 await wait(()=>document.querySelector('[data-route-progress]')?.dataset.routeProgress==='4');
 report.proof.recovery={actual:recovery,state:end,ui:await rect('[data-route-progress]')};save();console.log('ACTUAL RANKED CP4 RECOVERY ZERO EXTRA FALLS NO PREMATURE RECORD');
 // Actual rendered native frame and GL0 after all functional proof; no
 // image readback because C22 changes only the respawn support coordinate.
 const finalFrame=await frame.evaluate(()=>{const g=window.__game;g.snapCamera=true;g.updateVisuals(1/60);g.updateCamera(1/60);g.updateVisuals(0);g.renderer.render(g.scene,g.camera);return{glError:g.renderer.getContext().getError(),lost:g.renderer.getContext().isContextLost(),quality:g.quality.index,draw:{...g.renderer.info.render}};});
 assert.equal(finalFrame.glError,0);assert.equal(finalFrame.lost,false);report.proof.finalFrame=finalFrame;save();
 report.bridge=await page.evaluate(()=>window.bridgeMessages);assert.ok(report.bridge.some(m=>m.via==='port'&&m.data.type==='GAME_READY'));assert.ok(!report.bridge.some(x=>x.data.type==='GAME_ERROR'));assert.deepEqual(report.external,[]);assert.deepEqual(report.errors,[]);assert.deepEqual(report.missing,[]);assert.deepEqual(report.failedRequests,[]);assert.deepEqual(report.httpErrors,[]);assert.equal(report.requests['index.html'],entries.get('index.html').size);assert.deepEqual(report.logEvents,[]);
 report.pass=true;save();console.log('FINAL NATIVE CP3 RESPAWN SUPPORT PASS');
})().catch(e=>{report.pass=false;report.failure=e.stack;save();console.error(e);process.exitCode=1;}).finally(async()=>{clearInterval(partial);save();if(context)try{await context.close()}catch{}if(browser)try{await browser.close()}catch{}server.close();});
