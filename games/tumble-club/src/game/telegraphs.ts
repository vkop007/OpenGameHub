import * as THREE from "three";
import { canvasTexture, clamp } from "./core";
import { geyserState, geyserTimeToErupt, pistonExtension, type Course, type Geyser, type Surface, type Wall } from "./course";

export type Warning = {kind:"tele"|"danger";strength:number};
const fraction=(time:number,phase:number,period:number)=>(((time+phase)%period)+period)%period/period;
export function pistonWarning(w:Wall,t:number):Warning|null {
  if(w.kind!=="piston"||w.amp===undefined||!w.active)return null;
  const ph=fraction(t,w.phase??0,w.period??2.4);
  if(ph>=.84)return {kind:"tele",strength:clamp((ph-.84)/.16,0,1)};
  const extension=pistonExtension(w,t);
  if(ph<.45||extension>.34)return {kind:"danger",strength:extension};
  return null;
}
export function geyserWarning(g:Geyser,t:number):Warning|null {
  const st=geyserState(g,t);
  return st==="erupt"?{kind:"danger",strength:1}:st==="tele"?
    {kind:"tele",strength:clamp(1-geyserTimeToErupt(g,t)/Math.max(.001,g.tele),0,1)}:null;
}
export function sinkWarning(s:Surface):Warning|null {
  const k=s.sink;
  if(!k||!s.active||k.timer<k.delay*.18)return null;
  return {kind:k.timer>=k.delay?"danger":"tele",strength:clamp(k.timer/(k.delay+.6),0,1)};
}

/** Original high contrast hatch/segmented ring art, legible independent of
 * red/green color cues. Add signals only when actual hazard timing warrants. */
function ringTexture() {
  return canvasTexture(128,128,ctx=>{
    ctx.clearRect(0,0,128,128);
    ctx.strokeStyle="#ffffff";ctx.lineWidth=8;ctx.lineCap="round";
    for(let i=0;i<6;i++){
      const a=i/6*Math.PI*2;
      ctx.beginPath();ctx.arc(64,64,52,a+.095,a+.82);ctx.stroke();
      // Inward tooth repeats shape warning irrespective of color.
      const x=64+Math.cos(a+.45)*45,y=64+Math.sin(a+.45)*45;
      ctx.beginPath();
      ctx.moveTo(x+Math.sin(a+.45)*5,y-Math.cos(a+.45)*5);
      ctx.lineTo(64+Math.cos(a+.45)*36,64+Math.sin(a+.45)*36);
      ctx.lineTo(x-Math.sin(a+.45)*5,y+Math.cos(a+.45)*5);ctx.stroke();
    }
  });
}
function chevronTexture() {
  return canvasTexture(192,96,ctx=>{
    ctx.clearRect(0,0,192,96);
    ctx.fillStyle="rgba(255,255,255,.15)";ctx.fillRect(3,3,186,90);
    ctx.lineWidth=5;ctx.strokeStyle="#ffffff";ctx.lineJoin="round";
    ctx.strokeRect(4,4,184,88);
    for(let i=0;i<4;i++){
      const x=12+i*44;
      ctx.beginPath();ctx.moveTo(x,24);ctx.lineTo(x+24,48);ctx.lineTo(x,72);ctx.stroke();
    }
  });
}
export class HazardTelegraphs {
  readonly group=new THREE.Group();
  private geometry=new THREE.PlaneGeometry(1,1);
  private ringTexture=ringTexture();
  private rectTexture=chevronTexture();
  private rings:THREE.InstancedMesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
  private arrows:THREE.InstancedMesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
  private matrix=new THREE.Matrix4();
  private position=new THREE.Vector3();
  private rotation=new THREE.Quaternion();
  private scale=new THREE.Vector3();
  private yAxis=new THREE.Vector3(0,1,0);
  private color=new THREE.Color();
  constructor(){
    this.geometry.rotateX(-Math.PI/2);
    const setup=(map:THREE.Texture,name:string)=>{
      const m=new THREE.InstancedMesh(this.geometry,new THREE.MeshBasicMaterial({
        map,color:0xffffff,transparent:true,opacity:.93,depthWrite:false,depthTest:true,toneMapped:false,
      }),32);
      m.name=name;m.count=0;m.frustumCulled=false;m.visible=false;m.renderOrder=3;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(m);return m;
    };
    this.rings=setup(this.ringTexture,"Hazard warning rings");
    this.arrows=setup(this.rectTexture,"Piston travel warnings");
    this.group.name="Hazard telegraphs (no collision)";
  }
  private add(mesh:THREE.InstancedMesh,x:number,y:number,z:number,w:number,d:number,a:number,signal:Warning,time:number,pulse=0){
    if(mesh.count>=32)return;
    const i=mesh.count++;
    this.position.set(x,y,z);this.rotation.setFromAxisAngle(this.yAxis,a);
    this.scale.set(w,1,d);
    this.matrix.compose(this.position,this.rotation,this.scale);
    mesh.setMatrixAt(i,this.matrix);
    // Solid geometry + warning shapes carry the message: no rapid strobe.
    const wave=.82+.18*Math.sin(time*5+pulse);
    this.color.setHex(signal.kind==="danger"?0xff412b:0xffb22a);
    this.color.multiplyScalar((.68+.32*signal.strength)*wave);
    mesh.setColorAt(i,this.color);
  }
  update(course:Course,time:number,playerZ:number){
    this.rings.count=this.arrows.count=0;
    for(const w of course.walls){
      if(Math.abs(w.z-playerZ)>62)continue;
      const warning=pistonWarning(w,time);
      if(!warning||w.baseX===undefined)continue;
      const dir=w.dir??1,amp=w.amp??0;
      // Mark the exact additional swept inner-edge region; leave the
      // physical piston and its collision record completely untouched.
      this.add(this.arrows,w.baseX+dir*(w.w*.5+amp*.5),w.y0+.035,w.z,amp,w.d*.86,dir<0?Math.PI:0,warning,time,w.z);
    }
    for(const g of course.geysers){
      if(Math.abs(g.z-playerZ)>62)continue;
      const warning=geyserWarning(g,time);
      // Crater torus extends to g.r+.45; place the segmented ring
      // on the surrounding floor, not hidden beneath the torus lip.
      if(warning)this.add(this.rings,g.x,g.y+.035,g.z,(g.r+1.12)*2,(g.r+1.12)*2,0,warning,time,g.phase);
    }
    for(const s of course.sinks){
      if(Math.abs(s.z-playerZ)>62)continue;
      const warning=sinkWarning(s);
      if(!warning)continue;
      this.add(this.rings,s.mesh?.position.x??s.x,s.y+.045,s.z,s.w*.98,s.d*.98,0,warning,time,s.z);
    }
    for(const m of [this.rings,this.arrows]){
      m.visible=m.count>0;
      if(m.visible){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
    }
  }
  reset(){for(const m of [this.rings,this.arrows]){m.count=0;m.visible=false;}}
  dispose(){
    this.rings.dispose();this.arrows.dispose();this.geometry.dispose();
    this.rings.material.dispose();this.arrows.material.dispose();
    this.ringTexture.dispose();this.rectTexture.dispose();
  }
}
