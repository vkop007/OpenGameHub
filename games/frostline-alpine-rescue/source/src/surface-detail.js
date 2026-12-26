import * as THREE from 'three';
const clamp=THREE.MathUtils.clamp;
export const SNOW_ROUGHNESS_MEAN=.80236;
const SETTINGS=Object.freeze({standard:{wetness:.70,ice:.58,powder:0},whiteout:{wetness:.31,ice:.88,powder:.17},nightfall:{wetness:.49,ice:.76,powder:.025}});

/** Visual packed-snow/ice response using existing texture samples. Profile
 * conditions and the actual mission ice-sector bounds, not a global glossy
 * overlay. This is appearance only; braking/traction/mission logic unchanged. */
export function createRoadWeather(road){
  const start=(road.distances[road.checkpointIndices[2]]+35)/13,end=(road.distances[road.checkpointIndices[3]]-10)/13;
  const profile={wetness:{value:SETTINGS.standard.wetness},ice:{value:SETTINGS.standard.ice},powder:{value:SETTINGS.standard.powder},strength:{value:1},hazard:{value:new THREE.Vector2(start,end)}};
  let id='standard';
  return {...profile,setProfile(value){id=Object.hasOwn(SETTINGS,value)?value:'standard';const p=SETTINGS[id];profile.wetness.value=p.wetness;profile.ice.value=p.ice;profile.powder.value=p.powder;},setEnabled(value){profile.strength.value=value?1:0;},stats:()=>({profile:id,enabled:!!profile.strength.value,wetness:profile.wetness.value,ice:profile.ice.value,powder:profile.powder.value,hazardStartUV:start,hazardEndUV:end,extraTextureSamples:0})};
}
function asset(file){return new URL((import.meta.env?.BASE_URL||'./')+'terrain-assets/'+file,document.baseURI).href;}
export async function loadGeologyNormal(){
  try{
    const response=await fetch(asset('geology-normal.json'));if(!response.ok)throw Error('geology normal metadata');const metadata=await response.json();if(metadata.dataFile!=='geology-normal-rg8.bin')throw Error('unexpected geology texture path');
    const binary=await fetch(asset(metadata.dataFile));if(!binary.ok)throw Error('geology normal data');
    const small=typeof matchMedia==='function'&&(matchMedia('(pointer: coarse)').matches||Math.min(screen.width,screen.height)<460);
    return createGeologyNormal(await binary.arrayBuffer(),metadata,small);
  }catch(error){console.warn('Geological micro-relief unavailable; keeping native terrain normals:',error?.message||error);return null;}
}

/** CPU-generated public-domain measured slope correction, sampled as a single
 * RG texture only for Medium/High. Center 128 exactly neutral. Mips average
 * slopes; compact devices use the same data averaged to half-size before GPU.
 */
export function createGeologyNormal(buffer,metadata,small=false){
  let {width,height}=metadata||{};const {minX,minZ,maxX,maxZ,slopeScale}=metadata||{};
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width>2048||height>2048||buffer.byteLength!==width*height*2||![minX,minZ,maxX,maxZ,slopeScale].every(Number.isFinite)||maxX<=minX||maxZ<=minZ||slopeScale<=0||slopeScale>2)throw Error('Invalid geological normal field.');
  let data=new Uint8Array(buffer);
  if(small){
    const w=Math.ceil(width/2),h=Math.ceil(height/2),d=new Uint8Array(w*h*2);
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)for(let k=0;k<2;k++){
      let sum=0,n=0;for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){const x=i*2+dx,y=j*2+dy;if(x<width&&y<height){sum+=data[(y*width+x)*2+k];n++;}}
      d[(j*w+i)*2+k]=Math.round(sum/n);
    }
    data=d;width=w;height=h;
  }
  const texture=new THREE.DataTexture(data,width,height,THREE.RGFormat,THREE.UnsignedByteType);
  texture.name='Measured geological slope residual / native terrain normal';texture.colorSpace=THREE.NoColorSpace;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.wrapS=texture.wrapT=THREE.ClampToEdgeWrapping;texture.generateMipmaps=true;texture.needsUpdate=true;
  const strength={value:.62},lean={value:0},bounds={value:new THREE.Vector4(minX,minZ,1/(maxX-minX),1/(maxZ-minZ))},scale={value:slopeScale};let quality='medium',enabled=true;
  const apply=()=>{strength.value=enabled?(quality==='high'?.90:quality==='medium'?.62:0):0;lean.value=enabled&&quality==='low'?1:0;};
  function sample(x,z){if(x<minX||x>=maxX||z<minZ||z>=maxZ)return [0,0];const i=clamp(Math.floor((x-minX)/(maxX-minX)*width),0,width-1),j=clamp(Math.floor((z-minZ)/(maxZ-minZ)*height),0,height-1),o=(j*width+i)*2;return [(data[o]-128)/127*slopeScale,(data[o+1]-128)/127*slopeScale];}
  return {texture,strength,lean,bounds,scale,sample,setQuality(tier){quality=['low','medium','high'].includes(tier)?tier:'medium';apply();},setEnabled(value){enabled=!!value;apply();},dispose:()=>texture.dispose(),stats:()=>({enabled,quality,width,height,bytes:data.byteLength,estimatedMippedBytes:Math.ceil(data.byteLength*4/3),strength:strength.value,leanSnowRoughness:!!lean.value,extraTextureSamples:strength.value>0?1:0})};
}

/** Reference shortest-arc correction: rotates a detailed normal with its
 * coarse macro frame, preserving relative physical normal map perturbation. */
export function rotateDetailedNormal(normal,coarse,target){
  const a=coarse.clone().normalize(),b=target.clone().normalize(),n=normal.clone().normalize(),axis=new THREE.Vector3().crossVectors(a,b),dot=clamp(a.dot(b),-1,1);
  if(dot<-.999)return n.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(a,b)).normalize();
  const cross=new THREE.Vector3().crossVectors(axis,n),twice=new THREE.Vector3().crossVectors(axis,cross);
  return n.add(cross).addScaledVector(twice,1/(1+dot)).normalize();
}
