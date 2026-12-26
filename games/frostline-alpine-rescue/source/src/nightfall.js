import * as THREE from 'three';

export const NIGHTFALL_ID='nightfall';
// Authored twilight art settings, not calibrated road-use photometry. The
// source dusk HDR has no concentrated sun/moon disk; use its measured
// horizon colors and existing single soft directional rig, not a new pass.
export const NIGHTFALL_WEATHER=Object.freeze({
 yaw:-2.70526,sourceSunUv:[.59521484375,.3876953125],
 density:.00215,sunColor:0xa9bad6,sunIntensity:.22,
 skyColor:0xb6c7e5,snowColor:0x667d91,
 hemiWithIbl:.20,hemiWithoutIbl:.56,iblIntensity:.29,lowFill:.045,
 shadowIntensity:.43,shadowSoftness:1.9,exposure:.96,fallbackColor:0x484c56,
 // Measured median sRGB colors at UV v=.43-.49, 16 22.5° azimuth bins
 // of matching locally derived CC0 dusk panorama.
 haze:[[69,73,84],[74,77,85],[79,79,86],[71,74,84],
       [68,72,83],[75,79,87],[77,80,89],[62,68,79],
       [60,66,77],[69,74,84],[112,107,106],[103,102,105],
       [88,91,97],[80,84,92],[76,80,89],[73,77,87]]
});
export const HEADLIGHT_NIGHT=Object.freeze({intensity:900,distance:68,angle:.46,penumbra:.64,decay:2,color:0xffefd9,side:.65,height:.95,z:2.27,targetZ:28,targetY:-.30});

function smooth(a,b,x){const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}
export function beamMask(x,y){
 // Broad asymmetric road-oriented light cookie; a soft upper cut-off
 // and tapered horizontal margin preserve nearby roadside cues. This is
 // original procedural art, not a copy of a measured branded headlamp.
 const radial=Math.hypot(x*.86,(y+.13)*1.02);
 const core=1-smooth(.31,1.12,radial);
 const upper=1-smooth(.16,.79,y),nearGround=smooth(-1,-.35,y);
 return THREE.MathUtils.clamp((.06+.94*core)*upper*nearGround,0,1);
}
export function createBeamTexture(size=64){
 const n=THREE.MathUtils.clamp(Math.floor(size),16,128),rgba=new Uint8Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const v=Math.round(255*beamMask((x+.5)/n*2-1,(y+.5)/n*2-1)),i=(y*n+x)*4;rgba[i]=rgba[i+1]=rgba[i+2]=v;rgba[i+3]=255;}
 const map=new THREE.DataTexture(rgba,n,n,THREE.RGBAFormat);
 map.name='Original soft road beam cookie';map.colorSpace=THREE.NoColorSpace;map.minFilter=map.magFilter=THREE.LinearFilter;map.wrapS=map.wrapT=THREE.ClampToEdgeWrapping;map.needsUpdate=true;return map;
}

/** Reuse exact prior day beam; a second true vehicle-attached inverse-square
 * spotlight is active only during Nightfall. No new shadow maps. Low quality
 * uses native broad spot falloff without an extra projection-map sample. */
export function createNightHeadlights(root,dayBeam){
 const day={color:dayBeam.color.clone(),intensity:dayBeam.intensity,distance:dayBeam.distance,angle:dayBeam.angle,penumbra:dayBeam.penumbra,decay:dayBeam.decay,position:dayBeam.position.clone(),target:dayBeam.target.position.clone(),map:dayBeam.map??null,visible:dayBeam.visible};
 const right=new THREE.SpotLight();right.name='Nightfall right vehicle headlamp';right.castShadow=false;right.visible=false;root.add(right,right.target);
 const cookie=createBeamTexture();let active=false,quality='medium';
 function apply(){
  active=!!active;right.visible=active;
  if(!active){dayBeam.color.copy(day.color);dayBeam.intensity=day.intensity;dayBeam.distance=day.distance;dayBeam.angle=day.angle;dayBeam.penumbra=day.penumbra;dayBeam.decay=day.decay;dayBeam.position.copy(day.position);dayBeam.target.position.copy(day.target);dayBeam.map=day.map;dayBeam.visible=day.visible;right.intensity=0;right.map=null;return;}
  const l=HEADLIGHT_NIGHT;
  for(const [side,light] of [[-1,dayBeam],[1,right]]){
   light.visible=true;light.castShadow=false;light.color.setHex(l.color);light.intensity=l.intensity*(quality==='low'?.78:1);light.distance=l.distance;light.angle=l.angle;light.penumbra=l.penumbra;light.decay=l.decay;light.position.set(l.side*side,l.height,l.z);light.target.position.set(l.side*side*1.42,l.targetY,l.targetZ);light.map=quality==='low'?null:cookie;
  }
 }
 const setProfile=id=>{const next=id===NIGHTFALL_ID;if(next!==active){active=next;apply();}};
 const setQuality=tier=>{if(quality!==tier){quality=tier;if(active)apply();}};
 return {setProfile,setQuality,stats:()=>({active,quality,beamCount:active?2:1,cookie:active&&quality!=='low',extraShadowMaps:0,range:active?HEADLIGHT_NIGHT.distance:day.distance}),dispose(){active=false;apply();right.removeFromParent();right.target.removeFromParent();cookie.dispose();}};
}

/** One bounded reusable local station spot, instead of all mission fixtures
 * contributing to every terrain shader. In Nightfall it follows the closest
 * real authored lamp anchor, fades by player distance, and casts no shadows. */
export function createStationLighting(scene,anchors=[]){
 const light=new THREE.SpotLight(0xffbe87,0,20,.76,.72,2);light.name='Nearest rescue station porch light';light.castShadow=false;light.visible=false;scene.add(light,light.target);
 let active=false,nearest=-1,quality='medium';
 const setProfile=id=>{active=id===NIGHTFALL_ID;light.visible=active;if(!active){light.intensity=0;nearest=-1;}};
 function update(position){
  if(!active||!position||!anchors.length){light.intensity=0;nearest=-1;return;}
  let best=Infinity,index=-1;for(let i=0;i<anchors.length;i++){const a=anchors[i],d=position.distanceToSquared(a.position);if(d<best){best=d;index=i;}}
  const d=Math.sqrt(best);nearest=index;const anchor=anchors[index];light.position.copy(anchor.position);light.target.position.copy(anchor.target);
  // Only a small local pool; visible shader light count stable while driving.
  light.intensity=(quality==='low'?75:115)*(1-smooth(68,92,d));if(d>=92)nearest=-1;
 }
 return {setProfile,setQuality:tier=>{quality=tier;},update,stats:()=>({active,anchors:anchors.length,nearest,intensity:light.intensity,activeLights:active?1:0,extraShadowMaps:0}),dispose(){light.removeFromParent();light.target.removeFromParent();}};
}

/** Snow roof cap covers the ridge and most slope while leaving physically
 * visible wind-scoured slate by the eaves. Irregular authored edge, thin
 * beveled snow volume; no geometry displacement of the station or route. */
export function createRoofSnowGeometry(width,depth,{side=1,flat=false}={}){
 const w=Math.max(.5,width),d=Math.max(.5,depth),left=-w/2+(flat?.23:side<0?w*.14:.03),right=w/2-(flat?.38:side>0?w*.14:.03),front=-d/2+.13,back=d/2-.25;
 const polygon=new THREE.Shape(),edge=(v,i)=>v+.06*Math.sin(i*2.12)+.035*Math.sin(i*5.1);
 polygon.moveTo(left,front);
 for(let i=0;i<=8;i++)polygon.lineTo(THREE.MathUtils.lerp(left,right,i/8),edge(front,i));
 for(let i=1;i<=8;i++)polygon.lineTo(edge(right,i),THREE.MathUtils.lerp(front,back,i/8));
 for(let i=1;i<=8;i++)polygon.lineTo(THREE.MathUtils.lerp(right,left,i/8),edge(back,i+9));
 for(let i=1;i<=8;i++)polygon.lineTo(edge(left,i+4),THREE.MathUtils.lerp(back,front,i/8));
 polygon.closePath();
 const geo=new THREE.ExtrudeGeometry(polygon,{depth:.13,bevelEnabled:true,bevelThickness:.032,bevelSize:.035,bevelSegments:1,steps:1});geo.rotateX(-Math.PI/2);geo.computeBoundingBox();return geo;
}
