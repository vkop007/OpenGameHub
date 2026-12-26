/**
 * Original dampness mask for the water-locked stone facility.
 *
 * This is a small, shared, deterministic world-space data texture. It layers
 * damp lower-wall streaks and shallow floor pooling over the original
 * licensed PBR color, normal and roughness maps before the native r170
 * physically based lighting evaluation. No new draw, shadow or post effect.
 * The damp pools soften fine normal perturbations rather than flattening
 * the actual room geometry or changing collision.
 */
const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
function lattice(x,y,n,seed){
  x=((x%n)+n)%n;y=((y%n)+n)%n;
  let v=Math.imul(x+31,374761393)^Math.imul(y+59,668265263)^Math.imul(seed,1274126177);
  v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295;
}
function valueNoise(u,v,n,seed){
  const x=u*n,y=v*n,a=Math.floor(x),b=Math.floor(y);
  const sx=smooth(0,1,x-a),sy=smooth(0,1,y-b);
  return mix(mix(lattice(a,b,n,seed),lattice(a+1,b,n,seed),sx),
    mix(lattice(a,b+1,n,seed),lattice(a+1,b+1,n,seed),sx),sy);
}
export function wetField(u,v){
  // Both channels are periodic, so world-space sampling has no tile seam.
  const broad=.62*valueNoise(u,v,4,119)+.25*valueNoise(u,v,9,207)+.13*valueNoise(u,v,19,823);
  const detail=.58*valueNoise(u,v,23,51)+.42*valueNoise(u,v,47,91);
  return [broad,detail];
}
export function wetFloorFactors(field){
  const damp=smooth(.39,.59,field),pool=smooth(.56,.72,field);
  return {wet:clamp(.45*damp+.55*pool),pool};
}
export function wetWallFactors(field,y){
  const lower=1-smooth(.17,1.75,y+(field-.5)*.8);
  const streak=smooth(.44,.72,field)*(1-smooth(1.0,3.8,y));
  return {wet:clamp(.66*lower+.34*streak),pool:0};
}

export function createWetnessTexture(THREE,size=256){
  const data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const [broad,detail]=wetField((x+.5)/size,(y+.5)/size),i=(y*size+x)*4;
    data[i]=Math.round(broad*255);data[i+1]=Math.round(detail*255);data[i+2]=0;data[i+3]=255;
  }
  const tex=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  tex.name='Original periodic facility dampness';
  tex.colorSpace=THREE.NoColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true;
  return tex;
}

const VERTEX_COMMON=/* glsl */`
#include <common>
varying vec3 honeyWetWorld;
`;
const VERTEX_WORLD=/* glsl */`
#include <worldpos_vertex>
vec4 honeyWetPos=vec4(transformed,1.);
#ifdef USE_BATCHING
honeyWetPos=batchingMatrix*honeyWetPos;
#endif
#ifdef USE_INSTANCING
honeyWetPos=instanceMatrix*honeyWetPos;
#endif
honeyWetWorld=(modelMatrix*honeyWetPos).xyz;
`;
const FRAGMENT_COMMON=/* glsl */`
#include <common>
varying vec3 honeyWetWorld;
uniform sampler2D honeyWetTexture;
uniform float honeyWetEnabled;
uniform vec2 honeyWetSeepCenter;
uniform float honeyWetSeepEnabled;
uniform sampler2D honeySedimentMap;
uniform float honeySedimentEnabled;
`;
const FLOOR_COLOR=/* glsl */`
#include <color_fragment>
float honeyWet=0.;
float honeyPool=0.;
if(honeyWetEnabled>.5){
  // World phases remain continuous across individual hex room floors.
  vec2 wetUV=vec2(honeyWetWorld.x*.119+honeyWetWorld.z*.037,
                  honeyWetWorld.z*.113-honeyWetWorld.x*.027);
  vec2 wetData=texture2D(honeyWetTexture,wetUV).rg;
  float wetField=wetData.r*.86+wetData.g*.14;
  float wetDamp=smoothstep(.39,.59,wetField);
  honeyPool=smoothstep(.56,.72,wetField);
  // Art-directed shallow seepage basin beneath the intake utility station.
  // Break its elliptical edge with the same measured periodic mask; no
  // extra texture lookup, light, overlay mesh or fake reflection.
  vec2 seep=(honeyWetWorld.xz-honeyWetSeepCenter)/vec2(1.36,1.04);
  float seepLocal=(1.-smoothstep(.28,1.0,dot(seep,seep)+(0.5-wetData.g)*.24))*honeyWetSeepEnabled;
  honeyPool=max(honeyPool,seepLocal*.94);
  honeyWet=max(clamp(.45*wetDamp+.55*honeyPool,0.,1.),seepLocal*.86);
  // Wet stone tends to darken; cool only slightly, never replace the
  // original cobblestone albedo/geometry with a flat artificial mirror.
  diffuseColor.rgb*=mix(vec3(1.),vec3(.65,.72,.74),honeyWet);
  // Small sediment deposits around the drain's wet edge. Reuse the
  // existing licensed outdoor mud/leaf albedo, never replace the cobble
  // normal map or broadly obscure the stone. Uniform branch (stable
  // texture derivatives), exactly one additional existing-map sample
  // for the eligible floor shader, no asset or geometry cost.
  if(honeySedimentEnabled>.5){
    vec2 sedimentUV=vec2(honeyWetWorld.x*.19+honeyWetWorld.z*.04,
                        honeyWetWorld.z*.18-honeyWetWorld.x*.03);
    vec3 sedimentColor=texture2D(honeySedimentMap,sedimentUV).rgb;
    float sedimentEdge=smoothstep(.12,.47,seepLocal)*(1.-smoothstep(.72,.98,seepLocal));
    float deposit=clamp((.74*sedimentEdge+.26*seepLocal)*smoothstep(.30,.72,wetData.g),0.,1.)*.32;
    diffuseColor.rgb=mix(diffuseColor.rgb,sedimentColor*vec3(.73,.72,.68),deposit);
  }
}
`;
const WALL_COLOR=/* glsl */`
#include <color_fragment>
float honeyWet=0.;
float honeyPool=0.;
if(honeyWetEnabled>.5){
  // Thin elongated vertical seepage patterns on all face orientations.
  vec2 wetUV=vec2((honeyWetWorld.x+honeyWetWorld.z*.91)*.19,
                   honeyWetWorld.y*.11+honeyWetWorld.z*.016);
  vec2 wetData=texture2D(honeyWetTexture,wetUV).rg;
  float wetField=wetData.r*.84+wetData.g*.16;
  float wetLower=1.-smoothstep(.17,1.75,honeyWetWorld.y+(wetField-.5)*.8);
  float wetStreak=smoothstep(.44,.72,wetField)*(1.-smoothstep(1.,3.8,honeyWetWorld.y));
  honeyWet=clamp(.66*wetLower+.34*wetStreak,0.,1.);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.59,.68,.66),honeyWet);
}
`;
const FLOOR_ROUGH=/* glsl */`
#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor,max(.115,roughnessFactor*.22),clamp(honeyWet*.37+honeyPool*.53,0.,.90));
`;
const WALL_ROUGH=/* glsl */`
#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor,max(.24,roughnessFactor*.52),honeyWet*.66);
`;
const FLOOR_NORMAL=/* glsl */`
#include <normal_fragment_maps>
if(honeyWet>.0001)normal=normalize(mix(normal,nonPerturbedNormal,clamp(honeyWet*.12+honeyPool*.58,0.,.70)));
`;
const WALL_NORMAL=/* glsl */`
#include <normal_fragment_maps>
if(honeyWet>.0001)normal=normalize(mix(normal,nonPerturbedNormal,honeyWet*.10));
`;

export function patchWetSurface(THREE,material,kind,texture,state={value:1},seepCenter=null,sedimentTexture=null,sedimentMode={value:0}){
  if(!material?.isMeshStandardMaterial||!texture||!['floor','wall'].includes(kind))return false;
  if(material.userData.honeyWetPatched)return true;
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey;
  const defaultKey=key===THREE.Material.prototype.customProgramCacheKey;
  const floor=kind==='floor';
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    for(const [stage,marker,replacement] of [
      ['vertexShader','#include <common>',VERTEX_COMMON],
      ['vertexShader','#include <worldpos_vertex>',VERTEX_WORLD],
      ['fragmentShader','#include <common>',FRAGMENT_COMMON],
      ['fragmentShader','#include <color_fragment>',floor?FLOOR_COLOR:WALL_COLOR],
      ['fragmentShader','#include <roughnessmap_fragment>',floor?FLOOR_ROUGH:WALL_ROUGH],
      ['fragmentShader','#include <normal_fragment_maps>',floor?FLOOR_NORMAL:WALL_NORMAL]
    ]){
      if(!shader[stage].includes(marker))throw new Error('Honeycomb wet surface missing r170 chunk '+marker);
      shader[stage]=shader[stage].replace(marker,replacement);
    }
    shader.uniforms.honeyWetTexture={value:texture};shader.uniforms.honeyWetEnabled=state;
    shader.uniforms.honeyWetSeepCenter=seepCenter||{value:new THREE.Vector2()};
    shader.uniforms.honeyWetSeepEnabled={value:floor&&seepCenter?1:0};
    shader.uniforms.honeySedimentMap={value:floor?sedimentTexture:null};
    shader.uniforms.honeySedimentEnabled=floor&&sedimentTexture?sedimentMode:{value:0};
  };
  material.customProgramCacheKey=function(){return (defaultKey?String(previous):key.call(this))+'|honey-wet-r170-'+kind+'-v2'};
  material.userData.honeyWetPatched=true;material.needsUpdate=true;return true;
}
