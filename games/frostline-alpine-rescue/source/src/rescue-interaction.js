import * as THREE from 'three';
const clamp=THREE.MathUtils.clamp;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

/** Actual side/hatch approach point outside the rover body. +Z model-forward
 * and +X lateral. Walking people are only allowed into the road while the
 * player's real mission hold is active and the rover is stopped. */
export function vehicleTransferPoint(vehicle,yaw,actor,slot=0,cargo=false){
  const s=Math.sin(yaw),c=Math.cos(yaw),side=(actor.x-vehicle.x)*c-(actor.z-vehicle.z)*s>=0?1:-1;
  const lateral=cargo?1.45:1.38,along=cargo?-2.48:slot===0?.48:-1.05;
  return {x:vehicle.x+c*side*lateral+s*along,z:vehicle.z-s*side*lateral+c*along};
}

/** Fixed max walking speed, bounded yaw and no teleport; geometry height is
 * sampled only for the visible actor (cosmetic, no NPC/rover physics change). */
export function stepWalker(root,target,dt,speed,heightAt){
  const dx=target.x-root.position.x,dz=target.z-root.position.z,d=Math.hypot(dx,dz);
  const delta=clamp(Number.isFinite(dt)?dt:0,0,.25),max=Math.max(0,speed)*delta;
  const move=Math.min(d,max);if(d>.02&&move>0){root.position.x+=dx/d*move;root.position.z+=dz/d*move;const yaw=Math.atan2(dx,dz);root.rotation.y=wrap(root.rotation.y+wrap(yaw-root.rotation.y)*(1-Math.exp(-9*delta)));}
  const y=heightAt(root.position.x,root.position.z);if(Number.isFinite(y))root.position.y=y;
  return {distance:Math.max(0,d-move),speed:delta>0?move/delta:0,arrived:d-move<.32};
}

function approach(road,index,side,d,along=0){
 const p=road.route[index],f=road.frame(index);return {x:p.x+f.nx*side*d+f.tx*along,z:p.z+f.nz*side*d+f.tz*along};
}
function actorInitial(scene,entry,surfaceHeight,staging){
 if(!entry?.root)return null;const root=entry.root;
 scene.updateMatrixWorld(true);scene.attach(root);const start=root.position.clone(),angle=root.rotation.y;const y=surfaceHeight(start.x,start.z);if(Number.isFinite(y))root.position.y=y;start.copy(root.position);
 // Existing actor detail floor offset belonged to the previous static root.
 // Now the actor root itself follows the exact actual terrain projection.
 if(entry.detail)entry.detail.position.y=0;
 return {...entry,root,start,angle,staging,moving:false,door:null};
}

/** Cinematic but gameplay-faithful objective interaction. The original timed
 * stop rules still determine all mission outcomes. Visual crew stage near
 * road shoulder when approached; only approach actual rover side/hatch while
 * real hold active. A short completion handoff window prevents distant
 * disappearance when feasible. Direct stage updates without a live hold
 * retain the existing immediate visibility/reset contract. */
export function createRescueInteraction({scene,road,surfaceHeight,crew=[],cargoHandler=null,caseMesh=null}){
 const crewIdx=road.checkpointIndices[1],cargoIdx=road.checkpointIndices[2],crewCP=road.checkpoints[1],cargoCP=road.checkpoints[2];
 const walkers=crew.map((actor,i)=>actorInitial(scene,actor,surfaceHeight,approach(road,crewIdx,1,10.0+i*.45,i===0?-1.6:1.4))).filter(Boolean);
 const carrier=actorInitial(scene,cargoHandler,surfaceHeight,approach(road,cargoIdx,-1,10.6,-.7));
 if(caseMesh){caseMesh.name='Actual medical case being carried';caseMesh.visible=false;caseMesh.castShadow=true;caseMesh.receiveShadow=true;scene.add(caseMesh);}
 const actors=[...walkers,carrier].filter(Boolean),v=new THREE.Vector3(),up=new THREE.Vector3(0,1,0),rotation=new THREE.Quaternion(),yawQ=new THREE.Quaternion(),caseQ=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2);
 let stage=0,last=null,pendingCrew=0,pendingCargo=0,carrying=false,focus=null,status=null,transferSound=0,carryComplete=false;
 const targetPos={x:0,z:0};
 function move(actor,target,dt,speed,loading=false){
  if(!actor||!actor.root.visible)return {arrived:false,speed:0,distance:Infinity};
  const moved=stepWalker(actor.root,target,dt,speed,surfaceHeight);actor.moving=moved.speed>.15;
  actor.rig?.setMotion(actor.moving?'walk':loading?'stand':'idle',moved.speed);
  return moved;
 }
 function resetActor(actor){actor.root.visible=true;actor.root.position.copy(actor.start);actor.root.rotation.y=actor.angle;actor.moving=false;actor.door=null;actor.rig?.setMotion('idle');}
 function reset(){stage=0;last=null;pendingCrew=0;pendingCargo=0;carrying=false;carryComplete=false;focus=null;status=null;transferSound=0;actors.forEach(resetActor);if(caseMesh)caseMesh.visible=false;}
 function setStage(completed){
  if(completed===0){reset();return;}
  if(stage<2&&completed>=2){
   if(last?.holding&&last.stage===1&&walkers.length){pendingCrew=2.2;targetPos.x=last.vehicle.x;targetPos.z=last.vehicle.z;for(let i=0;i<walkers.length;i++)walkers[i].door=vehicleTransferPoint(last.vehicle,last.yaw,walkers[i].root.position,i,false);}
   else{pendingCrew=0;walkers.forEach(w=>{w.root.visible=false;w.rig?.setMotion('stand');});}
  }
  if(stage<3&&completed>=3){
   if(last?.holding&&last.stage===2&&carrier){pendingCargo=1.8;carrier.door=vehicleTransferPoint(last.vehicle,last.yaw,carrier.root.position,0,true);targetPos.x=last.vehicle.x;targetPos.z=last.vehicle.z;}
   else{pendingCargo=0;carrying=false;carryComplete=true;if(caseMesh)caseMesh.visible=false;}
  }
  stage=completed;focus=null;status=null;
 }
 function update(dt,vehicle,info){
  focus=null;status=null;
  if(!info?.playing||!vehicle)return;
  const time=clamp(Number.isFinite(dt)?dt:0,0,.25),speed=Math.abs(info.speed||0),yaw=info.yaw||0,holding=info.hold>1e-6&&speed<=1.12;
  last={stage,holding,vehicle:{x:vehicle.x,z:vehicle.z},yaw};
  if(stage===1&&dist(vehicle,crewCP)<92){
   for(let i=0;i<walkers.length;i++){
     const w=walkers[i],target=holding?vehicleTransferPoint(vehicle,yaw,w.root.position,i,false):w.staging;
     w.door=holding?target:null;move(w,target,time,holding?2.32:1.45,holding);
   }
   if(holding){
    const active=walkers.filter(w=>w.root.visible);if(active.length){const arrived=active.every(w=>dist(w.root.position,w.door)<.65);status=arrived?'Crew at rover · hold brake':'Crew approaching your rover · hold brake';const x=active.reduce((s,w)=>s+w.root.position.x,0)/active.length,z=active.reduce((s,w)=>s+w.root.position.z,0)/active.length;focus={x,y:surfaceHeight(x,z)+1.28,z,weight:.32};}
   }
  }
  if(pendingCrew>0){
   pendingCrew-=time;const departed=speed>2.8||dist(vehicle,targetPos)>3.2;
   for(const w of walkers){if(!w.root.visible)continue;const moved=w.door?move(w,w.door,time,2.35,true):{arrived:true};if(moved.arrived||pendingCrew<=0||departed){w.root.visible=false;w.rig?.setMotion('stand');}}
   if(walkers.every(w=>!w.root.visible)||departed)pendingCrew=0;
  }
  if(stage===2&&carrier&&dist(vehicle,cargoCP)<85){
   const target=holding?vehicleTransferPoint(vehicle,yaw,carrier.root.position,0,true):carrier.staging;carrier.door=holding?target:null;
   // The technician brings an actual modeled medical case toward the rear
   // side of the stopped rover. The existing cargo cache remains mission
   // owned and is hidden only after actual mission completion.
   carrying=true;move(carrier,target,time,holding?2.05:1.18,holding);
   if(holding){const arrived=dist(carrier.root.position,target)<.65;status=arrived?'Medical case at rover · hold brake':'Technician bringing medical cargo · hold brake';const p=carrier.root.position;focus={x:p.x,y:p.y+1.10,z:p.z,weight:.30};}
  }
  if(pendingCargo>0&&carrier){
   pendingCargo-=time;const departed=speed>2.8||dist(vehicle,targetPos)>3.2;const moved=carrier.door?move(carrier,carrier.door,time,2.05,true):{arrived:true};
   if(moved.arrived||pendingCargo<=0||departed){pendingCargo=0;carrying=false;carryComplete=true;carrier.door=null;}
  }
  if(stage>=3&&carrier&&carryComplete&&!pendingCargo&&dist(vehicle,cargoCP)<110)move(carrier,carrier.staging,time,1.15,false);
  if(stage===5&&holding)status='Receiving base · transferring crew and supplies';
  transferSound=holding?1:0;
 }
 function afterAnimations(){
  if(!caseMesh)return;caseMesh.visible=!!(carrying&&carrier?.root.visible);
  if(!caseMesh.visible)return;
  const p=carrier.root.position,angle=carrier.root.rotation.y;
  // Exact loaded rig hand when available, fallback approximate gloved hand
  // otherwise. The CC0 case is vertical like a carried first-aid case.
  const hand=carrier.rig?.getHandPosition(v);
  if(!hand)v.set(p.x+Math.cos(angle)*.32,p.y+.92,p.z-Math.sin(angle)*.32);
  caseMesh.position.set(v.x,Math.max(surfaceHeight(v.x,v.z)+.19,v.y-.16),v.z);
  yawQ.setFromAxisAngle(up,angle);rotation.copy(yawQ).multiply(caseQ);caseMesh.quaternion.copy(rotation);
 }
 reset();
 return {setStage,update,afterAnimations,focus:()=>focus,status:()=>status,stats:()=>({stage,crew:walkers.map(w=>({x:w.root.position.x,z:w.root.position.z,visible:w.root.visible,moving:w.moving})),cargo:carrier?{x:carrier.root.position.x,z:carrier.root.position.z,moving:carrier.moving,carrying}:null,pendingCrew,pendingCargo,transferSound,focus:!!focus}),dynamicRoots:[...actors.map(a=>a.root),...(caseMesh?[caseMesh]:[])]};
}
