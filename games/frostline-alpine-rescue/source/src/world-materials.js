import * as THREE from 'three';
import {packBrowserWorldRoughnessRG8} from './roughness-rg8.js';

const DIRECTORY = './world-assets/';
const MAP_NAMES = ['snow_02','snow_05','asphalt_snow','rock_face_04','pine_bark','wood_planks','corrugated_metal','facade_concrete'];
export async function loadWorldAssets({siteArt=true,roughnessPacking=true}={}) {
  const loader = new THREE.TextureLoader();
  // Desktop keeps authored 2K material detail. Small/coarse-pointer devices
  // resize the decoded texture before upload, reducing GPU mip residency.
  const mobile=matchMedia('(pointer: coarse)').matches || Math.min(screen.width,screen.height)<460;
  const roughnessMetrics=[];
  async function load(name, color = false, repeat = true,extension='.webp',mobileLimit=1024,roughnessId=null) {
    let map = await loader.loadAsync(DIRECTORY + name + extension);
    if(mobile && Math.max(map.image?.width||0,map.image?.height||0)>mobileLimit){
      const resized=document.createElement('canvas');
      const ratio=Math.min(1,mobileLimit/Math.max(map.image.width,map.image.height));
      resized.width=Math.round(map.image.width*ratio);resized.height=Math.round(map.image.height*ratio);
      const context=resized.getContext('2d',{alpha:!repeat});
      context.imageSmoothingQuality='high';
      context.drawImage(map.image,0,0,resized.width,resized.height);
      map.image=resized;map.needsUpdate=true;
    }
    map.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.wrapS = map.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    map.anisotropy = 8;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    if(roughnessId){
      const packed=roughnessPacking?packBrowserWorldRoughnessRG8(roughnessId,map):{texture:map,packed:false,id:roughnessId,reason:"disabled"};
      const {texture,...metrics}=packed;roughnessMetrics.push(metrics);
      // Exclusively owned original image texture, never uploaded/shared yet.
      if(packed.packed){map.dispose();map=texture;}
    }
    return map;
  }
  const maps = {};
  await Promise.all(MAP_NAMES.map(async (name) => {
    const [map, normalMap, roughnessMap] = await Promise.all([
      load(name+'-diff',true),load(name+'-normal'),load(name+'-rough',false,true,'.webp',1024,name)
    ]);
    maps[name] = {map,normalMap,roughnessMap};
  }));
  maps.fir = await load('fir-branch-atlas', true, false);
  if(siteArt){
    const definitions=[['siteBeam','site/beam_wall_01_diff_1k','site/beam_wall_01_nor_gl_1k','site/beam_wall_01_rough_1k'],
      ['siteSlate','site/grey_roof_tiles_02_diff_1k','site/grey_roof_tiles_02_nor_gl_1k','site/grey_roof_tiles_02_arm_1k']];
    await Promise.all(definitions.map(async ([id,d,n,r])=>{
      try{const [map,normalMap,roughnessMap]=await Promise.all([load(d,true,true,'.jpg',512),load(n,false,true,'.jpg',512),load(r,false,true,'.jpg',512)]);maps[id]={map,normalMap,roughnessMap};}
      catch(error){console.warn('Optional cabin site material unavailable:',id,error?.message||error);}
    }));
  }
  const sorted=roughnessMetrics.sort((a,b)=>a.id.localeCompare(b.id));maps.roughnessPacking={enabled:roughnessPacking,packed:sorted.filter(x=>x.packed).length,eligible:MAP_NAMES.length,estimatedMipBytesSaved:sorted.reduce((n,x)=>n+(x.estimatedSavedMipBytes||0),0),decodePackMs:sorted.reduce((n,x)=>n+(x.packMs||0),0),maps:sorted};
  return maps;
}

const noiseGLSL = `
float frostHash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7))) * 43758.5453123); }
float frostNoise(vec2 p){
 vec2 i=floor(p), f=fract(p), a=f*f*(3.-2.*f);
 return mix(mix(frostHash(i),frostHash(i+vec2(1.,0.)),a.x),mix(frostHash(i+vec2(0.,1.)),frostHash(i+vec2(1.)),a.x),a.y);
}
`;

export function terrainMaterial(maps, contactField=null, geology=null) {
  const snow=maps.snow_02, rock=maps.rock_face_04;
  const mat = new THREE.MeshStandardMaterial({
    ...snow, color:'#f3f4f0', roughness:1, metalness:0,
    normalScale:new THREE.Vector2(.82,.82)
  });
  mat.onBeforeCompile=(sh)=>{
    Object.assign(sh.uniforms,{
      frostRockColor:{value:rock.map}, frostRockNormal:{value:rock.normalMap},
      frostRockRough:{value:rock.roughnessMap},
    });
    if(geology)Object.assign(sh.uniforms,{frostGeologyMap:{value:geology.texture},frostGeologyBounds:geology.bounds,frostGeologyScale:geology.scale,frostGeologyStrength:geology.strength,frostLeanSnow:geology.lean});
    sh.vertexShader=sh.vertexShader.replace('#include <common>',`
      #include <common>
      varying vec3 frostPos;
      varying vec3 frostNormal;
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      frostPos=transformed;
      frostNormal=normal;
    `);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`
      #include <common>
      uniform sampler2D frostRockColor;
      uniform sampler2D frostRockNormal;
      uniform sampler2D frostRockRough;
      ${geology?`uniform sampler2D frostGeologyMap;
      uniform vec4 frostGeologyBounds;
      uniform float frostGeologyScale;
      uniform float frostGeologyStrength;
      uniform float frostLeanSnow;`:''}
      varying vec3 frostPos;
      varying vec3 frostNormal;
      ${noiseGLSL}
      vec3 frostWeights(vec3 N) {
        vec3 w=pow(abs(normalize(N)),vec3(4.0));
        return w/(w.x+w.y+w.z+.0001);
      }
      vec4 frostTriplanar(sampler2D sampleMap, vec3 pos, vec3 w, float scale) {
        return texture2D(sampleMap,pos.zy*scale)*w.x
          + texture2D(sampleMap,pos.xz*scale)*w.y
          + texture2D(sampleMap,pos.xy*scale)*w.z;
      }
    `).replace('#include <map_fragment>',`
      vec3 frostBaseN=normalize(frostNormal);
      vec3 frostN=frostBaseN;
      ${geology?`// The measured slope residual restores real geological
      // micro-relief omitted by the finite terrain grid, preserving the
      // geometric base and original PBR texture detail. Coherent uniform
      // branch skips the extra texture read on the Low quality preset.
      if(frostGeologyStrength>.001){
        vec2 geoUV=(frostPos.xz-frostGeologyBounds.xy)*frostGeologyBounds.zw;
        float geoInside=step(0.,geoUV.x)*step(geoUV.x,1.)*step(0.,geoUV.y)*step(geoUV.y,1.);
        float geoFootprint=max(length(dFdx(frostPos.xz)),length(dFdy(frostPos.xz)));
        float geoFade=1.-smoothstep(18.,55.,geoFootprint);
        vec2 geoDelta=(texture2D(frostGeologyMap,clamp(geoUV,0.,1.)).rg*255.-128.)*(frostGeologyScale/127.);
        geoDelta*=frostGeologyStrength*geoInside*geoFade;
        float geoNy=max(.08,frostBaseN.y);
        frostN=normalize(vec3(frostBaseN.x-geoDelta.x*geoNy,frostBaseN.y,frostBaseN.z-geoDelta.y*geoNy));
      }`:''}
      vec3 frostW=frostWeights(frostN);
      float frostSlope=1.-abs(frostN.y);
      float frostMacro=frostNoise(frostPos.xz*.031 + frostPos.y*.017);
      float frostDetail=frostNoise(frostPos.xz*.103 + frostPos.y*.038);
      float frostCliff=smoothstep(.25,.60,frostSlope+(frostMacro-.49)*.38+(frostDetail-.49)*.10);
      frostCliff*=1.-smoothstep(.60,.82,frostMacro)*.45;
      float frostLow=smoothstep(80.,260.,frostPos.y)*smoothstep(.63,.88,frostMacro)*.22;
      float frostMix=clamp(max(frostCliff,frostLow),0.,.96);
      vec2 frostSnowUV=frostPos.xz*.17;
      vec3 snowD=texture2D(map,frostSnowUV).rgb;
      vec3 rockD=frostTriplanar(frostRockColor,frostPos,frostW,.115).rgb;
      // Broad albedo variation breaks the repeating physical-scale texture.
      snowD*=.87+.13*frostNoise(frostPos.xz*.009);
      rockD=mix(rockD,vec3(dot(rockD,vec3(.2126,.7152,.0722))),.67);
      rockD*=vec3(.73,.79,.85)*(.77+.28*frostMacro);
      diffuseColor.rgb*=mix(snowD,rockD,frostMix);
    `).replace('#include <roughnessmap_fragment>',`
      // The measured snow_02 map has low roughness variance (~.013 std).
      // Only the Low preset optionally uses its verified mean; all rock
      // roughness and the authored normal maps remain unchanged.
      float frostSnowRough=${geology?'frostLeanSnow>.5?.80236:texture2D(roughnessMap,frostSnowUV).g':'texture2D(roughnessMap,frostSnowUV).g'};
      float roughnessFactor=roughness*mix(
        frostSnowRough,
        frostTriplanar(frostRockRough,frostPos,frostW,.115).g,
        frostMix
      );
      roughnessFactor=clamp(roughnessFactor,.62,1.);
    `).replace('#include <normal_fragment_maps>',`
      vec3 frostSnowN=texture2D(normalMap,frostSnowUV).xyz*2.-1.;
      frostSnowN.xy*=normalScale*.86;
      vec3 frostSnowView=normalize(tbn*frostSnowN);
      // Project rock detail onto the dominant face rather than stretching it
      // up a height-field's vertical walls. Triplanar albedo blends seams.
      vec2 frostRockUV=abs(frostN.x)>abs(frostN.z)
        ? frostPos.zy*.115 : frostPos.xy*.115;
      if(abs(frostN.y)>max(abs(frostN.x),abs(frostN.z))) frostRockUV=frostPos.xz*.115;
      vec3 frostRockN=texture2D(frostRockNormal,frostRockUV).xyz*2.-1.;
      frostRockN.xy*=.82;
      mat3 frostRockTBN=getTangentFrame(-vViewPosition,normal,frostRockUV);
      vec3 frostRockView=normalize(frostRockTBN*frostRockN);
      normal=normalize(mix(frostSnowView,frostRockView,frostMix*.76));
      ${geology?`// Shortest-arc rotation from the stock interpolated
      // geometric frame into the corrected measured frame: retain relative
      // fine PBR perturbation rather than replacing it with macro normals.
      if(frostGeologyStrength>.001){
        vec3 geoFrom=normalize(mat3(viewMatrix)*frostBaseN);
        vec3 geoTo=normalize(mat3(viewMatrix)*frostN);
        vec3 geoAxis=cross(geoFrom,geoTo);
        float geoDot=clamp(dot(geoFrom,geoTo),-.98,1.);
        vec3 geoCross=cross(geoAxis,normal);
        normal=normalize(normal+geoCross+cross(geoAxis,geoCross)/(1.+geoDot));
      }`:''}
    `);
    if(contactField){
      Object.assign(sh.uniforms,{
        frostContactMap:{value:contactField.texture},
        frostContactBounds:{value:contactField.bounds},
        frostContactStrength:contactField.strength
      });
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`
        #include <common>
        uniform sampler2D frostContactMap;
        uniform vec4 frostContactBounds;
        uniform float frostContactStrength;
      `).replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        vec2 frostContactUV=(frostPos.xz-frostContactBounds.xy)*frostContactBounds.zw;
        float frostContactInside=step(0.,frostContactUV.x)*step(frostContactUV.x,1.)
          *step(0.,frostContactUV.y)*step(frostContactUV.y,1.);
        float frostContactAO=mix(1.,texture2D(frostContactMap,clamp(frostContactUV,0.,1.)).r,
          frostContactInside*clamp(frostContactStrength,0.,1.));
        // Ambient visibility belongs to indirect light. Direct sun and its
        // local shadow map remain untouched; no screen-space depth pass.
        reflectedLight.indirectDiffuse*=frostContactAO;
        #if defined( USE_ENVMAP ) && defined( STANDARD )
          float frostDotNV=saturate(dot(geometryNormal,geometryViewDir));
          reflectedLight.indirectSpecular*=computeSpecularOcclusion(frostDotNV,frostContactAO,material.roughness);
        #endif
      `);
    }
  };
  mat.customProgramCacheKey = ()=>'frostline-terrain-v2-3'+(contactField?'-contact-ao-v1':'')+(geology?'-measured-normal-v1':'');
  return mat;
}

export function roadMaterial(maps,weather=null) {
  const shoulderStrength={value:1};
  const asphalt=maps.asphalt_snow, churn=maps.snow_05;
  const mat=new THREE.MeshStandardMaterial({
    ...asphalt,color:'#c4c6c4',roughness:1,metalness:.025,
    normalScale:new THREE.Vector2(.73,.73),side:THREE.DoubleSide
  });
  mat.onBeforeCompile=(sh)=>{
    Object.assign(sh.uniforms,{
      frostSnowRoad:{value:churn.map},
      frostShoulderStrength:shoulderStrength,
      frostCleanShoulder:{value:maps.snow_02.map},
      frostSnowRoadNormal:{value:churn.normalMap},
      frostSnowRoadRough:{value:churn.roughnessMap},
    });
    if(weather)Object.assign(sh.uniforms,{frostRoadWetness:weather.wetness,frostRoadIce:weather.ice,frostRoadPowder:weather.powder,frostRoadEffects:weather.strength,frostIceRange:weather.hazard});
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`
      #include <common>
      uniform sampler2D frostSnowRoad;
      uniform float frostShoulderStrength;
      uniform sampler2D frostCleanShoulder;
      uniform sampler2D frostSnowRoadNormal;
      uniform sampler2D frostSnowRoadRough;
      ${weather?`uniform float frostRoadWetness;
      uniform float frostRoadIce;
      uniform float frostRoadPowder;
      uniform float frostRoadEffects;
      uniform vec2 frostIceRange;`:''}
      ${noiseGLSL}
    `).replace('#include <map_fragment>',`
      vec2 roadUV=vMapUv;
      vec2 asphaltUV=roadUV*vec2(3.6,3.1);
      vec2 packedUV=roadUV*vec2(2.2,2.65);
      float edge=abs(roadUV.x*2.-1.);
      float roadNoise=frostNoise(roadUV*vec2(18.,2.0));
      float roadFine=frostNoise(roadUV*vec2(122.,18.));
      float tracks=max(max(exp(-pow(abs(roadUV.x-.20)/.050,2.)),exp(-pow(abs(roadUV.x-.37)/.050,2.))),
        max(exp(-pow(abs(roadUV.x-.63)/.050,2.)),exp(-pow(abs(roadUV.x-.80)/.050,2.))));
      float snowMask=clamp(max(smoothstep(.68,.99,edge+(roadNoise-.5)*.20),
        .13+roadNoise*.21-tracks*.31+roadFine*.10),.0,.96);
      float roadWet=0.;
      ${weather?`// Fresh powder in Whiteout, exposed wheel lanes and glazed
      // packed ice with patchy actual albedo/roughness/normal response. The
      // ice band matches the mission's existing hazardous route sector.
      float powder=frostRoadPowder*frostRoadEffects*(1.-tracks*.72)*(.58+.42*roadNoise);
      snowMask=clamp(snowMask+powder*(1.-snowMask),0.,.96);
      float iceBand=smoothstep(frostIceRange.x,frostIceRange.x+1.35,roadUV.y)*(1.-smoothstep(frostIceRange.y-1.35,frostIceRange.y,roadUV.y));
      float wetPatch=smoothstep(.27,.72,roadNoise*.69+roadFine*.31+tracks*.16);
      float damp=frostRoadWetness*wetPatch*(.28+.72*tracks)*mix(1.,.18,snowMask);
      float glaze=frostRoadIce*iceBand*smoothstep(.22,.65,roadNoise+tracks*.19)*mix(.90,.24,snowMask);
      roadWet=clamp(max(damp,glaze)*frostRoadEffects,0.,.90);`:''}
      vec3 asphaltD=texture2D(map,asphaltUV).rgb;
      asphaltD*=.78*mix(1.,.62,tracks*.70);
      vec3 packedD=texture2D(frostSnowRoad,packedUV).rgb;
      // The adjacent berm is authored from 7.2 to 11.5m and v=distance/10,
      // with a 1x2 repeat. Extrapolate that exact material phase into the
      // existing snow shoulder; use the same existing clean-snow lookup.
      float frostOffset=roadUV.x*14.6-7.3;
      float frostBankU=(frostOffset+mix(11.5,-7.2,step(.5,roadUV.x)))/4.3;
      vec2 frostBankUV=vec2(frostBankU,roadUV.y*2.6);
      float frostEdgeJoin=smoothstep(6.35,7.2,abs(frostOffset))*frostShoulderStrength;
      vec3 frostCleanD=texture2D(frostCleanShoulder,mix(packedUV,frostBankUV,frostShoulderStrength)).rgb;
      packedD=mix(packedD,frostCleanD,smoothstep(.72,.98,edge));
      vec3 roadD=mix(asphaltD,packedD,snowMask);
      // Darker, cooler water/ice film only where the road is actually wet.
      roadD*=mix(vec3(1.),vec3(.62,.66,.71),roadWet);
      // Worn centre dashes are part of the road surface, not floating decal.
      float stripe=(1.-smoothstep(.006,.012,abs(roadUV.x-.5)))*
        (1.-smoothstep(.33,.39,fract(roadUV.y)))*smoothstep(.19,.40,roadFine);
      roadD=mix(roadD,vec3(.51,.39,.13),stripe*.72);
      // Road base tint and compact/wet response are retained in the travelled
      // lanes. White undriven snow at the physical join matches the actual bank.
      diffuseColor.rgb=mix(diffuseColor.rgb*roadD,frostCleanD,frostEdgeJoin);
    `).replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=mix(texture2D(roughnessMap,asphaltUV).g,
        texture2D(frostSnowRoadRough,packedUV).g,snowMask);
      roughnessFactor=clamp(roughnessFactor-tracks*.13,.36,.94);
      roughnessFactor=mix(roughnessFactor,max(.14,roughnessFactor*.34),roadWet);
      // Verified low-variance Snow02 mean from the already bundled map.
      // No added roughness lookup or texture binding.
      roughnessFactor=mix(roughnessFactor,.80236,frostEdgeJoin);
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor=mix(metalnessFactor,0.,frostEdgeJoin);
    `).replace('#include <normal_fragment_maps>',`
      vec3 asphaltN=texture2D(normalMap,asphaltUV).xyz*2.-1.;
      vec3 packedN=texture2D(frostSnowRoadNormal,packedUV).xyz*2.-1.;
      vec3 roadN=normalize(mix(asphaltN,packedN,snowMask));
      roadN.xy*=mix(normalScale*(1.-roadWet*.48),vec2(.48),frostEdgeJoin);
      normal=normalize(tbn*roadN);
    `);
  };
  mat.userData.shoulderStrength=shoulderStrength;
  mat.customProgramCacheKey=()=>'frostline-road-v2-4-shoulder'+(weather?'-weather-film-v1':'');
  return mat;
}

export function pbr(maps, asset, color='#ffffff', repeatX=1,repeatY=1,options={}) {
  const src=maps[asset];
  const textures={};
  for(const k of ['map','normalMap','roughnessMap']){
    const t=src[k].clone();t.repeat.set(repeatX,repeatY);t.needsUpdate=true;textures[k]=t;
  }
  return new THREE.MeshStandardMaterial({
    ...textures,color,roughness:1,normalScale:new THREE.Vector2(.72,.72),...options
  });
}
