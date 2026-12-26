import {createRequire} from "node:module";
import fs from "node:fs";import path from "node:path";import http from "node:http";import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";import {createHash} from "node:crypto";
const dir=path.dirname(fileURLToPath(import.meta.url)),require=createRequire(import.meta.url);
const root=path.resolve(process.env.OGH_TUMBLE_ROOT||"apps/web/public/_games/tumble-club/1.23.0"),metadata=path.resolve(process.env.OGH_TUMBLE_MANIFEST||"games/tumble-club/opengamehub.json");
const baselineEntry=path.resolve(process.env.OGH_TUMBLE_BASELINE_ENTRY||"baseline-1.22.0-index.html"),baselineMetadata=path.resolve(process.env.OGH_TUMBLE_BASELINE_METADATA||"baseline-1.22.0-opengamehub.json");
const out=path.resolve(process.env.OGH_TUMBLE_REPORT_DIR||"tumble-c28-native-report");fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex");
const pins={
 baseline:{version:'1.22.0',bytes:2496570,manifest:path.join(dir,'portable-c28-baseline-expected-manifest.json'),manifestSHA:'8ac6066415e04920bb70c8ef53c577b82b2695f0ec5bad1bb56e52e6c63a26e2',entrySHA:'4a2ece0e1d30b0eeead63e3b878d765fc2c6945329377ddec3d8c0f7923cd8fc',metadataSHA:'6e50e77bcf05bcd638d1db30e57dcd3638aac479a1ba04e3048006288d7e3646',metadata:baselineMetadata,entry:baselineEntry},
 candidate:{version:'1.23.0',bytes:2496571,manifest:path.join(dir,'portable-c28-expected-manifest.json'),manifestSHA:'01d3ddc0086731bbb9a5607cd5451d463d2782bbdd7ab7074ab728fa1183ee7d',entrySHA:'4ab774600d5b63d08f293cebc8e00486e01f03ab1edc21befbd85a6fdb072711',metadataSHA:'65482b7f2075190756ae698bbf2f583c998a8f7c63802ac826e764d715ed06ab',metadata,entry:path.join(root,'index.html')}
};
const actual=[];function walk(p,r=""){for(const ent of fs.readdirSync(p,{withFileTypes:true})){const rel=r?r+'/'+ent.name:ent.name;assert(!ent.isSymbolicLink());if(ent.isDirectory())walk(path.join(p,ent.name),rel);else{assert(ent.isFile());actual.push(rel)}}}walk(root);actual.sort();
const entries={},publishedProof={};
for(const [key,p] of Object.entries(pins)){
 const raw=fs.readFileSync(p.manifest),meta=fs.readFileSync(p.metadata);assert.equal(sha(raw),p.manifestSHA);assert.equal(sha(meta),p.metadataSHA);assert.equal(JSON.parse(meta).version,p.version);
 const list=JSON.parse(raw);assert.deepEqual(list.map(x=>x.path).sort(),actual);assert.equal(list.length,23);const map=new Map();let bytes=0;
 for(const x of list){assert(!path.isAbsolute(x.path)&&!x.path.split('/').includes('..'));const file=x.path==='index.html'?p.entry:path.join(root,x.path),data=fs.readFileSync(file);assert.equal(data.length,x.size,key+':'+x.path);assert.equal(sha(data),x.sha256,key+':'+x.path);bytes+=data.length;map.set(x.path,{...x,file});}
 assert.equal(bytes,p.bytes);assert.equal(map.get('index.html').sha256,p.entrySHA);entries[key]=map;
 publishedProof[key]={version:p.version,bytes,files:23,entrySHA:p.entrySHA,metadataSHA:p.metadataSHA,expectedSHA:p.manifestSHA,allPathSizeSHAExact:true};
}
const shared=[...entries.baseline.keys()].filter(k=>k!=='index.html');assert.equal(shared.length,22);for(const k of shared)assert.deepEqual(entries.baseline.get(k),entries.candidate.get(k));publishedProof.identicalNonEntryAdapterFiles=22;
const report={publishedProof,method:'Two isolated opaque native Chromium contexts, exact actual merged 1.22 and exact 1.23, original course/physics. Genuine trusted native touch selects Cove CP4 practice and holds UP read through production readInput and stepRace fixed-step controlled progression, true CP5 completion zero falls/no records, actual Retry and identical mid-ramp real W input, same real source camera/bean pose/quality; actual native canvas images after functional proof. Native actual transformed deck ray and retained chevron slope, no visual mutation, no human full ranked or hardware FPS claim.',viewport:{width:480,height:270,mobile:true,touch:true},proof:{},external:[],errors:[],logEvents:[],missing:[],failedRequests:[],httpErrors:[],requests:{},pass:false};
const save=()=>fs.writeFileSync(path.join(out,'strict-ramp.json'),JSON.stringify(report,null,2)+'\n');save();
if(process.env.OGH_TUMBLE_VERIFY_ONLY==='1'){report.verifyOnly=true;report.preflightPass=true;save();console.log('EXACT C28 PAIR PREFLIGHT PASS',publishedProof);process.exit(0);}
const {chromium}=require(process.env.OGH_PLAYWRIGHT_MODULE||'playwright');
const wrapper=key=>`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#000;overflow:hidden"><iframe id="game" sandbox="allow-scripts allow-pointer-lock" style="border:0;width:100vw;height:100vh;display:block"></iframe><script>
window.bridgeMessages=[];const game=document.querySelector('#game');function record(data,via){if(data?.namespace==="opengamehub:bridge:v1")window.bridgeMessages.push({via,data});}
window.addEventListener('message',e=>{if(e.source===game.contentWindow)record(e.data,'window')});
game.addEventListener('load',()=>{const ch=new MessageChannel();ch.port1.onmessage=e=>record(e.data,'port');ch.port1.start();game.contentWindow.postMessage({namespace:'opengamehub:bridge:v1',type:'BRIDGE_INIT'},'*',[ch.port2]);});
game.src='/${key}/index.html';</script></body></html>`;
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.woff2':'font/woff2','.md':'text/plain; charset=utf-8','.txt':'text/plain; charset=utf-8'};
const server=http.createServer((req,res)=>{const rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/+/,''),[key,...p]=rel.split('/'),file=p.join('/');
 if(rel==='favicon.ico'||file==='favicon.ico'){res.statusCode=204;return res.end();}
 if(entries[key]&&file==='wrapper.html'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(wrapper(key));}
 const r=entries[key]?.get(file);if(!r){report.missing.push(req.url);res.statusCode=404;return res.end();}
 report.requests[rel]=r.size;res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Cross-Origin-Resource-Policy','cross-origin');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','public, max-age=31536000, immutable');res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.setHeader('Content-Length',r.size);fs.createReadStream(r.file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
let browser,context;const partial=setInterval(save,10000);partial.unref();
function midGeometry(){
 const g=window.__game,s=g.sim,p=s.player,r=s.course.surfaces.find(x=>x.tag==='ramp'),group=s.course.group;
 const top=r.y0+(r.y1-r.y0)*(p.pos.z-r.z0)/(r.z1-r.z0),slope=(r.y1-r.y0)/(r.z1-r.z0),rayX=p.pos.x,rayZ=p.pos.z;
 group.updateMatrixWorld(true);let chevron=null,meshes=0,hits=[];
 const corner=p.pos.clone(),mat=g.camera.matrixWorld.clone();
 group.traverse(m=>{
  if(!m.isMesh)return;
  if(m.geometry.type==='PlaneGeometry'&&m.material?.transparent&&Math.abs(m.matrixWorld.elements[12]-r.x)<1e-6&&Math.abs(m.matrixWorld.elements[14]-r.z)<1e-6&&Math.abs(m.matrixWorld.elements[13]-(r.y0+r.y1)/2-.03)<1e-6){
   chevron={rotation:m.rotation.x,slope:m.matrixWorld.elements[5]/m.matrixWorld.elements[6],center:[m.matrixWorld.elements[12],m.matrixWorld.elements[13],m.matrixWorld.elements[14]]};
  }
  if(m.material?.color?.getHex()!==0xfff1d6||m.material.transparent)return;
  const attr=m.geometry.attributes.position,idx=m.geometry.index;if(!attr)return;meshes++;
  const count=idx?.count??attr.count;
  for(let instance=0;instance<(m.isInstancedMesh?m.count:1);instance++){
   const world=m.matrixWorld.clone();if(m.isInstancedMesh){m.getMatrixAt(instance,mat);world.multiply(mat);}
   for(let i=0;i+2<count;i+=3){
    const a=corner.clone().fromBufferAttribute(attr,idx?idx.getX(i):i).applyMatrix4(world),b=corner.clone().fromBufferAttribute(attr,idx?idx.getX(i+1):i+1).applyMatrix4(world),c=corner.clone().fromBufferAttribute(attr,idx?idx.getX(i+2):i+2).applyMatrix4(world);
    const den=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);if(Math.abs(den)<1e-10)continue;
    const u=((b.z-c.z)*(rayX-c.x)+(c.x-b.x)*(rayZ-c.z))/den,v=((c.z-a.z)*(rayX-c.x)+(a.x-c.x)*(rayZ-c.z))/den,w=1-u-v;
    if(u>=-1e-8&&v>=-1e-8&&w>=-1e-8)hits.push(u*a.y+v*b.y+w*c.y);
   }
  }
 });
 const bean=[];g.beans[0].root.updateMatrixWorld(true);g.beans[0].root.traverse(m=>{if(m.isMesh)bean.push(m.matrixWorld.elements.slice());});
 return{physicalTop:top,physicalSlope:slope,visualTop:hits.length?Math.max(...hits):null,rayHitCount:hits.length,rayMeshes:meshes,chevron,ground:p.ground?.tag,progress:(p.pos.z-r.z0)/(r.z1-r.z0),camera:g.camera.position.toArray(),cameraQuaternion:g.camera.quaternion.toArray(),projection:g.camera.projectionMatrix.elements.slice(),bean,quality:g.quality.index,screen:[g.renderer.domElement.width,g.renderer.domElement.height],titleTime:g.titleTime};
}
async function run(key){
 let phase='core';const p=pins[key],proof=report.proof[key]={};context=await browser.newContext({viewport:{width:480,height:270},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 await context.addInitScript(()=>{let seed=0x5195face;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);let id=-1;const queued=new Map(),cancel=window.cancelAnimationFrame.bind(window);window.requestAnimationFrame=fn=>{const k=id--;queued.set(k,fn);return k;};window.cancelAnimationFrame=k=>{if(!queued.delete(k))cancel(k);};window.__qaHold=()=>queued.clear();});
 await context.route('**/*',route=>{const u=route.request().url();if(u.startsWith(url+'/'+key+'/')||u.startsWith('data:')||u.startsWith('blob:'))return route.continue();report.external.push({key,url:u});save();return route.abort();});
 const page=await context.newPage();page.setDefaultTimeout(30000);const responses=[];
 page.on('requestfailed',r=>{report.failedRequests.push({key,url:r.url(),failure:r.failure()?.errorText??null});save();});
 page.on('response',r=>{if(r.status()>=400){report.httpErrors.push({key,url:r.url(),status:r.status()});save();}if(r.url()===url+'/'+key+'/index.html')responses.push((async()=>{const body=await r.body();return{url:r.url(),status:r.status(),size:body.length,sha256:sha(body),headers:r.headers()};})().catch(e=>({failure:e.message})));});
 page.on('pageerror',e=>{report.errors.push({key,error:e.message});save();});
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){report.logEvents.push({key,phase,type:m.type(),text:m.text()});console.log('CONSOLE',key,phase,m.type(),m.text().slice(0,700));save();}});
 await page.goto(url+'/'+key+'/wrapper.html',{waitUntil:'domcontentloaded',timeout:60000});
 let frame=page.frames().find(f=>f.url()===url+'/'+key+'/index.html');for(let i=0;!frame&&i<120;i++){await new Promise(r=>setTimeout(r,500));frame=page.frames().find(f=>f.url()===url+'/'+key+'/index.html');}
 assert.ok(frame);await frame.waitForFunction(()=>window.__game?.sim?.racers?.length===8,null,{timeout:180000,polling:100});
 await frame.evaluate(()=>{const g=window.__game;cancelAnimationFrame(g.raf);g.setMuted(true);window.__qaHold();g.quality.index=2;g.applyQuality();});
 await page.waitForFunction(()=>window.bridgeMessages.some(x=>x.via==='port'&&x.data.type==='GAME_READY'),null,{timeout:20000});proof.bridge=await page.evaluate(()=>window.bridgeMessages);
 assert.equal(responses.length,1);const served=proof.servedIndex=(await Promise.all(responses))[0];assert.equal(served.failure,undefined);assert.equal(served.status,200);assert.equal(served.size,entries[key].get('index.html').size);assert.equal(served.sha256,p.entrySHA);
 for(const [k,v] of Object.entries({'access-control-allow-origin':'*','cross-origin-resource-policy':'cross-origin','x-content-type-options':'nosniff','cache-control':'public, max-age=31536000, immutable','content-length':String(entries[key].get('index.html').size)}))assert.equal(served.headers[k],v,k);
 proof.topViewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,touchPoints:navigator.maxTouchPoints,coarse:matchMedia('(pointer:coarse)').matches}));
 proof.frameViewport=await frame.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,touchPoints:navigator.maxTouchPoints,coarse:matchMedia('(pointer:coarse)').matches,origin:self.origin,glError:window.__game.renderer.getContext().getError(),lost:window.__game.renderer.getContext().isContextLost()}));
 for(const v of [proof.topViewport,proof.frameViewport]){assert.equal(v.width,480);assert.equal(v.height,270);assert.equal(v.dpr,1);assert.ok(v.touchPoints>0&&v.coarse);}
 assert.equal(proof.frameViewport.origin,'null');assert.equal(proof.frameViewport.glError,0);assert.equal(proof.frameViewport.lost,false);save();
 console.log('ACTUAL READY EXACT '+key);
 const cdp=await context.newCDPSession(page),wait=(fn,arg=null,ms=15000)=>frame.waitForFunction(fn,arg,{timeout:ms,polling:100});
 const button=async(name)=>{await wait(n=>{const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase();return [...document.querySelectorAll('button')].some(b=>!b.disabled&&norm(b.getAttribute('aria-label')??b.innerText)===norm(n)&&b.getBoundingClientRect().height>0)},name);const b=await frame.evaluate(n=>{const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase();const o=[...document.querySelectorAll('button')].find(b=>!b.disabled&&norm(b.getAttribute('aria-label')??b.innerText)===norm(n)&&b.getBoundingClientRect().height>0);if(!o)return null;const q=o.getBoundingClientRect();return{x:q.x,y:q.y,width:q.width,height:q.height,w:innerWidth,h:innerHeight};},name);assert.ok(b&&b.width>0&&b.height>0&&b.x>=-.5&&b.y>=-.5&&b.x+b.width<=b.w+.5&&b.y+b.height<=b.h+.5,JSON.stringify({name,b}));return b;};
 const touch=(type,b=null)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:b?[{x:b.x+b.width/2,y:b.y+b.height/2,id:1}]:[]});
 const tap=async(name)=>{await frame.getByRole('button',{name,exact:true}).scrollIntoViewIfNeeded({timeout:12000});const b=await button(name);await touch('touchStart',b);await touch('touchEnd');return b;};
 await frame.evaluate(()=>{const g=window.__game,c={progressRecord:0,ghostAdd:0,splitRecord:0,ghostCapture:0,splitObserve:0};window.__rampCounters=c;window.__rampEvents=[];for(const type of ['pointerdown','pointerup','pointercancel'])document.addEventListener(type,e=>{const b=e.target.closest?.('button');if(b)window.__rampEvents.push({type,trusted:e.isTrusted,label:b.getAttribute('aria-label')??b.innerText});},true);
  for(const [o,name,key] of [[g.progression,'record','progressRecord'],[g.ghostRuns,'add','ghostAdd'],[g.splitLibrary,'record','splitRecord'],[g.ghostRecorder,'capture','ghostCapture'],[g.splitRecorder,'observe','splitObserve']]){const orig=o[name];if(typeof orig!=='function')throw Error('Record probe missing');o[name]=function(...args){c[key]++;return orig.apply(this,args);};}});
 const snapshot=()=>frame.evaluate(()=>{const g=window.__game,p=g.sim.player;let nonfinite=0;for(const b of g.beans){b.root.updateMatrixWorld(true);b.root.traverse(o=>{if(o.isMesh&&!o.matrixWorld.elements.every(Number.isFinite))nonfinite++;});}
 return{glError:g.renderer.getContext().getError(),lost:g.renderer.getContext().isContextLost(),course:g.level.id,mode:g.mode,phase:g.sim.phase,serial:g.raceSerial,time:g.sim.time,cp:p.checkpoint,pos:p.pos.toArray(),vel:p.vel.toArray(),yaw:p.yaw,ground:p.ground?.tag??null,grounded:p.grounded,groundY:p.groundY,falls:p.splashes,racers:g.sim.racers.length,visible:g.beans.filter(b=>b.root.visible).length,practice:g.practice?.view(p.pos.z,g.sim.time,p.splashes,p.zaps)??null,tour:g.tour?.view()??null,progress:g.progression.snapshot(),ghosts:g.ghostRuns.times(),references:g.splitLibrary.times(),result:g.currentResult??null,split:g.splitResult??null,counters:window.__rampCounters,nonfinite,input:g.readInput(),events:window.__rampEvents.slice()};});
 const history=s=>({progress:s.progress,ghosts:s.ghosts,references:s.references}),baseline=await snapshot(),empty=history(baseline);
 const noRank=s=>{assert.equal(s.glError,0);assert.equal(s.lost,false);assert.equal(s.nonfinite,0);assert.deepEqual(history(s),empty);assert.equal(s.result,null);assert.equal(s.split,null);for(const n of Object.keys(s.counters))assert.equal(s.counters[n],0,n);};noRank(baseline);
 proof.title=await frame.evaluate(()=>[...document.querySelectorAll('.tc-course-grid button')].map(b=>({text:b.innerText,scroll:b.scrollWidth,client:b.clientWidth,aria:b.getAttribute('aria-label')})));assert.equal(proof.title.length,4);assert.ok(proof.title.some(b=>b.text.includes('Sunset'))&&proof.title.every(b=>b.scroll<=b.client+1));
 assert.equal(baseline.course,'cove');await tap('Practice');await wait(()=>!!document.querySelector('[aria-label="Sector practice"]'));
 const choices=await frame.evaluate(()=>[...document.querySelectorAll('select[aria-label="Practice sector"] option')].map(o=>[o.value,o.text]));assert.ok(choices.some(o=>o[0]==='4'&&o[1].includes('Ball Ramp')));
 await frame.locator('select[aria-label="Practice sector"]').selectOption('4');await tap('Start practice');await wait(()=>window.__game.practice?.option.startIndex===4&&window.__game.practice.option.goalIndex===5);
 const start=await snapshot();assert.equal(start.cp,4);assert.equal(start.time,0);assert.equal(start.racers,1);assert.equal(start.visible,1);assert.equal(start.practice.complete,false);noRank(start);proof.start={choices,start};save();
 const advanceCountdown=async()=>{const r=await frame.evaluate(()=>{const g=window.__game,idle={x:0,z:0,jump:false,jumpPressed:false,dive:false,kick:false};let ticks=0;while(g.sim.phase==='countdown'&&ticks<200){g.stepRace(idle);g.updateVisuals(1/60);g.updateCamera(1/60);ticks++;}g.pushHud();return{ticks,phase:g.sim.phase,time:g.sim.time};});assert.deepEqual(r,{ticks:181,phase:'racing',time:0});await wait(()=>!!document.querySelector('.tc-touch'));return r;};
 async function heldUP(limit,finish){
  const up=await button('up');await touch('touchStart',up);await wait(()=>window.__game.readInput().z===-1);
  const r=await frame.evaluate(({limit,finish})=>{const g=window.__game;let ticks=0,nativeReads=0;
   while(ticks<limit&&!g.practice.complete){const input=g.readInput();if(input.z!==-1||input.x!==0)throw Error('Native held input lost');nativeReads++;g.stepRace(input);g.updateVisuals(1/60);g.updateCamera(1/60);ticks++;}
   g.pushHud();return{ticks,nativeReads,complete:g.practice.complete,time:g.sim.time,cp:g.sim.player.checkpoint,falls:g.sim.player.splashes};},{limit,finish});
  await touch('touchCancel');await wait(()=>window.__game.readInput().z===0);assert.equal(r.nativeReads,r.ticks);if(finish)assert.ok(r.complete&&r.cp===5&&r.falls===0);else assert.equal(r.ticks,limit);return r;
 }
 const countdown=await advanceCountdown(),finish=await heldUP(200,true);assert.equal(finish.ticks,92);assert.ok(Math.abs(finish.time-92/60)<1e-8);
 await wait(()=>!!document.querySelector('[aria-label="Practice complete"]'));const end=await snapshot();noRank(end);assert.equal(end.cp,5);assert.equal(end.falls,0);assert.equal(end.input.z,0);assert.ok(end.events.some(e=>e.trusted&&e.type==='pointerdown'&&e.label.toLowerCase()==='up'));proof.complete={countdown,finish,end};save();console.log('ACTUAL CP5 NO RECORD '+key);
 await tap('Retry sector');await wait(()=>window.__game.practice?.option.startIndex===4&&window.__game.sim.phase==='countdown');const retry=await snapshot();noRank(retry);assert.equal(retry.serial,start.serial+1);assert.deepEqual(retry.pos,start.pos);assert.equal(retry.time,0);assert.equal(retry.cp,4);
 const retryCountdown=await advanceCountdown(),approach=await heldUP(25,false);assert.equal(approach.cp,4);assert.equal(approach.falls,0);assert.equal(approach.complete,false);assert.ok(Math.abs(approach.time-25/60)<1e-8);
 // Deterministic real source snap camera at actual grounded pose; no manual
 // player/geometry transform, no synthetic camera coordinates or teleport.
 await frame.evaluate(()=>{const g=window.__game;g.snapCamera=true;g.updateCamera(1/60);g.updateVisuals(0);g.pushHud();});
 const mid=await snapshot(),geometry=await frame.evaluate(midGeometry);proof.matched={retry,retryCountdown,approach,mid,geometry};save();
 noRank(mid);assert.equal(mid.input.z,0);assert.equal(mid.grounded,true);assert.equal(mid.ground,'ramp');assert.equal(mid.cp,4);assert.equal(mid.racers,1);assert.equal(mid.falls,0);assert.ok(mid.events.some(e=>e.trusted&&e.type==='pointercancel'&&e.label.toLowerCase()==='up'));
 assert.ok(Math.abs(mid.pos[0])<1e-8&&Math.abs(mid.pos[1]-.9616)<1e-8&&Math.abs(mid.pos[2]+101.655)<1e-8);assert.ok(Math.abs(geometry.physicalTop-mid.pos[1])<1e-8&&Math.abs(geometry.physicalSlope+.32)<1e-8&&Math.abs(geometry.progress-.3005)<1e-8);
 assert.ok(geometry.rayHitCount>0&&geometry.rayMeshes>0&&geometry.chevron&&geometry.bean.length>0);const gap=geometry.visualTop-geometry.physicalTop;
 if(key==='baseline'){assert.ok(gap>1&&Math.abs(geometry.chevron.slope-.32)<1e-8);}else{assert.ok(gap>=0&&gap<.04&&Math.abs(geometry.chevron.slope+.32)<1e-8);}
 console.log('ACTUAL MATCHED RAMP POSE '+key,JSON.stringify({pos:mid.pos,ground:mid.ground,progress:geometry.progress,gap,quality:geometry.quality}));
 phase='visual-readback';const art=await frame.evaluate(()=>{const g=window.__game;g.renderer.info.reset();g.renderer.render(g.scene,g.camera);return{png:g.renderer.domElement.toDataURL('image/png'),size:[g.renderer.domElement.width,g.renderer.domElement.height],draw:{...g.renderer.info.render},lost:g.renderer.getContext().isContextLost(),glError:g.renderer.getContext().getError(),camera:g.camera.position.toArray(),quality:g.quality.index};});
 const bytes=Buffer.from(art.png.split(',')[1],'base64'),file=key+'-ball-ramp.png';delete art.png;assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(bytes.readUInt32BE(16),art.size[0]);assert.equal(bytes.readUInt32BE(20),art.size[1]);assert.ok(bytes.length>1000&&art.size[0]>=300&&art.size[1]>=180);assert.equal(art.lost,false);assert.equal(art.glError,0);assert.equal(art.quality,2);
 fs.writeFileSync(path.join(out,file),bytes);proof.image={...art,file,bytes:bytes.length,sha256:sha(bytes)};save();console.log('ACTUAL NATIVE RAMP IMAGE '+key,proof.image);
 proof.bridge=await page.evaluate(()=>window.bridgeMessages);assert.ok(proof.bridge.some(x=>x.via==='port'&&x.data.type==='GAME_READY'));assert.ok(!proof.bridge.some(x=>x.data.type==='GAME_ERROR'));
 await context.close();context=null;save();
}
(async()=>{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
 await run('baseline');await run('candidate');
 const a=report.proof.baseline,b=report.proof.candidate;for(const k of ['time','cp','pos','vel','yaw','ground','grounded','groundY','falls','racers','visible','practice'])assert.deepEqual(a.matched.mid[k],b.matched.mid[k],k);
 for(const k of ['physicalTop','physicalSlope','progress','camera','cameraQuaternion','projection','bean','quality','screen','titleTime'])assert.deepEqual(a.matched.geometry[k],b.matched.geometry[k],k);
 assert.deepEqual(a.complete.finish,b.complete.finish);assert.deepEqual(a.image.size,b.image.size);assert.notEqual(a.image.sha256,b.image.sha256);assert.equal(a.image.quality,b.image.quality);// Geometry and batch counts are exact in the paired source proof.
 // Actual frustum culling may legitimately differ once visible geometry is corrected.
 for(const x of [a,b]){assert.ok(x.image.draw.calls>0&&x.image.draw.triangles>0);}
 report.matchedPair={poseExact:true,cameraExact:true,beanMatricesExact:true,qualityExact:true,draw:{baseline:a.image.draw,candidate:b.image.draw},sourceSupport:a.matched.geometry.physicalTop,oldVisualTop:a.matched.geometry.visualTop,newVisualTop:b.matched.geometry.visualTop,images:[a.image,b.image]};save();
 assert.deepEqual(report.external,[]);assert.deepEqual(report.errors,[]);assert.deepEqual(report.missing,[]);assert.deepEqual(report.failedRequests,[]);assert.deepEqual(report.httpErrors,[]);
 for(const key of Object.keys(pins))assert.equal(report.requests[key+'/index.html'],entries[key].get('index.html').size);
 assert.ok(report.logEvents.every(m=>m.type==='warning'&&m.phase==='visual-readback'&&/^\[\.WebGL-[^\]]+\]GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels(?: \(this message will no longer repeat\))?$/.test(m.text)),JSON.stringify(report.logEvents));
 report.pass=true;save();console.log('FINAL ACTUAL MATCHED NATIVE BALL RAMP PASS');
})().catch(e=>{report.failure=e.stack;save();console.error(e);process.exitCode=1;}).finally(async()=>{clearInterval(partial);save();if(context)try{await context.close();}catch{}if(browser)try{await browser.close();}catch{}server.close();});
