import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const pw=require(process.env.OGH_PLAYWRIGHT_MODULE||'playwright');
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runActualArrowRoute} from '../frostline-c25/portable-c25-cockpit-route-proof.mjs';
import {installKTX2Trace,verifyKTX2Trace,verifyCompactRoverStage,runDesktopLoaderProof} from '../frostline-c25/portable-c18-loader-proof.mjs';
// Run from the repository root on the exact candidate branch, not main.
const root=path.resolve(process.env.OGH_FROSTLINE_ROOT||'apps/web/public/_games/frostline-alpine-rescue/2.22.0');
const sourceManifest=path.resolve(process.env.OGH_FROSTLINE_MANIFEST||'games/frostline-alpine-rescue/opengamehub.json');
const expectedManifestPath=path.resolve(process.env.OGH_FROSTLINE_EXPECTED_MANIFEST||path.join(path.dirname(fileURLToPath(import.meta.url)),'portable-c27-expected-manifest.json'));
const out=path.resolve(process.env.OGH_FROSTLINE_REPORT||'frostline-c27-native-report.json');
const entry='index-C3HQ2U5D.js';
const expectedEntrySha='096ce9aa900f2ea32b85ae6efec0ee7dbbbba6b2b408994c458a099c0fa87327';
const actualEntrySha=createHash('sha256').update(fs.readFileSync(path.join(root,'assets',entry))).digest('hex');
assert.equal(actualEntrySha,expectedEntrySha,'wrong candidate byte hash');
const webgl='three-webgl-BGJSb7kH.js',webglSha=createHash('sha256').update(fs.readFileSync(path.join(root,'assets',webgl))).digest('hex');
assert.equal(webglSha,'8ad58d01d8c4f22f63f4cce5e93aa03728616089d3efafedc6d38c70b6ea8a47','wrong generated Three WebGL chunk hash');
const sourceManifestBuffer=fs.readFileSync(sourceManifest);
assert.equal(createHash('sha256').update(sourceManifestBuffer).digest('hex'),'7d9c6a96c201dc245a0b8f501ad824f87ffd1818cfc8f94069e234d14f1c931a','wrong source manifest SHA256');
assert.equal(JSON.parse(sourceManifestBuffer.toString()).version,'2.22.0','wrong source candidate version');
const manifestBuffer=fs.readFileSync(expectedManifestPath);
const expectedManifestSha=createHash('sha256').update(manifestBuffer).digest('hex');
assert.equal(expectedManifestSha,'a5b99f09f3faa2945aa8f37c46c38375375b556a963d0290dcf3e4151efe43ce','wrong independently pinned QA manifest');
const expectedFiles=JSON.parse(manifestBuffer.toString());
assert.equal(expectedFiles.length,133);
const actualPaths=[];
function walk(dir,relative=''){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const rel=relative?relative+'/'+ent.name:ent.name;assert(!ent.isSymbolicLink(),'unexpected symlink '+rel);if(ent.isDirectory())walk(path.join(dir,ent.name),rel);else {assert(ent.isFile(),'unexpected non-file '+rel);actualPaths.push(rel);}}}
walk(root);
assert.deepEqual(actualPaths.sort(),expectedFiles.map(e=>e.path).sort(),'published actual all file paths changed');
let servedBytes=0;for(const e of expectedFiles){assert(!path.isAbsolute(e.path)&&!e.path.split('/').includes('..'));const buffer=fs.readFileSync(path.join(root,e.path));assert.equal(buffer.length,e.bytes,'published byte size '+e.path);assert.equal(createHash('sha256').update(buffer).digest('hex'),e.sha256,'published file SHA '+e.path);servedBytes+=buffer.length;}
assert.equal(servedBytes,35751256,'published total bytes differ');
assert(fs.readFileSync(path.join(root,'index.html'),'utf8').includes('./assets/'+entry),'wrong exact index entry');
fs.mkdirSync(path.dirname(out),{recursive:true});
const report={mode:'controlled native RAF preserving actual native timestamp/renderer/game callbacks and genuine user inputs. True DPR2 physical canvas backing/viewport/quality resize with real native setter trace, large resize allocation only (small native fixture rendered all cases). Desktop forced overlapping decoder/crew delivery and compact controlled rover-first transcodes before ordinary static prop both observe stock Basis worker transport only. No direct game simulation mutation or FPS/hardware claim.',nativeFrames:[],resizeCases:[],entry,actualEntrySha,expectedEntrySha,expectedManifestSha,publishedProof:{files:expectedFiles.length,bytes:servedBytes,allPathBytesShaExact:true},uiSelectMethod:'Playwright locator.selectOption; actual DOM change event, no direct simulation mutation (not claimed trusted native select gesture)',checks:[],errors:[],warnings:[],httpErrors:[],httpHeaders:[],httpHeaderErrors:[],requestFails:[],missing:[],remote:[],requests:{},date:new Date().toISOString()};
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.wasm':'application/wasm','.glb':'model/gltf-binary','.webp':'image/webp','.jpg':'image/jpeg','.hdr':'application/octet-stream'};
const server=http.createServer((req,res)=>{
 if(req.url==='/favicon.ico'){res.statusCode=204;res.end();return;}
 if(req.url==='/wrapper.html'){
  res.setHeader('Content-Type','text/html');
  res.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;overflow:hidden;width:100%;height:100%}iframe{width:100%;height:100%;border:0;display:block}</style><script>window.messages=[];window.port=null;window.addEventListener("message",e=>{if(e.source===document.getElementById("game-frame")?.contentWindow)messages.push(e.data)});function initialize(){const c=new MessageChannel();port=c.port1;port.onmessage=e=>messages.push(e.data);document.getElementById("game-frame").contentWindow.postMessage({namespace:"opengamehub:bridge:v1",type:"BRIDGE_INIT"},"*",[c.port2])}</script><iframe id="game-frame" sandbox="allow-scripts allow-pointer-lock" src="/index.html" onload="initialize()"></iframe>');
  return;
 }
 const rel=decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/,''),f=path.resolve(root,rel);
 if(!(f===root||f.startsWith(root+'/'))||!fs.existsSync(f)||!fs.statSync(f).isFile()){
  report.missing.push(req.url);res.statusCode=404;res.end();return;
 }
 const size=fs.statSync(f).size;report.requests[rel]=size;
 res.setHeader('Access-Control-Allow-Origin','*');
 res.setHeader('Cross-Origin-Resource-Policy','cross-origin');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Cache-Control','public, max-age=31536000, immutable');
 res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');
 fs.createReadStream(f).pipe(res);
});
function observeAssetResponse(response,scope){const u=new URL(response.url());if(u.origin!==url||['/wrapper.html','/favicon.ico'].includes(u.pathname))return;const rel=decodeURIComponent(u.pathname).replace(/^\/+/,''),h=response.headers(),expected=mime[path.extname(rel)]||'application/octet-stream',row={scope,path:rel,status:response.status(),mime:h['content-type'],nosniff:h['x-content-type-options'],cache:h['cache-control'],corp:h['cross-origin-resource-policy'],cors:h['access-control-allow-origin']};report.httpHeaders.push(row);if(row.status!==200||row.mime!==expected||row.nosniff!=='nosniff'||row.cache!=='public, max-age=31536000, immutable'||row.corp!=='cross-origin'||row.cors!=='*')report.httpHeaderErrors.push({...row,expectedMime:expected});}
function requireAssetHeaders(scope){assert.deepEqual(report.httpHeaderErrors,[]);for(const rel of ['index.html','assets/'+entry,'assets/'+webgl,'assets/three-core-prdqouoi.js','vehicle/rescue-suv.glb','vehicle/basis/basis_transcoder.wasm','premium-assets/snowmobile-v1-lod1.glb','cinematic/nightfall-environment.hdr','terrain-assets/san-juan-relief-r16.bin','world-assets/snow_02-rough.webp'])assert(report.httpHeaders.some(x=>x.scope===scope&&x.path===rel),'missing actual exact HTTP asset response header proof '+scope+' '+rel);}
function pngDimensions(buffer,width,height){assert(buffer.length>1000);assert.deepEqual([...buffer.subarray(0,8)],[137,80,78,71,13,10,26,10]);assert.equal(buffer.readUInt32BE(8),13);assert.equal(buffer.toString('ascii',12,16),'IHDR');const dimensions=[buffer.readUInt32BE(16),buffer.readUInt32BE(20)];assert.deepEqual(dimensions,[width,height],'actual PNG dimensions');return dimensions;}
report.pass=false;fs.writeFileSync(out,JSON.stringify(report,null,2));
const persistPartial=setInterval(()=>fs.writeFileSync(out,JSON.stringify(report,null,2)),10000);persistPartial.unref();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const browser=await pw.chromium.launch({...(process.env.OGH_CHROMIUM_EXECUTABLE?{executablePath:process.env.OGH_CHROMIUM_EXECUTABLE}:{}),headless:true,timeout:45000,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
report.browserVersion=browser.version();fs.writeFileSync(out,JSON.stringify(report,null,2));
let ctx,releaseCompactStatic=()=>{};
async function check(frame,label,predicate,timeout=80000) {
 const start=Date.now();let d;
 while(Date.now()-start<timeout){
  d=await frame.evaluate(()=>({...document.querySelector('#game').dataset}));
  if(predicate(d)){report.checks.push({label,pass:true,observed:d});console.log('PASS',label,JSON.stringify(d));fs.writeFileSync(out,JSON.stringify(report,null,2));return d}
  await sleep(200);
 }
 throw Error(label+' timed out: '+JSON.stringify(d));
}
async function click(page,frame,selector) {
 const xy=await frame.evaluate(s=>{const el=document.querySelector(s);if(!el)throw Error('No '+s);el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]},selector);
 await page.mouse.click(xy[0],xy[1]);
}
async function select(frame,selector,value){
 assert.deepEqual(await frame.locator(selector).selectOption(value),[value],'actual select value');
}
async function nativeStep(frame){
 await sleep(275);
 const result=await frame.evaluate(()=>window.__qaNativeStep());
 report.nativeFrames.push(result);
 return result;
}
async function assertState(frame,label,predicate,maxSteps=1){
 for(let i=0;i<=maxSteps;i++){
  const d=await frame.evaluate(()=>({...document.querySelector('#game').dataset}));
  if(predicate(d)){report.checks.push({label,pass:true,observed:d});console.log('PASS',label,JSON.stringify(d));fs.writeFileSync(out,JSON.stringify(report,null,2));return d;}
  if(i===maxSteps)throw Error(label+' not met after bounded native frames: '+JSON.stringify(d));
  await nativeStep(frame);
 }
}
try{
 await runDesktopLoaderProof({browser,url,report,save:()=>fs.writeFileSync(out,JSON.stringify(report,null,2))});
 assert.equal(report.desktopLoaderProof?.pass,true);report.desktopLoaderProof.servedRequests={...report.requests};report.requests={};fs.writeFileSync(out,JSON.stringify(report,null,2));
 ctx=await browser.newContext({viewport:{width:390,height:220},screen:{width:3840,height:2160},hasTouch:true,isMobile:true,deviceScaleFactor:2});
 await ctx.addInitScript(installKTX2Trace);
 await ctx.addInitScript(()=>{
   const native=window.requestAnimationFrame.bind(window);
   let nextId=0,queued=new Map();
   // Queue callbacks as the browser normally does. Deliver one requested
   // native animation frame at a time, with its true native timestamp.
   // All callbacks, game integration, actual renderer and input are untouched.
   window.requestAnimationFrame=cb=>{const id=++nextId;queued.set(id,cb);return id;};
   window.cancelAnimationFrame=id=>queued.delete(id);
   window.__qaNativeStep=()=>new Promise(resolve=>native(timestamp=>{
     const callbacks=[...queued.values()];queued.clear();
     for(const callback of callbacks)callback(timestamp);
     resolve({timestamp,callbacks:callbacks.length});
   }));
   window.__qaPending=()=>queued.size;
   window.__qaCanvasAllocs=[];
   for(const prop of ['width','height']){const p=HTMLCanvasElement.prototype,d=Object.getOwnPropertyDescriptor(p,prop);Object.defineProperty(p,prop,{...d,set(value){d.set.call(this,value);if(this.id==='game-canvas')window.__qaCanvasAllocs.push({setter:prop,width:this.width,height:this.height,pixels:this.width*this.height});}});}
 });
 const compactStaticPath='/premium-assets/boulder_01-lods.glb',compactGate=new Promise(r=>releaseCompactStatic=r);
 report.compactLoadOrder={scope:'actual rover-first two KTX2 completions while one ordinary static premium GLB is held; no worker disposal until premium lease/crew complete',held:[]};
 await ctx.route('**/*',async route=>{const u=route.request().url(),parsed=new URL(u);if(/^https?:/.test(u)&&parsed.origin!==url){report.remote.push(u);return route.abort()}if(parsed.pathname===compactStaticPath){report.compactLoadOrder.held.push({path:parsed.pathname,time:Date.now()});fs.writeFileSync(out,JSON.stringify(report,null,2));await compactGate;}return route.continue()});
 const page=await ctx.newPage();page.setDefaultTimeout(80000);
 page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{const text=m.text().slice(0,1000);if(m.type()==='warning')report.warnings.push(text);else if(m.type()==='error'||/Measured relief unavailable|Geological micro-relief unavailable|Geological macro cover unavailable|Optional rigged alpine crew unavailable/.test(text))report.errors.push(text);});page.on('response',r=>{if(r.status()>=400)report.httpErrors.push({url:r.url(),status:r.status()});observeAssetResponse(r,'compact');});page.on('requestfailed',r=>report.requestFails.push({url:r.url(),error:r.failure()?.errorText}));
 await page.goto(url+'/wrapper.html',{waitUntil:'domcontentloaded',timeout:90000});
 const frame=page.frames().find(f=>f.parentFrame()===page.mainFrame())||await page.waitForEvent('frameattached');await frame.waitForFunction(()=>document.querySelector('#game')&&window.__qaPending()>0,undefined,{timeout:60000,polling:100});
 report.viewport={top:await page.evaluate(()=>({width:innerWidth,height:innerHeight,screen: [screen.width,screen.height],touch:navigator.maxTouchPoints,dpr:devicePixelRatio})),frame:await frame.evaluate(()=>({width:innerWidth,height:innerHeight,touch:navigator.maxTouchPoints,dpr:devicePixelRatio,coarse:matchMedia('(any-pointer: coarse)').matches}))};
 fs.writeFileSync(out,JSON.stringify(report,null,2));console.log('ACTUAL COMPACT VIEWPORT',JSON.stringify(report.viewport));
 assert.equal(report.viewport.top.width,390);assert.equal(report.viewport.top.height,220);
 assert(report.viewport.top.touch>0);assert.equal(report.viewport.frame.width,390);assert.equal(report.viewport.frame.height,220);assert(report.viewport.frame.touch>0);assert.equal(report.viewport.frame.coarse,true);assert.equal(report.viewport.top.dpr,2);assert.equal(report.viewport.frame.dpr,2);
 await nativeStep(frame);fs.writeFileSync(out,JSON.stringify(report,null,2));
 await frame.waitForFunction(()=>window.__qaKTX2Trace.filter(x=>x.event==='complete').length>=2||document.querySelector('#game').dataset.state==='error',undefined,{polling:100,timeout:90000});
 await page.waitForTimeout(150);assert.deepEqual(report.compactLoadOrder.held.map(e=>e.path),[compactStaticPath]);
 report.compactLoadOrder.beforeRelease=verifyCompactRoverStage(await frame.evaluate(()=>window.__qaKTX2Trace.slice()));report.compactLoadOrder.releasedAt=Date.now();fs.writeFileSync(out,JSON.stringify(report,null,2));releaseCompactStatic();
 await frame.waitForFunction(()=>document.querySelector('#game').dataset.ready==='true'||document.querySelector('#game').dataset.state==='error',undefined,{polling:100,timeout:180000});
 const initial=await frame.evaluate(()=>({dataset:{...document.querySelector('#game').dataset},origin:window.origin,gl:!!document.querySelector('#game-canvas').getContext('webgl2')}));
 assert.equal(initial.dataset.ready,'true');
 report.nativeDriver=await frame.evaluate(()=>{const gl=document.querySelector('#game-canvas').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),version:gl.getParameter(gl.VERSION),glError:gl.getError()};});
 assert.equal(report.nativeDriver.glError,0);assert.equal(initial.origin,'null');assert(initial.gl);assert((await page.evaluate(()=>messages)).some(m=>m.type==='GAME_READY'));
 report.compactLoaderProof=verifyKTX2Trace(await frame.evaluate(()=>window.__qaKTX2Trace.slice()));assert.deepEqual(report.warnings,[]);report.checks.push({label:'actual compact shared renderer-bound Basis worker 1 init / 11 original+scout transcodes / 11 completions / 1 terminate before READY',pass:true,observed:report.compactLoaderProof});fs.writeFileSync(out,JSON.stringify(report,null,2));
 assert.equal(initial.dataset.crewScout,'snowmobile');assert.equal(initial.dataset.crewScoutColliderRadius,'1.77');report.checks.push({label:'actual loaded exact C2 crew scout and localized collider',pass:true,observed:{kind:initial.dataset.crewScout,radius:initial.dataset.crewScoutColliderRadius}});assert.equal(initial.dataset.roughnessPacked,'8');assert.equal(initial.dataset.roughnessLogicalMipBytesSaved,'22369616');assert(Number.isFinite(Number(initial.dataset.roughnessPackMs)));report.checks.push({label:'actual exact loader packed all eight real RG8 world maps and allocation diagnostic',pass:true,observed:{packed:initial.dataset.roughnessPacked,logicalMipBytesSaved:initial.dataset.roughnessLogicalMipBytesSaved,packMs:initial.dataset.roughnessPackMs}});
 const observe=()=>frame.evaluate(()=>{const c=document.querySelector('#game-canvas'),g=c.getContext('webgl2'),r=c.getBoundingClientRect(),root=document.querySelector('#game');return {css:[root.clientWidth,root.clientHeight],viewport:[innerWidth,innerHeight],canvas:[c.width,c.height],gl:[g.drawingBufferWidth,g.drawingBufferHeight],ratio:devicePixelRatio,rect:[r.width,r.height],glError:g.getError(),quality:root.dataset.quality,allocations:window.__qaCanvasAllocs.slice()};});
 const resetAlloc=()=>frame.evaluate(()=>{window.__qaCanvasAllocs.length=0;});
 const verifyCase=async(label,css,backing,budget,quality,requireBridge=false)=>{
   try{await frame.waitForFunction(({css,backing,quality})=>{const root=document.querySelector('#game'),c=document.querySelector('#game-canvas');return root.clientWidth===css[0]&&root.clientHeight===css[1]&&root.dataset.quality===quality&&c.width===backing[0]&&c.height===backing[1];},{css,backing,quality},{polling:100,timeout:15000});}catch(error){report.failedResize={label,expected:{css,backing,budget,quality,requireBridge},observed:await observe().catch(e=>({observationError:e.message})),menuQuality:await frame.locator('#fr-menu-quality').inputValue({timeout:3000}).catch(e=>({observationError:e.message})),top:await page.evaluate(()=>({css:[innerWidth,innerHeight],dpr:devicePixelRatio,touch:navigator.maxTouchPoints})).catch(e=>({observationError:e.message}))};fs.writeFileSync(out,JSON.stringify(report,null,2));console.log('FAIL ACTUAL BACKING',JSON.stringify(report.failedResize));throw error;}
   const measured=await observe();const top=await page.evaluate(()=>({css:[innerWidth,innerHeight],dpr:devicePixelRatio,touch:navigator.maxTouchPoints}));assert.deepEqual(top.css,css);assert.equal(top.dpr,2);assert(top.touch>0);assert.deepEqual(measured.css,css);assert.deepEqual(measured.viewport,css);assert.deepEqual(measured.rect,css);assert.deepEqual(measured.canvas,backing);assert.deepEqual(measured.gl,backing);assert.equal(measured.ratio,2);assert.equal(measured.glError,0);assert(backing[0]*backing[1]<=budget);assert(measured.allocations.every(x=>x.pixels<=budget),'unsafe physical setter allocation '+JSON.stringify(measured.allocations));if(requireBridge)assert(measured.allocations.some(x=>x.width===1&&x.height===1),'expected rare native bridge not observed');report.resizeCases.push({label,css,backing,budget,quality,top,measured,requireBridge,pass:true});fs.writeFileSync(out,JSON.stringify(report,null,2));console.log('PASS ACTUAL BACKING',label,JSON.stringify(measured));
 };
 // Real browser viewport/resizing events; no synthetic resize or direct canvas mutation.
 await resetAlloc();await select(frame,'#fr-menu-quality','low');await assertState(frame,'low preset',d=>d.quality==='low');await verifyCase('ordinary compact Low unchanged',[390,220],[312,176],800000,'low');
 await resetAlloc();await page.setViewportSize({width:3712,height:2088});await verifyCase('actual large CSS Low DPR2 strict cap',[3712,2088],[1192,670],800000,'low');
 await resetAlloc();await page.setViewportSize({width:1920,height:1080});await verifyCase('actual return CSS1920×1080 Low preserved safe legacy ratio0.62',[1920,1080],[1190,669],800000,'low');
 await resetAlloc();await select(frame,'#fr-menu-quality','medium');await verifyCase('actual CSS1920×1080 Medium exact non-overshoot',[1920,1080],[1686,948],1600000,'medium');
 await resetAlloc();await select(frame,'#fr-menu-quality','low');await verifyCase('same CSS Medium→Low requires actual rare safe bridge',[1920,1080],[1190,669],800000,'low',true);
 await resetAlloc();await page.setViewportSize({width:390,height:220});await verifyCase('actual return compact Low unchanged',[390,220],[312,176],800000,'low');
 await resetAlloc();await select(frame,'#fr-menu-quality','medium');await verifyCase('ordinary compact Medium unchanged',[390,220],[429,242],1600000,'medium');
 await resetAlloc();await select(frame,'#fr-menu-quality','high');await verifyCase('manual compact High remains sharp',[390,220],[585,330],2750000,'high');
 await resetAlloc();await select(frame,'#fr-menu-quality','low');await verifyCase('manual compact Low restores exact existing buffer',[390,220],[312,176],800000,'low');
 report.checks.push({label:'strict actual opaque WebGL2 ready, production-like bridge, true DPR2 resize/quality cap with no over-target setter cross-product and unchanged compact manual quality',pass:true,observed:report.resizeCases});
 fs.writeFileSync(out,JSON.stringify(report,null,2));
 await assertState(frame,'original Standard day sky and single beam',d=>d.profile==='standard'&&d.skyProfile==='standard'&&d.headlightCount==='1',0);
 const options=await frame.evaluate(()=>[...document.querySelector('[data-profile-select]').options].map(o=>o.value));assert.deepEqual(options,['standard','whiteout','nightfall']);report.checks.push({label:'three complete mission choices in actual compact selector',pass:true});
 await select(frame,'[data-profile-select]','nightfall');await assertState(frame,'real Nightfall select actual sky and twin native headlights',d=>d.profile==='nightfall'&&d.skyProfile==='nightfall'&&d.headlightCount==='2'&&d.headlightCookie==='false',1);
 await click(page,frame,'[data-action="start"]');await assertState(frame,'real Nightfall deploy',d=>d.state==='playing'&&d.profile==='nightfall'&&d.headlightCount==='2',1);
 await nativeStep(frame);await assertState(frame,'original Nightfall CHASE exterior real camera',d=>d.camera==='CHASE'&&d.cabinActive==='false'&&d.cabinDisplay==='false'&&d.cameraNear==='0.42',1);await page.keyboard.press('c');await nativeStep(frame);await assertState(frame,'real C selects original HOOD',d=>d.camera==='HOOD'&&d.cabinActive==='false'&&d.cameraNear==='0.42',1);
 // Physical touch camera control transitions into the authentic cockpit.
 const cameraTap=await frame.locator('[data-action="camera"]').boundingBox();assert(cameraTap&&cameraTap.width>=20&&cameraTap.height>=20);await frame.evaluate(()=>{window.__qaCameraTouch=[];for(const type of ['pointerdown','pointerup','click'])document.addEventListener(type,e=>{if(e.target?.closest?.('[data-action="camera"]'))window.__qaCameraTouch.push({type:e.type,trusted:e.isTrusted,pointerType:e.pointerType});},true);});await page.touchscreen.tap(cameraTap.x+cameraTap.width/2,cameraTap.y+cameraTap.height/2);await nativeStep(frame);await assertState(frame,'actual physical touch camera button selects COCKPIT',d=>d.camera==='COCKPIT'&&d.cabinActive==='true'&&d.cabinDisplay==='true'&&d.cameraNear==='0.095',1);const cameraEvents=await frame.evaluate(()=>window.__qaCameraTouch.slice());assert(cameraEvents.some(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'));assert(cameraEvents.some(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='touch'));report.cameraTouchEvents=cameraEvents;fs.writeFileSync(out,JSON.stringify(report,null,2));
 // Real compact mobile touch multi-input and release/cancel: no direct
 // input-state edits; read actual UI aria-pressed and nav transform.
 const cdp=await ctx.newCDPSession(page);
 await frame.evaluate(()=>{window.__qaTouchEvents=[];for(const type of ['pointerdown','pointerup','pointercancel'])document.addEventListener(type,e=>{const control=e.target?.closest?.('[data-control]')?.dataset.control;if(control)window.__qaTouchEvents.push({type:e.type,control,trusted:e.isTrusted,pointerType:e.pointerType,pointerId:e.pointerId});},true);});
 const touchPoint=async (name,id)=>{const p=await frame.evaluate(n=>{const el=document.querySelector('[data-control="'+n+'"]'),r=el?.getBoundingClientRect();if(!el||!r||r.width<20||r.height<20||r.x<0||r.y<0||r.right>innerWidth||r.bottom>innerHeight)throw Error('touch button not fully visible '+n);return {x:r.x+r.width/2,y:r.y+r.height/2};},name);return {...p,id};};
 const pressed=async()=>frame.evaluate(()=>Object.fromEntries([...document.querySelectorAll('[data-control]')].map(e=>[e.dataset.control,e.getAttribute('aria-pressed')==='true'])));
 const direction=async()=>frame.evaluate(()=>{const nav=document.querySelector('[data-compact-navigation]'),arrow=nav.querySelector('svg'),map=document.querySelector('.fr-map'),rect=arrow.getBoundingClientRect(),mr=map.getBoundingClientRect();if(nav.hidden||arrow.hasAttribute('hidden')||rect.width<=0||rect.height<=0||mr.width>0||mr.height>0)throw Error('actual compact route arrow/map visibility mismatch');return parseFloat(arrow.style.transform.replace('rotate(',''));});
 const neutral=async()=>Object.values(await pressed()).every(v=>!v);
 const startDir=await direction();assert(Number.isFinite(startDir),'nav direction unavailable');const pedal=await touchPoint('forward',1),steer=await touchPoint('right',2);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pedal,steer]});
 await frame.waitForFunction(()=>['forward','right'].every(n=>document.querySelector('[data-control="'+n+'"]').getAttribute('aria-pressed')==='true'),undefined,{polling:100,timeout:3000});const held=await pressed();assert(held.forward&&held.right);
 const moved=await assertState(frame,'real compact multitouch pedal accelerated cockpit rover',d=>d.camera==='COCKPIT'&&d.cabinActive==='true'&&Number(d.speed)>=6,7);
 await nativeStep(frame);const afterDir=await direction();assert(Math.abs(Math.atan2(Math.sin(afterDir-startDir),Math.cos(afterDir-startDir)))>.025,'actual touch steering did not change nav heading');
 report.checks.push({label:'actual simultaneous touch steer/pedal changes visible compact route direction with map hidden',pass:true,observed:{startDir,afterDir,held,moved}});fs.writeFileSync(out,JSON.stringify(report,null,2));
 await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await frame.waitForFunction(()=>[...document.querySelectorAll('[data-control]')].every(e=>e.getAttribute('aria-pressed')==='false'),undefined,{polling:100,timeout:3000});assert(await neutral(),'pointercancel left active touch input');
 const cancelEvents=await frame.evaluate(()=>window.__qaTouchEvents);for(const control of ['forward','right'])assert(cancelEvents.some(e=>e.type==='pointercancel'&&e.control===control&&e.trusted&&e.pointerType==='touch'),'trusted touch pointercancel missing '+control);
 report.checks.push({label:'actual trusted touchCancel on both buttons clears all held controls',pass:true,observed:cancelEvents});fs.writeFileSync(out,JSON.stringify(report,null,2));
 const touchBrake=await touchPoint('brake',3);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touchBrake]});await frame.waitForFunction(()=>document.querySelector('[data-control="brake"]').getAttribute('aria-pressed')==='true',undefined,{polling:100,timeout:3000});assert((await pressed()).brake);
 await assertState(frame,'real touch brake stops rover',d=>Math.abs(Number(d.speed))<=2,9);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await frame.waitForFunction(()=>[...document.querySelectorAll('[data-control]')].every(e=>e.getAttribute('aria-pressed')==='false'),undefined,{polling:100,timeout:3000});assert(await neutral(),'touchEnd brake remained held');
 const events=await frame.evaluate(()=>window.__qaTouchEvents);assert(events.some(e=>e.type==='pointerup'&&e.control==='brake'&&e.trusted&&e.pointerType==='touch'),'trusted brake pointerup missing');report.checks.push({label:'actual trusted touchEnd returns all pedals neutral',pass:true,observed:events});fs.writeFileSync(out,JSON.stringify(report,null,2));

 await page.keyboard.down('w');
 const accelerated=await assertState(frame,'actual W accelerated with native frames',d=>d.camera==='COCKPIT'&&d.cabinActive==='true'&&Number(d.speed)>=10&&Number(d.routeProgress)>.009,10);
 await page.keyboard.up('w');await page.keyboard.down('Space');
 const stopped=await assertState(frame,'actual Space brake full stop threshold',d=>Math.abs(Number(d.speed))<=2,8);await page.keyboard.up('Space');
 await assertState(frame,'actual cockpit remains active after trusted keyboard and touch driving',d=>d.camera==='COCKPIT'&&d.cabinActive==='true'&&d.cabinDisplay==='true'&&d.cameraNear==='0.095',0);
 await page.keyboard.press('p');const paused=await assertState(frame,'actual P pause',d=>d.state==='paused',1);
 await nativeStep(frame);await assertState(frame,'paused clock remains frozen after native rendered step',d=>d.state==='paused'&&d.elapsed===paused.elapsed&&d.camera==='COCKPIT'&&d.cabinActive==='true',0);
 await click(page,frame,'[data-screen="paused"] [data-action="resume"]');await assertState(frame,'actual resume in selected cockpit',d=>d.state==='playing'&&d.camera==='COCKPIT'&&d.cabinActive==='true',1);await page.keyboard.press('c');await nativeStep(frame);await assertState(frame,'actual C restores CHASE and original exterior lens/material state',d=>d.camera==='CHASE'&&d.cabinActive==='false'&&d.cabinDisplay==='false'&&d.cameraNear==='0.42',1);
 await page.keyboard.press('r');await assertState(frame,'actual recovery cost and preserved objective',d=>Number(d.elapsed)>=Number(paused.elapsed)+7.8&&Number(d.integrity)<=95&&d.checkpoint==='0',2);
 await page.keyboard.press('p');await assertState(frame,'pause before restart',d=>d.state==='paused',1);
 await click(page,frame,'[data-screen="paused"] [data-action="restart"]');await assertState(frame,'actual restart resets mission',d=>d.state==='playing'&&d.checkpoint==='0'&&d.integrity==='100'&&d.crewOnboard==='false',1);
 await page.keyboard.press('p');await assertState(frame,'pause before menu',d=>d.state==='paused',1);
 await click(page,frame,'[data-screen="paused"] [data-action="menu"]');await assertState(frame,'actual return to mission menu',d=>d.state==='menu',1);
 await select(frame,'[data-profile-select]','standard');await assertState(frame,'return to Standard restores original sky and single day beam',d=>d.profile==='standard'&&d.skyProfile==='standard'&&d.headlightCount==='1',1);
 await click(page,frame,'[data-action="start"]');await assertState(frame,'real Standard deploy',d=>d.state==='playing'&&d.profile==='standard'&&d.headlightCount==='1',1);
 await page.keyboard.press('p');await assertState(frame,'pause Standard for profile selection',d=>d.state==='paused',1);
 await click(page,frame,'[data-screen="paused"] [data-action="menu"]');await assertState(frame,'return to profile picker',d=>d.state==='menu',1);
 await select(frame,'[data-profile-select]','whiteout');await assertState(frame,'Whiteout restore original profile and single beam',d=>d.profile==='whiteout'&&d.skyProfile==='whiteout'&&d.headlightCount==='1',1);
 await click(page,frame,'[data-action="start"]');await assertState(frame,'actual Whiteout deploy',d=>d.state==='playing'&&d.profile==='whiteout'&&d.headlightCount==='1',1);await nativeStep(frame);
 assert.equal(report.requests['cinematic/nightfall-environment.hdr'],952192);assert.equal(report.requests['cinematic/nightfall-sky.jpg'],63699);assert.equal(report.requests['world-assets/site/beam_wall_01_diff_1k.jpg'],224751);assert.equal(report.requests['world-assets/site/grey_roof_tiles_02_diff_1k.jpg'],402212);assert.equal(report.requests['premium-assets/race-marshal-lod1.glb'],655812);assert.equal(report.requests['premium-assets/snowmobile-v1-lod1.glb'],1078528);assert.equal(report.requests['terrain-assets/geology-normal-rg8.bin'],688128);assert.equal(report.requests['terrain-assets/san-juan-relief-r16.bin'],1152000);assert.equal(report.requests['terrain-assets/geology-cover-ba8.bin'],undefined);assert.equal(report.requests['terrain-assets/geology-cover.json'],undefined);
 for(const id of ['snow_02','snow_05','asphalt_snow','rock_face_04','pine_bark','wood_planks','corrugated_metal','facade_concrete']){const file='world-assets/'+id+'-rough.webp';assert.equal(report.requests[file],fs.statSync(path.join(root,file)).size);}
 assert.deepEqual(report.remote,[]);assert.deepEqual(report.missing,[]);assert.deepEqual(report.errors,[]);assert.deepEqual(report.warnings,[]);assert.deepEqual(report.httpErrors,[]);assert.deepEqual(report.requestFails,[]);
 report.checks.push({label:'all eight original local roughness WebP requests and verified unchanged sky/site/rig/terrain, no held BA dependencies; real cockpit reuses original coachwork, no errors or remote',pass:true});
 requireAssetHeaders('compact');report.coreGate={pass:true,checks:report.checks.length,nativeFrames:report.nativeFrames.length};fs.writeFileSync(out,JSON.stringify(report,null,2));console.log('STRICT PIXEL BUDGET + RETAINED RG8 NATIVE COMPACT TOUCH PASS',report.checks.length,'checks',report.nativeFrames.length,'native frames');
 const actualRouteGL=()=>frame.evaluate(()=>{const gl=document.querySelector('#game-canvas').getContext('webgl2');return {state:document.querySelector('#game').dataset.state,contextLost:gl.isContextLost(),error:gl.getError()};});
 report.routeGL={before:await actualRouteGL()};assert.deepEqual(report.routeGL.before,{state:'playing',contextLost:false,error:0});fs.writeFileSync(out,JSON.stringify(report,null,2));
 await runActualArrowRoute({page,frame,report,save:()=>fs.writeFileSync(out,JSON.stringify(report,null,2)),nativeStep,click,select,assertState});
 report.routeGL.after=await actualRouteGL();assert.deepEqual(report.routeGL.after,{state:'playing',contextLost:false,error:0});const compactPng=path.join(path.dirname(out),'frostline-c27-compact-cockpit-crew.png');const compactImage=await page.screenshot({path:compactPng,type:'png',scale:'css',timeout:20000});const compactDimensions=pngDimensions(compactImage,390,220);report.compactCockpitScreenshot={file:path.basename(compactPng),dimensions:compactDimensions,sha256:createHash('sha256').update(compactImage).digest('hex'),bytes:compactImage.length,actualViewport:[390,220],actualCrew:await frame.evaluate(()=>({...document.querySelector('#game').dataset})),glAfter:await actualRouteGL()};assert.deepEqual(report.compactCockpitScreenshot.glAfter,{state:'playing',contextLost:false,error:0});fs.writeFileSync(out,JSON.stringify(report,null,2));
 assert.equal(report.arrowRouteProof?.pass,true);requireAssetHeaders('compact');assert.deepEqual(report.remote,[]);assert.deepEqual(report.missing,[]);assert.deepEqual(report.errors,[]);assert.deepEqual(report.warnings,[]);assert.deepEqual(report.httpErrors,[]);assert.deepEqual(report.requestFails,[]);
 report.checks.push({label:'actual visible compact arrow-only route in authentic cockpit with trusted native keyboard, retained early advisory and actual original crew transfer',pass:true,observed:report.arrowRouteProof.events});report.pass=true;fs.writeFileSync(out,JSON.stringify(report,null,2));console.log('C25 DESKTOP + COMPACT ONE KTX2 WORKER + FULL CORE + ACTUAL COCKPIT COMPACT ARROW CREW ROUTE PASS',report.checks.length,'checks',report.nativeFrames.length,'native frames');
}catch(e){report.pass=false;report.failure=e.message;console.log('FOCUSED FAILED',e.message);process.exitCode=1}
finally{releaseCompactStatic();clearInterval(persistPartial);fs.writeFileSync(out,JSON.stringify(report,null,2));console.log('REPORT',out,report.pass,report.checks.length,'checks');if(ctx)await ctx.close();await browser.close();server.close();}
