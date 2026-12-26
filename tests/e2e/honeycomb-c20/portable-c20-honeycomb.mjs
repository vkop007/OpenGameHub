import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),dir=path.dirname(fileURLToPath(import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const root=path.resolve(process.env.OGH_HONEYCOMB_ROOT||'apps/web/public/_games/honeycomb-horror/1.0.21');
const sourceManifest=path.resolve(process.env.OGH_HONEYCOMB_MANIFEST||'games/honeycomb-horror/opengamehub.json');
const expectedManifestPath=path.resolve(process.env.OGH_HONEYCOMB_EXPECTED_MANIFEST||path.join(dir,'portable-c20-honeycomb-expected-manifest.json'));
const out=path.resolve(process.env.OGH_HONEYCOMB_REPORT||'honeycomb-c20-native-report.json'),artifactDir=path.dirname(out);
const expectedManifestSha="15165d91c7cf8d3586984e1c85ef54ef15f22150c80b497241fd0af8e10c3729",metadataSha="6307f8b1f433fef00d02a6d8387ee6b293ba8e94809ba85ad2289707c0a65c8a",mainSha="4872e926729e28ce3056bf673c8d6f8ba9d02fbe1e23ac564ba764de428d4f65",locomotionSha="71a3a58b537c9de74355f4db5606b55e0010d1aac2b33c5d094de0bc4a0a55eb",waterSha="779b1b6db9118c1da737c0f3d8c5df67410e9a3381fe193f5cdb6cdd03bb160c",mazeSha="75a9450be70742a23584b188da3015ed3ec61a60b7eb7a39906e618a9c024acf",rigidSha="e6e9a0315bb16ecea4f2fa2ab597ec3bf099148b25900017c13fbca865f39495",pierSha="937314f68da9f0a802cf0074a5e91404587b82d95d5033e711446dea96024c1e",transportSha="d25ed6a432ddb68ae91bb9f2b17990a1bbc5cd9875789425e62a2c0067bbfd00",fflateSha="c133e12baf96c81ef3785e5dbe73adcc21249db2d6c85cca64f1a4452ddb3825";
const meta=fs.readFileSync(sourceManifest),manifestBuffer=fs.readFileSync(expectedManifestPath);
assert.equal(sha(meta),metadataSha);assert.equal(JSON.parse(meta).version,'1.0.21');assert.equal(sha(manifestBuffer),expectedManifestSha);
const rows=JSON.parse(manifestBuffer),expectedPaths=new Set(rows.map(f=>f.path));assert.equal(rows.length,141);assert.equal(expectedPaths.size,rows.length);
const paths=[];function walk(d,r=''){for(const e of fs.readdirSync(d,{withFileTypes:true})){const rel=r?r+'/'+e.name:e.name;assert(!e.isSymbolicLink(),'unexpected symlink '+rel);if(e.isDirectory())walk(path.join(d,e.name),rel);else{assert(e.isFile());paths.push(rel)}}}walk(root);assert.deepEqual(paths.sort(),[...expectedPaths].sort());
let bytes=0;for(const e of rows){assert(!path.isAbsolute(e.path)&&!e.path.split('/').includes('..'));const b=fs.readFileSync(path.join(root,e.path));assert.equal(b.length,e.bytes,'file bytes '+e.path);assert.equal(sha(b),e.sha256,'file SHA '+e.path);bytes+=b.length}assert.equal(bytes,48248457);
const main=fs.readFileSync(path.join(root,'src/main.js'),'utf8');assert.equal(sha(main),mainSha);assert.equal(sha(fs.readFileSync(path.join(root,'src/locomotion.js'))),locomotionSha);
const inherited={'src/water.js':waterSha,'src/maze.js':mazeSha,'src/rigid-door.js':rigidSha,'src/pier-deck.js':pierSha,'src/glb-transport.js':transportSha,'vendor/fflate-gunzip.min.mjs':fflateSha};
for(const [p,h] of Object.entries(inherited))assert.equal(sha(fs.readFileSync(path.join(root,p))),h,p+' inherited exact 1.0.20');
const modelExpect={"horror_girl": {"path": "assets/models/horror_girl/horror_girl.glb.gz", "rawBytes": 2315040, "rawSHA256": "34d05c86f4de3321a94f0fcf9c6fe8d58ead16d6587df9d883d19d7d94dd5c8c", "packedBytes": 1114246, "packedSHA256": "9ed925c1a88f37bd8b4f09eb9792f41ffed166475cd753578fb8a28347726a34", "meshes": 20, "skinned": 20, "triangles": 76500, "animationCount": 10, "clipNames": ["01_Idle", "02_Breathing", "03_Head_Looking_Around", "04_Walking_Crawling", "05_Fast_Movement_Chasing", "06_Turning_Around", "07_Searching", "08_Attack", "09_Grab_Kill", "10_Door_Opening"], "embeddedImages": []}, "crawling_creature": {"path": "assets/models/crawling_creature/crawling_creature.glb.gz", "rawBytes": 2814176, "rawSHA256": "caf08b05a4bfa13deaaa5d021c894466c802ae4da3b967958446f02b7a47d001", "packedBytes": 1929960, "packedSHA256": "040c947ff967263fe54bdee53a53054a9ddc9c0291746516704fa6ea542aa247", "meshes": 2, "skinned": 1, "triangles": 36960, "animationCount": 10, "clipNames": ["01_Idle", "02_Breathing", "03_Head_Looking_Around", "04_Walking_Crawling", "05_Fast_Movement_Chasing", "06_Turning_Around", "07_Searching", "08_Attack", "09_Grab_Kill", "10_Door_Opening"], "embeddedImages": ["362dadc2f2cab9770415170b6501425e3871e8a2da6cc46c8b77a900efc79495", "51dd24349290c7ac96be701f446083bd7f16d168f04ccd8c8e11dbb89bbfbb45", "5f0a0144703abdf2112aef8db985dfbe68deb2ab2ac8110580e6bb3116c758b7"]}, "the_butcher": {"path": "assets/models/the_butcher/the_butcher.glb.gz", "rawBytes": 2008820, "rawSHA256": "7cb1009dbf0cbe441bccb6b3e32e8f4bd7d0b89bb01dbb962f8ddcee208d2c73", "packedBytes": 1027063, "packedSHA256": "8fb4fdb9bcef01d152913c52f423e2cf3da5b9b9557cb1adbd0efa7bd363ae3d", "meshes": 14, "skinned": 7, "triangles": 40120, "animationCount": 8, "clipNames": ["01_Idle", "02_Patrol_Walk", "03_Chase_Run", "04_Heavy_Slash", "05_Door_Breach", "06_Searching_LookAround", "07_Grab_Kill", "08_Stun_Stagger"], "embeddedImages": []}, "the_nurse": {"path": "assets/models/the_nurse/the_nurse.glb.gz", "rawBytes": 1195052, "rawSHA256": "77cf2c2f1cdef0d5e55624aed643eaea0f9bdf3ab636d850456f26ef96d3b350", "packedBytes": 708944, "packedSHA256": "b4f67062897dc283db518d66c65459d2078c7dbf55b4c79f1ccbdd4fef594c15", "meshes": 15, "skinned": 9, "triangles": 34316, "animationCount": 8, "clipNames": ["Nurse_01_Hover_Idle", "Nurse_02_Floating_Glide", "Nurse_03_Blink_Charge", "Nurse_04_Blink_Lunge_Slash", "Nurse_05_Fatigue_Gasp", "Nurse_06_Door_Open", "Nurse_07_Searching_Scan", "Nurse_08_Grab_Kill"], "embeddedImages": []}};
const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/manifest.json')));
for(const [id,e] of Object.entries(modelExpect)){
 const spec=manifest.models[id];assert.equal(spec.path,e.path);assert.equal(spec.transport.encoding,'gzip');
 for(const k of ['rawBytes','rawSHA256','packedBytes','packedSHA256'])assert.equal(spec.transport[k],e[k]);
 const pack=fs.readFileSync(path.join(root,e.path)),raw=gunzipSync(pack);
 assert.equal(pack.length,e.packedBytes);assert.equal(sha(pack),e.packedSHA256);assert.equal(raw.length,e.rawBytes);assert.equal(sha(raw),e.rawSHA256);
 assert.ok(!expectedPaths.has(e.path.replace(/\.gz$/,'')),'duplicate raw source');
}
const original="const spawnPos = entryFrame.center.clone().addScaledVector(entryFrame.normal, 7.6);\n  spawnPos.y = 1.7;\n  const spawnYaw = Math.atan2(entryFrame.normal.x, entryFrame.normal.z);",replacement="const fixtureSealed = [0,1,2,3,4,5].filter(i=>!entranceRoom.doors.has(i));\n  const fixtureStationFace = entranceRoom.doors.has(3)?fixtureSealed[0]:3;\n  const fixtureWall = getDoorWorldFrame(entranceRoom,fixtureSealed.find(i=>i!==fixtureStationFace));\n  const spawnPos = fixtureWall.center.clone().addScaledVector(fixtureWall.normal,-(WALL_THICKNESS*.5+.12+.42));\n  spawnPos.y = 1.7;\n  const spawnYaw = Math.atan2(-fixtureWall.normal.x,-fixtureWall.normal.z);";
assert.equal(main.split(original).length,2);const scenario=main.replace(original,replacement),scenarioSha=sha(scenario);assert.equal(scenario.replace(replacement,original),main,'literal initial spawn/facing only');
fs.mkdirSync(artifactDir,{recursive:true});
const report={pass:false,testedVersion:'1.0.21',mode:'Exact full native runtime with only authored initial spawn/facing at real entrance sealed nonfacility wall; actual Start and trusted Shift+W blocked, S away, F/C/M/R actions. No post-start state mutation or extra renderer. Native exact four character transport retained; no acoustic playback claim.',publishedProof:{files:rows.length,bytes,allPathBytesShaExact:true,expectedManifestSha,metadataSha,mainSha,locomotionSha,inherited,allFourExactRawPackedHashes:true},scenario:{initialSpawnFacingOnly:true,scenarioSha,servedPatchCount:0},core:{phases:[],checks:[],nativeFrames:[],observations:[]},errors:[],warnings:[],remote:[],failed:[],missing:[],statuses:[],requests:{},http:{core:[]},date:new Date().toISOString()};
const save=()=>fs.writeFileSync(out,JSON.stringify(report,null,2));save();
if(process.argv.includes('--validate-only')){report.validateOnly=true;save();console.log('VALIDATE ONLY exact adapter + original four raw/packed SHA + unchanged 1.0.20 source + controlled initial scenario SHA',rows.length,bytes);process.exit(0)}
const pw=require(process.env.OGH_PLAYWRIGHT_MODULE||'playwright');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.gz':'application/gzip','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.hdr':'application/octet-stream','.bin':'application/octet-stream'};
const coreWrapper='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;overflow:hidden;width:100%;height:100%}iframe{width:100%;height:100%;display:block;border:0}</style><script>window.messages=[];const ns="opengamehub:bridge:v1";window.addEventListener("message",e=>{if(e.source===document.getElementById("game")?.contentWindow&&e.data?.namespace===ns)window.messages.push(e.data)});function boot(){const f=document.getElementById("game"),c=new MessageChannel();window.port=c.port1;port.onmessage=e=>{if(e.data?.namespace===ns)window.messages.push(e.data)};port.start();f.contentWindow.postMessage({namespace:ns,type:"BRIDGE_INIT"},"*",[c.port2])}</script><iframe id="game" sandbox="allow-scripts allow-pointer-lock" src="/exact/index.html?bench=1" onload="boot()"></iframe>';
function headers(res,type,len){res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Cross-Origin-Resource-Policy','cross-origin');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','public, max-age=31536000, immutable');res.setHeader('Content-Type',type);res.setHeader('Content-Length',len)}
function body(res,data,type){const b=Buffer.isBuffer(data)?data:Buffer.from(data);headers(res,type,b.length);res.end(b)}
const server=http.createServer((req,res)=>{try{
 const url=new URL(req.url,'http://127.0.0.1'),p=url.pathname;if(p==='/favicon.ico'){res.writeHead(204);res.end();return}
 if(p==='/core-wrapper.html')return body(res,coreWrapper,mime['.html']);
 if(!p.startsWith('/exact/')){report.missing.push(req.url);res.writeHead(404);res.end();return}
 const rel=decodeURIComponent(p.slice('/exact/'.length)),file=path.resolve(root,rel);
 if(!expectedPaths.has(rel)||!file.startsWith(root+path.sep)||!fs.statSync(file).isFile()){report.missing.push(req.url);res.writeHead(404);res.end();return}
 report.requests[rel]=(report.requests[rel]||0)+1;headers(res,mime[path.extname(file)]||'application/octet-stream',fs.statSync(file).size);fs.createReadStream(file).pipe(res);
}catch(e){report.missing.push([req.url,String(e)]);res.writeHead(404);res.end()}});
const persist=setInterval(save,5000);persist.unref();const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
const base='http://127.0.0.1:'+server.address().port;
let browser;
const checks=report.core.checks;
function check(label,pass,data){checks.push({label,pass:!!pass,observed:data});save();console.log(pass?'PASS':'FAIL',label);assert.ok(pass,label)}
const httpBodies={core:[]};
const modelPaths=new Map(Object.entries(modelExpect).map(([id,e])=>['/exact/'+e.path,id]));
function strictHttp(x){return x.status===200&&x.cors==='*'&&x.corp==='cross-origin'&&x.nosniff==='nosniff'&&x.cache==='public, max-age=31536000, immutable'}
function exactModelsHttp(phase){
 const records=report.http[phase].filter(x=>x.id);
 return records.length===4&&Object.entries(modelExpect).every(([id,e])=>records.some(x=>x.id===id&&strictHttp(x)&&x.type==='application/gzip'&&x.encoding===null&&x.bodySHA===e.packedSHA256&&x.bodyBytes===e.packedBytes));
}
function exactModelRow(id,r,mode){
 const e=modelExpect[id];return r?.mode===mode&&r.shaVerified===true&&r.rawSHA256===e.rawSHA256&&r.outputBytes===e.rawBytes&&r.receivedBytes===e.packedBytes&&r.contentType==='application/gzip'&&r.contentEncoding===null&&r.meshes===e.meshes&&r.skinned===e.skinned&&r.triangles===e.triangles&&r.animationCount===e.animationCount&&r.packedBufferBytes===(mode==='fflate-gzip'?e.packedBytes:0)
}
async function register(page,phase){
 await page.route('**/*',async r=>{const u=r.request().url();
  if(u===base+'/exact/src/main.js?v=45'){
    const response=await r.fetch(),raw=await response.body(),h=response.headers();
    assert.equal(response.status(),200);assert.equal(sha(raw),mainSha);assert.equal(h['access-control-allow-origin'],'*');assert.equal(h['cross-origin-resource-policy'],'cross-origin');assert.equal(h['x-content-type-options'],'nosniff');assert.equal(h['cache-control'],'public, max-age=31536000, immutable');
    report.scenario.servedPatchCount++;report.scenario.originalHttpProof={sha256:sha(raw),bytes:raw.length,status:response.status(),headers:{cors:h['access-control-allow-origin'],corp:h['cross-origin-resource-policy'],nosniff:h['x-content-type-options'],cache:h['cache-control']}};save();
    return r.fulfill({response,body:scenario,headers:{...h,'content-length':String(Buffer.byteLength(scenario))}});
  }
  if(u.startsWith(base+'/')||u==='about:blank'||u.startsWith('blob:')||u.startsWith('data:'))return r.continue();report.remote.push([phase,u]);save();return r.abort()});
 page.on('console',m=>{const msg=m.text();if(phase==='core'&&msg.startsWith('__C20_PHASE__')){report.core.phases.push(JSON.parse(msg.slice('__C20_PHASE__'.length)));save();return}if(m.type()==='error')report.errors.push([phase,msg]);if(m.type()==='warning')report.warnings.push([phase,msg])});
 page.on('pageerror',e=>report.errors.push([phase,e.message]));page.on('requestfailed',r=>report.failed.push([phase,r.url(),r.failure()]));
 page.on('response',r=>{
  if(r.status()>=400)report.statuses.push([phase,r.url(),r.status()]);
  const u=new URL(r.url()),id=modelPaths.get(u.pathname),testSrc=u.pathname==='/exact/src/main.js'||u.pathname.includes('/fflate-gunzip.min.mjs')||u.pathname==='/exact/src/glb-transport.js'||u.pathname==='/exact/src/water.js'||u.pathname==='/exact/src/maze.js'||u.pathname==='/exact/src/pier-deck.js';
  if(!id&&!testSrc)return;
  const h=r.headers(),entry={id:id||null,url:u.pathname+u.search,status:r.status(),cors:h['access-control-allow-origin'],corp:h['cross-origin-resource-policy'],nosniff:h['x-content-type-options'],cache:h['cache-control'],type:h['content-type'],encoding:h['content-encoding']||null};
  report.http[phase].push(entry);save();
  if(id||u.pathname==='/exact/src/main.js'||u.pathname.includes('/fflate-gunzip.min.mjs')||u.pathname==='/exact/src/glb-transport.js')httpBodies[phase].push(r.body().then(b=>{entry.bodySHA=sha(b);entry.bodyBytes=b.length;save()}).catch(e=>{entry.bodyError=String(e);save()}));
 });
}

try{
 browser=await pw.chromium.launch({...(process.env.OGH_CHROMIUM_EXECUTABLE?{executablePath:process.env.OGH_CHROMIUM_EXECUTABLE}:{}),headless:true,timeout:45000,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});report.browserVersion=browser.version();save();
 const page=await browser.newPage({viewport:{width:320,height:180},deviceScaleFactor:1});await register(page,'core');
 await page.addInitScript(()=>{
  let last='';function observe(){const p=document.querySelector('#boot-loading'),btn=document.querySelector('#start-btn');if(!p||!btn)return;const s=JSON.stringify({phase:p.dataset.phase,completed:+p.dataset.completed,total:+p.dataset.total,ready:window.__READY===true,failed:window.__BOOT_FAILED===true,disabled:btn.disabled});if(s!==last){last=s;console.info('__C20_PHASE__'+s)}}new MutationObserver(observe).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-phase','data-completed','data-total','disabled']});document.addEventListener('DOMContentLoaded',observe);
  const old=HTMLCanvasElement.prototype.getContext,contexts=new Set();HTMLCanvasElement.prototype.getContext=function(type,...args){const c=old.call(this,type,...args);if(type==='webgl2'&&c)contexts.add(c);return c};window.__QA_GL=()=>[...contexts].filter(c=>c.canvas.isConnected).map(c=>{const ext=c.getExtension('WEBGL_debug_renderer_info');return{renderer:ext?c.getParameter(ext.UNMASKED_RENDERER_WEBGL):c.getParameter(c.RENDERER),width:c.drawingBufferWidth,height:c.drawingBufferHeight,error:c.getError(),lost:c.isContextLost()}});
  const native=window.requestAnimationFrame.bind(window),queue=new Map();let serial=0;window.requestAnimationFrame=fn=>{const id=++serial;queue.set(id,fn);return id};window.cancelAnimationFrame=id=>queue.delete(id);window.__QA_STEP=()=>new Promise((resolve,reject)=>native(stamp=>{try{const jobs=[...queue.values()];queue.clear();for(const fn of jobs)fn(stamp);resolve({timestamp:stamp,count:jobs.length})}catch(e){reject(e)}}));
 });
 const start=Date.now();await page.goto(base+'/core-wrapper.html',{timeout:35000});const f=await(await page.locator('#game').elementHandle()).contentFrame();
 await f.waitForFunction(()=>window.__READY===true||window.__BOOT_FAILED===true,null,{timeout:180000,polling:100});
 report.core.readyMs=Date.now()-start;report.core.ready=await f.evaluate(()=>({ready:window.__READY,failed:window.__BOOT_FAILED,origin:self.origin,stats:window.__MAZE_STATS,fallbacks:window.__FALLBACKS,pbr:window.__BENCH_PBR_PACK?.(),rigid:window.__BENCH_RIGID_DOORS?.(),transport:window.__BENCH_CHARACTER_TRANSPORT?.(),transports:window.__BENCH_CHARACTER_TRANSPORTS?.(),compression:typeof DecompressionStream,pier:window.__BENCH_PIER_DECK?.(),actors:window.__AI_DIRECTOR?.getDebugState().monsters,pos:window.__PLAYER?.pos.toArray(),gl:window.__QA_GL?.()}));await page.waitForFunction(()=>window.messages?.some(x=>x.type==='GAME_READY'||x.type==='GAME_ERROR'),null,{timeout:10000,polling:100});report.core.bridge=await page.evaluate(()=>window.messages);await Promise.all(httpBodies.core);save();
 const r=report.core.ready,rigidReport=r.rigid;
 check('actual exact controlled initial strict opaque READY, original actors/RG8/41-room graph',r.ready&&!r.failed&&r.origin==='null'&&r.stats?.roomCount===41&&r.stats?.allRoomsHave4Doors&&r.fallbacks?.length===0&&r.pbr?.length===4&&r.pbr.every(x=>x.packed)&&r.transport?.shaVerified&&report.core.bridge.some(x=>x.type==='GAME_READY')&&!report.core.bridge.some(x=>x.type==='GAME_ERROR'),r);
 check('actual original four native gzip SHA-verified geometry/skin/animation reports and stable Girl getter',r.compression==='function'&&Object.keys(r.transports||{}).length===4&&Object.entries(modelExpect).every(([id,e])=>exactModelRow(id,r.transports[id],'native-gzip'))&&JSON.stringify(r.transport)===JSON.stringify(r.transports.horror_girl),r.transports);
 check('all original four real actors registered',JSON.stringify((r.actors||[]).map(x=>x.name).sort())===JSON.stringify(['CrawlingCreature','HorrorGirl','TheButcher','TheNurse'].sort()),r.actors);
 check('actual C19 original source deck material remains selected',r.pier?.selected&&r.pier.vertices===24&&r.pier.triangles===12&&r.pier.sharedArm&&r.pier.maps.length===3&&r.pier.maps.every(x=>x.width===1024&&x.height===1024)&&r.pier.maps[0].colorSpace==='srgb'&&r.pier.maps.slice(1).every(x=>x.colorSpace===''),r.pier);
 check('original C13 rigid optimization preserved',rigidReport?.merged&&rigidReport.sourceMeshes===89&&rigidReport.mergedMeshes===8&&rigidReport.sourceTriangles===17428&&rigidReport.mergedTriangles===17428,rigidReport);
 const fixture=await f.evaluate(async()=>{
  const m=await import('/exact/src/maze.js?v=29'),director=window.__AI_DIRECTOR,room=director.mazeGraph.rooms.get(m.ENTRANCE_KEY),sealed=[0,1,2,3,4,5].filter(i=>!room.doors.has(i)),station=room.doors.has(3)?sealed[0]:3,face=sealed.find(i=>i!==station),frame=m.getDoorWorldFrame(room,face);
  const pos=frame.center.clone().addScaledVector(frame.normal,-(m.WALL_THICKNESS*.5+.12+.42)).setY(1.7),probe=pos.clone().addScaledVector(frame.normal,.34);m.resolvePlayerCollisions(probe,.42,director.colliders);
  return {sealed,station,face,expected:pos.toArray(),normal:frame.normal.toArray(),yaw:Math.atan2(-frame.normal.x,-frame.normal.z),probe:probe.toArray(),room:m.findRoomAt(pos.x,pos.z,director.mazeGraph)?.key};
 });
 report.core.fixture=fixture;save();
 check('exact original HTTP main initial spawn/facing-only, actual sealed nonfacility entrance wall and real collision contact',report.scenario.servedPatchCount===1&&fixture.sealed.length===2&&fixture.sealed.includes(fixture.face)&&fixture.face!==fixture.station&&fixture.room==='11,2'&&Math.hypot(r.pos[0]-fixture.expected[0],r.pos[2]-fixture.expected[2])<1e-5&&Math.abs(r.pos[1]-1.7)<.02&&Math.hypot(fixture.probe[0]-fixture.expected[0],fixture.probe[2]-fixture.expected[2])<1e-6,{fixture,pos:r.pos,scenario:report.scenario});
 check('native WebGL2 healthy real 320x180 drawing buffer',r.gl?.length===1&&r.gl[0].width===320&&r.gl[0].height===180&&r.gl[0].error===0&&!r.gl[0].lost,r.gl);
 check('actual boot asset progress 19 prepared groups',report.core.phases.some(p=>p.phase==='assets'&&p.completed===19&&p.total===19),report.core.phases);
 const read=async()=>{const v=await f.evaluate(()=>({pointer:!!document.pointerLockElement,overlay:getComputedStyle(document.querySelector('#overlay')).display,pos:window.__PLAYER.pos.toArray(),yaw:window.__PLAYER.yaw,bobPhase:window.__PLAYER.bobPhase,stepTimer:window.__PLAYER.stepTimer,noise:window.__BENCH_NOISE_STATE?.(),noiseHUD:document.querySelector('#hud-noise').textContent,health:window.__PLAYER.health,oxygen:window.__PLAYER.oxygen,wet:window.__PLAYER.wasInWater,stance:document.querySelector('#hud-stance').textContent,zone:document.querySelector('#hud-zone').textContent,warning:getComputedStyle(document.querySelector('#water-warning')).display,light:document.querySelector('#hud-light').textContent,map:getComputedStyle(document.querySelector('#minimap-wrap')).display,actors:window.__AI_DIRECTOR?.getDebugState().monsters,gl:window.__QA_GL?.()}));report.core.observations.push(v);save();assert.ok(v.gl?.length===1&&v.gl[0].error===0&&!v.gl[0].lost,'real native GL healthy at each observation');return v};
 async function step(){await sleep(275);const v=await f.evaluate(()=>window.__QA_STEP());const previous=report.core.nativeFrames.at(-1);assert.ok(v.count>0&&(!previous||v.timestamp>previous.timestamp));report.core.nativeFrames.push(v);save();return read()}
 const rect=await f.locator('#start-btn').boundingBox();assert.ok(rect);await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);await f.waitForFunction(()=>!!document.pointerLockElement&&document.querySelector('#overlay').style.display==='none',null,{timeout:10000,polling:100});
 let a=await read();check('real Start/pointer lock at legal sealed entrance contact',a.pointer&&a.overlay==='none'&&!a.wet&&a.health===100&&a.oxygen===100&&Math.abs(a.yaw-fixture.yaw)<1e-5,a);
 a=await step();const idle=a;check('actual idle native frame, original Quiet and gait timer ready',a.zone==='Entrance Chamber (11,2)'&&a.stance==='Standing'&&a.stepTimer===0&&a.noise?.latest===null&&a.noiseHUD==='Quiet',a);
 const blocked=[];await page.keyboard.down('Shift');await page.keyboard.down('w');
 try{for(let i=0;i<8;i++){a=await step();blocked.push(a);}}finally{await page.keyboard.up('w');await page.keyboard.up('Shift')}
 const horizontal=(x,y)=>Math.hypot(x.pos[0]-y.pos[0],x.pos[2]-y.pos[2]);
 const maxBlocked=Math.max(...blocked.map(x=>horizontal(x,idle))),phaseDelta=a.bobPhase-idle.bobPhase;
 check('eight true native Shift+W blocked frames: no phantom logical footstep, step timer or walking bob',blocked.length===8&&maxBlocked<1e-6&&blocked.every(x=>x.stance==='Sprinting'&&x.stepTimer===0&&x.noise?.latest===null&&x.noiseHUD==='Quiet'&&!x.wet&&x.health===100&&x.oxygen===100&&x.actors?.length===4)&&Math.abs(phaseDelta-8*.05*1.6)<.025,{blockedFrames:blocked.length,maxBlocked,phaseDelta,observations:blocked});
 const last=a;await page.keyboard.down('s');try{a=await step()}finally{await page.keyboard.up('s')}
 const away=horizontal(a,last),outwardDot=(a.pos[0]-last.pos[0])*fixture.normal[0]+(a.pos[2]-last.pos[2])*fixture.normal[2];
 check('real S away walks from wall: original real Footsteps and NoiseField walk event, full gait timer and phase',Math.abs(away-.22)<.015&&outwardDot<-.20&&a.stance==='Standing'&&a.noise?.latest?.kind==='walk'&&a.noise.latest.roomKey==='11,2'&&a.noise.latest.id===1&&a.noiseHUD==='Footsteps'&&Math.abs(a.stepTimer-.48)<1e-6&&Math.abs(a.bobPhase-last.bobPhase-.425)<.025&&!a.wet&&a.health===100&&a.oxygen===100,{away,outwardDot,before:last,after:a});
 await page.keyboard.press('f');a=await read();check('real F flashlight off',a.light==='OFF',a);await page.keyboard.press('f');a=await read();check('real F on',a.light==='ON',a);
 await page.keyboard.press('c');a=await read();check('real C crouch',a.stance==='Crouched',a);
 await page.keyboard.press('m');a=await read();check('real M map open',a.map==='block',a);await page.keyboard.press('m');a=await read();check('real M map closed',a.map==='none',a);
 await page.keyboard.press('r');a=await read();check('real R returns controlled initial state without changing intended controls',Math.hypot(a.pos[0]-r.pos[0],a.pos[2]-r.pos[2])<1e-5&&a.stance==='Standing'&&a.health===100&&a.oxygen===100&&a.bobPhase===0&&a.stepTimer===0&&a.noise?.latest===null,a);
 check('actual exact four local compressed HTTP payloads, pinned original HTTP main and controlled initial-only body, native decoder no fflate request',exactModelsHttp('core')&&report.http.core.some(x=>x.url.includes('/src/main.js?v=45')&&strictHttp(x)&&x.bodySHA===scenarioSha)&&report.http.core.some(x=>x.url.includes('/src/glb-transport.js')&&strictHttp(x)&&x.bodySHA===transportSha)&&report.http.core.some(x=>x.url.includes('/src/water.js')&&strictHttp(x))&&!report.http.core.some(x=>x.url.includes('fflate-gunzip.min.mjs')),report.http.core);
 check('no remote/missing/HTTP/JS/console errors or warnings in actual native core',!report.remote.length&&!report.missing.length&&!report.failed.length&&!report.statuses.length&&!report.errors.length&&!report.warnings.length,{errors:report.errors,warnings:report.warnings,remote:report.remote,missing:report.missing,failed:report.failed,statuses:report.statuses});
 report.core.pass=checks.every(x=>x.pass);report.pass=report.core.pass;save();await page.close();
}catch(e){report.error=String(e.stack||e);save();console.error(e);process.exitCode=1}
finally{clearInterval(persist);save();if(browser)await browser.close();await new Promise(r=>server.close(r))}
