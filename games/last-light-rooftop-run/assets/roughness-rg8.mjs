// Optional exact sampler storage for four verified opaque grayscale JPEGs.
// Native r175 stock roughnessMap samples G only. Keep all original files,
// dimensions, sampler/UV semantics, colour and normal maps; no shader edit.
export const ROUGHNESS_HOOK='__OGH_ROUGHNESS_RG8_1_13';
export const APPROVED_ROUGHNESS=Object.freeze({
  asphalt_roof:'8da5254df82a8040d4c9b4517aa5ff09866e112ce05ef434616d13035aa610a2',
  concrete_roof:'7ab3809a6e51eede7d685a8c97c17238c8efcf312b4a6fa91b5b1f96af1ba9a5',
  facade_concrete:'6755a60dea12c73b29ea2e693b4c4c8e9d14110d63af9419c8d401fedb72d524',
  weathered_metal:'15e77d98fe02465e63044fafa60b612d5831875195f9e2f6d426bdeac34c03ee'
});
// Runtime identity checks restrict immutable packaged paths; release tests
// pin the exact bytes, grayscale orientation and absence of ICC profiles.
const SAMPLER=['mapping','channel','wrapS','wrapT','magFilter','minFilter','anisotropy','generateMipmaps','matrixAutoUpdate'];
export function fullMipBytes(w,h,channels){let bytes=0;for(;;){bytes+=w*h*channels;if(w===1&&h===1)return bytes;w=Math.max(1,w>>1);h=Math.max(1,h>>1);}}
export function packOpaqueGrayGreen(rgba,w,h){
  if(!(rgba instanceof Uint8Array||rgba instanceof Uint8ClampedArray)||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>1024||h>1024||rgba.length!==w*h*4)throw Error('Unexpected decoded roughness dimensions');
  const data=new Uint8Array(w*h*2);
  // Original DOM-image texture uploads flipY=true. Typed native data uploads
  // flipY=false, so store the exact decoded G bytes in reversed row order.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const src=(y*w+x)*4,dst=((h-1-y)*w+x)*2;
    if(rgba[src+3]!==255||rgba[src]!==rgba[src+1]||rgba[src+2]!==rgba[src+1])throw Error('Unexpected non-opaque or non-grayscale roughness');
    data[dst+1]=rgba[src+1]; // R unused; zero initialized.
  }
  return data;
}
function guard({key,url,source,DataTexture,formats},baseURL){
  if(!Object.hasOwn(APPROVED_ROUGHNESS,key)||url!==`assets/textures/${key}/roughness.jpg`)return 'unapproved-source';
  const [rgba,rg,byte,repeat,trilinear,linear]=formats??[];
  if(typeof DataTexture!=='function'||rgba!==1023||rg!==1030||byte!==1009||repeat!==1000||trilinear!==1008||linear!==1006)return 'unverified-native-format';
  if(!source?.isTexture||source.isDataTexture||source.isCompressedTexture||source.colorSpace!==''||source.type!==byte||source.format!==rgba||source.internalFormat!==null||source.premultiplyAlpha||source.flipY!==true||source.mipmaps?.length)return 'unverified-source-format';
  const image=source.image;
  if((image?.naturalWidth||image?.width)!==1024||(image?.naturalHeight||image?.height)!==1024)return 'unverified-source-size';
  if(!source.generateMipmaps||source.wrapS!==repeat||source.wrapT!==repeat||source.minFilter!==trilinear||source.magFilter!==linear)return 'unverified-source-sampler';
  try{if(new URL(image.currentSrc||image.src,baseURL).href!==new URL('./'+url,baseURL).href)return 'unverified-image-url';}catch{return 'unverified-image-url';}
  return null;
}
export function makeRoughnessRG8(args,readRGBA,baseURL){
  const {key,source,DataTexture,formats}=args,reason=guard(args,baseURL);
  if(reason)return {texture:source,key,packed:false,reason};
  const started=performance.now();let texture=null;
  try{
    const w=1024,h=1024,data=packOpaqueGrayGreen(readRGBA(source.image,w,h),w,h);
    texture=new DataTexture(data,w,h,formats[1],formats[2]);
    if(!texture.isDataTexture||texture.format!==formats[1]||texture.type!==formats[2])throw Error('Native DataTexture unavailable');
    for(const property of SAMPLER)texture[property]=source[property];
    texture.name=source.name;texture.offset.copy(source.offset);texture.repeat.copy(source.repeat);texture.center.copy(source.center);texture.rotation=source.rotation;texture.matrix.copy(source.matrix);
    if(texture.matrixAutoUpdate)texture.updateMatrix();
    texture.colorSpace='';texture.flipY=false;texture.premultiplyAlpha=false;texture.unpackAlignment=1;
    texture.userData={...source.userData};texture.needsUpdate=true;
    return {texture,key,packed:true,width:w,height:h,sourceHash:APPROVED_ROUGHNESS[key],logicalMipBytesBefore:fullMipBytes(w,h,4),logicalMipBytesAfter:fullMipBytes(w,h,2),logicalMipBytesSaved:fullMipBytes(w,h,4)-fullMipBytes(w,h,2),packMs:performance.now()-started};
  }catch(e){try{texture?.dispose();}catch{}return {texture:source,key,packed:false,reason:'native packing fallback: '+String(e?.message||e).slice(0,120)};}
}
export function packBrowserRoughness(args,env=globalThis){
  let canvas=null;
  try{return makeRoughnessRG8(args,(image,w,h)=>{
    canvas=env.document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{alpha:true,willReadFrequently:true,colorSpace:'srgb'});
    if(!ctx)throw Error('Canvas pixel read unavailable');
    ctx.drawImage(image,0,0,w,h);return ctx.getImageData(0,0,w,h).data;
  },env.location.href);}finally{if(canvas){try{canvas.width=1;canvas.height=1;}catch{}canvas=null;}}
}
export function createRoughnessController(env=globalThis){
  let hook=null,closed=false;const results=new Map();
  const onHide=e=>{if(!e.persisted)dispose();};
  function state(){const records=[...results.values()].map(r=>({...r})),packed=records.filter(r=>r.packed);return {status:closed?'closed':hook?'installed':'inactive',records,packedCount:packed.length,logicalMipBytesSaved:packed.reduce((n,r)=>n+r.logicalMipBytesSaved,0)};}
  function dispose(){closed=true;if(hook&&env[ROUGHNESS_HOOK]===hook)delete env[ROUGHNESS_HOOK];env.removeEventListener?.('pagehide',onHide);hook=null;}
  function install(){
    if(closed||hook||env[ROUGHNESS_HOOK]!==undefined)return state();
    hook=({key,url,set,DataTexture,formats})=>{
      if(closed||!set?.roughness)return;
      const source=set.roughness;
      const {texture,...record}=packBrowserRoughness({key,url,source,DataTexture,formats},env);
      if(record.packed){
        // One freshly loaded texture owned by this set, before any material
        // clone or GPU upload. Native texture clone later shares the source.
        // Keep all original assets and fallback behavior; no extra requests.
        set.roughness=texture;
        try{source.dispose();}catch{}
      }
      results.set(key,record);
    };
    try{env[ROUGHNESS_HOOK]=hook;if(env[ROUGHNESS_HOOK]!==hook)throw Error('unavailable');env.addEventListener?.('pagehide',onHide);}catch{if(env[ROUGHNESS_HOOK]===hook)delete env[ROUGHNESS_HOOK];hook=null;}
    return state();
  }
  return {install,dispose,getState:state};
}
const controller=typeof window==='undefined'?null:createRoughnessController(window);
export const installRoughnessRG8=()=>controller?.install();
export const getRoughnessState=()=>controller?.getState()??{status:'inactive',records:[],packedCount:0,logicalMipBytesSaved:0};
export const disposeRoughnessRG8=()=>controller?.dispose();
