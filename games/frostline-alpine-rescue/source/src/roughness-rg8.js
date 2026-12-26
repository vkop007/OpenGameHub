import * as THREE from 'three';

// Exact immutable verified unprofiled orientation-1 opaque 1K WebP source
// asset hashes; source tests reject any changed file/profile. Only their
// roughnessMap G is consumed by actual Three and Frostline terrain/road
// shader. Do NOT include site ARM, textures with ICC, normal/color or GLTF.
export const APPROVED_ROUGHNESS_WEBP=Object.freeze({
 "asphalt_snow": "8d7aa61c15e43ccdf0436dcd6140858d6c51c374545d35fed36c1159214a0536",
 "corrugated_metal": "1c16b01ec94414aeb9698c145e3e03ed47a9ef688d769279ef7eebe30aeb709c",
 "facade_concrete": "1a054d0353e6f74e093553342d586b6bd3c8d791fb451aa8d07246f051bde8b9",
 "pine_bark": "eac3ef3f7bd28e993cdb200ec9881c9401113d6c64db2b77afb6e2880ee7d47b",
 "rock_face_04": "f3fe6fa49f8bb8a7664c367d829afb097afa80762c2e2d9ee57c5e1013499dad",
 "snow_02": "7854128a2f78e23bc2d1aec45074fca56bedcd2df8c81d087a056a6df373e412",
 "snow_05": "8b9f105a325ebb66afed61329949a727c0cf35a9278543182574ddcfff8af3e0",
 "wood_planks": "98f3cd7f42e9647ada6e4c6426d44504f885d4a4b364d79a0774f3146efe94f9"
});
const SAMPLER=['mapping','channel','wrapS','wrapT','magFilter','minFilter','anisotropy','generateMipmaps','matrixAutoUpdate'];
export function fullMipBytes(width,height,channels){
 let sum=0,w=width,h=height;while(true){sum+=w*h*channels;if(w===1&&h===1)break;w=Math.max(1,w>>1);h=Math.max(1,h>>1);}return sum;
}
export function packDecodedGreenRGBA(rgba,width,height,flipY=true){
 if(!(rgba instanceof Uint8Array||rgba instanceof Uint8ClampedArray)||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>2048||height>2048||rgba.length!==width*height*4)throw Error('Unexpected opaque RGBA roughness size');
 const data=new Uint8Array(width*height*2);
 // Canvas arrays start top-left; original DOM image upload has flipY.
 // Pre-flip rows ourselves, so typed-array upload uses flipY=false.
 for(let y=0;y<height;y++){
  const src=y*width*4,dst=(flipY?height-1-y:y)*width*2;
  for(let x=0;x<width;x++){const i=src+x*4;if(rgba[i+3]!==255)throw Error('Non-opaque roughness map');data[dst+x*2+1]=rgba[i+1];}
 }
 return data;
}
function dimensions(texture){const image=texture?.image;return [image?.naturalWidth||image?.width,image?.naturalHeight||image?.height];}
function guard(id,texture){
 if(!Object.hasOwn(APPROVED_ROUGHNESS_WEBP,id))return 'not-approved-world-roughness';
 if(!texture?.isTexture||texture.isDataTexture||texture.isCompressedTexture||texture.colorSpace!==THREE.NoColorSpace||texture.type!==THREE.UnsignedByteType||texture.format!==THREE.RGBAFormat||texture.premultiplyAlpha||texture.mipmaps?.length)return 'source-format-not-plain-opaque-image';
 const [w,h]=dimensions(texture);if(w!==1024||h!==1024)return 'source-size-not-verified';
 if(!texture.generateMipmaps||texture.wrapS!==THREE.RepeatWrapping||texture.wrapT!==THREE.RepeatWrapping||texture.minFilter!==THREE.LinearMipmapLinearFilter||texture.magFilter!==THREE.LinearFilter)return 'source-sampler-not-verified';
 return null;
}
/** Exact G, native WebGL2 RG8 logical allocation. Caller owns original
 * texture; only dispose original before use when exclusive ownership known.
 * Every rejection returns exact original source, including Canvas failures. */
export function makeWorldRoughnessRG8(id,source,readRGBA){
 const reason=guard(id,source);if(reason)return {texture:source,packed:false,reason,id};
 const [width,height]=dimensions(source);const started=performance.now();
 try{
  const data=packDecodedGreenRGBA(readRGBA(source.image,width,height),width,height,source.flipY);
  const texture=new THREE.DataTexture(data,width,height,THREE.RGFormat,THREE.UnsignedByteType);
  texture.name='World roughness G / '+id;texture.colorSpace=THREE.NoColorSpace;texture.flipY=false;texture.premultiplyAlpha=false;texture.unpackAlignment=1;
  for(const k of SAMPLER)texture[k]=source[k];
  texture.offset.copy(source.offset);texture.repeat.copy(source.repeat);texture.center.copy(source.center);texture.rotation=source.rotation;texture.matrix.copy(source.matrix);if(texture.matrixAutoUpdate)texture.updateMatrix();
  texture.userData={...source.userData,worldRoughnessRGBA8Source:APPROVED_ROUGHNESS_WEBP[id],packedRG8:true};
  texture.needsUpdate=true;
  return {texture,id,packed:true,width,height,sourceBytesRGBA8:width*height*4,packedBytes:data.byteLength,estimatedMipBytes:fullMipBytes(width,height,2),estimatedSavedMipBytes:fullMipBytes(width,height,4)-fullMipBytes(width,height,2),packMs:performance.now()-started};
 }catch(e){return {texture:source,packed:false,id,reason:'read-fallback: '+String(e?.message||e).slice(0,140)};}
}
export function packBrowserWorldRoughnessRG8(id,source,doc=globalThis.document){
 let canvas=null;
 try{
  return makeWorldRoughnessRG8(id,source,(image,w,h)=>{
   canvas=doc.createElement('canvas');canvas.width=w;canvas.height=h;
   const context=canvas.getContext('2d',{alpha:true,willReadFrequently:true,colorSpace:'srgb'});if(!context)throw Error('Canvas pixel read unavailable');
   context.drawImage(image,0,0,w,h);return context.getImageData(0,0,w,h).data;
  });
 }finally{if(canvas){canvas.width=1;canvas.height=1;canvas=null;}}
}
