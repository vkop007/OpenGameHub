/**
 * Honeycomb Horror – carefully composed industrial facility landmarks.
 * Exact original CC0 PBR models sit on realistic shelves / against blank
 * walls. Original procedural signage and brackets preserve the dark, wet
 * dungeon aesthetic without obstructing one of the four functional doors.
 */
import * as THREE from 'three';
import {getDoorWorldFrame,ENTRANCE_KEY,EXIT_KEY,WALL_THICKNESS} from './maze.js?v=28';
import {createFacilityDrain} from './facility-drain.js?v=1';

const STATIONS=Object.freeze([
  {roomKey:ENTRANCE_KEY, face:3, signT:1.45, utilityT:.66, lampT:2.14, title:'INTAKE', code:'P-11  /  ACCESS CONTROL', sub:'OBSERVE WATER WARNING', tint:0xa4c6b1},
  {roomKey:'6,2', face:3, signT:.45, utilityT:-1.18, lampT:null, title:'PUMP CONTROL', code:'P-06  /  SERVICE ONLY', sub:'PRESSURE SYSTEM OFFLINE', tint:0xcea487},
  {roomKey:EXIT_KEY, face:0, signT:1.2, utilityT:null, lampT:null, title:'OUTFLOW', code:'P-00  /  DOCK ACCESS', sub:'KEEP TO THE PIER', tint:0xa4c6b1},
]);

/** Deterministic dressing plan: no doorway face or center of room altered. */
export function planFacilityStations(mazeGraph){
  const plans=[];
  for(const def of STATIONS){
    const room=mazeGraph.rooms.get(def.roomKey);
    if(!room)continue;
    // Exact real topology, but tolerate a future maze revision by selecting
    // another solid wall instead of putting artwork over a live door.
    const face=room.doors.has(def.face)?[0,1,2,3,4,5].find(d=>!room.doors.has(d)):def.face;
    if(face===undefined)continue;
    plans.push({...def,face,frame:getDoorWorldFrame(room,face)});
  }
  return plans;
}

function pointAt(frame,t,inset,y){
  const p=frame.center.clone().addScaledVector(frame.tangent,t).addScaledVector(frame.normal,-inset);
  p.y=y;return p;
}
function localYaw(frame){return frame.rotY+Math.PI;}

// Same circle-vs-segment collider contract as the original maze walls.
// Only the floor-standing utility cabinet's compact footprint is included.
export function appendUtilityCollider(colliders,frame,t,inset=.57){
  const center=pointAt(frame,t,inset,0),halfSpan=.22,halfThick=.22;
  const a=center.clone().addScaledVector(frame.tangent,-halfSpan);
  const b=center.clone().addScaledVector(frame.tangent,halfSpan);
  const c={ax:a.x,az:a.z,bx:b.x,bz:b.z,mx:center.x,mz:center.z,boundR:halfSpan+halfThick+.6,halfThick,doorRef:null};
  colliders.push(c);return c;
}

function makeFacilitySign(plan){
  const canvas=document.createElement('canvas');
  canvas.width=768;canvas.height=288;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#202827';ctx.fillRect(0,0,768,288);
  const grad=ctx.createLinearGradient(0,0,768,288);
  grad.addColorStop(0,'#3a4440');grad.addColorStop(.48,'#252c2b');grad.addColorStop(1,'#151d1d');
  ctx.fillStyle=grad;ctx.fillRect(10,10,748,268);
  ctx.strokeStyle='#69736c';ctx.lineWidth=4;ctx.strokeRect(18,18,732,252);
  const rgb=new THREE.Color(plan.tint).getHexString();
  ctx.fillStyle='#'+rgb;ctx.fillRect(27,28,9,232);
  ctx.font='600 27px monospace';ctx.fillStyle='#c8cdc1';ctx.fillText(plan.code,59,68);
  ctx.font='bold 70px sans-serif';ctx.fillStyle='#dce0d4';ctx.fillText(plan.title,55,157);
  ctx.font='600 27px monospace';ctx.fillStyle='#b5a88f';ctx.fillText(plan.sub,59,215);
  ctx.strokeStyle='#738078';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(58,229);ctx.lineTo(701,229);ctx.stroke();
  // Deterministic wear and screw/rivet illustration, no remote texture.
  let seed=3107+plan.face*101;
  const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  for(let i=0;i<500;i++){
    const x=24+rand()*720,y=22+rand()*244;
    ctx.globalAlpha=.035+rand()*.08;ctx.fillStyle=rand()<.56?'#a7aa9e':'#090c0b';
    ctx.fillRect(x,y,1+rand()*7,1+rand()*2);
  }
  ctx.globalAlpha=1;
  for(const x of [35,733])for(const y of [34,254]){
    ctx.fillStyle='#151b1a';ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#979e94';ctx.beginPath();ctx.arc(x-1,y-1,5,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#303c37';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-4,y+1);ctx.lineTo(x+3,y-2);ctx.stroke();
  }
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;return tex;
}

/** Same shared PBR materials/geometries for every facility fixture. */
export function createRoomDressing(scene,mazeGraph,colliders,assets,metalMat,options={}){
  const plans=planFacilityStations(mazeGraph),groups=[],drains=[];
  const shelfMat=new THREE.MeshStandardMaterial({color:0x393c38,roughness:.64,metalness:.55});
  const pipeMat=new THREE.MeshStandardMaterial({color:0x4d5351,roughness:.48,metalness:.64});
  const backingMat=new THREE.MeshStandardMaterial({color:0x222727,roughness:.76,metalness:.38});
  const shelfGeo=new THREE.BoxGeometry(.64,.065,.47);
  const bracketGeo=new THREE.BoxGeometry(.055,.28,.27);
  const signBackGeo=new THREE.BoxGeometry(1.72,.66,.028);
  const signGeo=new THREE.PlaneGeometry(1.66,.6225);
  const longPipeGeo=new THREE.CylinderGeometry(.033,.033,2.56,10);
  const collarGeo=new THREE.CylinderGeometry(.058,.058,.07,10);
  let lampPosition=null;
  function fixtureMesh(g,mat,parent,frame,t,inset,y){
    const m=new THREE.Mesh(g,mat);m.position.copy(pointAt(frame,t,inset,y));m.rotation.y=localYaw(frame);
    m.castShadow=false;m.receiveShadow=true;parent.add(m);return m;
  }
  for(const plan of plans){
    const g=new THREE.Group();g.name='FacilityStation '+plan.roomKey;
    const {frame}=plan;
    // Thin metal sign panel just in front of the inner face of the wall.
    fixtureMesh(signBackGeo,backingMat,g,frame,plan.signT,WALL_THICKNESS*.5+.022,2.46);
    const signMat=new THREE.MeshStandardMaterial({map:makeFacilitySign(plan),roughness:.82,metalness:.12});
    fixtureMesh(signGeo,signMat,g,frame,plan.signT,WALL_THICKNESS*.5+.039,2.46);

    if(plan.utilityT!==null && assets.utility){
      const cabinet=assets.utility.clone(true);cabinet.position.copy(pointAt(frame,plan.utilityT,.57,.022));
      cabinet.rotation.y=localYaw(frame);
      cabinet.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
      g.add(cabinet);
      appendUtilityCollider(colliders,frame,plan.utilityT);
      // Vertical conduit into weathered cabinet, held on its blank wall.
      const pipeT=plan.utilityT-.36;
      fixtureMesh(longPipeGeo,pipeMat,g,frame,pipeT,.32,2.29);
      for(const y of [1.35,2.08,3.33])fixtureMesh(collarGeo,shelfMat,g,frame,pipeT,.32,y);
    }
    if(plan.lampT!==null && assets.lamp){
      const shelfY=1.54;
      fixtureMesh(shelfGeo,metalMat||shelfMat,g,frame,plan.lampT,.47,shelfY);
      for(const off of [-.22,.22])fixtureMesh(bracketGeo,shelfMat,g,frame,plan.lampT+off,.37,shelfY-.15).rotation.x=-.12;
      const lamp=assets.lamp.clone(true);
      lamp.position.copy(pointAt(frame,plan.lampT,.46,shelfY+.037));
      lamp.rotation.y=localYaw(frame);
      lamp.traverse(o=>{
        if(!o.isMesh)return;
        o.castShadow=true;o.receiveShadow=true;
        // Authored emissive texture remains unchanged; limit intensity to
        // a believable small warm filament rather than a blown-out beacon.
        for(const m of [o.material].flat())if(m?.emissiveMap)m.emissiveIntensity=Math.min(m.emissiveIntensity,7.5);
      });
      g.add(lamp);
      lampPosition=pointAt(frame,plan.lampT,.66,shelfY+.34);
    }
    if(options.drainDetails){
      const drain=createFacilityDrain(g,plan,mazeGraph.rooms.get(plan.roomKey),options.drainMaterial);
      if(drain)drains.push({drain,parent:g});
    }
    scene.add(g);groups.push({roomKey:plan.roomKey,group:g});
  }
  return {groups,lampPosition,plans,drains,update(elapsed){for(const d of drains)if(d.parent.visible&&d.drain.root.visible)d.drain.update(elapsed);}};
}
