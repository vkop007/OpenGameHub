import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Course } from "./course";
import type { LevelStyle } from "./levels";

const SEA=-6, HALF_X=5.25, HALF_Z=7.2, GAP=2.8;
export interface FestivalIsland {x:number;z:number;r:number}
export interface FestivalPlot {id:number;x:number;z:number;y:number;side:1|-1;hero:boolean;halfX:number;halfZ:number;edge:number}
type ArtCourse=Pick<Course,"startZ"|"finishZ"|"surfaces"|"walls"|"bars">;
function boundsAt(course:ArtCourse,z:number) {
  let edge=9.2,top=0;
  const near=(at:number,depth:number)=>Math.abs(at-z)<=HALF_Z+depth/2+2;
  for(const s of course.surfaces)if(near(s.baseZ??s.z,s.d)){
    edge=Math.max(edge,Math.abs(s.baseX??s.x)+s.w/2+(s.kind==="moving"?3.2:0));
    top=Math.max(top,s.y,s.y0??s.y,s.y1??s.y);
  }
  for(const w of course.walls)if(near(w.z,w.d)){
    edge=Math.max(edge,Math.abs(w.baseX??w.x)+w.w/2+Math.abs(w.amp??0)+(w.kind==="piston"?2:0));
  }
  for(const b of course.bars)if(near(b.z,b.len))edge=Math.max(edge,Math.abs(b.x)+b.len/2);
  return {edge,top:Math.max(.4,Math.min(6.5,top+.38))};
}
function islandClear(x:number,z:number,islands:readonly FestivalIsland[]) {
  return islands.every(i=>{
    const dx=Math.max(0,Math.abs(x-i.x)-HALF_X),dz=Math.max(0,Math.abs(z-i.z)-HALF_Z);
    return Math.hypot(dx,dz)>i.r+.7;
  });
}
/** Stage destinations are anchored on real outside-of-course geometry, with
 * a conservative margin to every local surface/wall/bar and existing island.
 * If a site is crowded, shift along shoreline; never install a prop in play. */
export function planFestival(course:ArtCourse,islands:readonly FestivalIsland[]):FestivalPlot[]{
  const length=course.startZ-course.finishZ;
  const wants=[{z:course.startZ-26,side:-1,hero:true},{z:course.startZ-40,side:1,hero:false},
    {z:course.startZ-length*.49,side:-1,hero:true},{z:course.finishZ+24,side:1,hero:false}] as const;
  const plots:FestivalPlot[]=[];
  for(const [id,want] of wants.entries()){
    let chosen:FestivalPlot|null=null;
    for(const side of [want.side,-want.side] as (1|-1)[]){
      for(const dz of [0,-5,5,-10,10,-15,15,-22,22,-30,30]){
        const z=THREE.MathUtils.clamp(want.z+dz,course.finishZ+7,course.startZ-13);
        const b=boundsAt(course,z), x=side*(b.edge+GAP+HALF_X);
        if(!islandClear(x,z,islands))continue;
        if(plots.some(p=>Math.abs(p.x-x)<p.halfX+HALF_X+1&&Math.abs(p.z-z)<p.halfZ+HALF_Z+2))continue;
        chosen={id,x,z,y:b.top,side,hero:want.hero,halfX:HALF_X,halfZ:HALF_Z,edge:b.edge};break;
      }
      if(chosen)break;
    }
    if(chosen)plots.push(chosen);
  }
  return plots;
}
const theme={
  cove:{frame:0x2e6970,plinth:0xffe2b8,deck:0xcaa678,seat:0x2ebaae,roofA:0xff7260,roofB:0xfff3d2,trim:0x1a8791,accent:0xffc94a,ink:"#173e48",label:"COVE CLUB",sub:"TIDE FESTIVAL",glow:0xffb752},
  frost:{frame:0x376783,plinth:0xcdebf2,deck:0xe1eff4,seat:0x559fc9,roofA:0x99d2e9,roofB:0xf1fdff,trim:0x326eac,accent:0xf8db78,ink:"#163f64",label:"FROSTFEST",sub:"GLACIER ARENA",glow:0xafe5fc},
  forge:{frame:0x403b42,plinth:0x443b3b,deck:0x766054,seat:0x9b633c,roofA:0x4b474e,roofB:0xa76c40,trim:0xcb7641,accent:0xffc056,ink:"#30222b",label:"FORGE CUP",sub:"MAGMA GRANDSTAND",glow:0xff7c31},
} as const;
type Palette=typeof theme[LevelStyle];
function colored(parts:THREE.BufferGeometry[],input:THREE.BufferGeometry,color:number,x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1){
  const g=input.index?input.toNonIndexed():input;
  if(g!==input)input.dispose();
  g.scale(sx,sy,sz);if(rx)g.rotateX(rx);if(ry)g.rotateY(ry);if(rz)g.rotateZ(rz);
  g.translate(x,y,z);g.clearGroups();
  // Uniform consistent attrs across primitives, one shared vertex-color material.
  const count=g.attributes.position.count,c=new THREE.Color(color),cols=new Float32Array(count*3);
  for(let i=0;i<count;i++){cols[i*3]=c.r;cols[i*3+1]=c.g;cols[i*3+2]=c.b;}
  g.setAttribute("color",new THREE.BufferAttribute(cols,3));
  if(!g.attributes.normal)g.computeVertexNormals();
  if(!g.attributes.uv)g.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(count*2),2));
  for(const k of Object.keys(g.attributes))if(!["position","normal","uv","color"].includes(k))g.deleteAttribute(k);
  parts.push(g);
}
function box(p:THREE.BufferGeometry[],w:number,h:number,d:number,x:number,y:number,z:number,c:number,rounded=false,rz=0){
  colored(p,rounded?new RoundedBoxGeometry(w,h,d,1,Math.min(.18,h*.22,d*.22)):new THREE.BoxGeometry(w,h,d),c,x,y,z,0,0,rz);
}
function col(p:THREE.BufferGeometry[],rTop:number,rBottom:number,h:number,x:number,y:number,z:number,c:number,n=10){
  colored(p,new THREE.CylinderGeometry(rTop,rBottom,h,n),c,x,y,z);
}
function beam(p:THREE.BufferGeometry[],a:THREE.Vector3,b:THREE.Vector3,r:number,c:number){
  const d=b.clone().sub(a);
  const g=new THREE.CylinderGeometry(r,r,d.length(),6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));
  const q=a.clone().add(b).multiplyScalar(.5);colored(p,g,c,q.x,q.y,q.z);
}
function finish(p:THREE.BufferGeometry[]){
  const g=mergeGeometries(p,false);
  p.forEach(x=>x.dispose());
  if(!g)throw Error("Festival geometry packing");
  g.computeBoundingBox();g.computeBoundingSphere();return g;
}
function roofPanel(parts:THREE.BufferGeometry[],x0:number,x1:number,style:LevelStyle,color:number){
  const pos:number[]=[],uv:number[]=[];
  const steps=style==="cove"?8:style==="frost"?4:3;
  const height=(z:number)=>{
    if(style==="cove")return 5.05+.56*Math.sin((z+3.1)/6.35*Math.PI);
    if(style==="frost")return 5.72-Math.abs(z+.15)*.26;
    return 5.18+(z+3.1)*.045+.06*Math.cos(x0*2.4);
  };
  for(let j=0;j<steps;j++){
    const z0=-3.1+6.35*j/steps,z1=-3.1+6.35*(j+1)/steps;
    for(const [x,z] of [[x0,z0],[x0,z1],[x1,z1],[x0,z0],[x1,z1],[x1,z0]]){pos.push(x,height(z),z);uv.push((x-x0)/(x1-x0),(z+3.1)/6.35);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  colored(parts,g,color);
}
function landmark(base:THREE.BufferGeometry[],shell:THREE.BufferGeometry[],lights:THREE.BufferGeometry[],style:LevelStyle,p:Palette){
  const x=-4.85,z=-3.05;
  // A unique locally authored skyline landmark integrated into the stand.
  // Foundation extends from water under tower and pavilion.
  col(base,1.44,1.7,.55,x,.18,z,p.plinth,12);
  if(style==="cove"){
    col(base,1.14,1.30,2.05,x,1.4,z,p.roofB,14);
    col(shell,1.09,1.14,1.06,x,2.95,z,p.roofA,14);
    col(base,.95,1.09,1.25,x,4.1,z,p.roofB,14);
    col(shell,.87,.95,.90,x,5.15,z,p.roofA,14);
    col(shell,1.30,1.30,.19,x,5.68,z,p.trim,14);
    col(base,.77,.77,1.18,x,6.35,z,0x2f6472,12);
    for(let k=0;k<8;k++){
      const a=k*Math.PI/4, xx=x+.65*Math.cos(a),zz=z+.65*Math.sin(a);
      col(lights,.09,.09,.81,xx,6.35,zz,0xffd78e,6);
    }
    col(shell,0,1.05,1.04,x,7.48,z,p.trim,14);
    colored(shell,new THREE.SphereGeometry(.14,8,6),p.accent,x,8.08,z);
    for(let k=0;k<10;k++){const a=k*Math.PI/5;col(base,.045,.045,.50,x+1.15*Math.cos(a),5.98,z+1.15*Math.sin(a),p.frame,6);}
    colored(base,new THREE.TorusGeometry(1.15,.042,5,24),p.frame,x,6.20,z,Math.PI/2);
  }else if(style==="frost"){
    // Paired faceted ice-observatory spires, cool glazed surfaces and snowy crown.
    col(base,1.35,1.50,.6,x,.7,z,0xe8f9ff,6);
    col(shell,1.18,1.33,2.2,x,2.1,z,0x90cde7,6);
    col(shell,.89,1.18,2.1,x,4.12,z,0x55a5d1,6);
    col(shell,.60,.89,1.55,x,5.95,z,0xc7ecf5,6);
    col(shell,0,.66,1.65,x,7.49,z,0xf4ffff,6);
    col(base,1.45,1.45,.2,x,3.18,z,p.roofB,6);
    for(const dx of [-1.35,1.35]){
      col(shell,.28,.72,2.9,x+dx,1.95,z+.52,0x64b6dd,5);
      col(shell,0,.35,.9,x+dx,3.85,z+.52,0xe6faff,5);
    }
    for(let k=0;k<6;k++){
      const a=k*Math.PI/3;
      col(lights,.045,.045,1.65,x+.98*Math.cos(a),4.15,z+.98*Math.sin(a),0xabedff,5);
    }
  }else {
    // Copper furnace tower, armored dark segments, warm radiant vent ribs.
    col(base,1.20,1.48,2.05,x,1.5,z,0x3a3439,10);
    col(shell,1.32,1.32,.23,x,2.62,z,p.trim,10);
    col(base,1.03,1.2,2.7,x,4.07,z,0x51494b,10);
    col(shell,1.17,1.17,.28,x,5.52,z,0xb76c41,10);
    col(base,.92,1.03,1.7,x,6.45,z,0x39343b,10);
    col(shell,1.12,1.12,.23,x,7.38,z,0xd38544,10);
    col(base,.78,.91,.72,x,7.86,z,0x2c2930,10);
    for(let k=0;k<10;k++){
      const a=k*Math.PI/5;
      col(lights,.073,.073,1.34,x+1.13*Math.cos(a),4.25,z+1.13*Math.sin(a),0xff8b38,5);
    }
    for(const dx of [-1.24,1.24]){
      beam(base,new THREE.Vector3(x+dx,.55,z),new THREE.Vector3(x+dx,5.52,z),.092,p.frame);
      beam(shell,new THREE.Vector3(x+dx,.8,z-.75),new THREE.Vector3(x-dx,3.0,z-.75),.065,p.trim);
    }
  }
}
function geometryForStand(style:LevelStyle,hero:boolean,y:number){
  const p=theme[style],base:THREE.BufferGeometry[]=[],shell:THREE.BufferGeometry[]=[],lights:THREE.BufferGeometry[]=[];
  const footing=Math.max(2,y-SEA-.1),lower=-footing/2-.36;
  box(base,11.9,.63,6.7,0,-.05,-.15,p.plinth,true);
  box(shell,11.3,.22,6.12,0,.36,-.15,p.deck,true);
  for(const x of [-4.7,4.7])for(const z of [-2.38,2.18]){
    col(base,.33,.55,footing,x,lower,z,p.frame,10);
    col(shell,.47,.47,.24,x,-.32,z,p.trim,10);
  }
  for(const x of [-5.4,5.4])beam(base,new THREE.Vector3(x,-footing*.55,-2.2),new THREE.Vector3(x,-.45,2.2),.11,p.frame);
  for(let row=0;row<3;row++){
    const z=1.58-row*1.38,h=.72+row*.7;
    box(base,10.22,h,1.33,0,.43+h/2,z,p.plinth);
    box(shell,9.9,.14,1.13,0,.43+h+.08,z,p.seat,true);
    box(shell,10.2,.36,.14,0,.43+h+.27,z-.55,p.trim);
    for(const x of [-3.86,-1.9,0,1.9,3.86])box(base,.045,.14,1.05,x,.43+h+.16,z,p.plinth);
  }
  // Front guardrail physically separates the decorative audience.
  for(const x of [-5.35,-3.6,-1.8,0,1.8,3.6,5.35])col(base,.065,.068,1.0,x,.86,2.77,p.frame,8);
  box(shell,11.1,.13,.13,0,1.36,2.77,p.trim,true);
  box(base,10.8,.08,.10,0,.89,2.77,p.frame);
  for(const x of [-5.35,5.35]){
    box(base,.12,.76,5.3,x,.84,-.1,p.frame,true);
    box(shell,.15,.15,5.36,x,1.25,-.1,p.trim,true);
    for(const z of [-2.5,2.58]){
      col(base,.13,.22,4.9,x,2.65,z,p.frame,10);
      col(shell,.19,.19,.22,x,.51,z,p.accent,10);
      beam(base,new THREE.Vector3(x,4.05,z),new THREE.Vector3(x*.76,5.05,z),.085,p.frame);
      col(lights,.19,.19,.17,x,4.7,z,p.glow,8);
    }
  }
  for(let i=0;i<12;i++)roofPanel(shell,-5.8+i*11.6/12,-5.8+(i+1)*11.6/12,style,i%2?p.roofB:p.roofA);
  for(const z of [-3.1,3.25])box(shell,11.75,.22,.11,0,5.07,z,p.trim,true);
  if(style==="frost"){
    for(let i=0;i<11;i++){const x=-5.5+i*1.1;colored(shell,new THREE.ConeGeometry(.09,.40+(i%3)*.08,5),p.roofB,x,4.8,3.25,Math.PI);}
  }else if(style==="forge"){
    for(const x of [-4.0,0,4.0]){
      beam(base,new THREE.Vector3(x,4.15,-3),new THREE.Vector3(x,5.05,2.8),.09,p.frame);
      box(lights,.5,.13,1.35,x,4.91,2.95,p.glow);
    }
  }else{
    for(let i=0;i<12;i++)box(shell,11.5/12-.035,.36,.08,-5.75+(i+.5)*11.5/12,4.89,3.28,i%2?p.roofB:p.roofA,true);
  }
  box(base,6.22,.88,.14,0,4.62,3.22,p.frame,true);
  if(hero){
    col(base,.40,.68,footing,-4.85,lower,-3.05,p.frame,8);
    landmark(base,shell,lights,style,p);
  }else{
    // A short themed pennant cap gives the companion stand a distinct profile.
    col(base,.075,.13,1.5,-4.9,5.80,-2.6,p.frame,8);
    box(shell,1.2,.58,.08,-4.32,6.22,-2.6,p.accent,true);
  }
  return {base:finish(base),shell:finish(shell),lights:finish(lights)};
}
function spectatorGeometry(){
  const bits:THREE.BufferGeometry[]=[];
  colored(bits,new THREE.SphereGeometry(.47,8,6),0xffffff,0,.66,0,0,0,0,.78,1.17,.72);
  for(const s of [-1,1]){
    colored(bits,new THREE.SphereGeometry(.19,6,4),0xffffff,s*.34,.65,.005,0,0,0,.73,1.3,.8);
    colored(bits,new THREE.SphereGeometry(.14,6,3),0x4e5e6a,s*.18,.14,.11,0,0,0,1,.6,1.2);
    colored(bits,new THREE.SphereGeometry(.082,5,4),0xfffbec,s*.13,.84,.28);
    colored(bits,new THREE.SphereGeometry(.043,5,3),0x1c2b36,s*.13,.85,.342);
  }
  return finish(bits);
}
function signTexture(style:LevelStyle,p:Palette){
  const c=document.createElement("canvas");c.width=512;c.height=128;
  const ctx=c.getContext("2d")!;
  ctx.fillStyle=p.ink;ctx.beginPath();ctx.roundRect(3,3,506,122,19);ctx.fill();
  ctx.strokeStyle=style==="forge"?"#ffc780":style==="frost"?"#a6dff7":"#8de5e0";ctx.lineWidth=6;ctx.stroke();
  ctx.fillStyle="#ffd36d";ctx.beginPath();ctx.arc(53,64,32,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=p.ink;ctx.lineWidth=5;ctx.lineJoin="round";ctx.lineCap="round";
  ctx.beginPath();
  if(style==="cove"){ctx.moveTo(37,70);ctx.quadraticCurveTo(44,56,51,65);ctx.quadraticCurveTo(58,73,69,57);}
  else if(style==="frost"){ctx.moveTo(53,41);ctx.lineTo(53,87);ctx.moveTo(34,51);ctx.lineTo(72,77);ctx.moveTo(72,51);ctx.lineTo(34,77);}
  else{ctx.moveTo(54,41);ctx.lineTo(38,67);ctx.lineTo(52,62);ctx.lineTo(47,83);ctx.lineTo(70,54);ctx.lineTo(55,58);}
  ctx.stroke();
  ctx.textAlign="center";ctx.fillStyle="#fff6e0";ctx.font="bold 43px sans-serif";ctx.fillText(p.label,295,59);
  ctx.fillStyle=style==="frost"?"#bfeaff":"#ffd39a";ctx.font="bold 18px sans-serif";ctx.fillText(p.sub,295,94);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
/**
 * The viewer follows a racer along the negative-Z route. Keep the exact near
 * art, and use the simplified but color/silhouette-matched pavilion at long
 * route distances. Hysteresis avoids alternating representations near a
 * boundary when a runner bounces, reverses, or respawns.
 */
export function festivalFar(distance:number,wasFar:boolean){
  return Number.isFinite(distance)&&(wasFar?distance>58:distance>=70);
}
/** Merged low-detail silhouette: same footprint, deck, tiers, striped roof
 * and characteristic tower outline. Material-rich trim and tiny fittings
 * are reserved for the near representation, not submitted at the horizon. */
function geometryForFarStand(style:LevelStyle,hero:boolean,y:number){
  const p=theme[style],parts:THREE.BufferGeometry[]=[];
  const footing=Math.max(2,y-SEA-.1),lower=-footing/2-.36;
  box(parts,11.9,.63,6.7,0,-.05,-.15,p.plinth);
  box(parts,11.3,.22,6.12,0,.36,-.15,p.deck);
  for(const x of [-4.7,4.7])for(const z of [-2.38,2.18]){
    col(parts,.33,.55,footing,x,lower,z,p.frame,6);
  }
  for(let row=0;row<3;row++){
    const z=1.58-row*1.38,h=.72+row*.7;
    box(parts,10.22,h,1.33,0,.43+h/2,z,p.plinth);
    box(parts,9.9,.14,1.13,0,.43+h+.08,z,p.seat);
    box(parts,10.2,.36,.14,0,.43+h+.27,z-.55,p.trim);
  }
  // Coarse guard rail and canopy supports remain readable at distance.
  box(parts,11.1,.13,.13,0,1.36,2.77,p.trim);
  for(const x of [-5.35,0,5.35])box(parts,.10,1.0,.10,x,.86,2.77,p.frame);
  for(const x of [-5.35,5.35])for(const z of [-2.5,2.58]){
    col(parts,.13,.22,4.9,x,2.65,z,p.frame,6);
  }
  // Preserve the 12-stripe silhouette and roof curvature, but eliminate
  // rounded edging, seam hardware, tiny lamps and redundant shadow pass.
  for(let i=0;i<12;i++)roofPanel(parts,-5.8+i*11.6/12,-5.8+(i+1)*11.6/12,style,i%2?p.roofB:p.roofA);
  for(const z of [-3.1,3.25])box(parts,11.75,.22,.11,0,5.07,z,p.trim);
  box(parts,6.22,.88,.14,0,4.62,3.22,p.frame);
  if(hero){
    const x=-4.85,z=-3.05;
    col(parts,.40,.68,footing,x,lower,z,p.frame,5);
    col(parts,1.44,1.7,.55,x,.18,z,p.plinth,8);
    if(style==="cove"){
      col(parts,1.14,1.30,2.05,x,1.4,z,p.roofB,8);
      col(parts,1.09,1.14,1.06,x,2.95,z,p.roofA,8);
      col(parts,.95,1.09,1.25,x,4.1,z,p.roofB,8);
      col(parts,.87,.95,.90,x,5.15,z,p.roofA,8);
      col(parts,1.30,1.30,.19,x,5.68,z,p.trim,8);
      col(parts,.77,.77,1.18,x,6.35,z,0xffd78e,8);
      col(parts,0,1.05,1.04,x,7.48,z,p.trim,8);
    }else if(style==="frost"){
      col(parts,1.35,1.5,.6,x,.7,z,0xe8f9ff,6);
      col(parts,1.18,1.33,2.2,x,2.1,z,0x90cde7,6);
      col(parts,.89,1.18,2.1,x,4.12,z,0x55a5d1,6);
      col(parts,.60,.89,1.55,x,5.95,z,0xc7ecf5,6);
      col(parts,0,.66,1.65,x,7.49,z,0xf4ffff,6);
      for(const dx of [-1.35,1.35]){
        col(parts,.28,.72,2.9,x+dx,1.95,z+.52,0x64b6dd,5);
        col(parts,0,.35,.9,x+dx,3.85,z+.52,0xe6faff,5);
      }
    }else{
      col(parts,1.20,1.48,2.05,x,1.5,z,0x3a3439,8);
      col(parts,1.32,1.32,.23,x,2.62,z,p.trim,8);
      col(parts,1.03,1.2,2.7,x,4.07,z,0x51494b,8);
      col(parts,1.17,1.17,.28,x,5.52,z,0xb76c41,8);
      col(parts,.92,1.03,1.7,x,6.45,z,0x39343b,8);
      col(parts,1.12,1.12,.23,x,7.38,z,0xd38544,8);
      col(parts,.78,.91,.72,x,7.86,z,0x2c2930,8);
      for(let k=0;k<5;k++){const a=k*Math.PI*2/5;col(parts,.11,.11,1.34,x+1.13*Math.cos(a),4.25,z+1.13*Math.sin(a),0xffac62,4);}
    }
  }else{
    col(parts,.075,.13,1.5,-4.9,5.80,-2.6,p.frame,6);
    box(parts,1.2,.58,.08,-4.32,6.22,-2.6,p.accent);
  }
  return finish(parts);
}
type Pavilion={plot:FestivalPlot;root:THREE.Group;crowd:THREE.InstancedMesh;geometry:THREE.BufferGeometry[];meshes:THREE.Mesh[];farMesh:THREE.Mesh;far:boolean};
/** Theme park spectators/landmarks are original art geometry, off route &
 * independent of gameplay, with local merged architecture and one crowd
 * batch per pavilion. No per-spectator scene object or additional lights. */
export class FestivalArt {
  readonly group=new THREE.Group();
  private pavilions:Pavilion[]=[];
  private readonly crowdGeo=spectatorGeometry();
  private readonly crowdMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.67,metalness:0});
  private readonly dummy=new THREE.Object3D();
  private readonly color=new THREE.Color();
  private materials:THREE.Material[]=[];
  private sign:THREE.CanvasTexture|null=null;
  private readonly colors=[0xff786e,0x50cebf,0xf3c865,0x9d84df,0x81c9ed,0xffac87,0xa0d788,0xf0a8cd];
  constructor(){this.group.name="Festival spectators and landmarks (decorative)";}
  private clear(){
    for(const p of this.pavilions){p.crowd.dispose();for(const g of p.geometry)g.dispose();}
    for(const m of this.materials)m.dispose();
    this.sign?.dispose();this.sign=null;this.materials=[];this.pavilions=[];this.group.clear();
  }
  dress(course:Course,islands:readonly FestivalIsland[]){
    this.clear();
    const style=course.level.style,p=theme[style],plots=planFestival(course,islands);
    const structural=new THREE.MeshStandardMaterial({vertexColors:true,roughness:style==="forge"?.57:.67,metalness:style==="forge"?.24:.06});
    const glazed=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:style==="frost"?.33:.43,metalness:style==="forge"?.18:.02,clearcoat:.36,clearcoatRoughness:.29,side:THREE.DoubleSide});
    const accents=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.44,emissive:new THREE.Color(p.glow),emissiveIntensity:style==="forge"?.9:.24});
    this.sign=signTexture(style,p);
    const signMat=new THREE.MeshBasicMaterial({map:this.sign,toneMapped:false,side:THREE.DoubleSide});
    const farMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:style==="forge"?.57:.67,metalness:style==="forge"?.24:.06,side:THREE.DoubleSide});
    this.materials.push(structural,glazed,accents,signMat,farMat);
    for(const plot of plots){
      const root=new THREE.Group();root.position.set(plot.x,plot.y,plot.z);root.rotation.y=plot.side===1?-Math.PI/2:Math.PI/2;
      root.name=style+" festival pavilion "+plot.id;
      const g=geometryForStand(style,plot.hero,plot.y);
      const base=new THREE.Mesh(g.base,structural),shell=new THREE.Mesh(g.shell,glazed),light=new THREE.Mesh(g.lights,accents);
      for(const m of [base,shell]){m.castShadow=true;m.receiveShadow=true;}
      root.add(base,shell,light);
      // Same geometry, normals, UVs and transforms as the original two
      // matching-material sign planes; one regional mesh submits both.
      const boardGeo=new THREE.PlaneGeometry(5.94,.83);boardGeo.translate(0,4.62,3.31);
      const sideGeo=new THREE.PlaneGeometry(3.15,.50);sideGeo.rotateY(plot.side===1?Math.PI/2:-Math.PI/2);
      sideGeo.translate(plot.side===1?5.95:-5.95,4.72,-.50);
      const signGeo=mergeGeometries([boardGeo,sideGeo],false);
      boardGeo.dispose();sideGeo.dispose();
      if(!signGeo)throw Error("Festival sign geometry packing");
      signGeo.computeBoundingSphere();
      const board=new THREE.Mesh(signGeo,signMat);root.add(board);
      const farMesh=new THREE.Mesh(geometryForFarStand(style,plot.hero,plot.y),farMat);
      farMesh.name="Festival distant silhouette";farMesh.visible=false;farMesh.castShadow=false;farMesh.receiveShadow=true;root.add(farMesh);
      const crowd=new THREE.InstancedMesh(this.crowdGeo,this.crowdMat,24);
      crowd.name="Seated toy-bean audience";crowd.castShadow=false;crowd.receiveShadow=true;
      const order=[1,3,5,7,0,2,4,6];
      for(let i=0;i<24;i++){
        const row=i%3,col=order[Math.floor(i/3)],sx=-4.33+col*1.235;
        this.dummy.position.set(sx,.43+.72+row*.7+.16,1.58-row*1.38+.14);
        this.dummy.rotation.set(0,.19*Math.sin(i*2.12+plot.id),.06*Math.sin(i*1.74));
        this.dummy.scale.setScalar(.74+.11*Math.sin(i*5.13+plot.id*2.4));this.dummy.updateMatrix();
        crowd.setMatrixAt(i,this.dummy.matrix);crowd.setColorAt(i,this.color.setHex(this.colors[(i*5+plot.id*3)%this.colors.length]));
      }
      crowd.instanceMatrix.needsUpdate=true;crowd.instanceColor!.needsUpdate=true;crowd.computeBoundingSphere();
      root.add(crowd);this.group.add(root);
      this.pavilions.push({plot,root,crowd,geometry:[g.base,g.shell,g.lights,board.geometry,farMesh.geometry],meshes:[base,shell,light,board],farMesh,far:false});
    }
    this.update(course.startZ,0);
  }
  update(playerZ:number,quality:number){
    const q=quality===0?24:quality===1?18:quality===2?12:8;
    for(const p of this.pavilions){
      p.root.visible=Number.isFinite(playerZ)&&p.plot.z>=playerZ-115&&p.plot.z<=playerZ+38;
      // Far spectators are only a few pixels; preserve distributed seats,
      // avoid submitting full detail at the horizon on either tier.
      const distance=Math.abs(p.plot.z-playerZ),budget=Math.min(q,distance>72?8:distance>46?16:24);
      if(p.crowd.count!==budget)p.crowd.count=budget;
      p.far=festivalFar(distance,p.far);
      p.farMesh.visible=p.far;
      for(const m of p.meshes)m.visible=!p.far;
    }
  }
  get snapshot(){
    const tri=(g:THREE.BufferGeometry)=>(g.index?.count??g.attributes.position.count)/3;
    return {plots:this.pavilions.map(p=>{
      const fullTriangles=p.meshes.reduce((sum,m)=>sum+tri(m.geometry),0),farTriangles=tri(p.farMesh.geometry);
      return {...p.plot,visible:p.root.visible,crowd:p.crowd.count,far:p.far,fullTriangles,farTriangles,
        staticTriangles:p.far?farTriangles:fullTriangles,drawMeshes:p.far?2:5,spectatorTriangles:tri(this.crowdGeo)*p.crowd.count};
    }),currentCrowd:this.pavilions.filter(p=>p.root.visible).reduce((sum,p)=>sum+p.crowd.count,0)};
  }
  dispose(){this.clear();this.crowdGeo.dispose();this.crowdMat.dispose();this.group.removeFromParent();}
}
