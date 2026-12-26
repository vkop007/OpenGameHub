import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import {NoiseField,NOISE_PROFILES} from '../src/noise-field.js';
const runtimeURL=new URL('../vendor/three.module.min.js',import.meta.url).href;
registerHooks({resolve(specifier,context,nextResolve){return specifier==='three'?{url:runtimeURL,shortCircuit:true}:nextResolve(specifier,context)}});
const THREE=await import(runtimeURL);
const {HorrorCharacterAI}=await import('../src/monster.js');
const {HorrorAIDirector,AIState}=await import('../src/ai-director.js');

function fixture(){
 const room=(key,x)=>({key,center:{x,z:0},doors:new Set(),neighbors:[]});
 const rooms=new Map([['a',room('a',0)],['b',room('b',10)],['c',room('c',20)],['d',room('d',30)]]);
 const doors=[];
 for(const [a,b,x] of [['a','b',5],['b','c',15],['c','d',25]]){
  const p=rooms.get(a),q=rooms.get(b);p.doors.add(0);p.neighbors[0]=b;q.doors.add(1);q.neighbors[1]=a;
  const door={roomA:a,roomB:b,isExterior:false,center:{x,z:0},open:false,progress:0};
  doors.push(door);
 }
 const find=(x,z)=>[...rooms.values()].find(r=>Math.hypot(x-r.center.x,z-r.center.z)<4.95);
 const graph={rooms};
 return {graph,doors,find,field:new NoiseField(graph,doors)};
}

test('logical room acoustics distinguish walking/sprinting, and closed portals damp sound',()=>{
 const f=fixture();const origin={x:4,z:0},listener={x:6,z:0};
 f.field.emit('walk',origin,'a');
 assert.equal(f.field.heardBy('b',listener),null);
 f.doors[0].progress=1;
 const walk=f.field.heardBy('b',listener);
 assert.ok(walk && walk.kind==='walk');
 assert.deepEqual(walk.position,{x:5,z:0});
 f.field.reset();f.doors[0].progress=0;
 f.field.emit('sprint',origin,'a');
 const behindDoor=f.field.heardBy('b',listener);
 assert.ok(behindDoor && behindDoor.kind==='sprint');
 f.doors[0].progress=1;
 const open=f.field.heardBy('b',listener);
 assert.ok(open.strength>behindDoor.strength);
 assert.ok(open.strength<1);
});
test('stimulus uses fixed event snapshot, expires, and cannot leak from disconnected or outside room',()=>{
 const f=fixture(),at={x:1,z:0};
 assert.equal(f.field.emit('door',at,'exterior'),null);
 f.field.emit('sprint',at,'a');at.x=999;
 assert.deepEqual(f.field.heardBy('a',{x:0,z:0}).position,{x:1,z:0});
 for(const d of f.doors)d.progress=1;
 assert.equal(f.field.heardBy('d',{x:30,z:0}),null);
 f.field.tick(NOISE_PROFILES.sprint.ttl+.01);
 assert.equal(f.field.heardBy('a',{x:0,z:0}),null);
 assert.equal(f.field.events.length,0);
});
function makeMonster(f,name,start='a'){
 const group=new THREE.Group(),mesh=new THREE.Mesh(new THREE.BoxGeometry(.4,1.5,.4),new THREE.MeshStandardMaterial());
 mesh.position.y=.75;group.add(mesh);
 const scene=new THREE.Scene();
 const m=new HorrorCharacterAI(scene,{scene:group,animations:[]},f.graph,f.doors,f.find,{name,startRoomKey:start,territoryRooms:[start],patrolRoute:[start],hearingSensitivity:1});
 m.yaw=Math.PI/2;m.root.rotation.y=m.yaw;
 return m;
}
test('actual monster hearing creates suspicion, not visual last-known position or chase authorization',()=>{
 const f=fixture(),m=makeMonster(f,'TestListener');
 const wall={ax:5,az:-4,bx:5,bz:4,halfThick:.30};
 const director=new HorrorAIDirector([wall],f.graph,f.find,f.field);director.register(m);
 f.field.emit('sprint',{x:5.6,z:0},'b');
 const first=director.update(.04,{x:10,z:0},true);
 assert.equal(m.state,AIState.SUSPICIOUS);
 assert.equal(first.activeHunterName,null);
 assert.equal(m.lastKnownPos,null);
 assert.equal(m.awareness,0);
 assert.deepEqual(m.lastHeardCue.position,{x:5,z:0});
 const fixed={...m.lastHeardCue.position};
 director.update(.10,{x:12,z:0},true);
 assert.deepEqual(m.lastHeardCue.position,fixed);
 assert.equal(m.lastKnownRoomKey,null);
 assert.equal(director.hasActiveHunter(),false);
 director.reset();assert.equal(m.lastHeardCue,null);assert.equal(m.hearingTimer,0);assert.equal(f.field.events.length,0);
});
test('real visual detection still grants exactly one active hunter; hearing alone never does',()=>{
 const f=fixture(),a=makeMonster(f,'ListenerA'),b=makeMonster(f,'ListenerB');
 b.root.position.x=-.8;b.yaw=Math.PI/2;
 const d=new HorrorAIDirector([],f.graph,f.find,f.field);d.register(a);d.register(b);
 for(let i=0;i<12;i++)d.update(.05,{x:1,z:0},true);
 assert.ok(d.hasActiveHunter());
 assert.ok([a,b].filter(m=>m.state===AIState.PLAYER_DETECTED||m.state===AIState.CHASING).length<=1);
 assert.ok(d.activeHunter===a||d.activeHunter===b);
});
