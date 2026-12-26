/** Public-domain USGS 3DEP relief, packed offline from a verified GeoTIFF.
 * This is geological inspiration for an original fictional alpine valley,
 * not a real-world navigation/terrain replica. CPU height sampling only;
 * no extra GPU texture/material/draw pass. */
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const lerp=(a,b,t)=>a+(b-a)*t;
export const PRESERVE_RADIUS=135;
export const BLEND_END=390;

function localAsset(name){return new URL((import.meta.env?.BASE_URL||'./')+'terrain-assets/'+name,document.baseURI).href;}
export async function loadMeasuredRelief(){
  try{
    const response=await fetch(localAsset('manifest.json'));if(!response.ok)throw Error('relief metadata');const metadata=await response.json();if(metadata.dataFile!=='san-juan-relief-r16.bin')throw Error('unexpected local terrain file');
    const field=await fetch(localAsset(metadata.dataFile));if(!field.ok)throw Error('relief heightfield');return createMeasuredRelief(await field.arrayBuffer(),metadata);
  }catch(error){console.warn('Measured relief unavailable; using original mountain terrain:',error?.message||error);return null;}
}

export function createMeasuredRelief(buffer,metadata){
  const {width,height,minMeters,maxMeters,pixelMeters,verticalScale=1,referenceBlend=.72,mapping}=metadata||{};
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width>4096||height>4096||buffer.byteLength!==width*height*2||![minMeters,maxMeters,pixelMeters,verticalScale,referenceBlend].every(Number.isFinite)||maxMeters<=minMeters||pixelMeters<=0||verticalScale<=0||!mapping)throw Error('Invalid measured relief field.');
  const {thetaDegrees,scaleMetersPerWorldMeter,centerPixelX,centerPixelY,worldCenterZ,centerMedianElevation}=mapping;
  if(![thetaDegrees,scaleMetersPerWorldMeter,centerPixelX,centerPixelY,worldCenterZ,centerMedianElevation].every(Number.isFinite)||scaleMetersPerWorldMeter<=0)throw Error('Invalid relief mapping.');
  // Explicit little-endian interpretation, including non-little-endian hosts.
  const view=new DataView(buffer),samples=new Uint16Array(width*height);for(let i=0;i<samples.length;i++)samples[i]=view.getUint16(i*2,true);
  const units=(maxMeters-minMeters)/65535,theta=thetaDegrees*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta),k=scaleMetersPerWorldMeter/pixelMeters;
  function pixels(x,z){const dz=z-worldCenterZ;return [centerPixelX+k*(c*x-s*dz),centerPixelY+k*(s*x+c*dz)];}
  function samplePixel(u,v){
    u=clamp(u,0,width-1);v=clamp(v,0,height-1);const x=Math.min(width-2,Math.floor(u)),y=Math.min(height-2,Math.floor(v)),fx=u-x,fy=v-y;
    const i=y*width+x,a=samples[i],b=samples[i+1],d=samples[i+width],e=samples[i+width+1];
    return minMeters+units*lerp(lerp(a,b,fx),lerp(d,e,fx),fy);
  }
  function elevation(x,z){const [u,v]=pixels(x,z);return samplePixel(u,v);}
  // Adapt the measured longitudinal valley elevation to the fictional course
  // by subtracting a gently varying, pre-smoothed datum along the centerline.
  // Far mountains retain their measured shape and local relief, not a raw
  // 3,000m altitude offset or copied real-world grade.
  let references=null,zMin=0,zMax=0,step=25;
  function configureRoute(route){
    if(!Array.isArray(route)||route.length<2||!route.every((p,i)=>Number.isFinite(p.x)&&Number.isFinite(p.z)&&(!i||p.z>=route[i-1].z)))throw Error('Relief requires ordered valley route.');
    zMin=route[0].z;zMax=route.at(-1).z;const count=Math.ceil((zMax-zMin)/step)+1,raw=new Float32Array(count);let i=0;
    for(let j=0;j<count;j++){
      const z=Math.min(zMax,zMin+j*step);while(i<route.length-2&&route[i+1].z<z)i++;
      const a=route[i],b=route[i+1],t=clamp((z-a.z)/(b.z-a.z||1),0,1);raw[j]=elevation(lerp(a.x,b.x,t),z);
    }
    references=new Float32Array(count);
    // 175m local triangular filter prevents abrupt grade bands. Retain a
    // small fraction of real longitudinal relief outside the playable strip.
    for(let j=0;j<count;j++){
      let sum=0,weights=0;
      for(let off=-3;off<=3;off++){const w=4-Math.abs(off);sum+=raw[clamp(j+off,0,count-1)]*w;weights+=w;}
      references[j]=lerp(centerMedianElevation,sum/weights,referenceBlend);
    }
    return references;
  }
  function referenceAt(z){
    if(!references)return centerMedianElevation;
    const t=clamp((z-zMin)/step,0,references.length-1),i=Math.min(references.length-2,Math.floor(t));return lerp(references[i],references[i+1],t-i);
  }
  function reliefHeight(x,z,base,elevationScale=verticalScale){
    const relative=elevation(x,z)-referenceAt(z);
    // Positive slopes retain measured alpine strata/relief. Lower gullies
    // are softened as part of the fictional terrain adaptation.
    return base+relative*(relative<0?.38:elevationScale);
  }
  return {elevation,pixels,samplePixel,configureRoute,referenceAt,reliefHeight,stats:()=>({width,height,bytes:samples.byteLength,minMeters,maxMeters,sourcePixelMeters:pixelMeters,thetaDegrees,scaleMetersPerWorldMeter,verticalScale,preserveRadius:PRESERVE_RADIUS,blendEnd:BLEND_END})};
}

/** Exact truncated closest distance to ordered route segments for the relief
 * blend region. Crucial: the old physics spatial cells return a 400m sentinel
 * outside their near-road halo; never use that sentinel as a height blend
 * boundary, which would cause discontinuous ridges. */
export function routeDistanceForRelief(route,x,z,maxDistance=BLEND_END){
  const first=route[0],last=route.at(-1);if(z<first.z-maxDistance||z>last.z+maxDistance)return maxDistance;
  const minZ=z-maxDistance,maxZ=z+maxDistance;let lo=0,hi=route.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(route[mid].z<minZ)lo=mid;else hi=mid;}
  let best=maxDistance*maxDistance;
  for(let i=lo;i<route.length-1;i++){
    const a=route[i],b=route[i+1];if(a.z>maxZ)break;
    const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
    const dd=(x-a.x-dx*t)**2+(z-a.z-dz*t)**2;if(dd<best)best=dd;
  }
  return Math.sqrt(best);
}
export function reliefBlend(distance){return smooth(PRESERVE_RADIUS,BLEND_END,distance);}
