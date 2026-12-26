import {createRequire} from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const sha=b=>createHash('sha256').update(b).digest('hex');
const root=path.resolve(process.env.OGH_HONEYCOMB_ROOT||'apps/web/public/_games/honeycomb-horror/1.0.14');
const sourceManifest=path.resolve(process.env.OGH_HONEYCOMB_MANIFEST||'games/honeycomb-horror/opengamehub.json');
const expectedManifestPath=path.resolve(process.env.OGH_HONEYCOMB_EXPECTED_MANIFEST||path.join(path.dirname(fileURLToPath(import.meta.url)),'portable-c14-honeycomb-expected-manifest.json'));
const out=path.resolve(process.env.OGH_HONEYCOMB_REPORT||'honeycomb-c14-native-report.json');
const expectedManifestSha='5292e6472d60517dc45c39907f1b10d8012f59b1003cf543bdc90bc7fea91964',expectedMetadataSha='42f8b4785f88d333f314f6ea046bb2e7a914d2a46dd23070ff38b54044d22962',expectedMainSha='e0c51de331ffb6f1a01c7fa155a0018b80a582106c0b92487054abde378772ad',expectedWaterSha='1f39f666031f97cae4eff18f406153cf0376dddfad4deed23b58c3cc3212b11c',expectedRigidSha='e6e9a0315bb16ecea4f2fa2ab597ec3bf099148b25900017c13fbca865f39495';
const metadata=fs.readFileSync(sourceManifest),manifestBuffer=fs.readFileSync(expectedManifestPath);
assert.equal(sha(metadata),expectedMetadataSha,'exact source metadata differs');assert.equal(JSON.parse(metadata).version,'1.0.14');
assert.equal(sha(manifestBuffer),expectedManifestSha,'exact pinned adapter manifest differs');
const files=JSON.parse(manifestBuffer),expectedPaths=new Set(files.map(f=>f.path));assert.equal(files.length,132);assert.equal(expectedPaths.size,files.length);
const actualPaths=[];function walk(d,r=''){for(const e of fs.readdirSync(d,{withFileTypes:true})){const rel=r?r+'/'+e.name:e.name;assert(!e.isSymbolicLink(),'unexpected symbolic link '+rel);if(e.isDirectory())walk(path.join(d,e.name),rel);else{assert(e.isFile());actualPaths.push(rel)}}}
walk(root);assert.deepEqual(actualPaths.sort(),[...expectedPaths].sort(),'actual adapter paths differ');
let bytes=0;for(const e of files){assert(!path.isAbsolute(e.path)&&!e.path.split('/').includes('..'));const b=fs.readFileSync(path.join(root,e.path));assert.equal(b.length,e.bytes,'file bytes '+e.path);assert.equal(sha(b),e.sha256,'file SHA '+e.path);bytes+=b.length}
assert.equal(bytes,50010045);
const main=fs.readFileSync(path.join(root,'src/main.js'),'utf8'),water=fs.readFileSync(path.join(root,'src/water.js')),rigid=fs.readFileSync(path.join(root,'src/rigid-door.js'));
assert.equal(sha(main),expectedMainSha);assert.equal(sha(water),expectedWaterSha);assert.equal(sha(rigid),expectedRigidSha);assert.match(water.toString(),/basinCenter = new THREE.Vector3\(-12.0, 0.0, 4.0\)/);
const original='const spawnPos = entryFrame.center.clone().addScaledVector(entryFrame.normal, 7.6);\n  spawnPos.y = 1.7;\n  const spawnYaw = Math.atan2(entryFrame.normal.x, entryFrame.normal.z);';
assert.equal(main.split(original).length,2,'exact authored initial state changed');
const replacement=`// Diagnostic-only authored initial position 2cm into the actual north shoreline, original play state thereafter.
  const shoreAngle=-Math.PI/2, shoreOrganic=1+.055*Math.sin(shoreAngle*3+.5)+.035*Math.cos(shoreAngle*5-.7);
  const shoreZ=waterSys.basinCenter.z-Math.abs(Math.sin(shoreAngle))*waterSys.basinRadiusZ*shoreOrganic;
  const spawnPos = new THREE.Vector3(waterSys.basinCenter.x,1.7,shoreZ+.02);
  const spawnYaw = 0;`;
const scenario=main.replace(original,replacement),scenarioSha=sha(scenario);
assert.equal(scenario.replace(replacement,original),main,'test scenario changes more than initial position/facing');
const shoreAngle=-Math.PI/2,shoreZ=4-66*(1+.055*Math.sin(shoreAngle*3+.5)+.035*Math.cos(shoreAngle*5-.7));
fs.mkdirSync(path.dirname(out),{recursive:true});
const report={pass:false,mode:'Actual complete exact 1.0.14 production adapter with diagnostic-only initial position/facing at actual north shoreline. All paths/sizes/SHA pinned, exact main fetched then response changes only initial authored spawn/facing; no post-start state mutation or extra game/render/input injection, real native RAF/input, no mobile claim.',testedVersion:'1.0.14',publishedProof:{files:files.length,bytes,expectedManifestSha,expectedMetadataSha,allPathBytesShaExact:true,mainSha:expectedMainSha,waterSha:expectedWaterSha,rigidSha:expectedRigidSha},scenario:{initialSpawnOnly:true,scenarioSha,shoreZ,expectedInitial:[-12,1.7,shoreZ+.02],servedPatchCount:0},phases:[],checks:[],nativeFrames:[],requests:{},errors:[],warnings:[],remote:[],failed:[],missing:[],statuses:[],date:new Date().toISOString()};
const save=()=>fs.writeFileSync(out,JSON.stringify(report,null,2));save();
if(process.argv.includes('--validate-only')){report.validateOnly=true;save();console.log('VALIDATE ONLY: exact pinned production adapter files',files.length,bytes,'scenario',scenarioSha);process.exit(0)}
const pw=require(process.env.OGH_PLAYWRIGHT_MODULE||'playwright');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.gz':'application/gzip','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.hdr':'application/octet-stream','.bin':'application/octet-stream'};
const wrapper='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;overflow:hidden;width:100%;height:100%}iframe{width:100%;height:100%;display:block;border:0}</style><script>window.messages=[];const ns="opengamehub:bridge:v1";window.addEventListener("message",e=>{if(e.source===document.getElementById("game")?.contentWindow&&e.data?.namespace===ns)window.messages.push(e.data)});function boot(){const f=document.getElementById("game"),c=new MessageChannel();window.port=c.port1;port.onmessage=e=>{if(e.data?.namespace===ns)window.messages.push(e.data)};port.start();f.contentWindow.postMessage({namespace:ns,type:"BRIDGE_INIT"},"*",[c.port2])}</script><iframe id="game" sandbox="allow-scripts allow-pointer-lock" src="/index.html?bench=1" onload="boot()"></iframe>';
const server=http.createServer((req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/favicon.ico'){res.writeHead(204);res.end();return}
  if(url.pathname==='/wrapper.html'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(wrapper);return}
  const rel=decodeURIComponent(url.pathname).replace(/^\/+/,''),file=path.resolve(root,rel);
  if(!expectedPaths.has(rel)||!file.startsWith(root+path.sep)||!fs.statSync(file).isFile()){report.missing.push(req.url);res.writeHead(404);res.end();return}
  const size=fs.statSync(file).size;report.requests[rel]=(report.requests[rel]||0)+1;
  res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Cross-Origin-Resource-Policy','cross-origin');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','public, max-age=31536000, immutable');res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.setHeader('Content-Length',size);
  fs.createReadStream(file).pipe(res);
 }catch(e){report.missing.push([req.url,String(e)]);res.writeHead(404);res.end()}
});
const persist=setInterval(save,5000);persist.unref();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
const base='http://127.0.0.1:'+server.address().port;
let browser;
const checks=report.checks;
function check(label,pass,observed){checks.push({label,pass:!!pass,observed});save();console.log(pass?'PASS':'FAIL',label,JSON.stringify(observed));assert.ok(pass,label)}
try{
 browser=await pw.chromium.launch({...(process.env.OGH_CHROMIUM_EXECUTABLE?{executablePath:process.env.OGH_CHROMIUM_EXECUTABLE}:{}),headless:true,timeout:45000,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 report.browserVersion=browser.version();save();
 const page=await browser.newPage({viewport:{width:320,height:180},deviceScaleFactor:1});
 await page.addInitScript(()=>{
   let last='';function observe(){const panel=document.querySelector('#boot-loading'),btn=document.querySelector('#start-btn');if(!panel||!btn)return;const snap={phase:panel.dataset.phase,completed:+panel.dataset.completed,total:+panel.dataset.total,ready:window.__READY===true,failed:window.__BOOT_FAILED===true,disabled:btn.disabled};const s=JSON.stringify(snap);if(s!==last){last=s;console.info('__C14_PHASE__'+s)}}new MutationObserver(observe).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-phase','data-completed','data-total','disabled']});document.addEventListener('DOMContentLoaded',observe);
   const getContext=HTMLCanvasElement.prototype.getContext,contexts=new Set();
   HTMLCanvasElement.prototype.getContext=function(type,...args){const c=getContext.call(this,type,...args);if(type==='webgl2'&&c)contexts.add(c);return c};
   window.__QA_GL=()=>[...contexts].filter(c=>c.canvas.isConnected).map(c=>{const ext=c.getExtension('WEBGL_debug_renderer_info');return{renderer:ext?c.getParameter(ext.UNMASKED_RENDERER_WEBGL):c.getParameter(c.RENDERER),version:c.getParameter(c.VERSION),width:c.drawingBufferWidth,height:c.drawingBufferHeight,error:c.getError(),lost:c.isContextLost()}});
   const native=window.requestAnimationFrame.bind(window);let serial=0;const queue=new Map();window.requestAnimationFrame=fn=>{const id=++serial;queue.set(id,fn);return id};window.cancelAnimationFrame=id=>queue.delete(id);
   window.__QA_NATIVE_STEP=()=>new Promise((resolve,reject)=>native(timestamp=>{try{const jobs=[...queue.values()];queue.clear();for(const fn of jobs)fn(timestamp);resolve({timestamp,count:jobs.length})}catch(e){reject(e)}}));
 });
 await page.route('**/*',async route=>{
   const u=route.request().url();
   if(u===base+'/src/main.js?v=40'){
    const response=await route.fetch(),originalBody=await response.body(),headers=response.headers();
    assert.equal(response.status(),200);assert.equal(sha(originalBody),expectedMainSha,'intercepted original exact HTTP bytes differ');assert.equal(headers['access-control-allow-origin'],'*');assert.equal(headers['cross-origin-resource-policy'],'cross-origin');assert.equal(headers['x-content-type-options'],'nosniff');assert.equal(headers['cache-control'],'public, max-age=31536000, immutable');
    report.scenario.servedPatchCount++;report.scenario.originalHttpProof={sha256:sha(originalBody),bytes:originalBody.length,status:response.status(),headers:{cors:headers['access-control-allow-origin'],corp:headers['cross-origin-resource-policy'],nosniff:headers['x-content-type-options'],cache:headers['cache-control']}};save();
    return route.fulfill({response,body:scenario,headers:{...headers,'content-length':String(Buffer.byteLength(scenario))}});
   }
   if(u.startsWith(base+'/')||u==='about:blank'||u.startsWith('blob:')||u.startsWith('data:'))return route.continue();
   report.remote.push(u);save();return route.abort();
 });
 page.on('console',m=>{const msg=m.text();if(msg.startsWith('__C14_PHASE__')){report.phases.push(JSON.parse(msg.slice('__C14_PHASE__'.length)));save();return}if(m.type()==='error')report.errors.push(msg);if(m.type()==='warning')report.warnings.push(msg)});
 page.on('pageerror',e=>report.errors.push(e.message));page.on('requestfailed',r=>report.failed.push([r.url(),r.failure()]));page.on('response',r=>{if(r.status()>=400)report.statuses.push([r.url(),r.status()])});
 const start=Date.now();await page.goto(base+'/wrapper.html',{timeout:35000});const frame=await(await page.locator('#game').elementHandle()).contentFrame();
 await frame.waitForFunction(()=>window.__READY===true||window.__BOOT_FAILED===true,null,{timeout:180000,polling:100});
 report.readyMs=Date.now()-start;
 report.ready=await frame.evaluate(()=>({ready:window.__READY,failed:window.__BOOT_FAILED,origin:self.origin,stats:window.__MAZE_STATS,fallbacks:window.__FALLBACKS,pbr:window.__BENCH_PBR_PACK?.(),rigid:window.__BENCH_RIGID_DOORS?.(),transport:window.__BENCH_CHARACTER_TRANSPORT?.(),initial:window.__PLAYER?.pos.toArray(),gl:window.__QA_GL?.(),viewport:[innerWidth,innerHeight],overlay:getComputedStyle(document.querySelector('#overlay')).display}));
 await page.waitForFunction(()=>window.messages?.some(x=>x.type==='GAME_READY'||x.type==='GAME_ERROR'),null,{timeout:10000,polling:100});report.bridge=await page.evaluate(()=>window.messages||[]);save();
 const r=report.ready,rigidReport=r.rigid;
 check('actual strict opaque READY and valid bridge',r.ready&&!r.failed&&r.origin==='null'&&r.stats?.roomCount===41&&r.stats?.allRoomsHave4Doors&&r.fallbacks?.length===0&&r.pbr?.length===4&&r.pbr.every(x=>x.packed)&&r.transport?.shaVerified&&report.bridge.some(x=>x.namespace==='opengamehub:bridge:v1'&&x.type==='GAME_READY')&&!report.bridge.some(x=>x.type==='GAME_ERROR'),{ready:r.ready,failed:r.failed,origin:r.origin,stats:r.stats,bridge:report.bridge,transport:r.transport});
 check('exact C13 merged door remains active after basin-only rebase',rigidReport?.merged&&rigidReport.sourceMeshes===89&&rigidReport.mergedMeshes===8&&rigidReport.sourceTriangles===17428&&rigidReport.mergedTriangles===17428,rigidReport);
 check('actual patched initial position only and exact HTTP source served once',report.scenario.servedPatchCount===1&&Math.abs(r.initial[0]+12)<1e-6&&Math.abs(r.initial[2]-(shoreZ+.02))<1e-6,report.scenario);
 check('real native WebGL2 framebuffer/context no GL error',r.gl?.length===1&&r.gl[0].width===320&&r.gl[0].height===180&&r.gl[0].error===0&&!r.gl[0].lost&&r.viewport.join(',')==='320,180',r.gl);
 const read=async()=>{const value=await frame.evaluate(()=>({pointer:!!document.pointerLockElement,overlay:getComputedStyle(document.querySelector('#overlay')).display,pos:window.__PLAYER.pos.toArray(),health:window.__PLAYER.health,oxygen:window.__PLAYER.oxygen,wet:window.__PLAYER.wasInWater,stance:document.querySelector('#hud-stance').textContent,zone:document.querySelector('#hud-zone').textContent,warning:getComputedStyle(document.querySelector('#water-warning')).display,map:getComputedStyle(document.querySelector('#minimap-wrap')).display,light:document.querySelector('#hud-light').textContent,noise:document.querySelector('#hud-noise').textContent,gl:window.__QA_GL?.()}));report.nativeObservations??=[];report.nativeObservations.push(value);save();assert.ok(value.gl?.length===1&&value.gl[0].error===0&&!value.gl[0].lost,'native GL context healthy at each actual observation');return value};
 async function step(){await sleep(275);const f=await frame.evaluate(()=>window.__QA_NATIVE_STEP());const prior=report.nativeFrames.at(-1);report.nativeFrames.push(f);save();assert.ok(!prior||f.timestamp>prior.timestamp,'native timestamp must advance');assert.ok(f.count>0,'actual native RAF callback required');return read()}
 const rect=await frame.locator('#start-btn').boundingBox();assert.ok(rect);await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);await frame.waitForFunction(()=>!!document.pointerLockElement&&document.querySelector('#overlay').style.display==='none',null,{timeout:10000,polling:100});
 let a=await read();check('real Start click and pointer lock',a.pointer&&a.overlay==='none',a);
 await page.keyboard.press('m');let wet=await step();
 // One actual Canvas2D pixel read only, after genuine M and native wet
 // frame. Repeated harness observations previously read this same default
 // canvas context every time, provoking Chromium's diagnostic advisory.
 // Keep the production context/options and warning policy unchanged.
 wet.mapWater=await frame.evaluate(()=>Array.from(document.querySelector('#minimap-canvas').getContext('2d').getImageData(105,77,1,1).data));
 report.minimapPixelObservation={reads:1,position:[105,77],rgba:wet.mapWater};save();
 check('real M minimap actual restored blue water pixel, wet HUD and oxygen declined',wet.wet&&wet.oxygen<100&&wet.stance==='Swimming'&&wet.warning==='block'&&wet.zone==='Deep Water — DANGER!'&&wet.map==='block'&&wet.mapWater[3]>100&&wet.mapWater[2]>wet.mapWater[0]+30,wet);
 await page.keyboard.down('w');let crossing=wet;try{for(let i=0;i<3&&crossing.pos[2]>=shoreZ;i++)crossing=await step()}finally{await page.keyboard.up('w')}
 check('genuine native W motion crosses actual north shore boundary',crossing.pos[2]<shoreZ&&crossing.pos[2]<wet.pos[2]-.02,crossing);
 const dry=await step();check('native wet-to-dry transition restores standing, oxygen and clears danger HUD',!dry.wet&&dry.oxygen>crossing.oxygen&&dry.stance==='Standing'&&dry.warning==='none'&&dry.zone==='Outer Dark Forest'&&dry.health===100,dry);
 await page.keyboard.press('f');a=await read();check('real F flashlight control off after shore transition',a.light==='OFF',a);await page.keyboard.press('f');a=await read();check('real F flashlight on',a.light==='ON',a);
 await page.keyboard.press('c');a=await read();check('real C crouch now allowed on corrected dry forest',a.stance==='Crouched',a);
 await page.keyboard.press('m');a=await read();check('real M closes minimap',a.map==='none',a);
 check('native WebGL2 healthy after actual controls/wet-to-dry',a.gl?.length===1&&a.gl[0].error===0&&!a.gl[0].lost,a.gl);
 report.knownReadPixelsWarnings=report.warnings.filter(w=>/^\[\.WebGL-[^\]]+\]GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels$/.test(w));
 const unknownWarnings=report.warnings.filter(w=>!report.knownReadPixelsWarnings.includes(w));
 check('no remote/local/HTTP/JS/console error, unexpected warning or missing path',!report.remote.length&&!report.missing.length&&!report.failed.length&&!report.statuses.length&&!report.errors.length&&!unknownWarnings.length,{remote:report.remote,missing:report.missing,failed:report.failed,statuses:report.statuses,errors:report.errors,unknownWarnings,knownReadPixelsWarnings:report.knownReadPixelsWarnings});
 report.pass=checks.every(x=>x.pass);save();
}catch(error){report.error=String(error.stack||error);save();console.error(error);process.exitCode=1}
finally{clearInterval(persist);save();if(browser)await browser.close();await new Promise(r=>server.close(r));}
