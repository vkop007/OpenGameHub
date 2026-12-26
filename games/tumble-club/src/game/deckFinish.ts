import * as THREE from "three";
import type { Course } from "./course";
import type { LevelStyle } from "./levels";

const PANEL_METERS=2.8, SIZE=256;
const paints={
  cove:{fill:[224,200,166],seam:[179,168,147],rough:.71},
  frost:{fill:[242,247,252],seam:[208,225,234],rough:.75},
  forge:{fill:[238,233,225],seam:[188,180,170],rough:.73},
} as const;
const cap=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const ease=(v:number,a:number,b:number)=>{
  const t=cap((v-a)/(b-a),0,1);return t*t*(3-2*t);
};
function hash(x:number,y:number){
  let a=(Math.imul(x,374761393)+Math.imul(y,668265263))|0;
  a=Math.imul(a^(a>>>13),1274126177);return (a^(a>>>16))>>>0;
}
/** Periodic matte deck palette: a narrow, low-contrast modular seam
 * and fine molded grip grain. A single sRGB map with filtered mip levels,
 * no procedural fragment loop, geometry overlay, or gameplay marking. */
export function deckPixels(style:LevelStyle,size=SIZE){
  const p=paints[style],data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const edge=Math.min(x+.5,y+.5,size-x-.5,size-y-.5);
    const seam=1-ease(edge,size/256*.7,size/256*3.8);
    const bevel=ease(edge,size/256*3.4,size/256*5.6)*(1-ease(edge,size/256*6.2,size/256*9));
    // Tiny grain, statistically neutral, tile-periodic; mipmapping makes
    // it disappear before becoming racing-camera moire.
    const noise=(hash(x,y)%1024)/1023-.5;
    const cell=size/16,dx=(x+.5)%cell-cell*.5,dy=(y+.5)%cell-cell*.5;
    const grip=1-ease(Math.hypot(dx,dy),size/256*.45,size/256*1.45);
    const i=(y*size+x)*4;
    for(let k=0;k<3;k++){
      data[i+k]=Math.round(cap(p.fill[k]+(p.seam[k]-p.fill[k])*seam+bevel*3.0+noise*7.0-grip*3.0,0,255));
    }
    data[i+3]=255;
  }
  return data;
}
function deckTexture(style:LevelStyle){
  const t=new THREE.DataTexture(deckPixels(style),SIZE,SIZE,THREE.RGBAFormat);
  t.name=style+" original matte grip panels";
  t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.anisotropy=4;t.channel=1;t.needsUpdate=true;
  return t;
}
/** Secondary planar UVs are measured in local deck metres. Original uv0
 * remains exactly intact for existing grain bump maps and other decals.
 * Clone each shared original geometry once, never alter its topology. */
export function deckGeometry(source:THREE.BufferGeometry){
  const copy=source.clone(),a=copy.getAttribute("position");
  const uv=new Float32Array(a.count*2);
  for(let i=0;i<a.count;i++){
    uv[i*2]=a.getX(i)/PANEL_METERS+.5;uv[i*2+1]=a.getZ(i)/PANEL_METERS+.5;
  }
  copy.setAttribute("uv1",new THREE.BufferAttribute(uv,2));return copy;
}
export type DeckSurface=Pick<Course["surfaces"][number],"mesh"|"belt"|"friction"|"tag">;
export function deckEligible(s:DeckSurface){
  // A genuinely slippery surface or moving conveyor must continue looking
  // slippery/moving: never put a traction-looking finish on those hazards.
  return !!s.mesh&&s.belt===undefined&&!(s.friction!==undefined&&s.friction<.7)&&s.tag!=="ice"&&s.tag!=="belt";
}
type Entry={mesh:THREE.Mesh;geometry:THREE.BufferGeometry;material:THREE.MeshStandardMaterial};
/** Only explicitly marked physical deck top meshes are dressed before the
 * existing batcher. Each source material/geometry reuses its corresponding
 * clone; never touch the collision surface, decals, warnings, or hazard
 * mechanics. Replace glossy layered clearcoat with a matte Standard PBR
 * surface appropriate for an arcade course grip mat. */
export class DeckFinish {
  private entries:Entry[]=[];
  private geometries=new Map<THREE.BufferGeometry,THREE.BufferGeometry>();
  private materials=new Map<THREE.MeshStandardMaterial,THREE.MeshStandardMaterial>();
  private texture:THREE.DataTexture|null=null;
  private clear(){
    for(const e of this.entries){e.mesh.geometry=e.geometry;e.mesh.material=e.material;}
    for(const g of this.geometries.values())g.dispose();
    for(const m of this.materials.values())m.dispose();
    this.texture?.dispose();this.texture=null;this.entries=[];this.geometries.clear();this.materials.clear();
  }
  dress(course:Course){
    this.clear();
    const style=course.level.style,p=paints[style];
    this.texture=deckTexture(style);
    const seen=new Set<THREE.Mesh>();
    for(const s of course.surfaces){
      if(!deckEligible(s))continue;
      s.mesh!.traverse(o=>{
        if(!(o instanceof THREE.Mesh)||!o.userData.deckFinish||Array.isArray(o.material)||seen.has(o))return;
        const original=o.material;
        // Explicit top mesh marker and semantic surface checks already
        // passed. Existing StageArt applies a prior thematic logo-free
        // texture to stationary tops. Preserve Frost stratum and Forge
        // embossed steel details; only replace the washed-out Cove map.
        if(!(original instanceof THREE.MeshStandardMaterial)||original.transparent)return;
        seen.add(o);
        const source=o.geometry,keepExisting=!!original.map&&style!=="cove";
        let geometry=source;
        if(!keepExisting){
          let projected=this.geometries.get(source);
          if(!projected){projected=deckGeometry(source);this.geometries.set(source,projected);}
          geometry=projected;
        }
        let material=this.materials.get(original);
        if(!material){
          material=new THREE.MeshStandardMaterial({
            color:original.color,
            roughness:keepExisting?(style==="forge"?.61:.67):p.rough,
            metalness:original.metalness,
            map:keepExisting?original.map:this.texture,
            bumpMap:original.bumpMap,
            bumpScale:Math.min(.58,original.bumpScale*.58),
            envMap:original.envMap,
            envMapIntensity:original.envMapIntensity,
          });
          material.name=style+" molded matte race deck ("+original.color.getHexString()+")";
          this.materials.set(original,material);
        }
        this.entries.push({mesh:o,geometry:source,material:original});
        o.geometry=geometry;o.material=material;
      });
    }
  }
  get snapshot(){
    return {decks:this.entries.length,geometries:this.geometries.size,materials:this.materials.size,
      triangles:this.entries.reduce((n,e)=>n+(e.geometry.index?.count??e.geometry.attributes.position.count)/3,0),
      textureBytes:this.texture?.image.data?.length??0};
  }
  dispose(){this.clear();}
}
