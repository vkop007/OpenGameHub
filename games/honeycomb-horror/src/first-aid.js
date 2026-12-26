/**
 * One real, finite medical case in the central plant. Mounted to a solid
 * wall, not a glowing pickup. No inventory grind, invulnerability or
 * new chase authority: the player may restore at most 35 health once.
 */
import * as THREE from 'three';
import {getDoorWorldFrame,WALL_THICKNESS} from './maze.js?v=28';

export const AID_ROOM='6,2';
export const FIRST_AID=Object.freeze({heal:35,maxRange:2.4,minDot:.925});

export function planFirstAidStation(mazeGraph){
  const room=mazeGraph.rooms.get(AID_ROOM);
  // This curated blank wall is opposite the pump-control equipment. If the
  // layout changes, fail safe rather than overlapping a functional doorway.
  if(!room||room.doors.has(0))return null;
  const frame=getDoorWorldFrame(room,0);
  const target=frame.center.clone().addScaledVector(frame.normal,-.432);
  target.y=1.46;
  return {roomKey:room.key,face:0,frame,target};
}

export function canTargetFirstAid(station,player,roomKey){
  if(!station||!player||player.dead||player.won||player.wasInWater||roomKey!==station.roomKey)return false;
  const {pos,yaw,pitch}=player;
  const t=station.target;
  if(![pos?.x,pos?.y,pos?.z,yaw,pitch,t?.x,t?.y,t?.z].every(Number.isFinite))return false;
  const dx=t.x-pos.x,dy=t.y-pos.y,dz=t.z-pos.z;
  const d=Math.hypot(dx,dy,dz);
  if(d<.001||d>FIRST_AID.maxRange)return false;
  const cosPitch=Math.cos(pitch);
  const dot=(dx*(-Math.sin(yaw)*cosPitch)+dy*Math.sin(pitch)+dz*(-Math.cos(yaw)*cosPitch))/d;
  // Same convex room + short range + gaze on a blank inner wall means the
  // station cannot be operated through a sealed room or remote doorway.
  return dot>=FIRST_AID.minDot;
}

export function resetFirstAid(station){
  if(!station)return;
  station.used=false;
  station.lastHeal=0;
  if(station.box)station.box.visible=true;
}

export function tryUseFirstAid(station,player,roomKey,playing){
  if(!playing||!canTargetFirstAid(station,player,roomKey)||station.used||
     !Number.isFinite(player.health)||player.health<=0||player.health>=100)return 0;
  const recovered=Math.min(FIRST_AID.heal,100-player.health);
  player.health+=recovered;
  station.used=true;
  station.lastHeal=recovered;
  if(station.box)station.box.visible=false;
  return recovered;
}

function labelTexture(){
  const c=document.createElement('canvas');c.width=512;c.height=144;
  const g=c.getContext('2d');g.fillStyle='#2a312d';g.fillRect(0,0,512,144);
  g.fillStyle='#363f38';g.fillRect(5,5,502,134);g.strokeStyle='#657069';g.lineWidth=3;g.strokeRect(8,8,496,128);
  g.fillStyle='#cbcbb6';g.font='bold 40px sans-serif';g.fillText('FIRST AID',36,54);
  g.fillStyle='#a4a89a';g.font='600 22px monospace';g.fillText('P-06 / EMERGENCY SUPPLY',36,96);
  g.strokeStyle='#7c8272';g.beginPath();g.moveTo(35,112);g.lineTo(473,112);g.stroke();
  g.fillStyle='#9f5c51';g.fillRect(435,27,15,50);g.fillRect(418,44,49,16);
  // Deterministic micro-scratches/recessed screw heads, never emissive.
  let seed=60313;
  const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  for(let i=0;i<90;i++){g.globalAlpha=.035+rand()*.055;g.fillStyle=rand()<.5?'#e4e3d3':'#070d0a';g.fillRect(16+rand()*479,12+rand()*119,1+rand()*7,1+rand()*2);}
  g.globalAlpha=1;
  for(const x of [19,493])for(const y of [19,125]){
    g.fillStyle='#131917';g.beginPath();g.arc(x,y,5,0,Math.PI*2);g.fill();
    g.fillStyle='#8e9584';g.beginPath();g.arc(x-1,y-1,3,0,Math.PI*2);g.fill();
  }
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
}

export function createFirstAidStation(scene,mazeGraph,model,metal){
  const plan=planFirstAidStation(mazeGraph);
  if(!plan||!model)return null;
  const root=new THREE.Group();root.name='Emergency Medical Station P-06';
  const {frame}=plan;
  const yaw=frame.rotY+Math.PI;
  function p(inset,y,tangent=0){
    const v=frame.center.clone().addScaledVector(frame.normal,-inset).addScaledVector(frame.tangent,tangent);v.y=y;return v;
  }
  function mesh(geo,mat,at){
    const o=new THREE.Mesh(geo,mat);o.position.copy(at);o.rotation.y=yaw;
    o.castShadow=false;o.receiveShadow=true;root.add(o);return o;
  }
  const mount=new THREE.MeshStandardMaterial({color:0x343c38,roughness:.62,metalness:.58});
  // Everything extends less than .18m from the inner wall; the existing
  // .42m player collision radius prevents camera/model penetration. No
  // additional collider or blocked route is required.
  mesh(new THREE.BoxGeometry(.65,.46,.035),metal||mount,p(WALL_THICKNESS*.5+.023,1.46));
  for(const t of [-.294,.294])mesh(new THREE.BoxGeometry(.046,.39,.10),mount,p(.31,1.46,t));
  mesh(new THREE.BoxGeometry(.62,.04,.105),mount,p(.31,1.265));
  mesh(new THREE.BoxGeometry(.69,.218,.026),mount,p(.27,1.86));
  mesh(new THREE.PlaneGeometry(.655,.184),new THREE.MeshStandardMaterial({map:labelTexture(),roughness:.86,metalness:.1}),p(.285,1.86));
  const box=model.clone(true);box.position.copy(p(.363,1.282));box.rotation.y=yaw;
  box.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  root.add(box);scene.add(root);
  const station={...plan,root,box,used:false,lastHeal:0};
  resetFirstAid(station);return station;
}
