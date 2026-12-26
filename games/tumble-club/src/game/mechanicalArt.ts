import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Course } from "./course";
import type { LevelStyle } from "./levels";

const finishes={
  cove:{dark:0x244958,trim:0x308b92,metal:0x9aafb6,paint:0xe3a536,accent:0xffd166},
  frost:{dark:0x274b72,trim:0x478ebc,metal:0xc4e2f0,paint:0x6593bd,accent:0xf3cf70},
  forge:{dark:0x2e2d36,trim:0x895742,metal:0x998c83,paint:0xc16b37,accent:0xffb75f},
} as const;
type Finish=typeof finishes[LevelStyle];
type HardwareKind="platform"|"hammer"|"seesaw"|"bumper";
function paint(bits:THREE.BufferGeometry[],input:THREE.BufferGeometry,c:number,x=0,y=0,z=0,rx=0,rz=0){
  const g=input.index?input.toNonIndexed():input;if(g!==input)input.dispose();
  if(rx)g.rotateX(rx);if(rz)g.rotateZ(rz);g.translate(x,y,z);g.clearGroups();
  const rgb=new THREE.Color(c),a=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<a.length;i+=3){a[i]=rgb.r;a[i+1]=rgb.g;a[i+2]=rgb.b;}
  g.setAttribute("color",new THREE.BufferAttribute(a,3));bits.push(g);
}
function box(b:THREE.BufferGeometry[],w:number,h:number,d:number,x:number,y:number,z:number,c:number){
  paint(b,new THREE.BoxGeometry(w,h,d),c,x,y,z);
}
function cyl(b:THREE.BufferGeometry[],r0:number,r1:number,h:number,x:number,y:number,z:number,c:number,sides=8,axis:"x"|"y"|"z"="y"){
  paint(b,new THREE.CylinderGeometry(r0,r1,h,sides),c,x,y,z,axis==="z"?Math.PI/2:0,axis==="x"?Math.PI/2:0);
}
function pack(bits:THREE.BufferGeometry[]){
  const out=mergeGeometries(bits,false);for(const bit of bits)bit.dispose();
  if(!out)throw Error("Mechanical art geometry packing");
  out.computeBoundingBox();out.computeBoundingSphere();return out;
}
export function hardwareVisible(distance:number,quality:number,wasVisible:boolean){
  if(!Number.isFinite(distance))return false;
  // These small details need no shadow pass or horizon triangles. Keep
  // them longer in the high tier with a six-unit hysteresis band.
  const limit=(quality===0?54:quality===1?46:quality===2?39:32);
  return distance<=(wasVisible?limit:limit-6);
}
function platform(p:Finish,w:number,d:number){
  const b:THREE.BufferGeometry[]=[];
  // Existing moving deck is 0.9 thick with its stripe above the side
  // skirt. Details lie on that skirt, entirely below the walkable top.
  for(const zSign of [-1,1]){
    const z=zSign*d/2,wide=w*.64;
    box(b,wide,.31,.065,0,-.60,z-zSign*.005,p.dark);
    box(b,wide*.60,.07,.083,0,-.55,z,p.paint);
    box(b,wide*.54,.035,.090,0,-.66,z,p.trim);
    for(const xs of [-1,1]){
      cyl(b,.085,.085,.022,xs*wide*.38,-.57,z+zSign*.04,p.metal,8,"z");
      cyl(b,.036,.036,.028,xs*wide*.38,-.57,z+zSign*.046,p.dark,6,"z");
    }
  }
  for(const xSign of [-1,1]){
    const x=xSign*w/2,long=d*.61;
    box(b,.065,.31,long,x-xSign*.005,-.60,0,p.dark);
    box(b,.084,.068,long*.58,x,-.55,0,p.paint);
    for(const zs of [-1,1]){
      box(b,.082,.19,.12,x,-.60,zs*long*.43,p.metal);
      box(b,.093,.045,.085,x,-.58,zs*long*.43,p.accent);
    }
    // Thin structural runners follow the deck underside. The original
    // glowing central actuator remains visible and is not replaced.
    box(b,.24,.17,d*.69,xSign*w*.30,-.91,0,p.trim);
    for(const zs of [-1,1]){
      box(b,.34,.14,.38,xSign*w*.30,-.99,zs*d*.25,p.dark);
      box(b,.24,.05,.29,xSign*w*.30,-1.075,zs*d*.25,p.metal);
    }
  }
  for(const zs of [-1,1])box(b,w*.59,.13,.21,0,-.98,zs*d*.24,p.dark);
  return pack(b);
}
function hammer(p:Finish){
  const b:THREE.BufferGeometry[]=[];
  // These two-ended axle caps travel with the existing padded hammer head.
  // Disc outer radius is deliberately smaller than the original .88 head.
  for(const side of [-1,1]){
    const z=side*.973;
    cyl(b,.47,.47,.018,0,-4.6,z,p.dark,12,"z");
    cyl(b,.335,.335,.021,0,-4.6,z+side*.009,p.paint,12,"z");
    cyl(b,.145,.145,.026,0,-4.6,z+side*.015,p.metal,10,"z");
    for(let k=0;k<5;k++){
      const a=k*Math.PI*2/5;
      cyl(b,.055,.055,.022,.39*Math.cos(a),-4.6+.39*Math.sin(a),z+side*.014,p.metal,6,"z");
    }
  }
  // Small protective collars around the existing 0.16 shaft make the
  // moving joint read as a deliberately built amusement-park machine.
  cyl(b,.23,.23,.24,0,-.24,0,p.dark,10);
  cyl(b,.19,.19,.09,0,-.41,0,p.paint,10);
  cyl(b,.225,.225,.23,0,-4.12,0,p.dark,10);
  cyl(b,.195,.195,.10,0,-3.94,0,p.metal,10);
  return pack(b);
}
function seesaw(p:Finish,w:number,d:number){
  const b:THREE.BufferGeometry[]=[];
  // The existing plate tilts about its central X axis; place hinge
  // drums under the rails so the mechanism moves with the plank.
  for(const side of [-1,1]){
    const x=side*(w/2-.065);
    cyl(b,.235,.235,.10,x,-.28,0,p.dark,12,"x");
    cyl(b,.177,.177,.045,x+side*.061,-.28,0,p.paint,10,"x");
    cyl(b,.080,.080,.037,x+side*.092,-.28,0,p.metal,8,"x");
    box(b,.19,.12,d*.57,side*w*.32,-.53,0,p.trim);
    for(const zs of [-1,1]){
      box(b,.27,.10,.52,side*w*.32,-.61,zs*d*.24,p.dark);
      box(b,.19,.05,.37,side*w*.32,-.675,zs*d*.24,p.metal);
    }
  }
  box(b,w*.58,.18,.52,0,-.52,0,p.dark);
  return pack(b);
}
function bumper(p:Finish){
  const b:THREE.BufferGeometry[]=[];
  // A bumper was already a 1.2 radius base / .95 collision radius post.
  // Socket and retaining bolts are contained in that base silhouette;
  // the real emissive bump/flash cap above is left intact.
  cyl(b,.78,.87,.13,0,.39,0,p.dark,12);
  cyl(b,.71,.76,.085,0,.49,0,p.metal,12);
  cyl(b,.65,.65,.10,0,.59,0,p.paint,12);
  cyl(b,.61,.61,.10,0,1.39,0,p.dark,12);
  cyl(b,.59,.59,.065,0,1.475,0,p.metal,12);
  for(let k=0;k<6;k++){
    const a=k*Math.PI/3;
    cyl(b,.083,.083,.037,.91*Math.cos(a),.35,.91*Math.sin(a),p.metal,6);
  }
  return pack(b);
}
type Attachment={kind:HardwareKind;parent:THREE.Object3D;mesh:THREE.Mesh;anchorZ:number;visible:boolean};
const movingTags=new Set(["slider1","lift","pairL","pairR","slider2"]);
/** Rendering-only details on *existing* moving obstacle transforms. No
 * collision, updateCourse, race timing, RNG, or gameplay state is written.
 * A geometry cache and one shared vertex-colored PBR surface per theme
 * avoid a per-bolt scene object/material. No extra lights or shadow casts. */
export class MechanicalArt {
  private entries:Attachment[]=[];
  private geometries=new Map<string,THREE.BufferGeometry>();
  private material:THREE.MeshStandardMaterial|null=null;
  private clear(){
    for(const e of this.entries)e.mesh.removeFromParent();
    for(const g of this.geometries.values())g.dispose();
    this.entries=[];this.geometries.clear();this.material?.dispose();this.material=null;
  }
  dress(course:Course){
    this.clear();
    const style=course.level.style,p=finishes[style];
    this.material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:style==="forge"?.32:.18});
    const attach=(kind:HardwareKind,parent:THREE.Object3D,z:number,key:string,create:()=>THREE.BufferGeometry)=>{
      let geo=this.geometries.get(key);
      if(!geo){geo=create();this.geometries.set(key,geo);}
      const mesh=new THREE.Mesh(geo,this.material!);
      mesh.name="Decorative "+kind+" hardware";mesh.castShadow=false;mesh.receiveShadow=true;
      parent.add(mesh);this.entries.push({kind,parent,mesh,anchorZ:z,visible:true});
    };
    for(const s of course.movers)if(s.mesh&&movingTags.has(s.tag??"")){
      attach("platform",s.mesh,s.baseZ??s.z,"platform:"+s.w+":"+s.d,()=>platform(p,s.w,s.d));
    }
    for(const s of course.seesaws)if(s.mesh)attach("seesaw",s.mesh,s.z,"seesaw:"+s.w+":"+s.d,()=>seesaw(p,s.w,s.d));
    for(const h of course.hammers){
      const swing=h.group.userData.swing as THREE.Object3D|undefined;
      // Keep the animated leaf of the existing mechanism, never a static
      // independently animated mimic.
      if(swing)attach("hammer",swing,h.z,"hammer",()=>hammer(p));
    }
    for(const b of course.bumpers)attach("bumper",b.mesh,b.z,"bumper",()=>bumper(p));
    this.update(course.startZ,0);
  }
  update(playerZ:number,quality:number){
    for(const e of this.entries){
      e.visible=hardwareVisible(Math.abs(e.anchorZ-playerZ),quality,e.visible);
      e.mesh.visible=e.visible;
    }
  }
  get snapshot(){
    return this.entries.map(e=>({kind:e.kind,anchorZ:e.anchorZ,visible:e.mesh.visible,
      triangles:(e.mesh.geometry.index?.count??e.mesh.geometry.attributes.position.count)/3,
      bounds:{min:e.mesh.geometry.boundingBox!.min.toArray(),max:e.mesh.geometry.boundingBox!.max.toArray()}}));
  }
  dispose(){this.clear();}
}
