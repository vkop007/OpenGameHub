import * as THREE from "three";
const sat=(v:number)=>Math.max(0,Math.min(1,v));
/** Preserve the existing one shadow quad per racer. A tighter dark contact
 * core and soft falloff ground planted feet; the shadow gradually opens and
 * fades with actual altitude rather than adding real lights/post passes. */
export function contactShadowPixels(size=128){
  const data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const r=Math.hypot((x+.5-size/2)/(size/2),(y+.5-size/2)/(size/2));
    const edge=sat((1-r)/.25),fade=edge*edge*(3-2*edge);
    const alpha=(.58*Math.exp(-r*r*9)+.16*Math.exp(-r*r*2.7))*fade;
    const i=(y*size+x)*4;
    data[i]=20;data[i+1]=36;data[i+2]=43;data[i+3]=Math.round(sat(alpha)*255);
  }
  return data;
}
export function makeContactShadowTexture(){
  const t=new THREE.DataTexture(contactShadowPixels(),128,128,THREE.RGBAFormat);
  t.name="Original soft grounded bean contact";t.colorSpace=THREE.SRGBColorSpace;
  t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}
export function contactShadowProfile(height:number,grounded:boolean){
  const h=Number.isFinite(height)?Math.max(0,Math.min(20,height)):20;
  const spread=1-Math.exp(-h*.40);
  return {x:.90+spread*.29,y:.76+spread*.33,opacity:(grounded ? .94 : .86)*Math.exp(-h*.42)};
}
