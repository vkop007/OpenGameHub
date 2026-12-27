import * as THREE from "three";

export const FIR_NORMAL_ATTRIBUTE = "frostFirLightingNormal";
export const FIR_DIRECT_GAIN = 0.60;

// Branch cards preserve the scanned alpha silhouettes and their real geometric
// normals for stock shadow normal bias. A separate static canopy normal is
// only used for receiving light, avoiding alternating front/back card seams.
export function bendFirNormals(geometry) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  if (!position || !normal || position.count !== normal.count) {
    throw new Error("Frostline fir geometry requires matching position and normal attributes");
  }
  const bent = new Float32Array(normal.count * 3);
  const old = new THREE.Vector3(), radial = new THREE.Vector3();
  for (let i = 0; i < normal.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const radius = Math.hypot(x, z);
    const out = THREE.MathUtils.smoothstep(radius, .012, .09);
    const up = .08 + .20 * THREE.MathUtils.clamp(y, 0, 1);
    old.fromBufferAttribute(normal, i);
    if (old.y < 0) old.negate();
    radial.set(radius > 1e-6 ? x / radius * out : 0, up,
      radius > 1e-6 ? z / radius * out : 0).normalize();
    if (Math.abs(old.y) < .06 && old.dot(radial) < 0) old.negate();
    old.lerp(radial, .75).normalize().toArray(bent, i * 3);
  }
  geometry.setAttribute(FIR_NORMAL_ATTRIBUTE, new THREE.BufferAttribute(bent, 3));
  return geometry;
}

function replaceOne(source, needle, replacement) {
  if (source.indexOf(needle) < 0 || source.indexOf(needle) !== source.lastIndexOf(needle)) {
    throw new Error("Frostline fir shader hook no longer matches stock Three.js");
  }
  return source.replace(needle, replacement);
}

// Only applied to the existing instanced fir MeshStandardMaterial. Follow the
// exact stock r187 non-uniform instance normal transform, but keep stock
// transformedNormal intact: shadowmap_vertex uses it for shadow normal bias.
export function installFirCanopyNormals(material) {
  if (!material.isMeshStandardMaterial || material.side !== THREE.DoubleSide ||
      material.flatShading || material.normalMap || material.bumpMap) {
    throw new Error("Frostline fir lighting requires the original two-sided standard cutout material");
  }
  const normalVertex = replaceOne(THREE.ShaderChunk.normal_vertex,
    "vNormal = normalize( transformedNormal );",
    `vec3 frostFirNormal = ${FIR_NORMAL_ATTRIBUTE};
    #ifdef USE_INSTANCING
      mat3 frostFirInstance = mat3( instanceMatrix );
      frostFirNormal /= vec3( dot( frostFirInstance[ 0 ], frostFirInstance[ 0 ] ),
        dot( frostFirInstance[ 1 ], frostFirInstance[ 1 ] ),
        dot( frostFirInstance[ 2 ], frostFirInstance[ 2 ] ) );
      frostFirNormal = frostFirInstance * frostFirNormal;
    #endif
    frostFirNormal = normalMatrix * frostFirNormal;
    #ifdef FLIP_SIDED
      frostFirNormal = -frostFirNormal;
    #endif
    vNormal = normalize( frostFirNormal );`);
  const normalFragment = replaceOne(THREE.ShaderChunk.normal_fragment_begin,
    "normal *= faceDirection;", "/* Fir canopy lighting uses the same outward normal on both card faces. */");
  const physicalLights = replaceOne(THREE.ShaderChunk.lights_physical_pars_fragment,
    "vec3 irradiance = dotNL * directLight.color;",
    "vec3 irradiance = dotNL * directLight.color * " + FIR_DIRECT_GAIN.toFixed(2) + ";");
  const oldCompile = material.onBeforeCompile;
  material.onBeforeCompile = function(shader, renderer) {
    oldCompile.call(this, shader, renderer);
    shader.vertexShader = replaceOne(shader.vertexShader, "#include <normal_pars_vertex>",
      "#include <normal_pars_vertex>\nattribute vec3 " + FIR_NORMAL_ATTRIBUTE + ";");
    shader.vertexShader = replaceOne(shader.vertexShader, "#include <normal_vertex>", normalVertex);
    shader.fragmentShader = replaceOne(shader.fragmentShader, "#include <normal_fragment_begin>", normalFragment);
    shader.fragmentShader = replaceOne(shader.fragmentShader, "#include <lights_physical_pars_fragment>", physicalLights);
  };
  material.customProgramCacheKey = () => "frostline-fir-canopy-normal-shadow-safe-v3";
  return material;
}
