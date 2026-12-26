import {createRequire} from "node:module";
import fs from "node:fs";import path from "node:path";import http from "node:http";import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";import {createHash} from "node:crypto";
const dir=path.dirname(fileURLToPath(import.meta.url)),require=createRequire(import.meta.url);
const root=path.resolve(process.env.OGH_TUMBLE_ROOT||"apps/web/public/_games/tumble-club/1.27.0"),metadata=path.resolve(process.env.OGH_TUMBLE_MANIFEST||"games/tumble-club/opengamehub.json");
const expectedPath=path.resolve(process.env.OGH_TUMBLE_EXPECTED_MANIFEST||path.join(dir,"portable-c26-expected-manifest.json"));
const out=path.resolve(process.env.OGH_TUMBLE_REPORT_DIR||"tumble-c26-native-report");fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex"),expectedSHA="a504d79d0b2cde6987cc6a2ea24b864d308f5379b252f99fb795499cd5b7827c",entrySHA="620edc9e34a697299b5e2c2986f21828ee6b46f824ccf2fd8bf3661b1caa0993",metadataSHA="7e83f70293dd9859a85717d158451cf40194a0ec971ec9c51bf4f464ef59af73";
const gameViewPath=path.resolve(process.env.OGH_TUMBLE_GAMEVIEW||"games/tumble-club/src/components/GameView.tsx"),bootPath=path.resolve(process.env.OGH_TUMBLE_BOOT||"games/tumble-club/src/game/bootLifecycle.ts");
const gameView=fs.readFileSync(gameViewPath),bootSource=fs.readFileSync(bootPath),gameViewSha="ab014451f72a5935483bf14569372e29cd0c6b1391989635723e5882642f8c22",bootSha="d159031e90bf3bdd3f6eeca09592c4fac192cc894d736dc4598d94a8f8ea4732";assert.equal(sha(gameView),gameViewSha);assert.equal(sha(bootSource),bootSha);assert(!gameView.toString("utf8").includes("pagehide"),"original 1.25 GameView no new pagehide policy");
const expectedRaw=fs.readFileSync(expectedPath),source=fs.readFileSync(metadata);assert.equal(sha(expectedRaw),expectedSHA);assert.equal(sha(source),metadataSHA);assert.equal(JSON.parse(source).version,"1.27.0");
const expected=JSON.parse(expectedRaw),actual=[];function walk(dir,rel=""){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const r=rel?rel+"/"+ent.name:ent.name;assert(!ent.isSymbolicLink());if(ent.isDirectory())walk(path.join(dir,ent.name),r);else{assert(ent.isFile());actual.push(r)}}}walk(root);
assert.deepEqual(actual.sort(),expected.map(x=>x.path).sort());assert.equal(expected.length,23);const entries=new Map();let bytes=0;
for(const x of expected){assert(!path.isAbsolute(x.path)&&!x.path.split("/").includes(".."));const b=fs.readFileSync(path.join(root,x.path));assert.equal(b.length,x.size,x.path);assert.equal(sha(b),x.sha256,x.path);bytes+=b.length;entries.set(x.path,x);}
assert.equal(bytes,2503446);assert.equal(entries.get("index.html").sha256,entrySHA);
const report={publishedProof:{version:"1.27.0",files:23,bytes,entrySHA,metadataSHA,expectedSHA,gameViewSha,bootSha,allPathSizeSHAExact:true,originalLifecycleSourceExact:true},scope:"Exact served opaque compact actual production game, real native title switches, ordinary Play/W/release/Pause/Restart, passive actual dynamic beachball band and static owned/shared dispose listeners, genuine natural retirement/restart/course switch and original terminal WebGL context-loss regression while new beachballs live after deliberate native extension loss (no physical GPU failure claim). No new pagehide or BFCache policy/claim, no synthesized events, no hardware/FPS/VRAM claim. New shared references observed as each course publishes; constructor pre-observation alreadyDisposed evidence is production owner snapshot plus CPU, not native pre-boot event claim.",proof:{worlds:[],actions:[]},bridge:[],contextEvents:[],knownContextWarnings:[],external:[],errors:[],warnings:[],missing:[],failedRequests:[],httpErrors:[],requests:{},pass:false};
const save=()=>fs.writeFileSync(path.join(out,"strict-ownership.json"),JSON.stringify(report,null,2)+"\n");save();
if(process.env.OGH_TUMBLE_VERIFY_ONLY==="1"){report.verifyOnly=true;report.preflightPass=true;save();console.log("EXACT C26 PREFLIGHT PASS",report.publishedProof);process.exit(0);}
const {chromium}=require(process.env.OGH_PLAYWRIGHT_MODULE||"playwright");
const wrapper='<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"><iframe id="game" sandbox="allow-scripts allow-pointer-lock" style="border:0;width:100vw;height:100vh;display:block"></iframe><script>window.bridgeMessages=[];const game=document.querySelector("#game");function record(data,via){if(data?.namespace==="opengamehub:bridge:v1")window.bridgeMessages.push({via,data});}window.addEventListener("message",e=>{if(e.source===game.contentWindow)record(e.data,"window")});game.addEventListener("load",()=>{const ch=new MessageChannel();ch.port1.onmessage=e=>record(e.data,"port");ch.port1.start();game.contentWindow.postMessage({namespace:"opengamehub:bridge:v1",type:"BRIDGE_INIT"},"*",[ch.port2]);});game.src="/index.html";</script></body></html>';
const mime={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".glb":"model/gltf-binary",".gltf":"model/gltf+json",".png":"image/png",".jpg":"image/jpeg",".woff2":"font/woff2",".md":"text/plain",".txt":"text/plain"};
const server=http.createServer((req,res)=>{
 const rel=decodeURIComponent(new URL(req.url,"http://localhost").pathname).replace(/^\/+/, "");
 if(rel==="wrapper.html"){res.setHeader("Content-Type","text/html; charset=utf-8");return res.end(wrapper);}
 if(rel==="favicon.ico"){res.statusCode=204;return res.end();}
 const r=entries.get(rel);if(!r){report.missing.push(req.url);res.statusCode=404;return res.end();}
 report.requests[rel]=r.size;res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Cross-Origin-Resource-Policy","cross-origin");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Cache-Control","public, max-age=31536000, immutable");res.setHeader("Content-Type",mime[path.extname(rel)]||"application/octet-stream");res.setHeader("Content-Length",r.size);fs.createReadStream(path.join(root,rel)).pipe(res);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+server.address().port;
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),poll=async(fn,ms=15000)=>{const end=Date.now()+ms;while(Date.now()<end){const v=await fn();if(v)return v;await sleep(100);}throw Error("Bounded observed state absent");};
const sumCounts=(a,b)=>({geometries:a.geometries+b.geometries,materials:a.materials+b.materials,textures:a.textures+b.textures}),zero={geometries:0,materials:0,textures:0};
let browser,context,page;let diagnosticPhase="ordinary";
const partial=setInterval(save,10000);partial.unref();
try{
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--enable-webgl","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-background-timer-throttling"]});
 report.browserVersion=browser.version();
 context=await browser.newContext({viewport:{width:390,height:220},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 await context.addInitScript(()=>{
  let seed=0x5195face;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  window.__qaClicks=[];window.__qaKeys=[];
  window.addEventListener("click",e=>{const b=e.target?.closest?.("button");if(b)window.__qaClicks.push({trusted:e.isTrusted,detail:e.detail,name:b.getAttribute("aria-label")??b.innerText.trim().replace(/\s+/g," ")});},true);
  for(const type of ["keydown","keyup"])window.addEventListener(type,e=>queueMicrotask(()=>window.__qaKeys.push({type,code:e.code,trusted:e.isTrusted,prevented:e.defaultPrevented,target:e.target?.tagName??null})),true);
 });
 await context.route("**/*",route=>{const requested=route.request().url();if(requested.startsWith(url+"/")||requested.startsWith("data:")||requested.startsWith("blob:"))return route.continue();report.external.push(requested);save();return route.abort();});
 page=await context.newPage();page.setDefaultTimeout(30000);
 const indexResponses=[];
 page.on("requestfailed",r=>{report.failedRequests.push({url:r.url(),failure:r.failure()?.errorText??null});save();});
 page.on("response",r=>{if(r.status()>=400){report.httpErrors.push({url:r.url(),status:r.status()});save();}if(r.url()===url+"/index.html")indexResponses.push((async()=>{const h=r.headers(),b=await r.body();return{url:r.url(),status:r.status(),size:b.length,sha256:sha(b),headers:h};})().catch(e=>({failure:e.message})));});
 page.on("pageerror",e=>{report.errors.push(e.message);save();});
 page.on("console",m=>{const t=m.text();if(m.type()==="error")report.errors.push(t);if(m.type()==="warning"){if(diagnosticPhase==="context-loss"&&t==="WebGL: CONTEXT_LOST_WEBGL: loseContext: context lost")report.knownContextWarnings.push({phase:diagnosticPhase,text:t});else report.warnings.push(t);}save();});
 await page.goto(url+"/wrapper.html",{waitUntil:"domcontentloaded",timeout:60000});
 let frame=await poll(()=>page.frames().find(f=>f.url()===url+"/index.html"),60000);
 const wait=(fn,arg=null,ms=30000)=>frame.waitForFunction(fn,arg,{timeout:ms,polling:100});
 await wait(()=>window.__game?.sim?.racers?.length===8&&!!document.querySelector(".tc-title-card")&&!document.querySelector(".tc-boot-frame"),null,180000);
 await page.waitForFunction(()=>window.bridgeMessages.some(x=>x.via==="port"&&x.data.type==="GAME_READY"),null,{timeout:15000,polling:100});
 report.bridge=await page.evaluate(()=>window.bridgeMessages);
 assert.equal(report.bridge.filter(m=>m.via==="port"&&m.data.type==="GAME_READY").length,1);assert.ok(!report.bridge.some(m=>m.data.type==="GAME_ERROR"));
 assert.equal(indexResponses.length,1);report.servedIndex=(await Promise.all(indexResponses))[0];const served=report.servedIndex;assert.equal(served.failure,undefined);assert.equal(served.status,200);assert.equal(served.size,entries.get("index.html").size);assert.equal(served.sha256,entrySHA);
 for(const [k,v] of Object.entries({"access-control-allow-origin":"*","cross-origin-resource-policy":"cross-origin","x-content-type-options":"nosniff","cache-control":"public, max-age=31536000, immutable","content-length":String(entries.get("index.html").size)}))assert.equal(served.headers[k],v,k);
 report.topViewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,touchPoints:navigator.maxTouchPoints,coarse:matchMedia("(pointer:coarse)").matches}));
 report.frameViewport=await frame.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,touchPoints:navigator.maxTouchPoints,coarse:matchMedia("(pointer:coarse)").matches,origin:self.origin}));
 for(const v of [report.topViewport,report.frameViewport]){assert.equal(v.width,390);assert.equal(v.height,220);assert.equal(v.dpr,1);assert.ok(v.touchPoints>0&&v.coarse);}assert.equal(report.frameViewport.origin,"null");save();
 // Every listener below observes actual resources, never modifies production
 // resource/engine methods, ownership, state, input, renderer or disposal.
 await frame.evaluate(()=>{
  const g=window.__game,shared=new Map(),owners=[],keys=["geometries","materials","textures"];
  const type=r=>r.isBufferGeometry?"geometries":r.isMaterial?"materials":r.isTexture?"textures":null;
  const count=(list)=>{const out={geometries:0,materials:0,textures:0};for(const r of list){const k=type(r);if(!k)throw Error("Unexpected resource identity");out[k]++;}return out;};
  const observe=(r,map)=>{if(!map.has(r)){const rec={n:0,listener:null};rec.listener=()=>rec.n++;map.set(r,rec);r.addEventListener("dispose",rec.listener);}};
  const eventCounts=map=>{const n={geometries:0,materials:0,textures:0};let total=0,duplicates=0;for(const [r,v] of map){n[type(r)]+=v.n;total+=v.n;if(v.n>1)duplicates++;}return{counts:n,total,duplicates};};
  const allScene=root=>{const seen=new Set();root.traverse(o=>{if(!o.isMesh&&!o.isLine&&!o.isPoints&&!o.isSprite)return;if(o.geometry?.isBufferGeometry)seen.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.isMaterial){seen.add(m);for(const t of Object.values(m))if(t?.isTexture)seen.add(t);}});return seen;};
  // Passive presence/retirement audit; no game method, input, clock or physics mutation.
  const dynamicOwners=new Map(),dynamicIssues=[];
  const observeBalls=()=>{
   try{
    if(g.disposed)return;
    for(const b of g.sim.balls){
     if(b.style!=="beach")continue;
     let v=dynamicOwners.get(b.mesh);
     if(!v){
      const current=g.courseResources.sharedSnapshot();for(const r of current)observe(r,shared);
      const c=b.mesh.children,owned=c.slice(1).map(o=>o.geometry),base=c[0];
      if(c.length!==3||owned.length!==2||owned[0]===owned[1]||owned.some(r=>r.type!=="TorusGeometry"||current.has(r)||g.courseResources.pending.has(r))||!current.has(base.geometry)||c.some(o=>!current.has(o.material))||[...dynamicOwners.values()].some(q=>q.owned.some(r=>owned.includes(r))))throw Error("Unexpected actual dynamic ownership or shared overlap");
      v={id:dynamicOwners.size,group:b.mesh,root:g.sim.course.group,owner:g.courseResources,serial:g.raceSerial,course:g.level.id,owned,counts:[0,0],first:{time:g.sim.time,pos:b.pos.toArray(),state:b.state},last:null};
      owned.forEach((r,i)=>r.addEventListener("dispose",()=>v.counts[i]++));dynamicOwners.set(b.mesh,v);
     }
     const pos=b.pos.toArray(),meshPos=b.mesh.position.toArray();
     if(b.mesh.parent!==g.sim.course.group||v.root!==g.sim.course.group||v.serial!==g.raceSerial||!pos.every(Number.isFinite)||!meshPos.every(Number.isFinite)||!pos.every((n,i)=>Math.abs(n-meshPos[i])<1e-8)||v.counts.some(n=>n!==0))throw Error("Actual live ball parent/position/serial/disposal mismatch");
     v.last={time:g.sim.time,pos,meshPos,state:b.state,scale:b.mesh.scale.toArray()};
    }
   }catch(e){dynamicIssues.push(String(e));}
  };
  const dynamicRow=()=>{observeBalls();const live=new Set(g.sim.balls.map(b=>b.mesh));return{issues:[...dynamicIssues],currentLiveBeach:g.sim.balls.filter(b=>b.style==="beach").length,currentLiveSnow:g.sim.balls.filter(b=>b.style==="snow").length,items:[...dynamicOwners.values()].map(v=>({id:v.id,serial:v.serial,course:v.course,first:v.first,last:v.last,active:live.has(v.group),detached:v.group.parent===null,attachedToOriginalRoot:v.group.parent===v.root,ownerRetired:v.owner.snapshot.retired,ownedUUIDs:v.owned.map(r=>r.uuid),counts:[...v.counts]}))};};
  const watchBalls=()=>{if(!g.disposed){observeBalls();requestAnimationFrame(watchBalls);}};requestAnimationFrame(watchBalls);
  const ownerRow=entry=>({id:entry.id,course:entry.course,initial:entry.initial,snapshot:entry.owner.snapshot,observed:eventCounts(entry.map),observedIdentities:count(entry.map.keys()),sweepObserved:eventCounts(entry.sweepMap),sweepCount:entry.sweepMap.size,rootAttached:entry.root.parent===g.scene,rootDetached:entry.root.parent===null,sameCurrent:entry.owner===g.courseResources&&entry.root===g.sim.course.group});
  const resourceRow=()=>{const dynamic=dynamicRow();const current=(g.courseResources??owners.at(-1)?.owner)?.sharedSnapshot();if(!(current instanceof Set))throw Error("Actual shared cache snapshot missing");const active=allScene(g.scene);return {dynamic,gameSame:window.__game===g,exposed:!!window.__game,disposed:g.disposed,owners:owners.map(ownerRow),currentShared:count(current),sharedUnion:count(shared.keys()),sharedPresent:[...shared.keys()].every(r=>current.has(r)),sharedEvents:eventCounts(shared),retirementQueue:g.retiredCourseResources.length,retiredInScene:owners.filter(e=>e.owner.snapshot.retired).reduce((n,e)=>n+[...e.map.keys()].filter(r=>active.has(r)).length,0),sweepKeys:g.stageArt.levelSweepKeys?.size??null,sweepCache:[...g.stageArt.geometryCache.keys()].filter(k=>k.startsWith("sweep:")).length};};
  const capture=()=>{
   const owner=g.courseResources,root=g.sim.course.group,current=owner.sharedSnapshot();
   if(!(owner.pending instanceof Map)||!(current instanceof Set))throw Error("Actual owner diagnostic unavailable");
   const newShared=[...current].filter(r=>!shared.has(r));const previousSharedMissing=[...shared.keys()].filter(r=>!current.has(r)).length;
   for(const r of current)observe(r,shared);
   const pending=[...owner.pending.keys()],overlap=pending.filter(r=>current.has(r)).length,map=new Map();
   for(const r of pending)observe(r,map);
   const sweepMap=new Map();for(const key of g.stageArt.levelSweepKeys){const geom=g.stageArt.geometryCache.get(key);if(!geom?.isBufferGeometry)throw Error("Missing actual sweep geometry");observe(geom,sweepMap);}
   const entry={id:owners.length,course:g.level.id,root,owner,map,sweepMap,initial:owner.snapshot};owners.push(entry);
   return {newShared:count(newShared),previousSharedMissing,ownedSharedOverlap:overlap,...resourceRow()};
  };
  const history=()=>({progress:g.progression.snapshot(),ghosts:g.ghostRuns.times(),references:g.splitLibrary.times()});
  const live=()=>{const gl=g.renderer.getContext();return {resources:resourceRow(),health:{glError:gl.getError(),contextLost:gl.isContextLost(),calls:g.renderer.info.render.calls,triangles:g.renderer.info.render.triangles,frame:g.renderer.info.render.frame,mode:g.mode,phase:g.sim.phase,serial:g.raceSerial,time:g.sim.time,course:g.level.id,racers:g.sim.racers.length,paused:g.paused,input:{...g.input},keys:[...g.keys],pos:g.sim.player.pos.toArray(),result:g.currentResult??null,tour:g.tour?.view()??null,practice:g.practice?.view(g.sim.player.pos.z,g.sim.time,g.sim.player.splashes,g.sim.player.zaps)??null,history:history()}};};
  window.__qaOwnership={capture,live,resources:resourceRow,history,dynamic:dynamicRow};
 });
 const snapshot=()=>frame.evaluate(()=>window.__qaOwnership.live()),capture=()=>frame.evaluate(()=>window.__qaOwnership.capture());
 const glOK=s=>{const h=s.health;assert.equal(h.glError,0);assert.equal(h.contextLost,false);assert.ok(h.calls>0&&h.triangles>0&&h.pos.every(Number.isFinite));assert.equal(h.racers,8);};
 const first=await capture(),baseline=await snapshot(),empty=baseline.health.history;report.proof.worlds.push({label:"initial",capture:first,state:baseline});save();
 const intact=(s)=>{glOK(s);assert.deepEqual(s.health.history,empty);assert.equal(s.health.result,null);assert.equal(s.health.practice,null);assert.equal(s.health.tour,null);};
 const authored={cove:[182,25,17],frost:[209,24,14],forge:[200,38,13],sunset:[105,14,12]};const asCounts=a=>({geometries:a[0],materials:a[1],textures:a[2]});
 report.proof.expectedRawCounts=Object.fromEntries(Object.entries(authored).map(([id,a])=>[id,{original:asCounts(a),alreadyDisposed:asCounts(id==="forge"?[6,6,0]:[0,0,0])}]));save();
 const dynamicOK=d=>{assert.deepEqual(d.issues,[]);assert.equal(d.currentLiveBeach,d.items.filter(x=>x.active).length);const seen=new Set();for(const x of d.items){assert.equal(x.course,"cove");assert.ok(x.first&&x.last&&x.first.pos.every(Number.isFinite)&&x.last.pos.every(Number.isFinite));assert.equal(x.ownedUUIDs.length,2);for(const u of x.ownedUUIDs){assert.ok(!seen.has(u));seen.add(u);}if(x.active){assert.ok(x.attachedToOriginalRoot&&!x.detached&&!x.ownerRetired);assert.deepEqual(x.counts,[0,0]);}else{assert.ok(x.detached&&!x.attachedToOriginalRoot);assert.deepEqual(x.counts,[1,1]);}}};
 const retiredFrom=(before,after)=>{const ids=before.items.filter(x=>x.active).map(x=>x.id);assert.ok(ids.length>0,"Require actual live beachball(s) at transition");for(const id of ids){const x=after.items.find(o=>o.id===id);assert.ok(x&&!x.active&&x.detached);assert.deepEqual(x.counts,[1,1]);}return ids;};
 const ownership=(r,terminal=false)=>{dynamicOK(r.dynamic);if(terminal)assert.equal(r.dynamic.currentLiveBeach,0);
  assert.equal(r.sharedEvents.total,0);assert.equal(r.sharedEvents.duplicates,0);assert.ok(r.sharedPresent);assert.deepEqual(r.currentShared,r.sharedUnion);assert.equal(r.retirementQueue,0);assert.equal(r.retiredInScene,0);assert.equal(r.sweepKeys,terminal?0:(["cove","sunset"].includes(r.owners.at(-1).course)?2:0));if(!terminal)assert.equal(r.sweepCache,["cove","sunset"].includes(r.owners.at(-1).course)?3:1);
  for(let i=0;i<r.owners.length;i++){const o=r.owners[i],old=terminal||i<r.owners.length-1,ss=o.snapshot;
   assert.deepEqual(o.initial.original,asCounts(authored[o.course]));assert.deepEqual(o.initial.alreadyDisposed,asCounts(o.course==="forge"?[6,6,0]:[0,0,0]));assert.deepEqual(o.initial.original,sumCounts(o.initial.alreadyDisposed,o.initial.pending));assert.deepEqual(o.observedIdentities,o.initial.pending);assert.deepEqual(ss.failed,zero);assert.deepEqual(ss.protected,zero);assert.equal(o.observed.duplicates,0);assert.equal(o.sweepObserved.duplicates,0);assert.equal(o.sweepCount,["cove","sunset"].includes(o.course)?2:0);
   if(old){assert.ok(ss.retired&&o.rootDetached&&!o.sameCurrent);assert.deepEqual(ss.pending,zero);assert.deepEqual(ss.released,o.initial.pending);assert.deepEqual(ss.original,sumCounts(ss.alreadyDisposed,ss.released));assert.deepEqual(o.observed.counts,o.initial.pending);assert.equal(o.sweepObserved.total,o.sweepCount);}
   else{assert.ok(!ss.retired&&o.rootAttached&&o.sameCurrent);assert.deepEqual(ss.pending,o.initial.pending);assert.deepEqual(ss.released,zero);assert.equal(o.observed.total,0);assert.equal(o.sweepObserved.total,0);}
  }
 };
 const captureOK=c=>{assert.equal(c.previousSharedMissing,0);assert.equal(c.ownedSharedOverlap,0);assert.ok(c.sharedUnion.geometries>0&&c.sharedUnion.materials>0);assert.deepEqual(c.currentShared,c.sharedUnion);ownership(c);};
 captureOK(first);intact(baseline);assert.equal(baseline.health.mode,"title");assert.equal(baseline.health.course,"cove");assert.equal(baseline.health.serial,0);assert.equal(baseline.health.input.z,0);assert.equal(baseline.health.input.x,0);assert.equal(baseline.health.keys.length,0);for(const k of ["jump","dive","kick"])assert.equal(baseline.health.input[k],false);
 const cards=await frame.evaluate(()=>[...document.querySelectorAll(".tc-course-grid button")].map(b=>{const r=b.getBoundingClientRect();return{name:b.getAttribute("aria-label"),x:r.x,y:r.y,w:r.width,h:r.height,viewportW:innerWidth,viewportH:innerHeight,scroll:b.scrollWidth,client:b.clientWidth};}));report.proof.titleCards=cards;save();assert.deepEqual(cards.map(c=>c.name),["Cove","Frostbite","Magma","Sunset"]);assert.ok(cards.every(c=>c.w>0&&c.h>0&&c.x>=-.5&&c.y>=-.5&&c.x+c.w<=c.viewportW+.5&&c.y+c.h<=c.viewportH+.5&&c.scroll<=c.client+1));
 const activate=async(name,key="Enter")=>{
  const loc=frame.getByRole("button",{name,exact:true});await loc.scrollIntoViewIfNeeded({timeout:12000});await loc.focus();
  const before=await frame.evaluate(()=>({clicks:window.__qaClicks.length,keys:window.__qaKeys.length}));
  await page.keyboard.press(key);await wait(n=>window.__qaClicks.length>n,before.clicks);
  const r=await frame.evaluate(b=>({clicks:window.__qaClicks.slice(b.clicks),keys:window.__qaKeys.slice(b.keys)}),before);
  report.proof.actions.push({name,key,...r});save();assert.equal(r.clicks.length,1);assert.equal(r.clicks[0].name,name);assert.ok(r.clicks[0].trusted&&r.clicks[0].detail===0);
  const code=key==="Space"?"Space":"Enter",ev=r.keys.filter(x=>x.code===code);assert.equal(ev.length,2);for(const t of ["keydown","keyup"])assert.ok(ev.some(e=>e.type===t&&e.trusted&&!e.prevented));
 };
 await activate("Club Tour","Space");await wait(()=>!!document.querySelector('[aria-label="Club Tour"]'));
 const brief=await frame.evaluate(()=>{const o=document.querySelector('[aria-label="Club Tour"]'),r=o.getBoundingClientRect();return{text:o.innerText,courses:[...o.querySelectorAll('[aria-label="Courses in order"] span')].map(x=>x.innerText.trim()),x:r.x,y:r.y,w:r.width,h:r.height,viewportW:innerWidth,viewportH:innerHeight};});report.proof.tourBrief=brief;save();assert.equal(brief.courses.length,3);for(const c of ["Cove","Frostbite","Magma"])assert.ok(brief.text.includes(c));assert.ok(brief.text.includes("24")&&!brief.text.includes("Sunset"));assert.ok(brief.w>0&&brief.h>0&&brief.x>=-.5&&brief.y>=-.5&&brief.x+brief.w<=brief.viewportW+.5&&brief.y+brief.h<=brief.viewportH+.5);
 await activate("Back","Enter");await wait(()=>!document.querySelector('[aria-label="Club Tour"]'));const afterBrief=await snapshot();report.proof.afterTourBrief=afterBrief;save();intact(afterBrief);ownership(afterBrief.resources);assert.equal(afterBrief.health.serial,0);assert.equal(afterBrief.health.mode,"title");assert.equal(afterBrief.resources.owners.length,1);
 for(const [id,name] of [["frost","Frostbite"],["forge","Magma"],["sunset","Sunset"],["cove","Cove"],["frost","Frostbite"],["forge","Magma"],["cove","Cove"]]){
  const before=await snapshot();await activate(name);await wait(({id,frame})=>window.__game.level.id===id&&window.__game.mode==="title"&&window.__game.renderer.info.render.frame>frame,{id,frame:before.health.frame},60000);
  const c=await capture(),mark=await frame.evaluate(()=>window.__game.renderer.info.render.frame);await wait(n=>window.__game.renderer.info.render.frame>n,mark,30000);const state=await snapshot();report.proof.worlds.push({label:"actual native course "+id,capture:c,state});save();captureOK(c);intact(state);assert.equal(state.health.serial,before.health.serial);assert.equal(state.health.course,id);console.log("ACTUAL SWITCH",id,c.owners.length,c.sharedUnion);
 }
 // Actual ordinary race, real W and real native restart (no controlled direct
 // solver or pose injection; ordinary uncompleted run writes no rank result).
 const beforePlay=await snapshot();await activate("Play","Space");await wait(()=>window.__game.sim.phase==="racing",null,60000);
 await frame.locator("canvas").click({position:{x:195,y:110}});const beforeW=await snapshot();await page.keyboard.down("KeyW");await wait(()=>window.__game.input.z===-1);await wait(t=>window.__game.sim.time>t+.2,beforeW.health.time,45000);await page.keyboard.up("KeyW");await wait(()=>window.__game.input.z===0);
 const afterW=await snapshot();report.proof.movement={beforePlay,beforeW,afterW};save();intact(afterW);assert.ok(afterW.health.pos[2]<beforeW.health.pos[2]-.1);assert.equal(afterW.health.serial,beforePlay.health.serial+1);ownership(afterW.resources);
 // Genuine production RAF: idle after real W until naturally retired beachball and a live successor. Persist partial evidence before asserting.
 const waitDynamic=async(predicate,label)=>{try{await wait(predicate,null,180000);}catch(error){report.proof[label+'Failure']=await snapshot();save();throw error;}};
 await waitDynamic(()=>window.__qaOwnership.dynamic().items.some(x=>!x.active),"naturalRetirement");
 const natural=await snapshot();report.proof.natural=natural;save();intact(natural);ownership(natural.resources);const naturallyRetired=natural.resources.dynamic.items.filter(x=>!x.active);assert.ok(naturallyRetired.length>0);assert.ok(naturallyRetired.some(x=>x.last.state==="dead"&&x.last.time>x.first.time));assert.ok(naturallyRetired.every(x=>!x.ownerRetired&&x.serial===afterW.health.serial));
 await waitDynamic(()=>window.__qaOwnership.dynamic().currentLiveBeach>0,"liveBeforeRestart");
 await activate("Pause race","Space");await wait(()=>window.__game.paused);const paused=await snapshot();report.proof.pausedBeforeRestart=paused;save();ownership(paused.resources);assert.ok(paused.resources.dynamic.currentLiveBeach>0);await activate("Restart race","Enter");await wait(n=>window.__game.raceSerial===n+1,paused.health.serial,30000);const restarted=await snapshot();report.proof.restart={paused,restarted};save();intact(restarted);ownership(restarted.resources);assert.equal(restarted.resources.owners.length,afterW.resources.owners.length);assert.deepEqual(restarted.resources.owners.at(-1),afterW.resources.owners.at(-1));assert.ok(!restarted.health.paused&&restarted.health.time<paused.health.time);report.proof.restartRetired=retiredFrom(paused.resources.dynamic,restarted.resources.dynamic);save();
 await wait(()=>window.__game.sim.phase==="racing",null,60000);await waitDynamic(()=>window.__qaOwnership.dynamic().currentLiveBeach>0,"liveBeforeSwitch");await activate("Pause race","Space");await wait(()=>window.__game.paused);const beforeSwitch=await snapshot();report.proof.beforeSwitch=beforeSwitch;save();ownership(beforeSwitch.resources);assert.ok(beforeSwitch.resources.dynamic.currentLiveBeach>0);await activate("Course select","Enter");await wait(()=>window.__game.mode==="title",null,60000);
 const returned=await capture(),returnedMark=await frame.evaluate(()=>window.__game.renderer.info.render.frame);await wait(n=>window.__game.renderer.info.render.frame>n,returnedMark,30000);const returnedState=await snapshot();report.proof.worlds.push({label:"actual native course select same course",capture:returned,state:returnedState});save();captureOK(returned);intact(returnedState);assert.equal(returnedState.health.course,"cove");assert.equal(returned.owners.length,first.owners.length+8);report.proof.switchRetired=retiredFrom(beforeSwitch.resources.dynamic,returnedState.resources.dynamic);save();
 await activate("Play","Space");await wait(()=>window.__game.sim.phase==="racing",null,60000);await waitDynamic(()=>window.__qaOwnership.dynamic().items.some(x=>x.active&&["chute","drop"].includes(x.last.state)&&x.last.time-x.first.time<.8),"freshLiveBeforeLoss");
 // Existing original terminal WebGL regression after all nine real course
 // worlds. Use actual native extension once, no synthetic dispatched event,
 // no forced restoration and no post-loss GL query.
 const beforeLoss=await snapshot();report.proof.beforeLoss=beforeLoss;save();intact(beforeLoss);ownership(beforeLoss.resources);assert.ok(beforeLoss.resources.dynamic.currentLiveBeach>0);
 diagnosticPhase="context-loss";
 report.proof.lossRequest=await frame.evaluate(()=>{
   const g=window.__game,canvas=g.renderer.domElement,gl=g.renderer.getContext(),ext=gl.getExtension("WEBGL_lose_context");
   if(!ext)throw Error("Actual WEBGL_lose_context unavailable");
   const dynamic=window.__qaOwnership.dynamic(),freshIds=dynamic.items.filter(x=>x.active&&["chute","drop"].includes(x.last.state)&&x.last.time-x.first.time<1).map(x=>x.id);
   window.__qaLossRequest={dynamic,freshIds};if(!freshIds.length)throw Error("No actual newly spawned live beachball at loss request; HOLD");
   window.__qaContextEvents=[];
   // Production canvas listener already registered at actual READY. This
   // later passive listener observes state after existing terminal callback.
   canvas.addEventListener("webglcontextlost",e=>{window.__qaContextEvents.push({type:e.type,trusted:e.isTrusted,status:e.statusMessage??"",resources:window.__qaOwnership.resources(),history:window.__qaOwnership.history()});});
   canvas.addEventListener("webglcontextrestored",e=>{window.__qaContextEvents.push({type:e.type,trusted:e.isTrusted});});
   ext.loseContext();return window.__qaLossRequest;
 }).catch(async(error)=>{report.proof.lossRequestFailure=await frame.evaluate(()=>window.__qaLossRequest??null);save();throw error;});
 report.proof.contextLossRequested=true;save();dynamicOK(report.proof.lossRequest.dynamic);assert.ok(report.proof.lossRequest.freshIds.length>0);
 try{await wait(()=>window.__qaContextEvents?.some(e=>e.type==="webglcontextlost")&&document.querySelector(".tc-boot-frame")?.dataset.bootState==="error"&&!window.__game,null,30000);}catch(error){report.proof.contextWaitFailed=await frame.evaluate(()=>({events:window.__qaContextEvents??[],resources:window.__qaOwnership.resources(),game:!!window.__game,boot:document.querySelector(".tc-boot-frame")?.dataset.bootState??null}));report.contextEvents=report.proof.contextWaitFailed.events;save();throw error;}
 await page.waitForFunction(()=>window.bridgeMessages.some(x=>x.via==="port"&&x.data.type==="GAME_ERROR"),null,{timeout:15000,polling:100});
 const terminal=await frame.evaluate(()=>{const box=document.querySelector(".tc-boot-card")?.getBoundingClientRect();return{events:window.__qaContextEvents,resources:window.__qaOwnership.resources(),history:window.__qaOwnership.history(),rect:box?{x:box.x,y:box.y,w:box.width,h:box.height,vw:innerWidth,vh:innerHeight}:null,error:document.querySelector('[role="alert"]')?.innerText,role:document.querySelector(".tc-boot-card")?.getAttribute("role"),controls:document.querySelectorAll("button,input,select").length,canvas:document.querySelectorAll("canvas").length,game:!!window.__game};});
 report.proof.terminal=terminal;report.contextEvents=terminal.events;report.bridge=await page.evaluate(()=>window.bridgeMessages);save();
 assert.equal(terminal.events.length,1);const lost=terminal.events[0];assert.equal(lost.type,"webglcontextlost");assert.ok(lost.trusted);
 for(const r of [lost.resources,terminal.resources]){assert.ok(r.disposed&&!r.exposed&&!r.gameSame);ownership(r,true);}assert.deepEqual(lost.history,empty);assert.deepEqual(terminal.history,empty);report.proof.terminalRetired=retiredFrom(report.proof.lossRequest.dynamic,terminal.resources.dynamic);assert.ok(report.proof.lossRequest.freshIds.every(id=>report.proof.terminalRetired.includes(id)));assert.deepEqual(lost.resources.dynamic,terminal.resources.dynamic);save();
 assert.ok(terminal.error.includes("Graphics interrupted")&&terminal.error.includes("Please restart Tumble Club."));assert.equal(terminal.role,"alert");assert.ok(terminal.rect&&terminal.rect.x>=0&&terminal.rect.y>=0&&terminal.rect.x+terminal.rect.w<=terminal.rect.vw+.5&&terminal.rect.y+terminal.rect.h<=terminal.rect.vh+.5);assert.equal(terminal.controls,0);assert.equal(terminal.canvas,1);assert.equal(terminal.game,false);
 assert.equal(report.bridge.filter(x=>x.via==="port"&&x.data.type==="GAME_READY").length,1);const errors=report.bridge.filter(x=>x.via==="port"&&x.data.type==="GAME_ERROR");assert.equal(errors.length,1);assert.equal(errors[0].data.payload.message,"Tumble Club's graphics context was interrupted. Please restart the game.");
 await page.evaluate(()=>{const game=document.querySelector("#game"),ch=new MessageChannel();window.lateMessages=[];ch.port1.onmessage=e=>window.lateMessages.push(e.data);ch.port1.start();game.contentWindow.postMessage({namespace:"opengamehub:bridge:v1",type:"BRIDGE_INIT"},"*",[ch.port2]);});
 await page.waitForFunction(()=>window.lateMessages.length===1,null,{timeout:5000,polling:100});const late=await page.evaluate(()=>window.lateMessages);report.proof.lateBridge=late;save();assert.equal(late.length,1);assert.equal(late[0].type,"GAME_ERROR");assert.equal(late[0].payload.message,errors[0].data.payload.message);
 await sleep(300);const settled=await frame.evaluate(()=>({events:window.__qaContextEvents,resources:window.__qaOwnership.resources(),game:!!window.__game,controls:document.querySelectorAll("button,input,select").length}));report.proof.settled=settled;report.contextEvents=settled.events;save();assert.equal(settled.events.length,1);assert.ok(settled.events[0].trusted&&settled.events[0].type==="webglcontextlost"&&!settled.game);assert.equal(settled.controls,0);ownership(settled.resources,true);
 const finalBridge=await page.evaluate(()=>({initial:window.bridgeMessages,late:window.lateMessages}));report.proof.finalBridge=finalBridge;save();assert.equal(finalBridge.initial.filter(x=>x.via==="port"&&x.data.type==="GAME_READY").length,1);assert.equal(finalBridge.initial.filter(x=>x.via==="port"&&x.data.type==="GAME_ERROR").length,1);assert.equal(finalBridge.late.length,1);assert.equal(finalBridge.late[0].type,"GAME_ERROR");
 assert.equal(indexResponses.length,1);assert.ok(report.knownContextWarnings.length<=1);for(const k of ["errors","warnings","missing","external","failedRequests","httpErrors"])assert.deepEqual(report[k],[],k);
 report.pass=true;save();console.log("ACTUAL DYNAMIC BAND + STATIC OWNERSHIP + ORIGINAL CONTEXT TERMINAL PASS",report.proof.worlds.length);
}catch(e){report.failure=String(e.stack||e);save();console.error(report.failure);process.exitCode=1;}finally{clearInterval(partial);await browser?.close();server.close();}
