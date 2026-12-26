/**
 * Honeycomb Horror — depth-respecting grounded mist and localized lamp haze.
 *
 * Original shader experiment for the r170 WebGL renderer. The native
 * FogExp2 (pitch-dark distance falloff) is preserved; additional participating
 * media are deliberately subtle and evaluated only near a lit floor or lamp.
 * No additional geometry, render target, full-screen pass or texture assets.
 * This is an analytic approximation, not shadowed volumetric ray marching.
 */
const EPS=1e-4;
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));

/** Optical depth through a height-exponential medium along a visible segment. */
export function floorOpticalDepth(y0,y1,distance,density=.12,base=.18,falloff=1.85) {
  if (!(distance>0 && density>0 && falloff>0)) return 0;
  const a=clamp(-falloff*(y0-base),-8,1.2),b=clamp(-falloff*(y1-base),-8,1.2),delta=b-a;
  const mean=Math.abs(delta)<EPS?Math.exp((a+b)*.5):(Math.exp(b)-Math.exp(a))/delta;
  return distance*density*mean;
}

/**
 * Ray/sphere chord restricted to [camera,surface] and an optional facade
 * half-space. A local amber entrance glow cannot occupy the room on the
 * opposite side of an opaque wall, even if the sphere straddles that wall.
 */
export function clippedLampDepth(camera,surface,center,radius,density,planePoint=null,planeNormal=null) {
  if (!(radius>0 && density>0)) return 0;
  const direction=surface.map((v,i)=>v-camera[i]),dist=Math.hypot(...direction);
  if(dist<EPS)return 0;
  const ray=direction.map(v=>v/dist),rel=center.map((v,i)=>v-camera[i]);
  const along=rel.reduce((sum,v,i)=>sum+v*ray[i],0);
  const perp=Math.max(0,rel.reduce((sum,v)=>sum+v*v,0)-along*along);
  const remaining=radius*radius-perp;
  if(remaining<=0)return 0;
  const half=Math.sqrt(remaining);
  let lo=Math.max(0,along-half),hi=Math.min(dist,along+half);
  if(planePoint&&planeNormal){
    const signed=planeNormal.reduce((sum,n,i)=>sum+(camera[i]-planePoint[i])*n,0);
    const slope=planeNormal.reduce((sum,n,i)=>sum+ray[i]*n,0);
    if(Math.abs(slope)<EPS){if(signed<0)return 0;}
    else {
      const t=-signed/slope;if(slope>0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
    }
  }
  const length=Math.max(0,hi-lo);
  return density*length*clamp(remaining/(radius*radius),0,1);
}

export function createHorrorAtmosphere(THREE) {
  return {
    honeyMode:{value:1},
    honeyTorchStrength:{value:1},
    honeyTorchDir:{value:new THREE.Vector3(0,0,-1)},
    honeyFloorColor:{value:new THREE.Color(0x687685)},
    honeyFloorDensity:{value:.105},
    honeyFloorBase:{value:.16},
    honeyFloorFalloff:{value:1.8},
    honeyCameraExponent:{value:-2.77},
    honeyCameraDensity:{value:.0627},
    honeyLampCenter:{value:new THREE.Vector3()},
    honeyLampRadius:{value:0},
    honeyLampDensity:{value:0},
    honeyLampColor:{value:new THREE.Color(0x9b6c3e)},
    honeyPlanePoint:{value:new THREE.Vector3()},
    honeyPlaneNormal:{value:new THREE.Vector3()},
    honeyPlaneEnabled:{value:0}
  };
}

const VERTEX_PARS=/* glsl */`
#include <fog_pars_vertex>
#ifdef USE_FOG
varying vec3 honeyWorldPosition;
#endif
`;
const VERTEX_FOG=/* glsl */`
#include <fog_vertex>
#ifdef USE_FOG
vec4 honeyPos=vec4(transformed,1.0);
#ifdef USE_BATCHING
honeyPos=batchingMatrix*honeyPos;
#endif
#ifdef USE_INSTANCING
honeyPos=instanceMatrix*honeyPos;
#endif
honeyWorldPosition=(modelMatrix*honeyPos).xyz;
#endif
`;
const FRAGMENT_PARS=/* glsl */`
#include <fog_pars_fragment>
#ifdef USE_FOG
varying vec3 honeyWorldPosition;
uniform float honeyMode;
uniform float honeyTorchStrength;
uniform vec3 honeyTorchDir;
uniform vec3 honeyFloorColor;
uniform float honeyFloorDensity;
uniform float honeyFloorBase;
uniform float honeyFloorFalloff;
uniform float honeyCameraExponent;
uniform float honeyCameraDensity;
uniform vec3 honeyLampCenter;
uniform float honeyLampRadius;
uniform float honeyLampDensity;
uniform vec3 honeyLampColor;
uniform vec3 honeyPlanePoint;
uniform vec3 honeyPlaneNormal;
uniform float honeyPlaneEnabled;

float honeyHeightTau(float y1,float distanceAmount){
  float b=clamp(-honeyFloorFalloff*(y1-honeyFloorBase),-8.,1.2);
  float delta=b-honeyCameraExponent;
  float meanDensity=abs(delta)<0.0001?honeyCameraDensity:(exp(b)-honeyCameraDensity)/delta;
  return distanceAmount*honeyFloorDensity*meanDensity;
}

float honeyLampTau(vec3 cam, vec3 ray, float distanceAmount){
  // Analytic sphere segment against the actual rendered surface (occludes
  // the glow behind opaque geometry) plus an optional facade half-space.
  vec3 rel=honeyLampCenter-cam;
  float along=dot(rel,ray);
  float perpSq=max(0.,dot(rel,rel)-along*along);
  float rSq=honeyLampRadius*honeyLampRadius;
  float remain=rSq-perpSq;
  if(remain<=0.)return 0.;
  float halfChord=sqrt(remain);
  float lo=max(0.,along-halfChord),hi=min(distanceAmount,along+halfChord);
  if(honeyPlaneEnabled>.5){
    float signedDistance=dot(cam-honeyPlanePoint,honeyPlaneNormal);
    float slope=dot(ray,honeyPlaneNormal);
    if(abs(slope)<.0001){if(signedDistance<0.)return 0.;}
    else{
      float t=-signedDistance/slope;
      if(slope>0.)lo=max(lo,t);else hi=min(hi,t);
    }
  }
  return honeyLampDensity*max(0.,hi-lo)*clamp(remain/rSq,0.,1.);
}
#endif
`;
const FRAGMENT_FOG=/* glsl */`
#include <fog_fragment>
#ifdef USE_FOG
// Keep the original fog/background verbatim, then add a small depth-tested
// glow only on surfaces whose visible segment actually enters a lit volume.
if(honeyMode>.5){
  bool nearFloor=(min(cameraPosition.y,honeyWorldPosition.y)<.98 && honeyTorchStrength>.02);
  bool lampActive=(honeyLampDensity>.0001 && honeyLampRadius>.01);
  if(nearFloor||lampActive){
    vec3 toSurface=honeyWorldPosition-cameraPosition;
    float rayLength=max(length(toSurface),.0001);
    vec3 ray=toSurface/rayLength;
    float floorAmount=0.;
    if(nearFloor){
      float beam=smoothstep(.82,.963,dot(ray,honeyTorchDir));
      if(beam>.005){
        float lengthLimited=min(rayLength,15.);
        float endHeight=mix(cameraPosition.y,honeyWorldPosition.y,lengthLimited/rayLength);
        float tau=honeyHeightTau(endHeight,lengthLimited);
        floorAmount=min(.25,1.-exp(-min(tau,4.)))*beam*honeyTorchStrength;
      }
    }
    float lampAmount=0.;
    if(lampActive){
      float tau=honeyLampTau(cameraPosition,ray,rayLength);
      lampAmount=min(.19,1.-exp(-min(tau,3.)));
    }
    // The fog chunk runs in the output-color domain in r170; keep the
    // native fog color and convert only our linear custom light colors.
    if(floorAmount>.0001)gl_FragColor.rgb=mix(gl_FragColor.rgb,
      linearToOutputTexel(vec4(honeyFloorColor,1.)).rgb,floorAmount);
    if(lampAmount>.0001)gl_FragColor.rgb=mix(gl_FragColor.rgb,
      linearToOutputTexel(vec4(honeyLampColor,1.)).rgb,lampAmount);
  }
}
#endif
`;

export function patchHorrorAtmosphere(THREE,mat,state) {
  if(!mat || !mat.fog || mat.isShaderMaterial || mat.isRawShaderMaterial || mat.isMeshBasicMaterial || mat.isLineBasicMaterial || mat.isPointsMaterial)return false;
  if(mat.userData.honeyAtmospherePatched)return true;
  const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey;
  const defaultKey=key===THREE.Material.prototype.customProgramCacheKey;
  mat.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    for(const [stage,marker,replacement] of [
      ['vertexShader','#include <fog_pars_vertex>',VERTEX_PARS],
      ['vertexShader','#include <fog_vertex>',VERTEX_FOG],
      ['fragmentShader','#include <fog_pars_fragment>',FRAGMENT_PARS],
      ['fragmentShader','#include <fog_fragment>',FRAGMENT_FOG],
    ]){
      if(!shader[stage].includes(marker))throw new Error('Honeycomb atmosphere unsupported fog chunk '+marker);
      shader[stage]=shader[stage].replace(marker,replacement);
    }
    Object.assign(shader.uniforms,state);
  };
  mat.customProgramCacheKey=function(){return (defaultKey?String(compile):key.call(this))+'|honey-atmosphere-r170-v1'};
  mat.userData.honeyAtmospherePatched=true;
  mat.needsUpdate=true;
  return true;
}

/**
 * Original subtle LED-reflector cookie: a broad central hotspot, imperfect
 * lens ring and quiet off-axis texture. No image asset, remote request, or
 * abrupt flashing pattern. The existing spotlight cone still handles falloff.
 */
export function createFlashlightCookie(THREE,size=128) {
  const rgb=new Uint8Array(size*size*4);
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size*2-1,v=(y+.5)/size*2-1;
    const dx=u-.035,dy=v+.02;
    const r=Math.hypot(dx*.98,dy*1.03),a=Math.atan2(dy,dx);
    const irregular=.016*Math.sin(a*5+.7)+.010*Math.cos(a*9-1.1);
    const edge=1.-smooth(.69,1.015,r+irregular);
    const reflector=.91+.08*Math.exp(-r*r*3.6);
    const subtleRing=.035*Math.exp(-Math.pow((r-.42)/.075,2));
    const intensity=clamp((reflector+subtleRing-.014*Math.sin(r*42+a*2.2))*edge,0,1);
    const k=(y*size+x)*4,val=Math.round(intensity*255);
    rgb[k]=val;rgb[k+1]=val;rgb[k+2]=val;rgb[k+3]=255;
  }
  const texture=new THREE.DataTexture(rgb,size,size,THREE.RGBAFormat);
  texture.colorSpace=THREE.NoColorSpace;texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearFilter;
  texture.needsUpdate=true;return texture;
}
