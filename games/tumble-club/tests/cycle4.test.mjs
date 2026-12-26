import assert from 'node:assert/strict';
import test from 'node:test';
import { GameLifecycleBridge, BRIDGE_NAMESPACE, GRAPHICS_ERROR, CONTEXT_ERROR } from '../src/game/bridge.ts';
import { safeFrameDelta } from '../src/game/quality.ts';

function fixture(){
  const sent=[],listeners=new Set();
  const parent={postMessage:(data,target)=>sent.push({data,target})};
  const host={parent,addEventListener:(name,cb)=>{assert.equal(name,'message');listeners.add(cb);},removeEventListener:(name,cb)=>listeners.delete(cb)};
  const event=(source,data,ports=[])=>{for(const cb of [...listeners])cb({source,data,ports});};
  const port=()=>({messages:[],started:0,closed:0,postMessage(v){this.messages.push(v)},start(){this.started++},close(){this.closed++}});
  return {host,parent,sent,listeners,event,port};
}
test('validated hub bridge sends ready/error, rejects spoofed parent and replays latest state to authentic port',()=>{
  const f=fixture(),b=new GameLifecycleBridge(f.host);
  b.ready();b.ready();
  assert.deepEqual(f.sent,[{data:{namespace:BRIDGE_NAMESPACE,type:'GAME_READY'},target:'*'}]);
  const bad=f.port();
  f.event({}, {namespace:BRIDGE_NAMESPACE,type:'BRIDGE_INIT'},[bad]);
  f.event(f.parent,{namespace:'wrong',type:'BRIDGE_INIT'},[bad]);
  f.event(f.parent,{namespace:BRIDGE_NAMESPACE,type:'PAUSE_REQUEST'},[bad]);
  assert.equal(bad.started,0);assert.equal(bad.messages.length,0);
  const good=f.port();
  f.event(f.parent,{namespace:BRIDGE_NAMESPACE,type:'BRIDGE_INIT'},[good]);
  assert.equal(good.started,1);assert.deepEqual(good.messages,[{namespace:BRIDGE_NAMESPACE,type:'GAME_READY'}]);
  b.error(true);b.error(true);
  assert.deepEqual(good.messages.at(-1),{namespace:BRIDGE_NAMESPACE,type:'GAME_ERROR',payload:{message:CONTEXT_ERROR}});
  assert.equal(good.messages.length,2);
  const late=f.port();f.event(f.parent,{namespace:BRIDGE_NAMESPACE,type:'BRIDGE_INIT'},[late]);
  assert.equal(good.closed,1);
  assert.deepEqual(late.messages,[{namespace:BRIDGE_NAMESPACE,type:'GAME_ERROR',payload:{message:CONTEXT_ERROR}}]);
  b.dispose();assert.equal(late.closed,1);assert.equal(f.listeners.size,0);
});

test('unsupported WebGL lifecycle error is fixed, bounded, terminal and replayed after late init',()=>{
  const f=fixture(),b=new GameLifecycleBridge(f.host);
  b.error();b.ready();b.error();
  assert.equal(f.sent.length,1);
  assert.deepEqual(f.sent[0].data,{namespace:BRIDGE_NAMESPACE,type:'GAME_ERROR',payload:{message:GRAPHICS_ERROR}});
  assert.ok(GRAPHICS_ERROR.length<=300);
  const p=f.port();f.event(f.parent,{namespace:BRIDGE_NAMESPACE,type:'BRIDGE_INIT'},[p]);
  assert.deepEqual(p.messages,[f.sent[0].data]);
  b.dispose();
  const alone=new GameLifecycleBridge(null);assert.doesNotThrow(()=>{alone.ready();alone.error();alone.dispose();});
});

test('RAF clock cannot produce negative, nonfinite or excessive visual timestep',()=>{
  assert.equal(safeFrameDelta(-30000),0);assert.equal(safeFrameDelta(-1),0);
  assert.equal(safeFrameDelta(NaN),0);assert.equal(safeFrameDelta(Infinity),0);
  assert.equal(safeFrameDelta(16),.016);assert.equal(safeFrameDelta(999),.1);
});
