import * as THREE from "three";
import type { Course, Checkpoint } from "./course";
import { kenneyFlagData } from "./assets/kenneyFlagData.ts";

export interface RouteTick { index:number; label:string; fraction:number; cleared:boolean }
export interface RouteTelemetry {
  cleared:number; total:number; next:string|null; nextIndex:number|null; signedMeters:number|null;
  ticks:RouteTick[];
}
/** Derive from the actual simulation's checkpoint index, not race-position,
 * so passing under an elevated checkpoint cannot falsely mark it cleared. */
export function routeTelemetry(course:Pick<Course,"checkpoints"|"startZ"|"finishZ">, checkpoint:number, playerZ:number):RouteTelemetry {
  const cp=course.checkpoints, total=cp.length;
  const cleared=Number.isFinite(checkpoint)?Math.max(0,Math.min(total,Math.trunc(checkpoint))):0;
  const next=cp.find(c=>c.index>cleared);
  const length=Math.max(.1,course.startZ-course.finishZ);
  return {cleared,total,next:next?.label??null,nextIndex:next?.index??null,
    signedMeters:next&&Number.isFinite(playerZ)?Math.round(playerZ-next.z):null,
    ticks:cp.map(c=>({index:c.index,label:c.label,fraction:Math.max(0,Math.min(1,(course.startZ-c.z)/length)),cleared:c.index<=cleared}))};
}
export const checkpointState=(index:number,cleared:number,active:boolean):"cleared"|"next"|"future"=>
  index<=cleared?"cleared":active&&index===cleared+1?"next":"future";

type Anchor={cp:Checkpoint;x:number;y:number;z:number;old:THREE.Group};
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const floats=(s:string)=>new Float32Array(bytes(s).buffer);
/** Identify only the exact legacy noncolliding flag groups from course.ts.
 * If a future course has a different flag design, leave its original alone. */
export function findFlagAnchors(course:Pick<Course,"group"|"checkpoints">):Anchor[] {
  const found:Anchor[]=[],used=new Set<THREE.Object3D>();
  for(const cp of course.checkpoints){
    const old=course.group.children.find(o=>{
      if(used.has(o)||!(o instanceof THREE.Group)||o.children.length!==3||
        Math.abs(o.position.z-cp.z)>.001||Math.abs(o.position.y-cp.y)>.001)return false;
      const [pole,flag,ball]=o.children as THREE.Mesh[];
      return pole.isMesh&&flag.isMesh&&ball.isMesh&&pole.geometry.type==="CylinderGeometry"&&
        flag.geometry.type==="ConeGeometry"&&ball.geometry.type==="SphereGeometry"&&
        Math.abs(pole.position.y-1.6)<.001&&Math.abs(flag.position.y-2.7)<.001&&Math.abs(ball.position.y-3.25)<.001;
    }) as THREE.Group|undefined;
    if(old){
      used.add(old);found.push({cp,x:old.position.x,y:old.position.y,z:old.position.z,old});
    }
  }
  return found;
}
function flagGeometry(cloth:boolean){
  const g=new THREE.BufferGeometry(),data=kenneyFlagData;
  const pos=floats(data.positions),norm=floats(data.normals),palette=bytes(data.palette),shade=bytes(data.clothShade);
  const colors=new Float32Array(data.vertexCount*3),c=new THREE.Color();
  for(let i=0;i<data.vertexCount;i++){
    if(cloth)c.setRGB(shade[i]/255,shade[i]/255,shade[i]/255,THREE.SRGBColorSpace);
    else c.setRGB(palette[i*3]/255,palette[i*3+1]/255,palette[i*3+2]/255,THREE.SRGBColorSpace);
    colors.set([c.r,c.g,c.b],i*3);
  }
  g.setAttribute("position",new THREE.BufferAttribute(pos,3));
  g.setAttribute("normal",new THREE.BufferAttribute(norm,3));
  g.setAttribute("color",new THREE.BufferAttribute(colors,3));
  g.setIndex(new THREE.BufferAttribute(bytes(cloth?data.clothIndices:data.poleIndices),1));
  g.computeBoundingSphere();return g;
}

/** Local, noncolliding visual replacements for the actual course checkpoint
 * flags: up to two nearby instanced model draws plus a single NEXT badge.
 * No extra runtime asset request, shader patch, scene light or sim mutation. */
export class RouteWayfinding {
  readonly group=new THREE.Group();
  readonly pole:THREE.InstancedMesh;
  readonly cloth:THREE.InstancedMesh;
  readonly badge:THREE.Sprite;
  private readonly canvas:HTMLCanvasElement;
  private readonly ctx:CanvasRenderingContext2D;
  private readonly texture:THREE.CanvasTexture;
  private readonly dummy=new THREE.Object3D();
  private readonly color=new THREE.Color();
  private anchors:Anchor[]=[];
  private visibleIndices:number[]=[];
  private currentIndex:number|null=null;
  private key="";
  private badgeIndex:number|null=null;
  private readonly capacity=32;

  constructor(){
    this.pole=new THREE.InstancedMesh(flagGeometry(false),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.18,side:THREE.DoubleSide}),this.capacity);
    this.cloth=new THREE.InstancedMesh(flagGeometry(true),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.62,metalness:0,side:THREE.DoubleSide}),this.capacity);
    for(const m of [this.pole,this.cloth]){
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;m.castShadow=true;m.receiveShadow=true;m.count=0;m.visible=false;
    }
    this.cloth.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(this.capacity*3),3).setUsage(THREE.DynamicDrawUsage);
    this.pole.name="Kenney checkpoint flag bases (local instances)";this.cloth.name="Kenney checkpoint pennants (route state)";
    this.canvas=document.createElement("canvas");this.canvas.width=256;this.canvas.height=128;this.ctx=this.canvas.getContext("2d")!;
    this.texture=new THREE.CanvasTexture(this.canvas);this.texture.colorSpace=THREE.SRGBColorSpace;
    this.badge=new THREE.Sprite(new THREE.SpriteMaterial({map:this.texture,transparent:true,depthWrite:false,toneMapped:false}));
    this.badge.scale.set(2.1,1.05,1);this.badge.visible=false;this.badge.name="Actual next checkpoint badge";
    this.group.add(this.pole,this.cloth,this.badge);
  }

  dress(course:Course){
    for(const a of this.anchors)a.old.visible=true;
    this.anchors=findFlagAnchors(course);
    for(const a of this.anchors)a.old.visible=false;
    this.reset();
  }

  reset(){
    this.key="";this.badgeIndex=null;this.currentIndex=null;this.visibleIndices=[];
    this.pole.count=this.cloth.count=0;this.pole.visible=this.cloth.visible=this.badge.visible=false;
  }

  private paint(index:number){
    const ctx=this.ctx;ctx.clearRect(0,0,256,128);
    ctx.fillStyle="#143c4a";ctx.beginPath();ctx.roundRect(4,4,248,106,22);ctx.fill();
    ctx.strokeStyle="#fff6df";ctx.lineWidth=5;ctx.stroke();
    ctx.fillStyle="#ffd063";ctx.beginPath();ctx.moveTo(110,109);ctx.lineTo(128,125);ctx.lineTo(146,109);ctx.closePath();ctx.fill();
    ctx.fillStyle="#ffd063";ctx.font="bold 23px sans-serif";ctx.textAlign="center";ctx.fillText("NEXT CHECKPOINT",128,39);
    ctx.fillStyle="#ffffff";ctx.font="bold 45px sans-serif";ctx.fillText("CP "+String(index).padStart(2,"0"),128,90);
    this.texture.needsUpdate=true;this.badgeIndex=index;
  }

  update(active:boolean,checkpoint:number,playerZ:number){
    if(!Number.isFinite(playerZ))return;
    const cleared=Number.isFinite(checkpoint)?Math.max(0,Math.trunc(checkpoint)):0;
    const selected=this.anchors.filter(a=>a.z>=playerZ-100&&a.z<=playerZ+36).slice(0,this.capacity);
    const next=active?this.anchors.find(a=>a.cp.index===cleared+1):undefined;
    this.currentIndex=next?.cp.index??null;
    this.visibleIndices=selected.map(a=>a.cp.index);
    const k=(active?"active:":"inactive:")+cleared+":"+this.visibleIndices.join(",");
    if(k!==this.key){
      this.key=k;
      for(let i=0;i<selected.length;i++){
        const a=selected[i],state=checkpointState(a.cp.index,cleared,active);
        this.dummy.position.set(a.x,a.y,a.z);
        this.dummy.rotation.set(0,a.x>=0?-Math.PI/2:Math.PI/2,0);
        this.dummy.scale.setScalar(2.6);this.dummy.updateMatrix();
        this.pole.setMatrixAt(i,this.dummy.matrix);this.cloth.setMatrixAt(i,this.dummy.matrix);
        this.cloth.setColorAt(i,this.color.setHex(state==="next"?0xffc957:state==="cleared"?0x39cda9:0xa17ce2));
      }
      this.pole.count=this.cloth.count=selected.length;
      this.pole.visible=this.cloth.visible=selected.length>0;
      this.pole.instanceMatrix.needsUpdate=this.cloth.instanceMatrix.needsUpdate=true;
      this.cloth.instanceColor!.needsUpdate=true;
    }
    this.badge.visible=!!next&&Math.abs(playerZ-next.z)<58;
    if(next&&this.badge.visible){
      if(this.badgeIndex!==next.cp.index)this.paint(next.cp.index);
      this.badge.position.set(next.x+(next.x>=0?-.40:.40),next.y+3.83,next.z+.12);
    }
  }

  get snapshot(){return {matched:this.anchors.length,visible:this.visibleIndices.slice(),next:this.currentIndex,badge:this.badge.visible,flags:this.pole.count};}
  dispose(){
    for(const a of this.anchors)a.old.visible=true;
    this.anchors=[];this.group.removeFromParent();this.group.clear();
    for(const m of [this.pole,this.cloth]){m.dispose();m.geometry.dispose();(m.material as THREE.Material).dispose();}
    this.texture.dispose();this.badge.material.dispose();
  }
}
