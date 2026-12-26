import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import {NIGHTFALL_WEATHER} from './nightfall.js';
import {chooseFrostlineBacking,applyFrostlineBacking} from './pixel-budget.js';

/**
 * Frostline v2 lighting: real photographic sky surveys, HDR image-based
 * lighting, AgX color response, one texel-stabilized shadowing sun, and
 * horizon-matched aerial perspective. The entire rig works offline with
 * WebGL2 in the sandboxed OpenGameHub player.
 */
const QUALITY = Object.freeze({
  high: Object.freeze({
    pixelRatioCap: 1.5, pixelBudget: 2_750_000, shadowSize: 2048,
    shadowHalfWidth: 54, shadowInterval: 0, shadowRadius: 1.75,
    shadowNormalBias: .027, transmissionScale: .75
  }),
  medium: Object.freeze({
    pixelRatioCap: 1.1, pixelBudget: 1_600_000, shadowSize: 1024,
    shadowHalfWidth: 40, shadowInterval: 1 / 30, shadowRadius: 1.35,
    shadowNormalBias: .045, transmissionScale: .55
  }),
  low: Object.freeze({
    pixelRatioCap: .8, pixelBudget: 800_000, shadowSize: 0,
    shadowHalfWidth: 0, shadowInterval: Infinity, shadowRadius: 1,
    shadowNormalBias: .045, transmissionScale: .4
  })
});

// Sun vectors extracted from the brightest pixel of each original
// equirectangular HDRI, then yaw-rotated with the photographic sky itself.
// Standard: Aristea Wreck (Pure Sky), Greg Zaal + Jarod Guest, Poly Haven CC0.
// Whiteout: Snow Field 2 (Pure Sky), Sergej Majboroda + Jarod Guest, CC0.
const WEATHER = Object.freeze({
  standard: Object.freeze({
    yaw: -2.70526, sourceSunUv: [.62622, .23779],
    density: .00076, sunColor: 0xffead1, sunIntensity: 3.1,
    skyColor: 0xd1e2ff, snowColor: 0x9eaaa9,
    hemiWithIbl: .32, hemiWithoutIbl: 1.48, iblIntensity: .66,
    shadowIntensity: 1, shadowSoftness: 1,
    exposure: .96, fallbackColor: 0xa9b8c8,
    // Median sky JPEG colors just above the horizon, by 22.5° azimuth.
    haze: [[164,169,181],[149,163,181],[135,158,182],[140,156,178],
      [142,160,179],[157,170,185],[171,181,194],[188,195,202],
      [205,206,208],[204,204,206],[203,203,203],[197,197,198],
      [191,191,193],[180,180,185],[177,176,181],[172,173,179]]
  }),
  whiteout: Object.freeze({
    yaw: -2.70526, sourceSunUv: [.61646, .45850],
    density: .0046, sunColor: 0xffeedb, sunIntensity: .52,
    skyColor: 0xdce5ec, snowColor: 0xadb4b7,
    hemiWithIbl: .52, hemiWithoutIbl: 1.86, iblIntensity: 1.00,
    shadowIntensity: .52, shadowSoftness: 1.8,
    exposure: 1.02, fallbackColor: 0xb5bbbf,
    haze: [[178,178,178],[177,177,177],[180,180,180],[184,184,184],
      [188,188,187],[182,190,193],[177,190,195],[185,195,200],
      [192,201,205],[211,210,209],[206,202,198],[180,179,179],
      [174,174,175],[175,175,176],[177,177,177],[179,179,179]]
  }),
  nightfall:NIGHTFALL_WEATHER
});

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const assetURL = name => new URL(
  (import.meta.env?.BASE_URL ?? './') + 'cinematic/' + name, document.baseURI
).href;

function getSoftwareRenderer(renderer) {
  // This is only a performance hint, never a capability gate. The extension
  // may be unavailable (for privacy reasons or browser implementation).
  try {
    const gl = renderer.getContext();
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    return debug && /swiftshader|llvmpipe|software raster/i.test(
      String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
    );
  } catch { return false; }
}

function reduceHalfFloat(THREE, texture) {
  const { data, width, height } = texture.image;
  if (!data || texture.type !== THREE.HalfFloatType || width <= 512) return texture;
  const w = width >> 1, h = height >> 1;
  const result = new Uint16Array(w * h * 4);
  // Average linear radiance rather than the packed half-float bits.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = (y * 2 * width + x * 2) * 4;
      const b = a + width * 4;
      const dest = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const radiance = (THREE.DataUtils.fromHalfFloat(data[a + c])
          + THREE.DataUtils.fromHalfFloat(data[a + 4 + c])
          + THREE.DataUtils.fromHalfFloat(data[b + c])
          + THREE.DataUtils.fromHalfFloat(data[b + 4 + c])) * .25;
        result[dest + c] = THREE.DataUtils.toHalfFloat(radiance);
      }
      result[dest + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const smaller = new THREE.DataTexture(result, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  smaller.colorSpace = THREE.LinearSRGBColorSpace;
  smaller.flipY = texture.flipY;
  smaller.minFilter = smaller.magFilter = THREE.LinearFilter;
  smaller.generateMipmaps = false;
  smaller.needsUpdate = true;
  texture.dispose();
  return smaller;
}

async function loadSurvey(THREE, renderer, name, allowHdr, software) {
  const skyTask = new THREE.TextureLoader().loadAsync(assetURL(name + '-sky.jpg'));
  const hdrTask = allowHdr
    ? new HDRLoader().setDataType(THREE.HalfFloatType).loadAsync(assetURL(name + '-environment.hdr'))
    : Promise.resolve(null);
  const [skyResult, hdrResult] = await Promise.allSettled([skyTask, hdrTask]);
  let sky = skyResult.status === 'fulfilled' ? skyResult.value : null;
  let environment = hdrResult.status === 'fulfilled' ? hdrResult.value : null;
  if (sky) {
    sky.name = 'Frostline photo sky · ' + name;
    sky.mapping = THREE.EquirectangularReflectionMapping;
    sky.colorSpace = THREE.SRGBColorSpace;
  }
  if (environment) {
    if (software) environment = reduceHalfFloat(THREE, environment);
    environment.name = 'Frostline HDR environment · ' + name;
    environment.mapping = THREE.EquirectangularReflectionMapping;
    environment.colorSpace = THREE.LinearSRGBColorSpace;
  }
  if (!sky && environment) sky = environment;
  return { sky, environment };
}

function sunVector(THREE, up, profile) {
  const [u, v] = profile.sourceSunUv;
  const azimuth = (u - .5) * Math.PI * 2;
  const elevation = (.5 - v) * Math.PI;
  return new THREE.Vector3(
    Math.cos(elevation) * Math.cos(azimuth),
    Math.sin(elevation),
    Math.cos(elevation) * Math.sin(azimuth)
  ).applyAxisAngle(up, profile.yaw).normalize();
}

function setSurfaceSampling(scene, renderer) {
  // Anisotropic sampling retains real packed-snow/asphalt detail on the
  // long, shallow-angle road. Apply once, not every quality transition.
  const caps = renderer.capabilities.getMaxAnisotropy();
  if (caps < 2) return;
  const touched = new Set();
  scene.traverse(object => {
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!material) continue;
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
        const map = material[key];
        if (!map || touched.has(map) || map.isRenderTargetTexture || map.isVideoTexture) continue;
        touched.add(map);
        if (!map.generateMipmaps && !(map.mipmaps?.length > 1)) continue;
        const anisotropy = Math.min(caps, 8);
        if (map.anisotropy < anisotropy) {
          map.anisotropy = anisotropy;
          map.needsUpdate = true;
        }
      }
    }
  });
}

export async function createCinematic({ THREE, scene, renderer, quality = 'high' }) {
  const original = {
    fog: scene.fog, background: scene.background, environment: scene.environment,
    backgroundIntensity: scene.backgroundIntensity,
    backgroundBlurriness: scene.backgroundBlurriness,
    environmentIntensity: scene.environmentIntensity,
    backgroundRotation: scene.backgroundRotation.clone(),
    environmentRotation: scene.environmentRotation.clone(),
    toneMapping: renderer.toneMapping, toneMappingExposure: renderer.toneMappingExposure,
    outputColorSpace: renderer.outputColorSpace, shadowEnabled: renderer.shadowMap.enabled,
    shadowType: renderer.shadowMap.type, pixelRatio: renderer.getPixelRatio(),
    transmissionScale: renderer.transmissionResolutionScale
  };

  const allowHdr = !!renderer.extensions?.has('EXT_color_buffer_float');
  const software = getSoftwareRenderer(renderer);
  const [standard, whiteout, nightfall] = await Promise.all([
    loadSurvey(THREE, renderer, 'standard', allowHdr, software),
    loadSurvey(THREE, renderer, 'whiteout', allowHdr, software),
    loadSurvey(THREE, renderer, 'nightfall', allowHdr, software)
  ]);
  const surveys = { standard, whiteout, nightfall };
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // A neutral photographic filmic rolloff; definition in white snow and
  // strongly saturated rescue-orange paint without v1's chalky pastel bloom.
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  setSurfaceSampling(scene, renderer);

  const fog = new THREE.FogExp2(WEATHER.standard.fallbackColor, WEATHER.standard.density);
  scene.fog = fog;
  const hemisphere = new THREE.HemisphereLight(0xd1e2ff, 0x9eaaa9, .32);
  hemisphere.name = 'Frostline snow/sky irradiance fill';
  const sun = new THREE.DirectionalLight(0xffead1, 3.1);
  sun.name = 'Frostline survey-matched daylight';
  sun.shadow.autoUpdate = false;
  sun.shadow.bias = -.00013;
  sun.shadow.camera.near = .8;
  sun.shadow.camera.far = 320;
  const rig = new THREE.Group();
  rig.name = 'Frostline photographic lighting';
  rig.add(hemisphere, sun, sun.target);
  scene.add(rig);

  const up = new THREE.Vector3(0, 1, 0);
  const sunDirection = new THREE.Vector3();
  const shadowRight = new THREE.Vector3();
  const shadowUp = new THREE.Vector3();
  const view = new THREE.Vector3(0, 0, 1);
  const focus = new THREE.Vector3();
  const snapped = new THREE.Vector3();
  const rendererSize = new THREE.Vector2();
  const hazeA = new THREE.Color(), hazeB = new THREE.Color(), haze = new THREE.Color();

  let weather = WEATHER.standard, mission = 'standard';
  let selected = surveys.standard;
  let activeQuality = 'medium', profile = QUALITY.medium;
  let sinceShadow = Infinity, sincePixelCheck = Infinity;
  let disposed = false;
  const initialSize=renderer.getSize(rendererSize),initialWidth=Math.max(1,initialSize.x),initialHeight=Math.max(1,initialSize.y);
  let logicalWidth=initialWidth,logicalHeight=initialHeight,lastResolution=null;
  const maxTexture=renderer.capabilities.maxTextureSize||4096;
  let axisLimits={maxWidth:maxTexture,maxHeight:maxTexture};
  try{
    const gl=renderer.getContext(),viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS),renderbuffer=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
    if(viewport?.length===2&&Number.isFinite(renderbuffer)&&renderbuffer>=1)axisLimits={maxWidth:Math.max(1,Math.min(maxTexture,renderbuffer,viewport[0])),maxHeight:Math.max(1,Math.min(maxTexture,renderbuffer,viewport[1]))};
  }catch{/* conservative texture-derived axis limits */}
  function updateResolution(width=logicalWidth,height=logicalHeight) {
    logicalWidth=Math.max(1,Math.floor(width));logicalHeight=Math.max(1,Math.floor(height));
    const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
    // Keep existing high-quality spatial supersampling and tier budgets,
    // but never allocate an unsafe old-DPR buffer during a resize.
    const wanted = activeQuality === 'high' && !software ? Math.max(1.25, dpr) : dpr;
    lastResolution=chooseFrostlineBacking(logicalWidth,logicalHeight,wanted,profile.pixelRatioCap,profile.pixelBudget,axisLimits);
    applyFrostlineBacking(renderer,lastResolution,rendererSize);
    return lastResolution;
  }

  function placeSun(position) {
    if (position && Number.isFinite(position.x) && Number.isFinite(position.z)) {
      focus.set(position.x, Number.isFinite(position.y) ? position.y : 0, position.z);
    }
    snapped.copy(focus);
    if (profile.shadowSize) {
      const texel = profile.shadowHalfWidth * 2 / sun.shadow.mapSize.x;
      const x = focus.dot(shadowRight), y = focus.dot(shadowUp);
      snapped.addScaledVector(shadowRight, Math.round(x / texel) * texel - x);
      snapped.addScaledVector(shadowUp, Math.round(y / texel) * texel - y);
    }
    sun.target.position.copy(snapped);
    sun.position.copy(snapped).addScaledVector(sunDirection, 150);
    sun.target.updateMatrixWorld(true);
    sun.updateMatrixWorld(true);
  }

  function updateHaze(camera, dt, instant = false) {
    if (camera) camera.getWorldDirection(view);
    else view.set(0, 0, 1);
    view.applyAxisAngle(up, -weather.yaw);
    const t = (Math.atan2(view.z, view.x) / (Math.PI * 2) + .5) * 16 - .5;
    const i = Math.floor(t), fraction = t - i;
    const a = weather.haze[(i + 16) % 16], b = weather.haze[(i + 17) % 16];
    // Three applies fog AFTER tone mapping & output-space conversion. The
    // measured colors here are the display sky's sRGB, converted to the Color
    // working space so its uniform converts back correctly. No tone-map mismatch.
    hazeA.setRGB(a[0] / 255, a[1] / 255, a[2] / 255, THREE.SRGBColorSpace);
    hazeB.setRGB(b[0] / 255, b[1] / 255, b[2] / 255, THREE.SRGBColorSpace);
    haze.copy(hazeA).lerp(hazeB, fraction);
    if (!selected.sky) haze.setHex(weather.fallbackColor);
    fog.color.lerp(haze, instant ? 1 : 1 - Math.exp(-dt * 3.5));
  }

  function configureLights() {
    hemisphere.color.setHex(weather.skyColor);
    hemisphere.groundColor.setHex(weather.snowColor);
    hemisphere.intensity = selected.environment ? weather.hemiWithIbl : weather.hemiWithoutIbl;
    // Without real-time shadows keep perceptually readable forms; IBL remains.
    if (activeQuality === 'low') hemisphere.intensity += weather.lowFill??.12;
    sun.color.setHex(weather.sunColor);
    sun.intensity = weather.sunIntensity;
    sun.shadow.intensity = weather.shadowIntensity;
    sun.shadow.radius = profile.shadowRadius * weather.shadowSoftness;
    sun.shadow.normalBias = profile.shadowNormalBias;
  }

  function setMissionProfile(next) {
    if (disposed) return;
    mission = Object.hasOwn(WEATHER, next) ? next : 'standard';
    weather = WEATHER[mission];
    selected = surveys[mission];
    scene.background = selected.sky ?? new THREE.Color(weather.fallbackColor);
    scene.backgroundRotation.set(0, weather.yaw, 0);
    scene.backgroundIntensity = 1;
    scene.backgroundBlurriness = 0;
    scene.environment = selected.environment || null;
    scene.environmentRotation.set(0, weather.yaw, 0);
    scene.environmentIntensity = weather.iblIntensity;
    renderer.toneMappingExposure = weather.exposure;
    fog.density = weather.density;
    sunDirection.copy(sunVector(THREE, up, weather));
    shadowRight.crossVectors(up, sunDirection).normalize();
    shadowUp.crossVectors(sunDirection, shadowRight).normalize();
    configureLights();
    updateHaze(null, 0, true);
    placeSun();
    sinceShadow = Infinity;
    sun.shadow.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
  }

  function setQuality(next) {
    if (disposed) return;
    activeQuality = Object.hasOwn(QUALITY, next) ? next : 'medium';
    profile = QUALITY[activeQuality];
    renderer.shadowMap.enabled = profile.shadowSize > 0;
    sun.castShadow = profile.shadowSize > 0;
    renderer.transmissionResolutionScale = profile.transmissionScale;
    if (profile.shadowSize) {
      const size = Math.min(profile.shadowSize, renderer.capabilities.maxTextureSize);
      const width = profile.shadowHalfWidth;
      sun.shadow.mapSize.set(size, size);
      sun.shadow.camera.left = sun.shadow.camera.bottom = -width;
      sun.shadow.camera.right = sun.shadow.camera.top = width;
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
    }
    configureLights();
    sinceShadow = sincePixelCheck = Infinity;
    updateResolution();
    placeSun();
  }

  function update(camera, vehiclePosition, dt = 1 / 60) {
    if (disposed) return;
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, .25) : 1 / 60;
    sinceShadow += safeDt;
    sincePixelCheck += safeDt;
    if (sincePixelCheck >= .5) {
      updateResolution();
      sincePixelCheck = 0;
    }
    updateHaze(camera, safeDt);
    if (profile.shadowSize && sinceShadow >= profile.shadowInterval) {
      placeSun(vehiclePosition ?? camera?.position);
      sun.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      sinceShadow = 0;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    rig.removeFromParent();
    sun.shadow.dispose();
    if (scene.fog === fog) scene.fog = original.fog;
    scene.background = original.background;
    scene.environment = original.environment;
    scene.backgroundIntensity = original.backgroundIntensity;
    scene.backgroundBlurriness = original.backgroundBlurriness;
    scene.environmentIntensity = original.environmentIntensity;
    scene.backgroundRotation.copy(original.backgroundRotation);
    scene.environmentRotation.copy(original.environmentRotation);
    for (const texture of new Set(Object.values(surveys).flatMap(x => [x.sky, x.environment]))) texture?.dispose();
    renderer.toneMapping = original.toneMapping;
    renderer.toneMappingExposure = original.toneMappingExposure;
    renderer.outputColorSpace = original.outputColorSpace;
    renderer.shadowMap.enabled = original.shadowEnabled;
    renderer.shadowMap.type = original.shadowType;
    renderer.transmissionResolutionScale = original.transmissionScale;
    // Restore original renderer logical size and ratio atomically after disposal.
    renderer.setDrawingBufferSize(initialWidth,initialHeight,original.pixelRatio);
  }

  setMissionProfile('standard');
  setQuality(quality);

  return {
    get quality() { return activeQuality; },
    get profile() { return profile; },
    get missionProfile() { return mission; },
    get photographicSky() { return !!selected.sky; },
    get realHdrEnvironment() { return !!selected.environment; },
    sun, hemisphere, setMissionProfile, setQuality, update, dispose,
    resize: (width,height)=>updateResolution(width,height),
    resolutionStats: ()=>lastResolution?{...lastResolution}:null,
    // Call after asynchronous world and vehicle assets have entered the scene.
    applySurfaceSampling: () => setSurfaceSampling(scene, renderer)
  };
}
