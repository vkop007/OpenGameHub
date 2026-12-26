import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),dir=path.dirname(fileURLToPath(import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const root=path.resolve(process.env.OGH_HONEYCOMB_ROOT||'apps/web/public/_games/honeycomb-horror/1.0.19');
const sourceManifest=path.resolve(process.env.OGH_HONEYCOMB_MANIFEST||'games/honeycomb-horror/opengamehub.json');
const expectedManifestPath=path.resolve(process.env.OGH_HONEYCOMB_EXPECTED_MANIFEST||path.join(dir,'portable-c19-honeycomb-expected-manifest.json'));
const stagePath=path.resolve(process.env.OGH_HONEYCOMB_STAGE||path.join(dir,'portable-c19-stage.js'));
const out=path.resolve(process.env.OGH_HONEYCOMB_REPORT||'honeycomb-c19-native-report.json'),artifactDir=path.dirname(out);
const expectedManifestSha="c109093b8ac9ea95f456a3eed73537f10772bead929502210462d579cebc6196",metadataSha="4f6701c93d9d69924da349ad1059f7a58c95f4d4af7dacd1e51d21efe45b82a6",mainSha="8719c09eb0812e92e9f5a0f17652c30a2a0edf6746307e0412ed55a607ffd71f",waterSha="779b1b6db9118c1da737c0f3d8c5df67410e9a3381fe193f5cdb6cdd03bb160c",rigidSha="e6e9a0315bb16ecea4f2fa2ab597ec3bf099148b25900017c13fbca865f39495",mazeSha="75a9450be70742a23584b188da3015ed3ec61a60b7eb7a39906e618a9c024acf",baselineWaterSha="22a0e2e44f0f9f55c9aedd7c937b30addf75ab50606fa0b6d4ab43b481ee7acb",stageSha="1b3e9cbe5a85911221ce08cbe53cfcf52f08693cc928db8912fdefe32b27f310";
const meta=fs.readFileSync(sourceManifest),manifestBuffer=fs.readFileSync(expectedManifestPath),stage=fs.readFileSync(stagePath);
assert.equal(sha(meta),metadataSha);assert.equal(JSON.parse(meta).version,'1.0.19');assert.equal(sha(manifestBuffer),expectedManifestSha);assert.equal(sha(stage),stageSha);
const rows=JSON.parse(manifestBuffer),expectedPaths=new Set(rows.map(f=>f.path));assert.equal(rows.length,140);assert.equal(expectedPaths.size,rows.length);
const paths=[];function walk(d,r=''){for(const e of fs.readdirSync(d,{withFileTypes:true})){const rel=r?r+'/'+e.name:e.name;assert(!e.isSymbolicLink(),'unexpected symlink '+rel);if(e.isDirectory())walk(path.join(d,e.name),rel);else{assert(e.isFile());paths.push(rel)}}}walk(root);assert.deepEqual(paths.sort(),[...expectedPaths].sort());
let bytes=0;for(const e of rows){assert(!path.isAbsolute(e.path)&&!e.path.split('/').includes('..'));const b=fs.readFileSync(path.join(root,e.path));assert.equal(b.length,e.bytes,'file bytes '+e.path);assert.equal(sha(b),e.sha256,'file SHA '+e.path);bytes+=b.length}assert.equal(bytes,50580305);
const main=fs.readFileSync(path.join(root,'src/main.js'),'utf8'),water=fs.readFileSync(path.join(root,'src/water.js'),'utf8'),rigid=fs.readFileSync(path.join(root,'src/rigid-door.js')),maze=fs.readFileSync(path.join(root,'src/maze.js'),'utf8');
assert.equal(sha(main),mainSha);assert.equal(sha(water),waterSha);assert.equal(sha(rigid),rigidSha);assert.equal(sha(maze),mazeSha);
assert.match(water,/basinCenter = new THREE.Vector3\(-12.0, 0.0, 4.0\)/);assert.match(water,/createCausewayDeckGeometry/);
const inverseEdits=[{"candidate": "import {createPierDeckGeometry} from './pier-deck.js?v=1';\n", "baseline": ""}, {"candidate": "this._buildExitPier(materials.curb,materials.pierDeck);", "baseline": "this._buildExitPier(materials.curb);"}, {"candidate": "_buildExitPier(curbMat,pierDeckMat=null) {", "baseline": "_buildExitPier(curbMat) {"}, {"candidate": "const deckGeometry=pierDeckMat?createPierDeckGeometry(THREE,width,.22,len):new THREE.BoxGeometry(width,.22,len);\n    const deck = new THREE.Mesh(deckGeometry,pierDeckMat||woodMat);", "baseline": "const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, len), woodMat);"}];
let baselineWater=water;for(const op of inverseEdits){assert.equal(baselineWater.split(op.candidate).length,2);baselineWater=baselineWater.replace(op.candidate,op.baseline)}
assert.equal(sha(baselineWater),baselineWaterSha,'exact C18 original water source reconstruction');
const initialEdits=[
 ['const spawnPos = entryFrame.center.clone().addScaledVector(entryFrame.normal, 7.6);','const spawnPos = exitFrame.center.clone().addScaledVector(exitFrame.normal, 8.8);'],
 ['const spawnYaw = Math.atan2(entryFrame.normal.x, entryFrame.normal.z);','const spawnYaw = Math.atan2(-exitFrame.normal.x, -exitFrame.normal.z);']
];
let scenario=main;for(const [original,replacement] of initialEdits){assert.equal(scenario.split(original).length,2);scenario=scenario.replace(original,replacement)}
const scenarioSha=sha(scenario);let restored=scenario;for(const [original,replacement] of initialEdits){assert.equal(restored.split(replacement).length,2);restored=restored.replace(replacement,original)}
assert.equal(restored,main,'initial spawn and facing only');
fs.mkdirSync(artifactDir,{recursive:true});
const report={pass:false,testedVersion:'1.0.19',mode:'combined exact native matched C18 baseline vs C19 actual authored pier PBR with same real lake/flashlight/HDR; unrelated maze/forest/crocs omitted from paired stage. Then actual full native with diagnostic initial spawn on legal pier at 8.8m, facing outward, genuine Start/F/C/M/W and Escaped; no mid-run state changes.',publishedProof:{files:rows.length,bytes,allPathBytesShaExact:true,expectedManifestSha,metadataSha,mainSha,waterSha,rigidSha,mazeSha,baselineWaterSha,stageSha,baselineReconstructionHashExact:true},scenario:{initialSpawnOnly:true,scenarioSha,servedPatchCount:0},stage:{cases:[],compare:null},core:{phases:[],checks:[],nativeFrames:[],observations:[]},errors:[],warnings:[],remote:[],failed:[],missing:[],statuses:[],requests:{},date:new Date().toISOString()};
const save=()=>fs.writeFileSync(out,JSON.stringify(report,null,2));save();
if(process.argv.includes('--validate-only')){report.validateOnly=true;save();console.log('VALIDATE ONLY exact adapter + exact C18 baseline water reconstruction + stage SHA',rows.length,bytes);process.exit(0)}
const pw=require(process.env.OGH_PLAYWRIGHT_MODULE||'playwright');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.gz':'application/gzip','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.hdr':'application/octet-stream','.bin':'application/octet-stream'};
const stageWrapper='<!doctype html><meta charset="utf-8"><body style="margin:0;overflow:hidden"><iframe id="game" sandbox="allow-scripts" src="/stage.html" style="width:100vw;height:100vh;border:0;display:block"></iframe>';
const stageHTML='<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;background:#010204}canvas{display:block}</style><script type="importmap">{"imports":{"three":"/exact/vendor/three.module.min.js","three/addons/":"/exact/vendor/addons/"}}</script><body><script type="module" src="/portable-stage.js"></script>';
const coreWrapper='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;overflow:hidden;width:100%;height:100%}iframe{width:100%;height:100%;display:block;border:0}</style><script>window.messages=[];const ns="opengamehub:bridge:v1";window.addEventListener("message",e=>{if(e.source===document.getElementById("game")?.contentWindow&&e.data?.namespace===ns)window.messages.push(e.data)});function boot(){const f=document.getElementById("game"),c=new MessageChannel();window.port=c.port1;port.onmessage=e=>{if(e.data?.namespace===ns)window.messages.push(e.data)};port.start();f.contentWindow.postMessage({namespace:ns,type:"BRIDGE_INIT"},"*",[c.port2])}</script><iframe id="game" sandbox="allow-scripts allow-pointer-lock" src="/exact/index.html?bench=1" onload="boot()"></iframe>';
function headers(res,type,len){res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Cross-Origin-Resource-Policy','cross-origin');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','public, max-age=31536000, immutable');res.setHeader('Content-Type',type);res.setHeader('Content-Length',len)}
function body(res,data,type){const b=Buffer.isBuffer(data)?data:Buffer.from(data);headers(res,type,b.length);res.end(b)}
const server=http.createServer((req,res)=>{try{
 const url=new URL(req.url,'http://127.0.0.1'),p=url.pathname;if(p==='/favicon.ico'){res.writeHead(204);res.end();return}
 if(p==='/stage-wrapper.html')return body(res,stageWrapper,mime['.html']);if(p==='/stage.html')return body(res,stageHTML,mime['.html']);if(p==='/portable-stage.js')return body(res,stage,mime['.js']);if(p==='/baseline/src/water.js')return body(res,baselineWater,mime['.js']);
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
const crcTable=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;crcTable[i]=c>>>0}
function crc32(b){let c=0xffffffff;for(const n of b)c=crcTable[(c^n)&255]^(c>>>8);return(c^0xffffffff)>>>0}
function chunk(type,data){const typeBytes=Buffer.from(type),length=Buffer.alloc(4),crc=Buffer.alloc(4);length.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([typeBytes,data])));return Buffer.concat([length,typeBytes,data,crc])}
function savePNG(name,rgba,w,h){assert.equal(rgba.length,w*h*4);const head=Buffer.alloc(13);head.writeUInt32BE(w,0);head.writeUInt32BE(h,4);head[8]=8;head[9]=6;const scan=Buffer.alloc(h*(1+w*4));for(let y=0;y<h;y++)rgba.copy(scan,y*(1+w*4)+1,(h-1-y)*w*4,(h-y)*w*4);const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(scan)),chunk('IEND',Buffer.alloc(0))]);const f=path.join(artifactDir,name);fs.writeFileSync(f,png);return{name,sha256:sha(png),bytes:png.length}}
const checks=report.core.checks;
function check(label,pass,data){checks.push({label,pass:!!pass,observed:data});save();console.log(pass?'PASS':'FAIL',label);assert.ok(pass,label)}
async function register(page,phase){
 await page.route('**/*',async r=>{const u=r.request().url();
 if(phase==='core'&&u===base+'/exact/src/main.js?v=43'){
  const response=await r.fetch(),raw=await response.body(),h=response.headers();
  assert.equal(response.status(),200);assert.equal(sha(raw),mainSha);assert.equal(h['access-control-allow-origin'],'*');assert.equal(h['cross-origin-resource-policy'],'cross-origin');assert.equal(h['x-content-type-options'],'nosniff');assert.equal(h['cache-control'],'public, max-age=31536000, immutable');
  report.scenario.servedPatchCount++;report.scenario.originalHttpProof={sha256:sha(raw),bytes:raw.length,status:response.status(),headers:{cors:h['access-control-allow-origin'],corp:h['cross-origin-resource-policy'],nosniff:h['x-content-type-options'],cache:h['cache-control']}};save();
  return r.fulfill({response,body:scenario,headers:{...h,'content-length':String(Buffer.byteLength(scenario))}});
 }
 if(u.startsWith(base+'/')||u==='about:blank'||u.startsWith('blob:')||u.startsWith('data:'))return r.continue();report.remote.push([phase,u]);save();return r.abort()});
 page.on('console',m=>{const msg=m.text();if(phase==='core'&&msg.startsWith('__C19_PHASE__')){report.core.phases.push(JSON.parse(msg.slice('__C19_PHASE__'.length)));save();return}if(m.type()==='error')report.errors.push([phase,msg]);if(m.type()==='warning')report.warnings.push([phase,msg])});
 page.on('pageerror',e=>report.errors.push([phase,e.message]));page.on('requestfailed',r=>report.failed.push([phase,r.url(),r.failure()]));page.on('response',r=>{if(r.status()>=400)report.statuses.push([phase,r.url(),r.status()]);if(phase==='core'&&(r.url().endsWith('/src/water.js?v=28')||r.url().endsWith('/src/maze.js?v=29')||r.url().includes('horror_girl.glb.gz')||r.url().includes('/wood_planks_grey/'))){const h=r.headers();report.core.httpProof??=[];report.core.httpProof.push({url:r.url().split(base)[1],status:r.status(),cors:h['access-control-allow-origin'],corp:h['cross-origin-resource-policy'],nosniff:h['x-content-type-options'],cache:h['cache-control'],type:h['content-type'],encoding:h['content-encoding']||null});save()}});
}
try{
 browser=await pw.chromium.launch({...(process.env.OGH_CHROMIUM_EXECUTABLE?{executablePath:process.env.OGH_CHROMIUM_EXECUTABLE}:{}),headless:true,timeout:45000,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});report.browserVersion=browser.version();save();
 const visual=await browser.newPage({viewport:{width:320,height:180},deviceScaleFactor:1});await register(visual,'stage');
 try{
  const start=Date.now();await visual.goto(base+'/stage-wrapper.html',{timeout:35000});const f=await(await visual.locator('#game').elementHandle()).contentFrame();
  await f.waitForFunction(()=>window.__STAGE_READY||window.__FAILED,null,{timeout:90000,polling:100});report.stage.ready=await f.evaluate(()=>({ready:window.__STAGE_READY,failed:window.__FAILED,origin:self.origin}));report.stage.readyMs=Date.now()-start;save();assert.ok(report.stage.ready.ready&&report.stage.ready.origin==='null',JSON.stringify(report.stage.ready));
  const buffers=[];for(const variant of [0,1]){const data=await f.evaluate(i=>window.__CAPTURE(i),variant),name=variant?'textured':'stock',raw=Buffer.from(data.rgba,'base64');delete data.rgba;buffers.push(raw);data.image=savePNG('pier-'+name+'.png',raw,data.w,data.h);report.stage.cases.push({name,...data});save();console.log('NATIVE STAGE',name,JSON.stringify(data))}
  let abs=0,max=0,changed=0,gt5=0,gt20=0;for(let i=0;i<buffers[0].length;i+=4){let pixel=0;for(let k=0;k<3;k++){const d=Math.abs(buffers[0][i+k]-buffers[1][i+k]);abs+=d;pixel=Math.max(pixel,d);max=Math.max(max,d)}if(pixel)changed++;if(pixel>5)gt5++;if(pixel>20)gt20++}
  report.stage.compare={mae:abs/(320*180*3),max,changed,gt5,gt20,totalPixels:320*180};
  const [a,b]=report.stage.cases;
  const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
  report.stage.pass=a.unchangedGeometry&&b.unchangedGeometry&&a.sameTransforms&&b.sameTransforms&&a.meshCount===13&&b.meshCount===13&&a.deckTriangles===12&&b.deckTriangles===12&&a.deckVertices===24&&b.deckVertices===24&&same(a.topSpan,[1,1])&&Math.abs(b.topSpan[0]-10)<1e-6&&Math.abs(b.topSpan[1]-4.7/1.5)<1e-6&&!a.woodSelected&&b.woodSelected&&a.maps.every(x=>x===null)&&b.maps.length===3&&b.maps.every(x=>x.w===1024&&x.h===1024&&same(x.repeat,[1,1])&&x.anisotropy>=1)&&b.maps[0].colorSpace==='srgb'&&b.maps.slice(1).every(x=>x.colorSpace==='')&&b.sharedArm&&a.oldPileMaterial===b.oldPileMaterial&&same(a.beacon,b.beacon)&&same(a.camera,b.camera)&&same(a.rotation,b.rotation)&&a.calls===b.calls&&a.triangles===b.triangles&&b.textures-a.textures===3&&gt5>200&&a.gpuError===0&&b.gpuError===0&&a.contextLost===false&&b.contextLost===false;save();assert.ok(report.stage.pass,'native matched actual pier PBR and geometry gate failed');

 }finally{await visual.close()}
 const page=await browser.newPage({viewport:{width:320,height:180},deviceScaleFactor:1});await register(page,'core');
 await page.addInitScript(()=>{
  let last='';function observe(){const p=document.querySelector('#boot-loading'),btn=document.querySelector('#start-btn');if(!p||!btn)return;const s=JSON.stringify({phase:p.dataset.phase,completed:+p.dataset.completed,total:+p.dataset.total,ready:window.__READY===true,failed:window.__BOOT_FAILED===true,disabled:btn.disabled});if(s!==last){last=s;console.info('__C19_PHASE__'+s)}}new MutationObserver(observe).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-phase','data-completed','data-total','disabled']});document.addEventListener('DOMContentLoaded',observe);
  const old=HTMLCanvasElement.prototype.getContext,contexts=new Set();HTMLCanvasElement.prototype.getContext=function(type,...args){const c=old.call(this,type,...args);if(type==='webgl2'&&c)contexts.add(c);return c};window.__QA_GL=()=>[...contexts].filter(c=>c.canvas.isConnected).map(c=>{const ext=c.getExtension('WEBGL_debug_renderer_info');return{renderer:ext?c.getParameter(ext.UNMASKED_RENDERER_WEBGL):c.getParameter(c.RENDERER),width:c.drawingBufferWidth,height:c.drawingBufferHeight,error:c.getError(),lost:c.isContextLost()}});
  const native=window.requestAnimationFrame.bind(window),queue=new Map();let serial=0;window.requestAnimationFrame=fn=>{const id=++serial;queue.set(id,fn);return id};window.cancelAnimationFrame=id=>queue.delete(id);window.__QA_STEP=()=>new Promise((resolve,reject)=>native(stamp=>{try{const jobs=[...queue.values()];queue.clear();for(const fn of jobs)fn(stamp);resolve({timestamp:stamp,count:jobs.length})}catch(e){reject(e)}}));
 });
 const start=Date.now();await page.goto(base+'/core-wrapper.html',{timeout:35000});const f=await(await page.locator('#game').elementHandle()).contentFrame();
 await f.waitForFunction(()=>window.__READY===true||window.__BOOT_FAILED===true,null,{timeout:180000,polling:100});
 report.core.readyMs=Date.now()-start;report.core.ready=await f.evaluate(()=>({ready:window.__READY,failed:window.__BOOT_FAILED,origin:self.origin,stats:window.__MAZE_STATS,fallbacks:window.__FALLBACKS,pbr:window.__BENCH_PBR_PACK?.(),rigid:window.__BENCH_RIGID_DOORS?.(),pier:window.__BENCH_PIER_DECK?.(),transport:window.__BENCH_CHARACTER_TRANSPORT?.(),pos:window.__PLAYER?.pos.toArray(),gl:window.__QA_GL?.()}));await page.waitForFunction(()=>window.messages?.some(x=>x.type==='GAME_READY'||x.type==='GAME_ERROR'),null,{timeout:10000,polling:100});report.core.bridge=await page.evaluate(()=>window.messages);save();
 const r=report.core.ready,rigidReport=r.rigid;
 check('actual exact controlled initial strict opaque READY, original actors/RG8/41-room graph',r.ready&&!r.failed&&r.origin==='null'&&r.stats?.roomCount===41&&r.stats?.allRoomsHave4Doors&&r.fallbacks?.length===0&&r.pbr?.length===4&&r.pbr.every(x=>x.packed)&&r.transport?.shaVerified&&report.core.bridge.some(x=>x.type==='GAME_READY')&&!report.core.bridge.some(x=>x.type==='GAME_ERROR'),r);
 check('original C13 rigid optimization preserved',rigidReport?.merged&&rigidReport.sourceMeshes===89&&rigidReport.mergedMeshes===8&&rigidReport.sourceTriangles===17428&&rigidReport.mergedTriangles===17428,rigidReport);
 check('actual original grouped doors and C18 world code exact, new actual deck material selected',r.pier?.selected&&r.pier.vertices===24&&r.pier.triangles===12&&r.pier.sharedArm&&r.pier.maps.length===3&&r.pier.maps.every(x=>x.width===1024&&x.height===1024)&&r.pier.maps[0].colorSpace==='srgb'&&r.pier.maps.slice(1).every(x=>x.colorSpace===''),r.pier);
 const initial=[-59.821023553303064,1.7,-1.8885263290251273],yaw=1.0471975511965979;
 const along=p=>8.8-(p[0]-initial[0])*Math.sin(yaw)-(p[2]-initial[2])*Math.cos(yaw);
 const perp=p=>(p[0]-initial[0])*Math.cos(yaw)-(p[2]-initial[2])*Math.sin(yaw);
 check('actual exact HTTP main, only initial spawn and facing replaced, legal 8.8m pier',report.scenario.servedPatchCount===1&&Math.hypot(...r.pos.map((v,i)=>v-initial[i]))<1e-5,{pos:r.pos,scenario:report.scenario});
 check('native WebGL2 healthy real 320x180 drawing buffer',r.gl?.length===1&&r.gl[0].width===320&&r.gl[0].height===180&&r.gl[0].error===0&&!r.gl[0].lost,r.gl);
 check('actual boot asset progress 19 prepared groups',report.core.phases.some(p=>p.phase==='assets'&&p.completed===19&&p.total===19),report.core.phases);
 const read=async()=>{const v=await f.evaluate(()=>({pointer:!!document.pointerLockElement,overlay:getComputedStyle(document.querySelector('#overlay')).display,pos:window.__PLAYER.pos.toArray(),yaw:window.__PLAYER.yaw,health:window.__PLAYER.health,oxygen:window.__PLAYER.oxygen,wet:window.__PLAYER.wasInWater,won:window.__PLAYER.won,dead:window.__PLAYER.dead,stance:document.querySelector('#hud-stance').textContent,zone:document.querySelector('#hud-zone').textContent,warning:getComputedStyle(document.querySelector('#water-warning')).display,light:document.querySelector('#hud-light').textContent,map:getComputedStyle(document.querySelector('#minimap-wrap')).display,crouching:window.__PLAYER.crouching,title:document.querySelector('#overlay-content h1')?.textContent,gl:window.__QA_GL?.()}));v.along=along(v.pos);v.perp=perp(v.pos);report.core.observations.push(v);save();assert.ok(v.gl?.length===1&&v.gl[0].error===0&&!v.gl[0].lost,'real native GL healthy at each observation');return v};
 async function step(){await sleep(275);const v=await f.evaluate(()=>window.__QA_STEP());const previous=report.core.nativeFrames.at(-1);assert.ok(v.count>0&&(!previous||v.timestamp>previous.timestamp));report.core.nativeFrames.push(v);save();return read()}
 const rect=await f.locator('#start-btn').boundingBox();assert.ok(rect);await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);await f.waitForFunction(()=>!!document.pointerLockElement&&document.querySelector('#overlay').style.display==='none',null,{timeout:10000,polling:100});
 let a=await read();check('real Start pointer lock, controlled legal dry pier before escape',a.pointer&&a.overlay==='none'&&!a.wet&&!a.won&&!a.dead&&a.health===100&&a.oxygen===100&&Math.abs(a.yaw-yaw)<1e-5&&Math.abs(a.along-8.8)<1e-5,a);
 a=await step();check('actual native dry standing frame, west exit pier HUD',!a.wet&&!a.won&&!a.dead&&a.warning==='none'&&a.zone==='Western Exit Pier (Lake)'&&a.health===100&&a.oxygen===100,a);
 await page.keyboard.press('c');a=await read();check('genuine C crouch',a.crouching&&a.stance==='Crouched',a);
 await page.keyboard.press('c');a=await read();check('genuine C return standing',!a.crouching&&a.stance==='Standing',a);
 await page.keyboard.press('f');a=await read();check('real F flashlight off',a.light==='OFF',a);await page.keyboard.press('f');a=await read();check('real F on',a.light==='ON',a);
 await page.keyboard.press('m');a=await read();check('real M map open',a.map==='block',a);await page.keyboard.press('m');a=await read();check('real M map closed',a.map==='none',a);
 const before=a;await page.keyboard.down('w');try{for(let i=0;i<6&&!a.won;i++){a=await step();assert.ok(!a.wet&&!a.dead&&a.health===100&&a.oxygen===100&&Math.abs(a.perp)<.02)}}finally{await page.keyboard.up('w')}
 check('trusted W actual native outward travel crosses original 9.5m threshold, no water damage',a.along>=9.5&&a.along<=10&&a.along-before.along>=.7&&a.won&&!a.dead&&!a.wet&&a.health===100&&a.oxygen===100,a);
 await f.waitForFunction(()=>!document.pointerLockElement&&document.querySelector('#replay-btn'),null,{timeout:5000,polling:100});a=await read();const replay=await f.locator('#replay-btn').boundingBox();a.replayRect=replay;
 check('actual original Escaped state and replay visible, pointer lock released',a.won&&a.title==='Escaped!'&&a.overlay==='flex'&&!a.pointer&&replay?.width>0&&replay?.height>0&&replay.x>=0&&replay.y>=0&&replay.x+replay.width<=320&&replay.y+replay.height<=180,a);
 const proof=report.core.httpProof||[],strict=x=>x.status===200&&x.cors==='*'&&x.corp==='cross-origin'&&x.nosniff==='nosniff'&&x.cache==='public, max-age=31536000, immutable';
 const mapProof=proof.filter(x=>x.url.includes('/wood_planks_grey/'));
 check('actual production-like strict CORS/CORP/cache/nosniff and exact packed Girl plus all three original deck maps',proof.some(x=>x.url.includes('src/maze.js')&&strict(x))&&proof.some(x=>x.url.includes('src/water.js')&&strict(x))&&proof.some(x=>x.url.includes('horror_girl.glb.gz')&&strict(x)&&x.type==='application/gzip'&&x.encoding===null)&&mapProof.length===3&&mapProof.every(x=>strict(x)&&x.type==='image/jpeg'),proof);
 report.knownReadPixelsWarnings=report.warnings.filter(([phase,w])=>phase==='stage'&&/^\[\.WebGL-[^\]]+\]GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels(?: \(this message will no longer repeat\))?$/.test(w));const unknown=report.warnings.filter(x=>!report.knownReadPixelsWarnings.includes(x));
 check('no remote/missing/HTTP/JS/console errors or unexpected warnings',!report.remote.length&&!report.missing.length&&!report.failed.length&&!report.statuses.length&&!report.errors.length&&!unknown.length,{errors:report.errors,unknownWarnings:unknown,knownReadPixelsWarnings:report.knownReadPixelsWarnings,remote:report.remote,missing:report.missing,failed:report.failed,statuses:report.statuses});
 report.core.pass=checks.every(x=>x.pass);report.pass=report.stage.pass&&report.core.pass;save();await page.close();
}catch(e){report.error=String(e.stack||e);save();console.error(e);process.exitCode=1}
finally{clearInterval(persist);save();if(browser)await browser.close();await new Promise(r=>server.close(r))}
