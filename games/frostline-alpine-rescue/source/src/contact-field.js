import * as THREE from 'three';

const clamp = (v,min,max)=>Math.max(min,Math.min(max,v));
const smooth = t=>{const x=clamp(t,0,1);return x*x*(3-2*x)};

/**
 * A small, single-channel world-space contact-occlusion field. The outdoor
 * valley is static, so neighboring rocks, trees and buildings can contribute
 * soft ambient grounding once at construction instead of spending a screen-
 * space depth pass per frame.
 *
 * These are analytic footprint approximations, not ray-traced AO or a
 * directional shadow map. Store diffuse sky accessibility (white = clear).
 * Overlap takes the lowest accessibility rather than compounding into black.
 */
export function createContactField({
  width=1024,height=2048,minX=-620,minZ=-190,maxX=620,maxZ=1920
}={}){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||
    ![minX,minZ,maxX,maxZ].every(Number.isFinite)||maxX<=minX||maxZ<=minZ)
    throw new Error('Invalid contact field dimensions.');
  const data=new Uint8Array(width*height);data.fill(255);
  const spanX=maxX-minX,spanZ=maxZ-minZ;
  const stepX=spanX/width,stepZ=spanZ/height;
  let stamps=0;
  const texture=new THREE.DataTexture(data,width,height,THREE.RedFormat,THREE.UnsignedByteType);
  texture.name='Frostline analytic ground contact field';
  texture.colorSpace=THREE.NoColorSpace;
  texture.wrapS=texture.wrapT=THREE.ClampToEdgeWrapping;
  texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  const strength={value:1};
  const bounds=new THREE.Vector4(minX,minZ,1/spanX,1/spanZ);
  function stamp(x,z,rx,rz,amount,angle=0){
    if(![x,z,rx,rz,amount,angle].every(Number.isFinite)||rx<=0||rz<=0||amount<=0)return false;
    const a=clamp(amount,0,.78),c=Math.cos(angle),s=Math.sin(angle);
    const ex=Math.hypot(rx*c,rz*s),ez=Math.hypot(rx*s,rz*c);
    if(x+ex<=minX||x-ex>=maxX||z+ez<=minZ||z-ez>=maxZ)return false;
    const i0=clamp(Math.floor((x-ex-minX)/stepX-.5),0,width-1),i1=clamp(Math.ceil((x+ex-minX)/stepX-.5),0,width-1);
    const j0=clamp(Math.floor((z-ez-minZ)/stepZ-.5),0,height-1),j1=clamp(Math.ceil((z+ez-minZ)/stepZ-.5),0,height-1);
    for(let j=j0;j<=j1;j++){
      const dz=minZ+(j+.5)*stepZ-z;
      for(let i=i0;i<=i1;i++){
        const dx=minX+(i+.5)*stepX-x;
        const u=(dx*c+dz*s)/rx,v=(-dx*s+dz*c)/rz;
        const q=u*u+v*v;
        if(q>=1)continue;
        // A rounded, smooth low-frequency penumbra suitable for snow/soil;
        // no hard-edged black discs or direction-dependent fake sun shadows.
        const falloff=1-smooth(Math.sqrt(q));
        const value=Math.round(255*(1-a*falloff));
        const at=j*width+i;if(value<data[at])data[at]=value;
      }
    }
    stamps++;return true;
  }
  function sample(x,z){
    if(x<minX||x>=maxX||z<minZ||z>=maxZ)return 1;
    const i=clamp(Math.floor((x-minX)/stepX),0,width-1),j=clamp(Math.floor((z-minZ)/stepZ),0,height-1);
    return data[j*width+i]/255;
  }
  function finish(){texture.needsUpdate=true;}
  return {
    texture,strength,bounds,stamp,sample,finish,
    stats:()=>({width,height,textureBytes:data.byteLength,estimatedMippedBytes:Math.ceil(data.byteLength*4/3),stamps})
  };
}

/** Exact object placement, but an inexpensive analytic contact footprint. */
export function stampNatureContacts(field,pines,rocks){
  for(const p of pines){
    const canopy=Math.max(2.7,p.sy*.28);
    const width=canopy*(p.sx/p.sy);
    field.stamp(p.x,p.z,width,canopy,.34,p.angle);
    field.stamp(p.x,p.z,Math.max(1.25,p.sy*.10),Math.max(1.25,p.sy*.10),.48);
  }
  for(const r of rocks){
    const rx=Math.max(1.1,r.sx*1.34+.5),rz=Math.max(1.1,r.sz*1.34+.5);
    field.stamp(r.x,r.z,rx,rz,.53,r.angle);
  }
}

/**
 * Stamp only real grounded opaque static meshes (before their spatial merge).
 * Protected crew/supply groups that disappear after transfer do not leave
 * false static shadows. Tall signage suspended above the snow does not
 * produce a dark patch directly below its board.
 */
export function stampStaticContacts(field,scene,roots,heightAt,excluded=[]){
  const protect=new Set(excluded.filter(Boolean)),box=new THREE.Box3(),center=new THREE.Vector3(),size=new THREE.Vector3();
  scene.updateMatrixWorld(true);let meshes=0;
  function visit(o){
    if(!o.visible||protect.has(o))return;
    if(o.isMesh&&!o.isSkinnedMesh&&!o.isInstancedMesh&&!Array.isArray(o.material)&&!o.material?.transparent&&o.geometry?.attributes?.position){
      const g=o.geometry;
      if(!g.boundingBox)g.computeBoundingBox();
      box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
      box.getCenter(center);box.getSize(size);
      const ground=heightAt(center.x,center.z);
      // Ignore empty volume meshes, suspended signs, lamps, and tiny distant
      // decorative pieces; focus contact shading on footprints near the snow.
      if(Number.isFinite(ground)&&box.min.y<=ground+.65&&box.max.y>=ground-.35&&
        size.x>=.12&&size.z>=.12&&size.y>=.08&&size.x<=30&&size.z<=30){
        const rx=Math.max(1.05,size.x*.60+.65),rz=Math.max(1.05,size.z*.60+.65);
        const amount=clamp(.32+size.x*size.z*.024,.32,.55);
        if(field.stamp(center.x,center.z,rx,rz,amount))meshes++;
      }
    }
    for(const child of o.children)visit(child);
  }
  for(const root of roots)visit(root);
  return meshes;
}
