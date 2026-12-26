import {createRequire} from "node:module";
import fs from "node:fs";import path from "node:path";import http from "node:http";import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";import {createHash} from "node:crypto";
const dir=path.dirname(fileURLToPath(import.meta.url)),require=createRequire(import.meta.url);
const root=path.resolve(process.env.OGH_TUMBLE_ROOT||"apps/web/public/_games/tumble-club/1.20.0"),metadata=path.resolve(process.env.OGH_TUMBLE_MANIFEST||"games/tumble-club/opengamehub.json");
const expectedPath=path.resolve(process.env.OGH_TUMBLE_EXPECTED_MANIFEST||path.join(dir,"portable-c20-expected-manifest.json"));
const out=path.resolve(process.env.OGH_TUMBLE_REPORT_DIR||"tumble-c20-native-report");fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex"),expectedSHA="ee3663855fcdbacc3268847ffcca0bc0435bcae3d0326822e77fe6a3f0d12488",entrySHA="2f9910a0eeed08255b2320ab9ac05dd12552416cdec4082a84b0da21418ee6f9",metadataSHA="79c09fc64043e1771a584a7d7ca0c06fbb424a1f247c0feb58aa54107019b39a";
const expectedRaw=fs.readFileSync(expectedPath),source=fs.readFileSync(metadata);assert.equal(sha(expectedRaw),expectedSHA);assert.equal(sha(source),metadataSHA);assert.equal(JSON.parse(source).version,"1.20.0");
const expected=JSON.parse(expectedRaw),actual=[];function walk(dir,rel=""){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const r=rel?rel+"/"+ent.name:ent.name;assert(!ent.isSymbolicLink());if(ent.isDirectory())walk(path.join(dir,ent.name),r);else{assert(ent.isFile());actual.push(r)}}}walk(root);
assert.deepEqual(actual.sort(),expected.map(x=>x.path).sort());assert.equal(expected.length,23);const entries=new Map();let bytes=0;
for(const x of expected){assert(!path.isAbsolute(x.path)&&!x.path.split("/").includes(".."));const b=fs.readFileSync(path.join(root,x.path));assert.equal(b.length,x.size,x.path);assert.equal(sha(b),x.sha256,x.path);bytes+=b.length;entries.set(x.path,x);}
assert.equal(bytes,2495973);assert.equal(entries.get("index.html").sha256,entrySHA);
const report={publishedProof:{version:"1.20.0",files:23,bytes,entrySHA,metadataSHA,expectedSHA,allPathSizeSHAExact:true},sandbox:"opaque allow-scripts allow-pointer-lock",viewport:{width:390,height:220,mobile:true,touch:true},method:"Exact standard hosted native Chromium compact fourth course selection, original three Tour menu, real native touch/cancel and retry, genuine controlled production W-only spring CP2, genuine controlled treadmill CP3, no practice records, genuine controlled full fresh native ranked start/result+isolated records, separate short native visual launch from selected genuine CP without injection. Native user control and real render required; no full human native race, no physical hardware FPS claim.",proof:{},bridge:[],external:[],errors:[],logs:[],logEvents:[],missing:[],failedRequests:[],httpErrors:[],requests:{},pass:false};
const save=()=>fs.writeFileSync(path.join(out,"strict-sunset.json"),JSON.stringify(report,null,2)+"\n");save();
if(process.env.OGH_TUMBLE_VERIFY_ONLY==="1"){report.verifyOnly=true;report.preflightPass=true;save();console.log("EXACT C20 PREFLIGHT PASS",report.publishedProof);process.exit(0);}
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
   practice:g.practice?.view(p.pos.z,g.sim.time,p.splashes,p.zaps)??null,theme:g.level.theme.id,pads:g.sim.course.pads.length,belts:g.sim.course.belts.length,tour:g.tour?.view()??null,progress:g.progression.snapshot(),ghosts:g.ghostRuns.times(),references:g.splitLibrary.times(),result:g.currentResult??null,split:g.splitResult??null,counters:window.__tourCounters,nonfinite};
 });
 const history=s=>({progress:s.progress,ghosts:s.ghosts,references:s.references});

 const baseline=await snapshot(),empty=history(baseline);
 const glOK=s=>{assert.equal(s.glError,0);assert.equal(s.contextLost,false);};glOK(baseline);
 const noRecords=s=>{glOK(s);assert.deepEqual(history(s),empty);for(const key of Object.keys(s.counters))assert.equal(s.counters[key],0,key);};
 const boxes={};for(const name of ['Cove','Frostbite','Magma','Sunset','Play','Practice','Club Tour'])boxes[name]=await button(name);
 const buttons=await frame.evaluate(()=>[...document.querySelectorAll('.tc-course-grid button')].map(b=>({text:b.innerText,scroll:b.scrollWidth,client:b.clientWidth,aria:b.getAttribute('aria-label')})));
 assert.equal(buttons.length,4);assert.ok(buttons.every(b=>b.scroll<=b.client+1),JSON.stringify(buttons));report.proof.title={boxes,buttons};save();
 await tap('Club Tour');await wait(()=>!!document.querySelector('[role="dialog"][aria-label="Club Tour"]'));
 const menu=await rect('[role="dialog"][aria-label="Club Tour"]');assert.ok(menu.text.includes('Cove')&&menu.text.includes('Frostbite')&&menu.text.includes('Magma')&&menu.text.includes('24')&&!menu.text.includes('Sunset'));
 report.proof.tour={menu};await tap('Back');await wait(()=>!document.querySelector('[role="dialog"][aria-label="Club Tour"]'));
 await tap('Sunset');await wait(()=>window.__game.level.id==='sunset'&&window.__game.mode==='title',null,35000);
 const selected=await snapshot();assert.equal(selected.theme,'sunset');assert.equal(selected.pads,4);assert.equal(selected.belts,2);assert.equal(selected.racers,8);assert.equal(selected.tour,null);noRecords(selected);
 report.proof.selected={selected,pressed:await frame.getByRole('button',{name:'Sunset',exact:true}).getAttribute('aria-pressed')};assert.equal(report.proof.selected.pressed,'true');save();console.log('NATIVE FOURTH COURSE SELECTED, ORIGINAL THREE-ROUND TOUR');
 await tap('Practice');await wait(()=>!!document.querySelector('[aria-label="Sector practice"]'));
 const choices=await frame.evaluate(()=>[...document.querySelectorAll('select[aria-label="Practice sector"] option')].map(o=>[o.value,o.text]));
 assert.equal(choices.length,6);assert.ok(choices[1][1].includes('Bouncy Bay')&&choices[2][1].includes('Treadmills'));
 await frame.locator('select[aria-label="Practice sector"]').selectOption('1');await tap('Start practice');
 await wait(()=>window.__game.practice?.option.startIndex===1&&window.__game.practice.option.goalIndex===2);
 const first=await snapshot();assert.equal(first.racers,1);assert.equal(first.cp,1);assert.equal(first.time,0);assert.equal(first.practice.goalIndex,2);noRecords(first);
 report.proof.practice={choices,first};save();
 await frame.evaluate(()=>{
  const g=window.__game,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};for(let i=0;i<190;i++)g.stepRace(idle);
  g.snapCamera=true;g.updateVisuals(1/60);g.updateCamera(1/60);g.updateVisuals(0);g.pushHud();g.renderer.render(g.scene,g.camera);
 });
 await wait(()=>window.__game.sim.phase==='racing'&&!!document.querySelector('.tc-touch'));
 const up=await button('up'),before=await snapshot();await touch('touchStart',up);await wait(()=>window.__game.readInput().z===-1);
 await frame.evaluate(()=>{const g=window.__game;window.__qaStartLive();g.last=performance.now();g.loop(g.last);});
 await wait(t=>window.__game.sim.time>t+.2,before.time,35000);await touch('touchCancel');await wait(()=>window.__game.readInput().z===0);
 await frame.evaluate(()=>{cancelAnimationFrame(window.__game.raf);window.__qaHold();});
 const moved=await snapshot();assert.ok(moved.pos[2]<before.pos[2]-.1&&moved.time>before.time+.2);noRecords(moved);
 report.proof.touch={before:{z:before.pos[2],time:before.time,glError:before.glError,contextLost:before.contextLost},after:{z:moved.pos[2],time:moved.time,glError:moved.glError,contextLost:moved.contextLost},nativeCancel:true};save();console.log('REAL NATIVE CONTINUOUS TOUCH + CANCEL');
 await tap('Pause practice');await wait(()=>window.__game.paused===true);await tap('Restart sector');await wait(()=>!window.__game.paused&&window.__game.sim.phase==='countdown'&&window.__game.practice?.option.startIndex===1);
 const retry=await snapshot();assert.equal(retry.cp,1);assert.equal(retry.time,0);assert.deepEqual(retry.pos,first.pos);noRecords(retry);report.proof.retry=retry;save();
 // Controlled production solver from the native selected authored position:
 // a continuous forward input, with no manual position or CP mutation.
 const launch=await frame.evaluate(()=>{
  const g=window.__game,forward={x:0,z:-1,jump:false,jumpPressed:false,dive:false,kick:false};let steps=0,events=[];
  while(steps<1200&&!g.practice.complete){g.stepRace(forward);steps++;g.updateVisuals(1/60);g.updateCamera(1/60);
   for(const e of g.sim.effects)if(e.kind==='bounce'&&e.t<=1/60+1e-8)events.push([g.sim.time,e.pos.toArray()]);
   if(events.length===1&&g.sim.player.pos.y>2.4)break;
  }
  window.__bounceProof={steps,events,maxY:g.sim.player.pos.y};g.pushHud();
  return {...window.__bounceProof,pos:g.sim.player.pos.toArray(),cp:g.sim.player.checkpoint};
 });
 assert.equal(launch.events.length,1);assert.ok(launch.pos[1]>2.4&&launch.cp===1);glOK(await snapshot());
 report.proof.launch=launch;save();console.log('ACTUAL FIRST SPRING PAD LAUNCH');
 const bounce=await frame.evaluate(()=>{
  const g=window.__game,p=g.sim.player,s=window.__bounceProof,forward={x:0,z:-1,jump:false,jumpPressed:false,dive:false,kick:false};
  while(!g.practice.complete&&s.steps<1800){g.stepRace(forward);s.steps++;s.maxY=Math.max(s.maxY,p.pos.y);for(const e of g.sim.effects)if(e.kind==='bounce'&&e.t<=1/60+1e-8)s.events.push([g.sim.time,e.pos.toArray()]);}
  g.pushHud();return {...s,complete:g.practice.complete,cp:p.checkpoint,falls:p.splashes,time:g.sim.time};
 });
 assert.equal(bounce.events.length,4);assert.ok(bounce.maxY>4&&bounce.complete&&bounce.cp===2&&bounce.falls===0);
 await wait(()=>!!document.querySelector('[aria-label="Practice complete"]'));const completed=await snapshot();noRecords(completed);
 report.proof.bounce={actual:bounce,state:completed,dialog:await rect('[aria-label="Practice complete"]')};save();console.log('ACTUAL FOUR SPRING PADS AND REAL CP2 NO RECORDS');
 await tap('Next sector');await wait(()=>window.__game.practice?.option.startIndex===2&&window.__game.practice.option.goalIndex===3);
 const beltStart=await snapshot();assert.equal(beltStart.cp,2);assert.equal(beltStart.time,0);noRecords(beltStart);
 const belt=await frame.evaluate(()=>{
  const g=window.__game,p=g.sim.player;let steps=0,contact=0;
  while(!g.practice.complete&&steps<2400){let x=0;const walls=g.sim.course.walls.filter(w=>w.kind==='pillar'&&p.pos.z-w.z>=0&&p.pos.z-w.z<4);if(walls.length){const w=walls[0];if(Math.abs(p.pos.x-w.x)<2.2)x=p.pos.x>=w.x?1:-1;}
   g.stepRace({x,z:-1,jump:false,jumpPressed:false,dive:false,kick:false});steps++;if(p.ground?.belt)contact++;
  }g.pushHud();return{steps,contact,complete:g.practice.complete,cp:p.checkpoint,falls:p.splashes,time:g.sim.time};
 });
 assert.ok(belt.complete&&belt.cp===3&&belt.contact>100&&belt.falls===0);await wait(()=>!!document.querySelector('[aria-label="Practice complete"]'));
 const beltEnd=await snapshot();noRecords(beltEnd);report.proof.belt={start:beltStart,actual:belt,state:beltEnd};save();console.log('ACTUAL BELT CONTACT AND REAL CP3 NO RECORDS');
 await tap('Course select');await wait(()=>window.__game.mode==='title'&&!window.__game.practice);
 await tap('Play');await wait(()=>window.__game.mode==='playing'&&window.__game.sim.phase==='countdown'&&!window.__game.practice);
 const rankedStart=await snapshot();assert.equal(rankedStart.course,'sunset');assert.equal(rankedStart.racers,8);assert.equal(rankedStart.cp,0);assert.equal(rankedStart.time,0);noRecords(rankedStart);
 const ranked=await frame.evaluate(()=>{
  const g=window.__game,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};
  let seed=0x942132;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  g.sim.autoPlay=true;let steps=0;while(g.sim.phase!=='finished'&&steps<10800){g.stepRace(idle);steps++;}
  g.sim.autoPlay=false;g.updateVisuals(1/60);g.pushHud();return {steps,phase:g.sim.phase,mine:g.sim.results?.find(r=>r.isPlayer),results:g.sim.results?.length,cp:g.sim.player.checkpoint};
 });
 assert.equal(ranked.phase,'finished');assert.ok(ranked.mine?.finished&&ranked.mine.time>0&&ranked.results===8&&ranked.cp===5);
 const result=await snapshot();glOK(result);assert.equal(result.progress.courses.sunset.finishes,1);assert.equal(result.ghosts.sunset,ranked.mine.time);assert.equal(result.references.sunset,ranked.mine.time);assert.equal(result.counters.progressRecord,1);assert.equal(result.counters.ghostAdd,1);assert.equal(result.counters.splitRecord,1);
 for(const id of ['cove','frost','forge']){assert.deepEqual(result.progress.courses[id],baseline.progress.courses[id]);assert.equal(result.ghosts[id],undefined);assert.equal(result.references[id],undefined);}
 await frame.evaluate(()=>{for(let i=0;i<4;i++){window.__game.pushHud();window.__game.completeRace();}});
 assert.deepEqual(history(await snapshot()),history(result));assert.deepEqual((await snapshot()).counters,result.counters);
 await wait(()=>!!document.querySelector('[aria-label="Race results"] [data-result-medal]'));const resultUi=await frame.evaluate(()=>({text:document.querySelector('[aria-label="Race results"]').innerText,medal:document.querySelector('[data-result-medal]').dataset.resultMedal,ghost:!![...document.querySelectorAll('[aria-label="Race results"] button')].find(b=>b.innerText.trim()==='Race ghost')}));assert.equal(resultUi.medal,result.progress.courses.sunset.medal);assert.equal(resultUi.ghost,true);
 report.proof.ranked={start:rankedStart,actual:ranked,state:result,actualUI:resultUi};save();console.log('ACTUAL NEW COURSE RANKED FINISH RECORD+GHOST+SPLIT',ranked.mine.place,ranked.mine.time);

 // All product/physics/record checks are durable before GPU readback.
 // One separate short genuine unranked visual approach from native course
 // selection, with the same actual continuous W-only input and original
 // camera; no new ranked run and no injected position/checkpoint.
 await tap('Course select');await wait(()=>window.__game.mode==='title'&&!window.__game.practice);
 await tap('Practice');await wait(()=>!!document.querySelector('[aria-label="Sector practice"]'));
 await frame.locator('select[aria-label="Practice sector"]').selectOption('1');await tap('Start practice');
 await wait(()=>window.__game.practice?.option.startIndex===1&&window.__game.practice.option.goalIndex===2);
 const visualPose=await frame.evaluate(()=>{
  const g=window.__game,forward={x:0,z:-1,jump:false,jumpPressed:false,dive:false,kick:false};let steps=0,events=[];
  while(steps<1200&&!g.practice.complete){g.stepRace(forward);steps++;g.updateVisuals(1/60);g.updateCamera(1/60);
   for(const e of g.sim.effects)if(e.kind==='bounce'&&e.t<=1/60+1e-8)events.push([g.sim.time,e.pos.toArray()]);
   if(events.length===1&&g.sim.player.pos.y>2.4)break;
  }g.pushHud();return{steps,events,pos:g.sim.player.pos.toArray(),cp:g.sim.player.checkpoint,camera:g.camera.position.toArray(),theme:g.level.theme.id,quality:g.quality.index};
 });
 assert.equal(visualPose.events.length,1);assert.ok(visualPose.pos[1]>2.4&&visualPose.cp===1);assert.equal(visualPose.theme,'sunset');
 const visualState=await snapshot();glOK(visualState);assert.deepEqual(history(visualState),history(result));report.proof.visualPose=visualPose;save();console.log('ACTUAL SECOND SHORT UNRANKED VISUAL APPROACH');
 // Same already rendered quality tier: no new shader tier or framebuffer
 // resize before readback. Real native rendered pixels, not an illustration.
 diagnosticPhase="visual-readback";
 const art=await frame.evaluate(()=>{const g=window.__game;g.renderer.info.reset();g.renderer.render(g.scene,g.camera);return{png:g.renderer.domElement.toDataURL("image/png"),size:[g.renderer.domElement.width,g.renderer.domElement.height],draw:{...g.renderer.info.render},lost:g.renderer.getContext().isContextLost(),glError:g.renderer.getContext().getError(),camera:g.camera.position.toArray(),theme:g.level.theme.id,quality:g.quality.index};});
 fs.writeFileSync(path.join(out,'sunset-bouncy-bay.png'),Buffer.from(art.png.split(',')[1],'base64'));delete art.png;assert.equal(art.lost,false);assert.equal(art.glError,0);assert.equal(art.theme,'sunset');assert.equal(art.quality,visualPose.quality);report.proof.visual=art;save();console.log('ACTUAL SUNSET BOUNCY BAY RENDER');
 report.bridge=await page.evaluate(()=>window.bridgeMessages);assert.ok(report.bridge.some(m=>m.via==='port'&&m.data.type==='GAME_READY'));assert.ok(!report.bridge.some(x=>x.data.type==='GAME_ERROR'));assert.deepEqual(report.external,[]);assert.deepEqual(report.errors,[]);assert.deepEqual(report.missing,[]);assert.deepEqual(report.failedRequests,[]);assert.deepEqual(report.httpErrors,[]);assert.equal(report.requests['index.html'],entries.get('index.html').size);assert.ok(report.logEvents.every(m=>m.type==='warning'&&m.phase==='visual-readback'&&/^\[\.WebGL-[^\]]+\]GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels(?: \(this message will no longer repeat\))?$/.test(m.text)),JSON.stringify(report.logEvents));
 report.pass=true;save();console.log('FINAL NATIVE SUNSET COURSE PASS');
})().catch(e=>{report.pass=false;report.failure=e.stack;save();console.error(e);process.exitCode=1;}).finally(async()=>{clearInterval(partial);save();if(context)try{await context.close()}catch{}if(browser)try{await browser.close()}catch{}server.close();});
