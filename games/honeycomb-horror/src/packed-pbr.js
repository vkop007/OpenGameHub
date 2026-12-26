/** Exact local approved world PBR packing: combine *used* decoded roughness.G and AO.R.
 * No change in source files/sampler count, optional before first GPU upload.
 * Source eligibility and actual WebGL2 parity are verified for the known pair set. */
export const MAX_PACK_DIM=2048;
function dimensions(t){const i=t?.image;return [i?.naturalWidth||i?.width,i?.naturalHeight||i?.height];}
const flags=['mapping','channel','wrapS','wrapT','magFilter','minFilter','anisotropy','generateMipmaps','premultiplyAlpha','flipY','matrixAutoUpdate'];
function diagGuard(T,ao,rough){
 if(!ao?.isTexture||!rough?.isTexture||ao===rough)return 'missing-or-already-shared';
 const [w,h]=dimensions(ao),[rw,rh]=dimensions(rough);
 if(![w,h].every(x=>Number.isInteger(x)&&x>=2&&x<=MAX_PACK_DIM)||w!==rw||h!==rh)return 'size-mismatch';
 if(ao.colorSpace!==T.NoColorSpace||rough.colorSpace!==T.NoColorSpace||ao.type!==T.UnsignedByteType||rough.type!==T.UnsignedByteType||ao.format!==T.RGBAFormat||rough.format!==T.RGBAFormat||ao.premultiplyAlpha||rough.premultiplyAlpha||ao.mipmaps?.length||rough.mipmaps?.length)return 'unsupported-data-format-or-manual-mips';
 if(flags.some(k=>ao[k]!==rough[k]))return 'sampler-mismatch';
 if(!ao.offset.equals(rough.offset)||!ao.repeat.equals(rough.repeat)||!ao.center.equals(rough.center)||ao.rotation!==rough.rotation||(!ao.matrixAutoUpdate&&!ao.matrix.equals(rough.matrix)))return 'uv-transform-mismatch';
 return null;
}
function copyUsedChannel(dst,rgba,w,h,sourceChannel,dstChannel,flipY){
 if (!(rgba instanceof Uint8Array || rgba instanceof Uint8ClampedArray)||rgba.length!==w*h*4)throw Error('Unexpected decoded RGBA size');
 for(let y=0;y<h;y++){
  const d=(flipY?h-1-y:y)*w*2,s=y*w*4;
  for(let x=0;x<w;x++){
   if(rgba[s+x*4+3]!==255)throw Error('Source not opaque');
   dst[d+x*2+dstChannel]=rgba[s+x*4+sourceChannel];
  }
 }
}
export function makePackedTexture(T,ao,rough,readRGBA){
 const reason=diagGuard(T,ao,rough);if(reason)return {packed:false,reason,aoMap:ao,roughnessMap:rough};
 const [w,h]=dimensions(ao);
 try{
  // Sequential read: only one decoded pixel buffer is intentionally kept
  // at a time, but garbage collection/reclaimed decoder memory not guaranteed.
  const dst=new Uint8Array(w*h*2);
  copyUsedChannel(dst,readRGBA(ao.image,w,h),w,h,0,0,ao.flipY);
  copyUsedChannel(dst,readRGBA(rough.image,w,h),w,h,1,1,rough.flipY);
  const texture=new T.DataTexture(dst,w,h,T.RGFormat,T.UnsignedByteType);
  texture.colorSpace=T.NoColorSpace;texture.name='Exact used AO.R and roughness.G (RG8)';
  for(const k of flags)if(!['flipY','premultiplyAlpha'].includes(k))texture[k]=ao[k];
  texture.flipY=false;texture.premultiplyAlpha=false;texture.unpackAlignment=1;
  texture.offset.copy(ao.offset);texture.repeat.copy(ao.repeat);texture.center.copy(ao.center);texture.rotation=ao.rotation;
  texture.matrix.copy(ao.matrix);if(texture.matrixAutoUpdate)texture.updateMatrix();
  texture.needsUpdate=true;
  // Caller owns original texture objects and does NOT dispose or release
  // originals here; safe fallback and shared usage outside this terrain material.
  return {packed:true,aoMap:texture,roughnessMap:texture,width:w,height:h,bytes:dst.byteLength,scope:'used AO.R and independent rough.G only, RGFormat + UnsignedByteType NoColorSpace'};
 }catch(error){return {packed:false,reason:'pack-read-failed: '+String(error?.message||error).slice(0,200),aoMap:ao,roughnessMap:rough};}
}
export function packBrowserTexture(T,ao,rough,doc=globalThis.document){
 let canvas=null,ctx=null;
 try{
  return makePackedTexture(T,ao,rough,(image,w,h)=>{
   // Same opaque, unprofiled, orientation1 JPEG source approved for this
   // exact material set. Unknown profiles or source/channel semantics do
   // not fall into this helper automatically. Standard 2D pixel read can
   // color-convert tagged sources; require source eligibility first.
   if(!canvas){canvas=doc.createElement('canvas');canvas.width=w;canvas.height=h;ctx=canvas.getContext('2d',{alpha:true,willReadFrequently:true,colorSpace:'srgb'});if(!ctx)throw Error('Canvas decode unavailable');}
   ctx.clearRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);
   return ctx.getImageData(0,0,w,h).data;
  });
 }finally{if(canvas){canvas.width=canvas.height=1;ctx=null;canvas=null;}}
}

/** Eligible only for the four known exact unprofiled orientation-1 opaque
 * source pairs verified in the current local asset package. Other material
 * types, arbitrary new JPEGs, custom UVs/profiles or sampler mismatches keep
 * their original texture objects and normal loader behavior. */
const WORLD_PBR_IDS=['castle_brick_07','cobblestone_05','brown_mud_leaves_01','metal_plate'];
export function knownWorldPbrPair(maps){
 if(!maps)return null;
 for(const id of WORLD_PBR_IDS){
   const stem='assets/textures/'+id+'/'+id;
   if(maps.armMap===stem+'_armMap.jpg'&&maps.roughnessMap===stem+'_roughnessMap.jpg')return id;
 }
 return null;
}
function mipBytes(w,h,bytesPerPixel,generate=true){
 let total=0;
 for(;;){total+=w*h*bytesPerPixel;if(!generate||(w===1&&h===1))return total;w=Math.max(1,w>>1);h=Math.max(1,h>>1);}
}
export function chooseWorldPbrMaps(THREE,maps,ao,rough,{enabled=true,canRG8=true,doc=globalThis.document,keepOriginal=false}={}){
 const id=knownWorldPbrPair(maps);
 const fallback=(reason,ms=0)=>({packed:false,reason,id,aoMap:ao,roughnessMap:rough||ao,packMs:ms});
 if(!enabled)return fallback('disabled');
 if(!canRG8)return fallback('RG8 capability not available');
 if(!id)return fallback('not an approved world PBR pair');
 if(!ao||!rough)return fallback('missing source maps');
 const [w,h]=dimensions(ao);
 if(w!==1024||h!==1024)return fallback('approved source dimension mismatch');
 const start=performance.now();
 const result=packBrowserTexture(THREE,ao,rough,doc);
 const ms=performance.now()-start;
 if(!result.packed)return fallback(result.reason,ms);
 // Original textures are unique local loader results for this material;
 // compact path replaces them BEFORE initial GPU upload. Only the scratch
 // comparison fixture opts to retain both source maps for pixel parity.
 if(!keepOriginal){ao.dispose();rough.dispose();}
 return {...result,id,packMs:ms,logicalOriginalMipBytes:mipBytes(w,h,4,ao.generateMipmaps)*2,logicalPackedMipBytes:mipBytes(w,h,2,result.aoMap.generateMipmaps),reason:null};
}
