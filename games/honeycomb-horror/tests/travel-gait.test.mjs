import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const vendor=new URL('../vendor/',import.meta.url),runtime=new URL('three.module.min.js',vendor).href;
registerHooks({resolve(s,c,next){if(s==='three')return{url:runtime,shortCircuit:true};if(s.startsWith('three/addons/'))return{url:new URL('addons/'+s.slice(13),vendor).href,shortCircuit:true};return next(s,c)}});
const THREE=await import(runtime);
const {resolveLocomotion,resolvedTravelFraction,advanceTravelGait}=await import('../src/locomotion.js');
const {buildMazeGraph,buildMaze3D,findRoomAt,getDoorWorldFrame,resolvePlayerCollisions,setDoorImmediate}=await import('../src/maze.js');
const {NoiseField}=await import('../src/noise-field.js');
const {HorrorCharacterAI}=await import('../src/monster.js');
const graph=buildMazeGraph(),mat=new THREE.MeshStandardMaterial();
const {doors,colliders}=buildMaze3D(graph,{wall:mat,floor:mat,ceiling:mat,doorLeaf:mat,doorFrame:mat});
const profiles=[resolveLocomotion(false,false,false),resolveLocomotion(false,true,false),resolveLocomotion(true,false,false),resolveLocomotion(false,false,true),resolveLocomotion(false,true,true)];
const legacy=(p,l,dt,moving)=>{if(!moving){p.bobPhase+=dt*1.6;return false}p.bobPhase+=dt*l.bobRate;p.stepTimer-=dt;if(p.stepTimer>0)return false;p.stepTimer=l.step;return true};
const pose=()=>({bobPhase:0,stepTimer:0});
function simulation(position,direction,profile,n,dt=.05,wallSet=colliders,listener=null){
 let a=pose(),b=pose(),pos=position.clone(),stepsA=0,stepsB=0,blockedA=0,blockedB=0,full=0,partial=0,blocked=0,postHearingA=0,postHearingB=0,alertA=0,alertB=0,covered=0,maxRatio=0,eventParityFrames=0;
 const fA=new NoiseField(graph,doors),fB=new NoiseField(graph,doors);
 for(let i=0;i<n;i++){
  fA.tick(dt);fB.tick(dt);
  const x=pos.x,z=pos.z,dx=direction.x*profile.speed*dt,dz=direction.z*profile.speed*dt;
  pos.x+=dx;pos.z+=dz;
  resolvePlayerCollisions(pos,.42,wallSet);
  pos.x=Math.max(-135,Math.min(115,pos.x));pos.z=Math.max(-95,Math.min(100,pos.z));
  const fraction=resolvedTravelFraction(dx,dz,pos.x-x,pos.z-z);
  assert.ok(fraction>=0&&fraction<=1);
  maxRatio=Math.max(maxRatio,fraction);covered+=Math.hypot(pos.x-x,pos.z-z);
  if(fraction===1)full++;else if(fraction===0)blocked++;else partial++;
  const room=findRoomAt(pos.x,pos.z,graph);
  const stepA=legacy(a,profile,dt,true),stepB=advanceTravelGait(b,profile,dt,fraction);
  if(stepA){stepsA++;if(fraction===0)blockedA++;if(room)fA.emit(profile.noise,pos,room.key)}
  if(stepB){stepsB++;if(fraction===0)blockedB++;if(room)fB.emit(profile.noise,pos,room.key)}
  if(JSON.stringify(fA.events)===JSON.stringify(fB.events))eventParityFrames++;
  if(listener){
   const {roomKey,position,actors}=listener;
   const heardA=fA.heardBy(roomKey,position),heardB=fB.heardBy(roomKey,position);
   if(i>=n-40){postHearingA+=!!heardA;postHearingB+=!!heardB}
   if(actors){
    const pA=actors[0].evaluatePerception(dt,pos,false,wallSet,room,heardA),pB=actors[1].evaluatePerception(dt,pos,false,wallSet,room,heardB);
    assert.equal(pA.visible,pB.visible);assert.equal(pA.wantsToChase,pB.wantsToChase);
    if(i>=n-40){alertA+=pA.heardAlert;alertB+=pB.heardAlert}
   }
  }
 }
 return {stepsA,stepsB,blockedA,blockedB,full,partial,blocked,postHearingA,postHearingB,alertA,alertB,covered,maxRatio,eventParityFrames,final:pos.toArray(),phaseA:a.bobPhase,phaseB:b.bobPhase};
}
test('free walk sprint crouch and both swimming speeds retain original timing and phase, as does idle',()=>{
 for(const l of profiles){
  const a=pose(),b=pose();
  for(let i=0;i<1200;i++){
   const dt=[.016,.05,.033,.009,.049][i%5],moving=i%31<23;
   const x=l.speed*dt*.6,z=l.speed*dt*.8;
   const f=moving?resolvedTravelFraction(x,z,x,z):0;
   assert.equal(f,moving?1:0);
   assert.equal(advanceTravelGait(b,l,dt,f),legacy(a,l,dt,moving));assert.equal(b.stepTimer,a.stepTimer);assert.ok(Math.abs(a.bobPhase-b.bobPhase)<1e-10);
  }
 }
 assert.equal(resolvedTravelFraction(.2,0,-.2,0),0,'reverse collision correction is not a footstep');
 assert.equal(resolvedTravelFraction(.2,0,0,.1),0,'pure side push is not intended travel');
 assert.equal(resolvedTravelFraction(.2,0,.0000001,.0000001),0,'tiny floating correction does not accumulate phantom steps');
 assert.equal(resolvedTravelFraction(.2,0,.4,0),1,'no faster gait from collider pushout');
});
test('actual wall and closed-door collisions suppress only zero-travel footsteps across every face and stance',()=>{
 const totals={samples:0,blockedFrames:0,stockBlockedSteps:0,candidateBlockedSteps:0,liveTravelFrames:0};
 for(const room of graph.rooms.values())for(let face=0;face<6;face++){
  const f=getDoorWorldFrame(room,face);
  const start=f.center.clone().addScaledVector(f.normal,-1.4).setY(1.7);
  for(const l of profiles.slice(0,3)){
   const x=simulation(start,f.normal,l,90);
   // The actual graph's closed colliders (including actual 4 doors/room)
   // stop each normal approach, never allowing a phantom step once blocked.
   assert.ok(x.blocked>50,room.key+' face '+face);
   assert.equal(x.blockedB,0);assert.ok(x.stepsB>=1);
   totals.samples++;totals.blockedFrames+=x.blocked;totals.stockBlockedSteps+=x.blockedA;totals.candidateBlockedSteps+=x.blockedB;totals.liveTravelFrames+=x.full+x.partial;
  }
 }
 console.log('GAIT_BLOCKED',JSON.stringify(totals));
 assert.ok(totals.stockBlockedSteps>1000);
});
test('real blocked movement expires false NoiseField cues and pursuer hearing; real sliding and opening doors remain audible',()=>{
 const room=graph.rooms.get('6,2'),face=[0,1,2,3,4,5].find(i=>!room.doors.has(i)),f=getDoorWorldFrame(room,face);
 const start=f.center.clone().addScaledVector(f.normal,-1.4).setY(1.7);
 const listenerPos=f.center.clone().addScaledVector(f.normal,-3.8);
 const createActor=()=>{const root=new THREE.Group();root.add(new THREE.Mesh(new THREE.BoxGeometry(.5,1.7,.5),mat));const a=new HorrorCharacterAI(new THREE.Scene(),{scene:root,animations:[]},graph,doors,(x,z)=>findRoomAt(x,z,graph),{name:'HorrorGirl',startRoomKey:room.key,territoryRooms:[room.key],patrolRoute:[room.key]});a.root.position.copy(listenerPos);a.yaw=Math.atan2(-f.normal.x,-f.normal.z);a.headScanPhase=0;return a};
 const x=simulation(start,f.normal,profiles[1],140,.05,colliders,{roomKey:room.key,position:listenerPos,actors:[createActor(),createActor()]});
 assert.ok(x.postHearingA>20&&x.alertA>0);assert.equal(x.postHearingB,0);assert.equal(x.alertB,0);
 const slideDirection=f.normal.clone().multiplyScalar(.85).addScaledVector(f.tangent,.5267826876).normalize();
 const slide=simulation(start,slideDirection,profiles[0],20);
 assert.ok(slide.partial>0&&slide.stepsB>0&&slide.covered>.5);
 // Actual internal portal state and genuine collision opening threshold.
 const door=doors.find(d=>!d.isExterior&&d.roomA===room.key||!d.isExterior&&d.roomB===room.key);
 const target=door.center.clone().sub(room.center).setY(0).normalize();
 const near=door.center.clone().addScaledVector(target,-1.4).setY(1.7);
 const closed=simulation(near,target,profiles[0],24);
 setDoorImmediate(door,true);
 const open=simulation(near,target,profiles[0],24);
 setDoorImmediate(door,false);
 assert.ok(closed.blocked>5&&closed.blockedB===0);
 assert.ok(open.covered>3&&open.stepsB===open.stepsA,'genuine open door crossing retains step timing');
 assert.equal(open.eventParityFrames,24,'actual NoiseField events identical on every free door crossing frame');
 for(const l of profiles.slice(0,3)){
  const free=simulation(room.center.clone().setY(l.eye),f.normal,l,10);
  assert.equal(free.full,10);assert.equal(free.stepsA,free.stepsB);assert.equal(free.eventParityFrames,10,'real unobstructed in-room NoiseField snapshots match');
 }
 console.log('GAIT_HEARING',JSON.stringify({blocked:x,slide,closed,open}));
});
test('actual corrected water classification and basin-side dry boundary retain genuine swimming and grounded travel',async()=>{
 const {WaterBoundarySystem}=await import('../src/water.js');
 const {ENTRANCE_KEY,EXIT_KEY,ENTRY_DOOR_DIR,EXIT_DOOR_DIR}=await import('../src/maze.js');
 const entry=getDoorWorldFrame(graph.rooms.get(ENTRANCE_KEY),ENTRY_DOOR_DIR),exit=getDoorWorldFrame(graph.rooms.get(EXIT_KEY),EXIT_DOOR_DIR);
 const before=globalThis.document;globalThis.document={createElement(){return{getContext(){return{createImageData(w,h){return{data:new Uint8ClampedArray(w*h*4)}},putImageData(){}}}}}};
 let water;
 try{water=new WaterBoundarySystem(new THREE.Scene(),entry,exit,{forestGround:mat,causeway:mat,curb:mat},(x,z)=>findRoomAt(x,z,graph))}
 finally{globalThis.document=before}
 const start=new THREE.Vector3(-72,.44,4);
 for(const l of profiles.slice(3)){
  assert.ok(water.isInWater(start.x,start.z));
  const run=simulation(start,new THREE.Vector3(0,0,1),l,100);
  assert.ok(water.isInWater(run.final[0],run.final[2]));
  assert.equal(run.full,100);assert.equal(run.stepsA,run.stepsB);assert.equal(run.eventParityFrames,100);
  assert.ok(Math.abs(run.phaseA-run.phaseB)<1e-10);
 }
 const forest=new THREE.Vector3(-134,1.7,4);assert.ok(water.isOnSolidGround(forest.x,forest.z));
 const stopped=simulation(forest,new THREE.Vector3(-1,0,0),profiles[1],100);
 assert.equal(stopped.final[0],-135);assert.ok(stopped.blocked>90);assert.equal(stopped.blockedB,0);assert.ok(stopped.stepsB>0);
 console.log('GAIT_BASIN',JSON.stringify({waterCenter:water.basinCenter.toArray(),stopped}));
});
