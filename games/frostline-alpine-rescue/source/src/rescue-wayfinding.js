import * as THREE from 'three';
import {STOP_RADIUS} from './mission.js';

const smooth=(a,b,v)=>THREE.MathUtils.smoothstep(v,a,b);
const mix=THREE.MathUtils.lerp;
export const RESCUE_SIGNS=Object.freeze([
 Object.freeze({title:'RELAY CONTACT',instruction:'RADIO CHECK / DRIVE ON',side:-1,mode:'straight'}),
 Object.freeze({title:'CREW PICKUP',instruction:'STOP IN MARKED AREA',side:1,mode:'left'}),
 Object.freeze({title:'SUPPLY CACHE',instruction:'STOP AND HOLD',side:-1,mode:'right'}),
 Object.freeze({title:'AVALANCHE PASS',instruction:'ICE / REDUCE SPEED',side:1,mode:'hazard'}),
 Object.freeze({title:'RIDGE RELAY',instruction:'RADIO CHECK / DRIVE ON',side:1,mode:'straight'}),
 Object.freeze({title:'RESCUE BASE',instruction:'STOP AND DELIVER',side:-1,mode:'right'})
]);
export const SIGN_DIMENSIONS=Object.freeze({width:2.52,height:1.20,faceWidth:2.42,faceHeight:1.10,top:2.64,sideClearance:10.45});
const ATLAS=Object.freeze({columns:2,rows:3,cellWidth:480,cellHeight:216,gutter:9});
const LAYBYS=Object.freeze([{checkpoint:1,side:1},{checkpoint:2,side:-1}]);

function localPoint(p,f,side,distance,along=0){
 return {x:p.x+f.nx*side*distance+f.tx*along,z:p.z+f.nz*side*distance+f.tz*along};
}
// Pure authored placement: boards never cross the existing drive width or
// protected loading opening. The actual stop radius and route index stay
// unchanged. Driver looking along +Z sees local +X to their left.
export function wayfindingLayout(road){
 return RESCUE_SIGNS.map((spec,index)=>{
  const checkpoint=road.checkpointIndices[index],cp=road.route[checkpoint],cf=road.frame(checkpoint),progress=road.distances[checkpoint];
  let found;
  for(const step of [5,6,4,3])for(const offset of [12.75,13.8,15.0]){
   const idx=Math.max(1,checkpoint-step),p=road.route[idx],f=road.frame(idx),pos=localPoint(p,f,spec.side,offset),left={x:pos.x-f.nx*SIGN_DIMENSIONS.width/2,z:pos.z-f.nz*SIGN_DIMENSIONS.width/2},right={x:pos.x+f.nx*SIGN_DIMENSIONS.width/2,z:pos.z+f.nz*SIGN_DIMENSIONS.width/2};
   const clearance=Math.min(road.nearest(left.x,left.z).distance,road.nearest(right.x,right.z).distance);
   if(clearance<SIGN_DIMENSIONS.sideClearance)continue;
   const rank=Math.abs(30-(progress-road.distances[idx]))*.06+(offset-12.75)*.3;
   if(!found||rank<found.rank)found={idx,p,f,pos,clearance,rank,offset};
  }
  if(!found)throw Error('No safe rescue sign placement at waypoint '+(index+1));
  const markers=[-1,1].map(side=>({...localPoint(cp,cf,side,11.1,-3.2),side,along:-3.2}));
  // The shoulder marker pair explicitly sits within the genuine 14m
  // stationary objective radius, but not inside the actual roadway.
  if(index===1||index===2)markers.push({...localPoint(cp,cf,spec.side,11.1,3.2),side:spec.side,along:3.2});
  return {index,checkpoint,spec,board:{...found.pos,angle:found.f.angle,clearance:found.clearance,offset:found.offset,advance:progress-road.distances[found.idx]},markers:markers.map(m=>({...m,angle:cf.angle,stopDistance:Math.hypot(m.x-cp.x,m.z-cp.z)})),progress,checkpointPosition:cp.clone(),stopRadius:STOP_RADIUS};
 });
}

function triangleArrow(ctx,x,y,s,direction){
 ctx.save();ctx.translate(x,y);ctx.rotate(direction==='left'?-Math.PI/2:direction==='right'?Math.PI/2:0);
 ctx.fillStyle='#f1f3e9';ctx.beginPath();ctx.moveTo(0,-s*.43);ctx.lineTo(s*.41,-s*.02);ctx.lineTo(s*.15,-s*.02);ctx.lineTo(s*.15,s*.42);ctx.lineTo(-s*.15,s*.42);ctx.lineTo(-s*.15,-s*.02);ctx.lineTo(-s*.41,-s*.02);ctx.closePath();ctx.fill();ctx.restore();
}
function drawHazard(ctx,x,y,s){
 ctx.fillStyle='#e8b65a';ctx.beginPath();ctx.moveTo(x,y-s*.49);ctx.lineTo(x+s*.52,y+s*.40);ctx.lineTo(x-s*.52,y+s*.40);ctx.closePath();ctx.fill();
 ctx.fillStyle='#303330';ctx.font='bold 45px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('!',x,y+4);
}
function makeAtlas(layout){
 const canvas=document.createElement('canvas');canvas.width=ATLAS.columns*ATLAS.cellWidth;canvas.height=ATLAS.rows*ATLAS.cellHeight;const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('Rescue sign art canvas unavailable');
 ctx.fillStyle='#23353f';ctx.fillRect(0,0,canvas.width,canvas.height);
 for(const {index,spec,board} of layout){
  const x=index%ATLAS.columns*ATLAS.cellWidth,y=Math.floor(index/ATLAS.columns)*ATLAS.cellHeight,g=ATLAS.gutter,w=ATLAS.cellWidth-g*2,h=ATLAS.cellHeight-g*2;
  ctx.save();ctx.translate(x+g,y+g);
  // Original utilitarian field sign, not an official road sign replica.
  // A thin painted edge, authentic-looking deep PBR face and direct
  // instructions; no glowing arcade banner.
  ctx.fillStyle='#293b45';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#c4c9c4';ctx.lineWidth=3;ctx.strokeRect(3,3,w-6,h-6);
  ctx.fillStyle=spec.mode==='hazard'?'#dbaf60':'#d5a65d';ctx.fillRect(12,12,57,29);
  ctx.font='bold 18px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#24343b';ctx.fillText(String(index+1).padStart(2,'0'),40,27);
  ctx.textAlign='left';ctx.fillStyle='#d7e0dc';ctx.font='bold 15px sans-serif';ctx.fillText('ALPINE RESCUE SERVICE',81,27,253);
  ctx.textAlign='right';ctx.fillStyle='#dfb66e';ctx.font='bold 16px sans-serif';ctx.fillText(Math.round(board.advance/5)*5+' m',w-13,27);
  ctx.fillStyle='#a6b7ba';ctx.fillRect(12,48,w-24,2);
  ctx.fillStyle='#f2f4ec';ctx.font='bold 36px sans-serif';ctx.textAlign='left';ctx.fillText(spec.title,15,92,w-101);
  ctx.font='bold 17px sans-serif';ctx.fillStyle=spec.mode==='hazard'?'#ffd68d':'#d2dcd7';ctx.fillText(spec.instruction,15,139,w-99);
  ctx.fillStyle='#1f3139';ctx.fillRect(w-81,60,66,99);
  if(spec.mode==='hazard')drawHazard(ctx,w-48,108,52);else triangleArrow(ctx,w-48,108,50,spec.mode);
  // Road-salt edge flecks: sparse weathering outside the important glyphs.
  for(let k=0;k<78;k++){const u=(index*573+k*131)%Math.floor(w-20)+10,v=k%2?6:h-11+(k%4);ctx.fillStyle=k%3?'rgba(230,235,225,.11)':'rgba(16,24,28,.22)';ctx.fillRect(u,v,1+(k%4),1+(k%3));}
  ctx.restore();
 }
 const tex=new THREE.CanvasTexture(canvas);tex.name='Original shared alpine rescue wayfinding atlas';tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=true;return tex;
}
function signFaceGeometry(index,atlas){
 const geo=new THREE.PlaneGeometry(SIGN_DIMENSIONS.faceWidth,SIGN_DIMENSIONS.faceHeight),uv=geo.getAttribute('uv'),x=index%ATLAS.columns*ATLAS.cellWidth,y=Math.floor(index/ATLAS.columns)*ATLAS.cellHeight,g=ATLAS.gutter+2;
 const u0=(x+g)/atlas.image.width,u1=(x+ATLAS.cellWidth-g)/atlas.image.width,v0=1-(y+ATLAS.cellHeight-g)/atlas.image.height,v1=1-(y+g)/atlas.image.height;
 for(let i=0;i<uv.count;i++)uv.setXY(i,mix(u0,u1,uv.getX(i)),mix(v0,v1,uv.getY(i)));
 return geo;
}
function box(root,material,w,h,d,x,y,z,shadow=true){
 const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=shadow;m.receiveShadow=true;root.add(m);return m;
}
function markerRoot(scene,placement,surfaceHeight,mat,cap,band,lamp){
 const root=new THREE.Group();root.name='Rescue waypoint '+String(placement.index+1).padStart(2,'0')+' active field markers';root.position.copy(placement.checkpointPosition);
 for(const m of placement.markers){
  const g=new THREE.Group();g.position.set(m.x-root.position.x,surfaceHeight(m.x,m.z)-root.position.y,m.z-root.position.z);g.rotation.y=m.angle;root.add(g);
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.055,.07,1.47,8),mat);pole.position.y=.72;pole.receiveShadow=true;pole.castShadow=true;g.add(pole);
  box(g,band,.135,.23,.12,0,1.03,0,false);box(g,cap,.18,.105,.17,0,1.45,0,false);
  box(g,lamp,.17,.15,.10,0,1.36,-.065,false);
 }
 scene.add(root);return root;
}
export function buildRescueWayfinding(scene,road,surfaceHeight){
 const layout=wayfindingLayout(road),atlas=makeAtlas(layout);
 const galvan=new THREE.MeshStandardMaterial({color:0x829197,roughness:.58,metalness:.66}),rear=new THREE.MeshStandardMaterial({color:0x505d63,roughness:.61,metalness:.43}),face=new THREE.MeshStandardMaterial({map:atlas,color:0xffffff,roughness:.62,metalness:.02,side:THREE.FrontSide});
 galvan.name='Frostline wayfinding / galvanized posts';rear.name='Frostline wayfinding / backing plate';face.name='Frostline wayfinding / PBR sign atlas';
 const snowPole=new THREE.MeshStandardMaterial({color:0xd3d9d6,roughness:.68,metalness:.06}),band=new THREE.MeshStandardMaterial({color:0xb66c32,roughness:.62,metalness:.03}),cap=new THREE.MeshStandardMaterial({color:0x303b3e,roughness:.52,metalness:.38});
 const gates=[];
 for(const s of layout){
  const {board,index}=s,g=new THREE.Group(),height=surfaceHeight(board.x,board.z);
  g.name='Human-scale alpine rescue direction sign '+String(index+1).padStart(2,'0');g.position.set(board.x,height,board.z);g.rotation.y=board.angle;
  for(const side of [-1,1]){
   const x=side*.93,px=board.x+Math.cos(board.angle)*x,pz=board.z-Math.sin(board.angle)*x,base=surfaceHeight(px,pz)-height,top=SIGN_DIMENSIONS.top-.16,postH=top-base;
   box(g,galvan,.085,postH,.095,x,base+postH/2,0);
   box(g,rear,.13,.11,.13,x,top+.045,0);
  }
  const y=SIGN_DIMENSIONS.top-SIGN_DIMENSIONS.height/2;
  box(g,galvan,SIGN_DIMENSIONS.width,SIGN_DIMENSIONS.height,.09,0,y,0);
  box(g,rear,2.37,1.07,.045,0,y,.06);
  const boardFace=new THREE.Mesh(signFaceGeometry(index,atlas),face);boardFace.name='Original PBR rescue sign face';boardFace.position.set(0,y,-.049);boardFace.rotation.y=Math.PI;boardFace.receiveShadow=true;g.add(boardFace);
  for(const x of [-1.17,1.17])for(const dy of [-.48,.48])box(g,galvan,.052,.052,.016,x,y+dy,-.062,false);
  scene.add(g);
  const lamp=new THREE.MeshStandardMaterial({color:0x91a3aa,emissive:0x91a3aa,emissiveIntensity:.08,roughness:.45,metalness:.12});
  const root=markerRoot(scene,s,surfaceHeight,snowPole,cap,band,lamp);gates.push({group:root,lamp,sign:g});
 }
 function setActiveCheckpoint(index){
  gates.forEach(({lamp},i)=>{const color=i<index?0x70cbbb:i===index?0xffb85c:0x7f929b;lamp.color.setHex(color);lamp.emissive.setHex(color);lamp.emissiveIntensity=i===index?2.1:i<index?.35:.07;});
 }
 setActiveCheckpoint(0);
 return {gates,setActiveCheckpoint,stats:()=>({style:'human-scale field wayfinding',boards:layout.length,markerPoles:layout.reduce((n,s)=>n+s.markers.length,0),overheadGantryCount:0,maxSignM:SIGN_DIMENSIONS.top,signAtlasSize:[atlas.image.width,atlas.image.height],atlasCount:1,physicalLightsAdded:0,minimumBoardRoadClearance:Math.min(...layout.map(s=>s.board.clearance)),stopMarkerDistanceMax:Math.max(...layout.flatMap(s=>s.markers.map(m=>m.stopDistance)))})};
}

// Original road/physics geometry stays invariant. This is cosmetic
// flattening of the rendered plow bank only at existing rail loading gaps.
export function loadingPlowOpening(road,index,side){
 const s=LAYBYS.find(s=>s.side===side);
 if(!s)return 0;
 const center=road.distances[road.checkpointIndices[s.checkpoint]],delta=Math.abs(road.distances[index]-center);
 return 1-smooth(13,25,delta);
}
/** Only the actual existing visual plow-bank geometry is altered.
 * The overlapping transparent mesh experiment was rejected by real-frame
 * visual QA; the safe opening retains the original snow material, shape
 * edge heights, actual route physics and stationary objective radius. */
export function loadingOpeningsStats(road){
 return {count:LAYBYS.length,mode:'open existing visual snow berm at the loading shoulders',openings:LAYBYS.map(s=>({checkpoint:s.checkpoint,side:s.side,centerIndex:road.checkpointIndices[s.checkpoint],flatCoreMeters:13,transitionEndMeters:25})),extraGeometry:0,extraTextureAssets:0,extraTextureSamples:0,physicalLightsAdded:0};
}
