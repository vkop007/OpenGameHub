/**
 * Frostline's lightweight cinematic lighting and rendering rig.
 *
 * Deliberately uses a single render pass and one shadow-casting light. The
 * game can retain its PBR material response and atmosphere at every quality
 * level, including on integrated GPUs, by scaling pixels and shadow cost.
 */

const PROFILES = Object.freeze({
  high: Object.freeze({
    pixelRatioCap: 1.5,
    pixelBudget: 2_450_000,
    shadowSize: 2048,
    shadowHalfWidth: 58,
    shadowInterval: 0,
    shadowRadius: 1.8,
    shadowNormalBias: 0.035,
    transmissionScale: 0.75
  }),
  medium: Object.freeze({
    pixelRatioCap: 1.05,
    pixelBudget: 1_500_000,
    shadowSize: 1024,
    shadowHalfWidth: 44,
    shadowInterval: 1 / 30,
    shadowRadius: 1.4,
    shadowNormalBias: 0.05,
    transmissionScale: 0.55
  }),
  low: Object.freeze({
    pixelRatioCap: 0.8,
    pixelBudget: 800_000,
    shadowSize: 0,
    shadowHalfWidth: 0,
    shadowInterval: Infinity,
    shadowRadius: 1,
    shadowNormalBias: 0.05,
    transmissionScale: 0.4
  })
});

function clamp(value, lower, upper) {
  return Math.min(upper, Math.max(lower, value));
}

function smooth(low, high, x) {
  const t = clamp((x - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Tiny original HDR reflection environment. The gradient models blue sky,
 * pale alpine ground and a broad warm sun lobe. This is intentionally not a
 * photographic sky or a runtime network asset: it exists to give metallic
 * bodywork, glass and ice believable indirect/specular lighting.
 *
 * Three's WebGL renderer automatically creates the filtered PMREM from the
 * equirectangular map the first time a physical material needs it.
 */
function createReflectionEnvironment(THREE, sunDirection) {
  const width = 128;
  const height = 64;
  const colors = new Uint16Array(width * height * 4);
  const horizon = new THREE.Color(0xb2c4d4);
  const zenith = new THREE.Color(0x6d94ce);
  const snow = new THREE.Color(0x9fadc2);
  const warm = new THREE.Color(0xffc88e);
  const result = new THREE.Color();
  const temp = new THREE.Color();

  for (let j = 0; j < height; j++) {
    const lat = ((j + 0.5) / height - 0.5) * Math.PI;
    const y = Math.sin(lat);
    const horizontal = Math.cos(lat);

    for (let i = 0; i < width; i++) {
      const lon = ((i + 0.5) / width - 0.5) * Math.PI * 2;
      const x = horizontal * Math.cos(lon);
      const z = horizontal * Math.sin(lon);
      const sunDot = Math.max(0, x * sunDirection.x + y * sunDirection.y + z * sunDirection.z);
      const skyMix = smooth(0.0, 0.9, y);
      const groundMix = smooth(0.0, -0.9, y);
      const sunHalo = Math.pow(sunDot, 9) * smooth(-0.05, 0.20, y);
      const sunSpecular = Math.pow(sunDot, 100);
      result.copy(horizon).lerp(zenith, skyMix);
      result.lerp(snow, groundMix);
      result.multiplyScalar(0.76 + 0.15 * skyMix);
      result.add(temp.copy(warm).multiplyScalar(sunHalo * 0.66 + sunSpecular * 2.6));

      const offset = (j * width + i) * 4;
      colors[offset] = THREE.DataUtils.toHalfFloat(result.r);
      colors[offset + 1] = THREE.DataUtils.toHalfFloat(result.g);
      colors[offset + 2] = THREE.DataUtils.toHalfFloat(result.b);
      colors[offset + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }

  const texture = new THREE.DataTexture(
    colors, width, height, THREE.RGBAFormat, THREE.HalfFloatType
  );
  texture.name = "Frostline procedural alpine reflection";
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function createCinematic({
  THREE,
  scene,
  renderer,
  quality = "high"
}) {
  const original = {
    fog: scene.fog,
    background: scene.background,
    environment: scene.environment,
    environmentIntensity: scene.environmentIntensity,
    toneMapping: renderer.toneMapping,
    toneMappingExposure: renderer.toneMappingExposure,
    outputColorSpace: renderer.outputColorSpace,
    shadowEnabled: renderer.shadowMap.enabled,
    shadowType: renderer.shadowMap.type,
    pixelRatio: renderer.getPixelRatio(),
    transmissionScale: renderer.transmissionResolutionScale
  };

  const sunDirection = new THREE.Vector3(-0.55, 0.20, 0.82).normalize();
  const fogColor = new THREE.Color(0x8aa2b4);
  const installedFog = scene.fog ?? new THREE.FogExp2(fogColor, 0.0010);
  const installedBackground = scene.background ?? fogColor.clone();
  scene.fog = installedFog;
  scene.background = installedBackground;

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  // r187 silently maps the obsolete PCFSoftShadowMap to PCFShadowMap.
  renderer.shadowMap.type = THREE.PCFShadowMap;

  let environment = null;
  // A half-float HDR environment is inexpensive at this resolution. On the
  // rare context without floating-point render targets, hemisphere lighting
  // remains a dependable fallback. Never stop the game to build a sky probe.
  if (!scene.environment && renderer.extensions?.has("EXT_color_buffer_float")) {
    environment = createReflectionEnvironment(THREE, sunDirection);
    scene.environment = environment;
    scene.environmentIntensity = 0.62;
  }

  const hemisphere = new THREE.HemisphereLight(
    0xc3dcff, 0x778da9, environment ? 1.16 : 1.74
  );
  hemisphere.name = "Frostline atmospheric sky fill";

  const sun = new THREE.DirectionalLight(0xffd6ac, 2.85);
  sun.name = "Frostline low alpine sun";
  sun.shadow.autoUpdate = false;
  sun.shadow.bias = -0.00015;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 340;

  const rig = new THREE.Group();
  rig.name = "Frostline cinematic lighting";
  rig.add(hemisphere, sun, sun.target);
  scene.add(rig);

  const up = new THREE.Vector3(0, 1, 0);
  const shadowRight = new THREE.Vector3().crossVectors(up, sunDirection).normalize();
  const shadowUp = new THREE.Vector3().crossVectors(sunDirection, shadowRight).normalize();
  const focus = new THREE.Vector3();
  const snapped = new THREE.Vector3();
  const rendererSize = new THREE.Vector2();
  const sunDistance = 170;
  let activeQuality = "medium";
  let profile = PROFILES.medium;
  let sinceShadow = Infinity;
  let sincePixelCheck = Infinity;
  let disposed = false;

  function updateResolution() {
    const size = renderer.getSize(rendererSize);
    const canvas = renderer.domElement;
    const width = Math.max(1, canvas.clientWidth || size.x || 1);
    const height = Math.max(1, canvas.clientHeight || size.y || 1);
    const deviceDpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
    const budgetDpr = Math.sqrt(profile.pixelBudget / (width * height));
    // High can oversample slightly on a 1x display to soften hard edges
    // without an extra antialias post-pass. Lower tiers are capped at native DPR.
    const wantedDpr = activeQuality === "high" ? Math.max(1.25, deviceDpr) : deviceDpr;
    const ratio = Math.round(clamp(
      Math.min(wantedDpr, profile.pixelRatioCap, budgetDpr), 0.50, profile.pixelRatioCap
    ) * 100) / 100;
    if (Math.abs(renderer.getPixelRatio() - ratio) >= 0.01) {
      renderer.setPixelRatio(ratio);
    }
  }

  function placeSun(position) {
    if (position && Number.isFinite(position.x) && Number.isFinite(position.z)) {
      focus.set(position.x, Number.isFinite(position.y) ? position.y : 0, position.z);
    }
    // Shadow camera centered on current driving area. Snap its projected
    // XY center to a shadow-texel grid so that terrain shadows don't crawl as
    // the rover moves; retain continuous depth for the directional light.
    snapped.copy(focus);
    if (profile.shadowSize) {
      const texel = profile.shadowHalfWidth * 2 / profile.shadowSize;
      const x = focus.dot(shadowRight);
      const y = focus.dot(shadowUp);
      snapped.addScaledVector(shadowRight, Math.round(x / texel) * texel - x);
      snapped.addScaledVector(shadowUp, Math.round(y / texel) * texel - y);
    }
    sun.target.position.copy(snapped);
    sun.position.copy(snapped).addScaledVector(sunDirection, sunDistance);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
  }

  function setQuality(nextQuality) {
    if (disposed) return;
    activeQuality = Object.hasOwn(PROFILES, nextQuality) ? nextQuality : "medium";
    profile = PROFILES[activeQuality];
    renderer.shadowMap.enabled = profile.shadowSize > 0;
    sun.castShadow = profile.shadowSize > 0;
    renderer.transmissionResolutionScale = profile.transmissionScale;

    if (profile.shadowSize) {
      const maxTexture = renderer.capabilities.maxTextureSize;
      const shadowSize = Math.min(profile.shadowSize, maxTexture);
      const halfWidth = profile.shadowHalfWidth;
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      sun.shadow.camera.left = -halfWidth;
      sun.shadow.camera.right = halfWidth;
      sun.shadow.camera.top = halfWidth;
      sun.shadow.camera.bottom = -halfWidth;
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.radius = profile.shadowRadius;
      sun.shadow.normalBias = profile.shadowNormalBias;
      sun.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
    }

    hemisphere.intensity = environment
      ? (activeQuality === "low" ? 1.38 : 1.16)
      : (activeQuality === "low" ? 1.94 : 1.74);
    sinceShadow = Infinity;
    sincePixelCheck = Infinity;
    updateResolution();
    placeSun();
  }

  function update(camera, vehiclePosition, dt = 1 / 60) {
    if (disposed) return;
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.25) : 1 / 60;
    sinceShadow += safeDt;
    sincePixelCheck += safeDt;
    if (sincePixelCheck >= 0.5) {
      updateResolution();
      sincePixelCheck = 0;
    }

    const position = vehiclePosition ?? camera?.position;
    if (profile.shadowSize && sinceShadow >= profile.shadowInterval) {
      placeSun(position);
      sun.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      sinceShadow = 0;
    }
    // In Low, the directional light doesn't need to follow: its direction is
    // independent from its distance/position as long as its target is offset.
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    rig.removeFromParent();
    sun.shadow.dispose();
    if (scene.fog === installedFog) scene.fog = original.fog;
    if (scene.background === installedBackground) scene.background = original.background;
    if (environment && scene.environment === environment) {
      scene.environment = original.environment;
      scene.environmentIntensity = original.environmentIntensity;
    }
    environment?.dispose();
    renderer.toneMapping = original.toneMapping;
    renderer.toneMappingExposure = original.toneMappingExposure;
    renderer.outputColorSpace = original.outputColorSpace;
    renderer.shadowMap.enabled = original.shadowEnabled;
    renderer.shadowMap.type = original.shadowType;
    renderer.transmissionResolutionScale = original.transmissionScale;
    renderer.setPixelRatio(original.pixelRatio);
  }

  setQuality(quality);

  return {
    get quality() { return activeQuality; },
    get profile() { return profile; },
    sun,
    hemisphere,
    setQuality,
    update,
    dispose
  };
}
