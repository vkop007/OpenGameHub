import test from 'node:test';
import assert from 'node:assert/strict';
import { createDoorVisibility, canRenderDoorFrom, binInstanceTransforms } from '../src/visibility.js';

const room=(key,x,z=0)=>({key,center:{x,z}});
function fixture() {
  const A=room('a',0),B=room('b',10),C=room('c',20);
  const rooms=new Map([['a',A],['b',B],['c',C]]);
  const interiorAB={roomA:'a',roomB:'b',isExterior:false,center:{x:5,z:0},open:false,progress:0};
  const interiorBC={roomA:'b',roomB:'c',isExterior:false,center:{x:15,z:0},open:false,progress:0};
  const entry={roomA:'a',roomB:'exterior',isExterior:true,center:{x:-5,z:0},open:false,progress:0};
  const exit={roomA:'c',roomB:'exterior',isExterior:true,center:{x:25,z:0},open:false,progress:0};
  const doors=[interiorAB,interiorBC,entry,exit];
  const find=(x,z)=>[A,B,C].find(r=>Math.hypot(x-r.center.x,z-r.center.z)<4.7);
  const query=createDoorVisibility({rooms},doors,find,6);
  return {interiorAB,interiorBC,entry,exit,doors,query};
}

test('closed opaque room culls only occluded door models',()=>{
  const f=fixture(), q=f.query({x:0,z:0});
  assert.deepEqual([...q.visible],['a']);
  assert.equal(canRenderDoorFrom(f.interiorAB,q),true);
  assert.equal(canRenderDoorFrom(f.entry,q),true);
  assert.equal(canRenderDoorFrom(f.interiorBC,q),false);
  assert.equal(canRenderDoorFrom(f.exit,q),false);
});
test('open or even slightly moving portal conservatively reveals adjacent rooms',()=>{
  const f=fixture();
  f.interiorAB.open=true;
  let q=f.query({x:0,z:0});
  assert.deepEqual([...q.visible],['a','b']);
  assert.equal(canRenderDoorFrom(f.interiorBC,q),true);
  f.interiorAB.open=false;f.interiorAB.progress=.02;
  f.interiorBC.progress=.25;
  q=f.query({x:0,z:0});
  assert.deepEqual([...q.visible],['a','b','c']);
});
test('outside camera retains exterior doors, only seeds interior via open outer door',()=>{
  const f=fixture();
  const closed=f.query({x:-13,z:0});
  assert.equal(canRenderDoorFrom(f.entry,closed),true);
  assert.equal(canRenderDoorFrom(f.exit,closed),true);
  assert.equal(canRenderDoorFrom(f.interiorAB,closed),false);
  f.entry.open=true;
  const open=f.query({x:-13,z:0});
  assert.equal(open.visible.has('a'),true);
  assert.equal(canRenderDoorFrom(f.interiorAB,open),true);
});
test('open exit & small doorway gaps keep external render conservative',()=>{
  const f=fixture();f.interiorAB.open=true;f.interiorBC.open=true;f.exit.open=true;
  assert.equal(f.query({x:0,z:0}).maySeeExterior,true);
  const nearPortal=f.query({x:5,z:0}); // room lookup gap
  assert.equal(nearPortal.visible.has('a'),true);
  assert.equal(nearPortal.visible.has('b'),true);
});
test('aerial inspection disables all portal culling',()=>{
  const f=fixture(),q=f.query({x:0,z:0},true);
  assert.ok(f.doors.every(d=>canRenderDoorFrom(d,q)));
});
test('spatial bins preserve each original transform exactly once',()=>{
  const matrix=(x,z)=>({elements:[1,0,0,0,0,1,0,0,0,0,1,0,x,0,z,1]});
  const all=[matrix(-2,-2),matrix(2,2),matrix(3,3),matrix(44,1),matrix(4,50)];
  const batches=binInstanceTransforms(all,32);
  assert.equal(batches.length,4);
  assert.equal(batches.flat().length,all.length);
  assert.ok(all.every(m=>batches.flat().filter(b=>b===m).length===1));
  assert.equal(binInstanceTransforms(all,0)[0],all);
});

test('closed outside-facing doors behind opaque facades remain culled',()=>{
  const f=fixture(), q=f.query({x:-13,z:0});
  f.entry.normal={x:-1,z:0};f.exit.normal={x:1,z:0};
  assert.equal(canRenderDoorFrom(f.entry,q),true);
  assert.equal(canRenderDoorFrom(f.exit,q),false);
  f.exit.progress=.05;
  assert.equal(canRenderDoorFrom(f.exit,q),true);
});
