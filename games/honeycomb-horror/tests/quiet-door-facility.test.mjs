import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {commandDoor,commitDoorMotion,clearDoorMotion,motionProfile,DOOR_MOTION} from '../src/door-motion.js';
import {NoiseField,NOISE_PROFILES} from '../src/noise-field.js';
import {HorrorAudio} from '../src/audio.js';
const runtimeURL=new URL('../vendor/three.module.min.js',import.meta.url).href;
registerHooks({resolve(s,c,n){return s==='three'?{url:runtimeURL,shortCircuit:true}:n(s,c)}});
const THREE=await import(runtimeURL);
const {buildMazeGraph,buildMaze3D,updateDoors,setDoorImmediate,resolvePlayerCollisions,ENTRANCE_KEY,EXIT_KEY,HEX_RADIUS}=await import('../src/maze.js');
const {HorrorCharacterAI}=await import('../src/monster.js');
const {planFacilityStations}=await import('../src/room-dressing.js');
const {drainagePlan,createFacilityDrain}=await import('../src/facility-drain.js');

function makeMaze(animated=true){
 const graph=buildMazeGraph(),mat=new THREE.MeshStandardMaterial();
 const group=new THREE.Group(),leaf=new THREE.Mesh(new THREE.BoxGeometry(2,2.65,.15),mat);
 leaf.name='TestLeaf';group.add(leaf);
 const clip=new THREE.AnimationClip('WoodenHorrorDoor_Opening',2.4,[new THREE.NumberKeyframeTrack('TestLeaf.rotation[y]',[0,2.4],[0,Math.PI*.5])]);
 const maze=buildMaze3D(graph,{wall:mat,floor:mat,ceiling:mat,doorLeaf:mat,doorFrame:mat},animated?{scene:group,animations:[clip]}:null);
 const door=maze.doors.find(d=>d.doorRole==='entry');
 return {graph,maze,door,mat};
}
function audioSpy(){
 const events=[];
 return {events,playDoorHandleGrab(p,g){events.push(['grab',g])},playDoorLatchClick(p,g){events.push(['click',g])},
  startDoorCreak(p,g,s){events.push(['creak',g,s]);return {gainScale:g}},
  updateDoorCreak(){},stopDoorCreak(){events.push(['stop'])},
  playDoorStopThud(p,close,g){events.push(['thud',close,g])}};
}

test('existing animated wooden door eases slower with lower timed foley, same final hinge state',()=>{
 const normal=makeMaze(),quiet=makeMaze(),a=audioSpy(),b=audioSpy();
 commandDoor(normal.door,true,false);commandDoor(quiet.door,true,true);
 let t=0,nPass=null,qPass=null;
 for(let i=0;i<150;i++){
  t+=.02;updateDoors([normal.door],.02,a);updateDoors([quiet.door],.02,b);
  if(nPass===null&&normal.door.progress>.65)nPass=t;
  if(qPass===null&&quiet.door.progress>.65)qPass=t;
 }
 assert.ok(qPass>nPass*1.6&&qPass<nPass*1.85,JSON.stringify({nPass,qPass}));
 assert.equal(normal.door.progress,1);assert.equal(quiet.door.progress,1);
 assert.ok(Math.abs(normal.door.doorModel.getObjectByName('TestLeaf').rotation.y-quiet.door.doorModel.getObjectByName('TestLeaf').rotation.y)<1e-7);
 assert.deepEqual(a.events.filter(x=>x[0]==='grab'),[['grab',1]]);
 assert.deepEqual(b.events.filter(x=>x[0]==='grab'),[['grab',.42]]);
 assert.deepEqual(b.events.filter(x=>x[0]==='click'),[['click',.42]]);
 assert.deepEqual(b.events.filter(x=>x[0]==='creak'),[['creak',.42,.58]]);
 assert.deepEqual(b.events.filter(x=>x[0]==='thud'),[['thud',false,.42]]);
 commandDoor(quiet.door,false,true);
 for(let i=0;i<150;i++)updateDoors([quiet.door],.02,b);
 assert.equal(quiet.door.progress,0);assert.ok(b.events.some(x=>x[0]==='thud'&&x[1]===true&&x[2]===.42));
});

test('reversal, cancelled input, autonomous normal command and immediate reset cannot leak gentle mode',()=>{
 const {door}=makeMaze(),a=audioSpy();
 commandDoor(door,true,true);
 for(let i=0;i<45;i++)updateDoors([door],.02,a);
 assert.equal(motionProfile(door),DOOR_MOTION.gentle);
 assert.ok(door.progress>0&&door.progress<1);
 commandDoor(door,false,false);updateDoors([door],.02,a);
 assert.equal(door.motionGentle,false);
 for(let i=0;i<150;i++)updateDoors([door],.02,a);
 assert.equal(door.progress,0);
 commandDoor(door,true,true);commandDoor(door,false,false);updateDoors([door],.02,a);
 assert.equal(door.pendingMotion,null);assert.equal(door.progress,0);
 commandDoor(door,true,false);updateDoors([door],.02,a);
 assert.equal(door.motionGentle,false);
 commandDoor(door,false,true);updateDoors([door],.02,a);assert.equal(door.motionGentle,true);
 setDoorImmediate(door,false,a);assert.equal(door.progress,0);assert.equal(door.motionGentle,false);assert.equal(door.pendingMotion,null);
});

test('rapid opposite commands within same frame change an ongoing hinge style without restarting phase',()=>{
 const {door}=makeMaze(),a=audioSpy();
 commandDoor(door,true,true);
 for(let i=0;i<38;i++)updateDoors([door],.02,a);
 assert.ok(door.progress>.25&&door.progress<.5);assert.equal(door.motionGentle,true);
 const prev=door.progress,grabCount=a.events.filter(x=>x[0]==='grab').length;
 commandDoor(door,false,true);commandDoor(door,true,false);
 // Last committed target is still true; this is a same-frame reversal pair.
 updateDoors([door],.02,a);
 assert.equal(door.motionGentle,false);assert.equal(door.pendingMotion,null);
 assert.ok(Math.abs(door.progress-prev-.02*1.75/door.animDuration)<1e-6);
 assert.equal(a.events.filter(x=>x[0]==='grab').length,grabCount,'do not replay completed handle/latch');
 assert.ok(a.events.some(x=>x[0]==='stop'));
 assert.ok(a.events.some(x=>x[0]==='creak'&&x[1]===1&&x[2]===1));
});

test('fallback/sliding door retains identical physical player pass threshold under slower motion',()=>{
 const a=makeMaze(false),b=makeMaze(false);
 commandDoor(a.door,true,false);commandDoor(b.door,true,true);
 updateDoors([a.door],.1);updateDoors([b.door],.1);
 assert.ok(b.door.progress<a.door.progress);assert.equal(b.door.motionGentle,true);
 const c=b.maze.colliders.find(x=>x.doorRef===b.door);
 assert.ok(c);
 const point=()=>new THREE.Vector3(c.mx-b.door.normal.x*.1,1.7,c.mz-b.door.normal.z*.1);
 b.door.progress=.65;let p=point(),before=p.clone();resolvePlayerCollisions(p,.42,[c]);assert.ok(p.distanceTo(before)>.4);
 b.door.progress=.651;p=point();before=p.clone();resolvePlayerCollisions(p,.42,[c]);assert.deepEqual(p.toArray(),before.toArray());
});

test('quiet door sound remains audible nearby, attenuated across doors and expires; no hearing teleport',()=>{
 const graph={rooms:new Map([['a',{}],['b',{}]])};
 const door={roomA:'a',roomB:'b',center:{x:5,z:0},progress:0,isExterior:false};
 const f=new NoiseField(graph,[door]);
 f.emit('door',{x:0,z:0},'a');assert.ok(f.heardBy('a',{x:7,z:0}));
 f.reset();f.emit('doorQuiet',{x:0,z:0},'a');assert.equal(f.heardBy('a',{x:7,z:0}),null);assert.ok(f.heardBy('a',{x:3,z:0}));
 f.reset();f.emit('doorQuiet',{x:4.75,z:0},'a');assert.equal(f.heardBy('b',{x:5.75,z:0}),null);
 door.progress=1;const near=f.heardBy('b',{x:5.75,z:0});assert.ok(near&&near.kind==='doorQuiet');assert.deepEqual(near.position,{x:5,z:0});
 f.tick(NOISE_PROFILES.doorQuiet.ttl+.01);assert.equal(f.heardBy('a',{x:4.75,z:0}),null);
});

test('original recorded creak playback and gain scale with easing without generating a new sample',()=>{
 const calls=[],old=Math.random;Math.random=()=>.5;
 try{
  const node=()=>({connect(){},start(){},stop(){},playbackRate:{setValueAtTime(v){calls.push(['rate',v])}}});
  const gain=()=>({...node(),gain:{setValueAtTime(){},setTargetAtTime(v){calls.push(['gain',v])}}});
  const audio=Object.create(HorrorAudio.prototype);
  audio.started=true;audio.doorCreakBuffer={duration:1.0};audio.ctx={currentTime:0,state:'running',createBufferSource:node,createGain:gain};
  audio._createSpatialNode=()=>({});
  const n=audio.startDoorCreak({},1,1),q=audio.startDoorCreak({},.42,.58);
  assert.equal(n.isSample,true);assert.equal(q.isSample,true);assert.equal(q.gainScale,.42);
  const rates=calls.filter(x=>x[0]==='rate').map(x=>x[1]);
  assert.ok(Math.abs(rates[1]/rates[0]-.58)<1e-10);
  calls.length=0;audio.updateDoorCreak(n,.7,.3);audio.updateDoorCreak(q,.7,.3);
  const gains=calls.filter(x=>x[0]==='gain').map(x=>x[1]);
  assert.ok(Math.abs(gains[1]/gains[0]-.42)<1e-10);
 }finally{Math.random=old;}
});

test('actual monster path respects a player-eased door until same physical threshold, no authorization change',()=>{
 const room=(key,x)=>({key,center:{x,z:0},doors:new Set(),neighbors:[]});
 const graph={rooms:new Map([['a',room('a',0)],['b',room('b',10)]])};
 const d={roomA:'a',roomB:'b',isExterior:false,center:{x:5,z:0},open:true,motionGentle:true,progress:.40};
 const find=(x,z)=>x<5?graph.rooms.get('a'):graph.rooms.get('b');
 const g=new THREE.Group();g.add(new THREE.Mesh(new THREE.BoxGeometry(.4,1.5,.4),new THREE.MeshStandardMaterial()));
 const m=new HorrorCharacterAI(new THREE.Scene(),{scene:g,animations:[]},graph,[d],find,{name:'TestEasing',startRoomKey:'a',territoryRooms:['a','b'],patrolRoute:['a','b']});
 m.root.position.set(4.5,0,0);m.currentRoomKey='a';m.path=['b'];
 const before=m.root.position.clone();const result=m._followRoomPath(.05,3,true,12,{});
 assert.equal(result.arrived,false);assert.deepEqual(m.root.position.toArray(),before.toArray());
 d.progress=.66;m._followRoomPath(.05,3,true,12,{});
 assert.ok(m.root.position.x>before.x);assert.equal(m.lastKnownPos,null);
});

test('actual flush grate/drip plan remains inside blank walls, no new collidable obstacle, finite deterministic animation',()=>{
 const graph=buildMazeGraph(),stations=planFacilityStations(graph),mat=new THREE.MeshStandardMaterial();
 const scene=new THREE.Scene();
 const plans=stations.map(p=>({p,room:graph.rooms.get(p.roomKey),d:drainagePlan(p,graph.rooms.get(p.roomKey))})).filter(x=>x.d);
 assert.equal(plans.length,2);assert.equal(plans.filter(x=>x.d.intake).length,1);
 for(const item of plans){
  assert.equal(item.room.doors.has(item.p.face),false);
  const detail=createFacilityDrain(scene,item.p,item.room,mat);
  const box=new THREE.Box3().setFromObject(detail.group);
  assert.ok(box.max.y<.11&&box.min.y>=.02,'grate physically flush, no new movement obstacle');
  assert.ok(detail.center.distanceTo(item.room.center)<HEX_RADIUS-1.0);
  if(item.d.intake){
   assert.ok(Math.abs(detail.center.x-(item.room.center.x-.2))<1e-6);
   assert.ok(Math.abs(detail.center.z-(item.room.center.z+1.7))<1e-6);
   const m=new THREE.Matrix4(),p=new THREE.Vector3();
   detail.update(.3);detail.drops.getMatrixAt(0,m);p.setFromMatrixPosition(m);
   assert.ok(p.y>0&&p.y<4);
   detail.update(1.03);assert.equal(detail.ring.visible,true);assert.ok(detail.ring.material.opacity>0&&detail.ring.material.opacity<.24);
   detail.update(1.8);assert.equal(detail.ring.visible,false);
  }
 }
});
