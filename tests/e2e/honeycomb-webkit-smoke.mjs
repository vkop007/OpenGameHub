import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

// Opt-in native WebKit engine smoke. This is not branded Safari or a physical
// device. No browser flags that force a renderer, no remote assets or stubs.
const require = createRequire(import.meta.url);
const { webkit } = require(process.env.OGH_PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(import.meta.dirname, '../..');
const registry = JSON.parse(fs.readFileSync(path.join(root, 'generated/games.json'), 'utf8'));
const game = registry.games.find(g => g.id === 'honeycomb-horror');
assert.ok(game && game.status === 'published', 'Honeycomb must be present in the real production registry');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function bounded(operation, ms, label) {
  let timer;
  try { return await Promise.race([operation, new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' watchdog')),ms);})]); }
  finally { clearTimeout(timer); }
}

async function startServer() {
  const s = createServer();
  await new Promise((resolve,reject) => {s.once('error',reject);s.listen(0,'127.0.0.1',resolve);});
  const port = s.address().port;
  await new Promise(resolve => s.close(resolve));
  const cwd = path.join(root, 'apps/web');
  const child = spawn(process.execPath,[path.join(cwd,'node_modules/next/dist/bin/next'),'start','-H','127.0.0.1','-p',String(port)],{cwd,stdio:['ignore','pipe','pipe']});
  let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
  const base=`http://127.0.0.1:${port}`;
  for(let i=0;i<120;i++){
    if(child.exitCode!==null)break;
    try{const r=await fetch(base,{signal:AbortSignal.timeout(1000)});if(r.ok)return {base,close:()=>child.kill()};}catch{}
    await sleep(250);
  }
  child.kill();throw new Error('Local production server not ready: '+logs.slice(-1500));
}

async function testMode(browser, base, forceFallback) {
  const label = forceFallback ? 'forced-native-missing' : 'default-capability';
  const context = await browser.newContext({viewport:{width:1100,height:800},reducedMotion:'reduce',serviceWorkers:'block'});
  const started = Date.now(), log={mode:label,remoteHttp:[],pageErrors:[],consoleWarnings:[],failed:[],responses:[],assetBodies:[],milestones:[]};
  const bodies=[];
  const mark=(name,details={})=>log.milestones.push({name,elapsedMs:Date.now()-started,...details});
  try {
    await context.route('**/*', route=>{
      const url=new URL(route.request().url());
      if(/^https?:$/.test(url.protocol)&&url.origin!==base){log.remoteHttp.push(url.origin+url.pathname);return route.abort();}
      return route.continue();
    });
    await context.addInitScript(({force})=>{
      if(window.top!==window && force){
        // Simulates browsers whose native Compression Streams API is missing,
        // without changing shipped files, requests, security or game state.
        Object.defineProperty(globalThis,'DecompressionStream',{value:undefined,configurable:true,writable:true});
      }
    },{force:forceFallback});
    const page=await context.newPage();
    page.on('pageerror',e=>log.pageErrors.push(e.message));
    page.on('console',m=>{if(['warning','error'].includes(m.type()))log.consoleWarnings.push(m.text().slice(0,300));});
    page.on('framedetached',f=>{if(f.url().includes('/_games/'))mark('actual-game-frame-detached',{path:new URL(f.url()).pathname});});
    page.on('requestfailed',r=>log.failed.push({path:new URL(r.url()).pathname,error:r.failure()?.errorText}));
    page.on('response',r=>{
      const u=new URL(r.url());
      if(u.pathname.includes('/_games/')&&(u.pathname.endsWith('.glb.gz')||u.pathname.includes('fflate')||r.status()>=400)){
        log.responses.push({path:u.pathname,status:r.status(),contentType:r.headers()['content-type'],encoding:r.headers()['content-encoding']||null});
        if(u.pathname.endsWith('/horror_girl.glb.gz')&&r.status()===200){
          bodies.push(r.body().then(b=>({bytes:b.length,magic:b.subarray(0,4).toString('hex')})).catch(e=>({unavailable:String(e).slice(0,200)})));
        }
      }
    });
    page.setDefaultTimeout(12000);
    await page.goto(base+'/games/honeycomb-horror',{waitUntil:'domcontentloaded',timeout:30000});
    await page.getByTestId('player-start-button').click();mark('actual-platform-play-click');
    let state=null, terminalError=null;
    // Do not interrupt an expensive synchronous renderer/asset boot with a
    // short repeated child evaluation. Wait for the actual game terminal state
    // or parent recovery. The parent may unmount a failed game iframe.
    const deadline=Date.now()+120000;
    let frame=null;
    const parentError=page.getByTestId('player-error-overlay');
    while(Date.now()<deadline){
      frame=page.frames().find(f=>f.url().startsWith(base+game.playUrl));
      if(frame)break;
      if(await parentError.isVisible().catch(()=>false)){terminalError=(await parentError.innerText()).slice(0,400);break;}
      await sleep(350);
    }
    if(frame&&!terminalError){
      const remaining=Math.max(1000,deadline-Date.now());
      try{
        const result=await bounded(Promise.race([
          frame.waitForFunction(()=>window.__READY===true||window.__BOOT_FAILED===true,null,{polling:1000,timeout:remaining}).then(()=> 'child'),
          parentError.waitFor({state:'visible',timeout:remaining}).then(()=> 'parent')
        ]),remaining+1000,'game readiness');
        if(result==='parent')terminalError=(await parentError.innerText()).slice(0,400);
        else state=await bounded(frame.evaluate(()=>{
          let nativeGzip=false;
          try{nativeGzip=typeof DecompressionStream==='function'&&!!new DecompressionStream('gzip');}catch{}
          return {ready:window.__READY===true,failed:window.__BOOT_FAILED===true,origin:window.origin,secure:isSecureContext,compression:typeof DecompressionStream,nativeGzip,startEnabled:!!document.getElementById('start-btn')&&!document.getElementById('start-btn').disabled,overlay:document.getElementById('overlay')?.innerText?.slice(0,240)};
        }),20000,'terminal child evaluation');
      }catch(error){
        // A game error can detach the frame before the parent overlay paints.
        try{await parentError.waitFor({state:'visible',timeout:8000});terminalError=(await parentError.innerText()).slice(0,400);}
        catch{throw error;}
      }
    }
    if(state?.failed||terminalError){
      const parentError=page.getByTestId('player-error-overlay');
      await parentError.waitFor({state:'visible',timeout:12000});
      terminalError=(await parentError.innerText()).slice(0,400);
      assert.ok(await page.getByTestId('player-retry-button').isVisible(),'Explicit recovery UI required');
      // A hosted WebKit VM may lack WebGL2. That is a supported error outcome,
      // not a successful game boot. Other asset/loader/runtime errors fail.
      assert.match(terminalError,/WebGL 2 graphics are unavailable/i,`${label} game error: ${terminalError}`);
      assert.equal(log.remoteHttp.length,0,'Unexpected remote HTTP requests');
      assert.equal(log.pageErrors.length,0,'Unexpected page exceptions');
      mark('explicit-renderer-unavailable-recovery',{terminalError});
      return {...log,outcome:'graphics-unavailable-recovery',gameReady:false};
    }
    assert.ok(state?.ready&&!state.failed,`${label}: actual game did not report READY before watchdog`);
    assert.equal(state.origin,'null','Expected real opaque iframe origin');
    assert.equal(state.secure,true,'Expected secure localhost context');
    if(forceFallback)assert.equal(state.compression,'undefined','Native API not actually disabled in child');
    const iframe=page.getByTestId('game-iframe');
    const sandbox=await iframe.getAttribute('sandbox');
    assert.ok(sandbox?.includes('allow-scripts')&&!sandbox.includes('allow-same-origin'),'Actual game sandbox must remain opaque');
    await page.getByTestId('player-loading-overlay').waitFor({state:'hidden',timeout:12000});
    assert.ok(log.responses.some(r=>r.path.endsWith('/horror_girl.glb.gz')&&r.status===200),'Actual character response missing');
    log.assetBodies=await bounded(Promise.all(bodies),10000,'character body inspection');
    const raw=log.assetBodies.some(b=>b.magic==='676c5446');
    const gzip=log.assetBodies.some(b=>b.magic?.startsWith('1f8b08'));
    const fallback=log.responses.some(r=>r.path.includes('fflate-gunzip')&&r.status===200);
    if(forceFallback&&!raw)assert.ok(fallback,'Forced local fallback module was not requested');
    if(!forceFallback&&state.nativeGzip&&gzip)assert.ok(!fallback,'Native gzip available but JS fallback loaded');
    if(!forceFallback&&!state.nativeGzip&&!raw)assert.ok(fallback,'Native gzip unavailable without observed local fallback');
    const pathEvidence=raw?'raw-glb-auto-content-decode':fallback?'local-fflate-request-and-ready':gzip&&state.nativeGzip?'native-capable-gzip-response-and-ready':'ready-mode-not-directly-observed';
    assert.equal(log.remoteHttp.length,0,'Unexpected remote HTTP requests');
    assert.equal(log.pageErrors.length,0,'Unexpected page exceptions');
    assert.ok(state.startEnabled,'Real game Start remained disabled after READY');
    mark('actual-game-ready',{state,pathEvidence});
    frame=page.frames().find(f=>f.url().startsWith(base+game.playUrl));
    assert.ok(frame,'Actual ready game frame missing');
    let input;
    try {
      await frame.locator('#start-btn').click({timeout:15000});mark('actual-game-start-click');
      // Pointer lock can be denied in automation; never equate this click with
      // successful gameplay or physical-device control. Record actual state.
      await sleep(500);
      input=await bounded(frame.evaluate(()=>({pointerLocked:!!document.pointerLockElement,overlayVisible:getComputedStyle(document.getElementById('overlay')).display!=='none',ready:window.__READY===true})),20000,'post-start evaluation');
      assert.equal(input.ready,true,'Game lost ready state after real Start click');
    } catch (error) {
      let recovery=null;
      try{await parentError.waitFor({state:'visible',timeout:8000});recovery=(await parentError.innerText()).slice(0,400);}catch{}
      mark('post-ready-input-not-verified',{error:String(error).slice(0,350),recovery});
      // Genuine context interruption is an explicit recovered graphics error,
      // not successful input. Other detached/unknown behavior is a failure.
      if(recovery&&/graphics context was interrupted|WebGL 2 graphics are unavailable/i.test(recovery)){
        assert.ok(await page.getByTestId('player-retry-button').isVisible(),'Graphics interruption requires visible retry');
        assert.equal(log.remoteHttp.length,0);assert.equal(log.pageErrors.length,0);
        return {...log,outcome:'ready-then-graphics-recovery',gameReady:true,pathEvidence,forceNativeMissing:forceFallback,inputVerified:false};
      }
      throw error;
    }
    assert.equal(log.remoteHttp.length,0,'Unexpected remote HTTP requests after Start');
    assert.equal(log.pageErrors.length,0,'Unexpected page exceptions after Start');
    assert.ok(log.responses.every(r=>r.status<400),'Unexpected game asset HTTP failure');
    mark('post-click-state',{input});
    return {...log,outcome:'ready',gameReady:true,nativeCompression:state.compression,forceNativeMissing:forceFallback,pathEvidence,input};
  }catch(error){console.error(JSON.stringify({...log,outcome:'failed',error:String(error)},null,2));throw error;}
  finally{await bounded(context.close(),10000,'context close');}
}

const server=await startServer();let browser;
try{
  browser=await webkit.launch({headless:true,timeout:30000});
  console.log(JSON.stringify({engine:'Playwright WebKit (not branded Safari)',browserVersion:browser.version(),platform:process.platform,arch:process.arch,game:game.id,version:game.version}));
  const results=[];
  for(const force of [false,true]){try{const report=await testMode(browser,server.base,force);results.push(report);console.log(JSON.stringify(report,null,2));}catch(error){results.push({mode:force?'forced-native-missing':'default-capability',outcome:'failed',error:String(error)});}}
  console.log(JSON.stringify({summary:results.map(r=>({mode:r.mode,outcome:r.outcome,gameReady:r.gameReady,pathEvidence:r.pathEvidence})),note:'Graphics-unavailable is explicit recovery coverage only, not gameplay. No hardware FPS or physical mobile claim.'}));
  if(results.some(r=>r.outcome==='failed'))throw new Error('One or more WebKit modes failed; inspect independent boot/input evidence above');
}finally{try{if(browser)await bounded(browser.close(),10000,'browser close');}finally{server.close();}}
