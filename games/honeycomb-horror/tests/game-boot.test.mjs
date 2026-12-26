import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameBridge,createWebGL2Renderer,WebGLUnavailableError,BRIDGE_NAMESPACE} from '../src/game-boot.js';

test('bridge validates actual parent source/namespace/init, replays early failure to late port, bounds error payload',()=>{
 const fallback=[],sent=[],bad=[];let listener,start=0,closed=0;
 const parent={postMessage(message,target){fallback.push({message,target})}};
 const host={parent,addEventListener(type,fn){assert.equal(type,'message');listener=fn;},removeEventListener(){}};
 const bridge=createGameBridge(host);
 bridge.error('A'.repeat(460));
 assert.equal(fallback.length,1);assert.equal(fallback[0].target,'*');
 assert.equal(fallback[0].message.type,'GAME_ERROR');assert.equal(fallback[0].message.namespace,BRIDGE_NAMESPACE);
 assert.equal(fallback[0].message.payload.message.length,300);
 const badPort={postMessage(m){bad.push(m)},start(){}};
 listener({source:{},data:{namespace:BRIDGE_NAMESPACE,type:'BRIDGE_INIT'},ports:[badPort]});
 listener({source:parent,data:{namespace:'wrong',type:'BRIDGE_INIT'},ports:[badPort]});
 listener({source:parent,data:{namespace:BRIDGE_NAMESPACE,type:'OTHER'},ports:[badPort]});
 assert.equal(bad.length,0);
 const port={postMessage(m){sent.push(m)},start(){start++},close(){closed++}};
 listener({source:parent,data:{namespace:BRIDGE_NAMESPACE,type:'BRIDGE_INIT'},ports:[port]});
 assert.equal(start,1);assert.equal(sent.length,1);assert.equal(sent[0].type,'GAME_ERROR');
 bridge.ready();assert.equal(sent[1].type,'GAME_READY');
 assert.equal(fallback.length,1);bridge.dispose();assert.equal(closed,1);
});

test('WebGL2 preflight reuses the exact r170 canvas context attrs; unsupported throws recoverable typed error before renderer',()=>{
 let rendererConstructed=0,requested=[],optionsUsed;
 class Renderer {constructor(o){rendererConstructed++;optionsUsed=o;}}
 const canvas={style:{},getContext(kind,attrs){requested.push({kind,attrs});return {}}};
 const doc={createElement(type){assert.equal(type,'canvas');return canvas}};
 const instance=createWebGL2Renderer({WebGLRenderer:Renderer},{antialias:true,powerPreference:'high-performance'},doc);
 assert.ok(instance instanceof Renderer);assert.equal(rendererConstructed,1);
 assert.equal(optionsUsed.canvas,canvas);assert.equal(optionsUsed.context,undefined);
 assert.deepEqual(requested,[{kind:'webgl2',attrs:{alpha:true,depth:true,stencil:false,antialias:true,premultipliedAlpha:true,
  preserveDrawingBuffer:false,powerPreference:'high-performance',failIfMajorPerformanceCaveat:false}}]);
 const denied={createElement(){return {style:{},getContext(){return null;}}}};
 assert.throws(()=>createWebGL2Renderer({WebGLRenderer:Renderer},{},denied),WebGLUnavailableError);
 assert.equal(rendererConstructed,1);
});
