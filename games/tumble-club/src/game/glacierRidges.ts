import * as THREE from "three";
import { WATER_Y } from "./core.ts";

/** Original distant glacial escarpments. One shadowless, fogged geometry;
 * no playable collision surface, texture, moving object or random terrain choices.
 * Two receding ranges on each flank leave a broad open race corridor. */
export function createGlacierRidges(courseLength:number):THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>{
  const length=Number.isFinite(courseLength)?THREE.MathUtils.clamp(courseLength,150,400):250;
  const positions:number[]=[],colors:number[]=[];
  const light=new THREE.Vector3(-.64,.68,.35).normalize();
  const cross=[-1,-.52,.04,.46,1];
  for(const side of [-1,1])for(let layer=0;layer<2;layer++){
    const far=layer===1,count=far?21:25,range=length+178;
    const phase=side===-1?1.27:3.14;
    const base=new THREE.Color(far?0x89afc8:0x5386a6);
    const middle=new THREE.Color(far?0xb7ccd9:0x83b3c7);
    const snow=new THREE.Color(far?0xe3edf4:0xedf7fb);
    const rows:Array<Array<{p:THREE.Vector3;h:number}>>=[];
    for(let i=0;i<count;i++){
      const t=i/(count-1),z=65-range*t;
      const fade=Math.min(1,i/2,(count-1-i)/2);
      const peak=(.5+.5*Math.sin(i*.78+phase+layer*.82))**1.35;
      const broken=.5+.5*Math.sin(i*2.17+phase*2.3+layer);
      const h=fade*(far?19+22*peak+5*broken:14+13*peak+4*broken);
      const center=(far?145:84)+6*Math.sin(i*.61+phase+layer)+3*Math.sin(i*1.77+phase);
      const width=(far?33:24)+4*Math.sin(i*.94+phase+layer);
      const row=cross.map((v,j)=>{
        const inner=side*(center+width*v+(j>0&&j<4?2.7*Math.sin(i*1.36+j*2.1+phase):0));
        const rel=j===0||j===4?0:j===2?1:j===1?.48+.10*Math.sin(i*1.1+phase):.58+.11*Math.sin(i*1.37+phase);
        const dz=j===0||j===4?0:2.3*Math.sin(i*1.13+j*1.7+phase);
        return {p:new THREE.Vector3(inner,WATER_Y-.6+h*rel,z+dz),h:rel};
      });
      rows.push(row);
    }
    const triangle=(a:{p:THREE.Vector3;h:number},b:{p:THREE.Vector3;h:number},c:{p:THREE.Vector3;h:number})=>{
      const n=new THREE.Vector3().subVectors(b.p,a.p).cross(new THREE.Vector3().subVectors(c.p,a.p)).normalize();
      if(n.y<0){[b,c]=[c,b];n.negate();}
      const shade=(far?.89:.73)+(far?.11:.27)*Math.max(0,n.dot(light));
      for(const v of [a,b,c]){
        const col=base.clone().lerp(middle,THREE.MathUtils.smoothstep(v.h,.12,.65))
          .lerp(snow,THREE.MathUtils.smoothstep(v.h,.56,.98)).multiplyScalar(shade);
        positions.push(v.p.x,v.p.y,v.p.z);colors.push(col.r,col.g,col.b);
      }
    };
    for(let i=0;i<rows.length-1;i++)for(let j=0;j<cross.length-1;j++){
      const a=rows[i][j],b=rows[i+1][j],c=rows[i][j+1],d=rows[i+1][j+1];
      if((i+j)%2===0){triangle(a,b,c);triangle(b,d,c);}else{triangle(a,b,d);triangle(a,d,c);}
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geometry.computeBoundingBox();geometry.computeBoundingSphere();geometry.userData.own=true;
  const material=new THREE.MeshBasicMaterial({vertexColors:true,fog:true,toneMapped:false});
  material.name="Frost distant painted glacial bands";
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name="Frost distant glacier ridge panorama";
  mesh.castShadow=false;mesh.receiveShadow=false;
  return mesh;
}
