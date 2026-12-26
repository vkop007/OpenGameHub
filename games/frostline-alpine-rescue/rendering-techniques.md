# Frostline — Alpine Rescue v2 rendering

This version replaces the previous procedural sky/reflection gradient with
**real photographic CC0 HDR sky surveys**, photometric image-based lighting
and a neutral photographic/filmic output transform. The scene now has
separate daylight and genuinely overcast whiteout profiles.

## Photographic light and atmospheric depth

- **Actual image-based lighting.** Original Poly Haven 1K Radiance HDR
  sky-only images drive physical roughness, metallic and clearcoat
  responses through the renderer's filtered PMREM environment. Crisp,
  tone-mapped 2K/1.5K JPEGs from the same surveys are visible backgrounds.
  They are grouped into locally bundled standard and whiteout sources;
  no runtime external media requests.
- **Photographic highlight roll-off.** Linear-sRGB material calculations
  and Three.js AgX tone mapping retain snow/cloud detail while preserving
  rescue orange paint, with no overexposed bloom. Texture color spaces
  distinguish color photographs from linear physical maps.
- **Matched light direction.** The brightest pixel's elevation and azimuth
  were measured in each original HDRI. The same yaw rotation applies to
  the photograph, environment reflections and physical directional key,
  eliminating contradictory sky/sun directions. Soft cool sky irradiance
  and snow bounce complement the key light.
- **Aerial perspective derived from the photo.** Exponential fog color
  is interpolated across 16 measured azimuth samples just above the
  photographic horizon, with gentle camera-dependent variation. Standard
  haze preserves mountain silhouette layers; the whiteout density
  provides reduced visibility along a playable road.
- **Crisp local shadows.** One PCF directional shadow follows the
  vehicle and snaps its orthographic projection in light-space to the
  shadow texel grid. The 2048² high / 1024² medium map preserves near
  terrain and vehicle contact detail. Whiteout light is diffuse, with
  lower shadow intensity and a softer radius.
- **Textured surface clarity.** Anisotropic filtering on mipmapped
  color, normal, roughness, metalness and AO textures helps road texture
  remain crisp at shallow angles.
- **Measured budget rather than fake effects.** Quality settings limit
  resolution and shadow costs. High can spatially supersample a 1x
  display; medium and low cap throughput. The low preset disables
  shadow maps, retains HDR lighting/photographic sky, and the gameplay
  controller renders a baked vehicle contact patch. Software-rendered
  test GPUs use a reduced 512-pixel-wide source for PMREM processing.

## Why no full-screen bloom/SSAO/SSR?

The game uses actual surface/material detail and real image lighting
instead of screen-wide effects to conceal sparse geometry. Several
screen-space effects were evaluated: GTAO/SSAO require depth/normal or
secondary geometry passes; SSR is incomplete for offscreen sky and
objects; bloom obscures fine snow detail; FXAA adds post-processing
and may blur textured roads. These have real GPU costs and can
produce artifacts. Native antialiasing or spatial sampling, filtered
real IBL, high-quality AO-bearing assets, near shadows and good
lighting make a more reliable WebGL2 driving experience. No fixed frame
rate or full desktop AAA photorealism is promised on every device.

## Sources

- [Aristea Wreck (Pure Sky)](https://polyhaven.com/a/aristea_wreck_puresky)
  — Greg Zaal / Jarod Guest, CC0.
- [Snow Field 2 (Pure Sky)](https://polyhaven.com/a/snow_field_2_puresky)
  — Sergej Majboroda / Jarod Guest, CC0.
- [Poly Haven asset license](https://polyhaven.com/license).
  See `cinematic/LICENSE.txt` for original download URLs and conversions.
- [Three.js HDRLoader](https://threejs.org/docs/pages/HDRLoader.html)
- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html)
- [Color management](https://threejs.org/manual/pages/color-management.html)
- [MeshPhysicalMaterial](https://threejs.org/docs/pages/MeshPhysicalMaterial.html)
- [PMREMGenerator](https://threejs.org/docs/pages/PMREMGenerator.html)
- [DirectionalLight](https://threejs.org/docs/pages/DirectionalLight.html)
- [Shadows](https://threejs.org/manual/pages/shadows.html)
- [Fog](https://threejs.org/manual/pages/fog.html)

The rig is compatible with installed Three.js r187; the obsolete
PCFSoftShadowMap option is not used.

## V2.1 scene budgeting

The v2.1 runtime preserves the authored mission, lighting and close-range
geometry while reducing the rendering workload as the camera travels along
the route:

- Static opaque scenery is merged by compatible material/draw state into
  bounded 96 m tiles. World transforms, normals and UVs are preserved.
  The rover, terrain, gates, dynamic transfer props, instancing, transparent
  objects, and incompatible meshes remain independent.
- Forest and stone instances are organized in 420 × 210 m spatial cells.
  Each forest cell reuses its transform/color arrays and real twig atlas
  across three vegetation geometries. Camera-distance hysteresis prevents
  unnecessary switching; high quality retains detailed silhouettes further
  away. Only local eligible cells cast shadows.
- Controlled, matched WebGL2 software-rendered views measured 652 → 465
  draw calls and 958,876 → 690,700 submitted triangles near the spawn,
  and 203 → 176 draw calls and 807,093 → 508,133 submitted triangles near
  the crew pickup. Central rover/road pixels were unchanged in both test
  views. These scene counters are not a hardware frame-rate guarantee.

The techniques are informed by these official references:

- [Three.js — Optimize Lots of Objects](https://threejs.org/manual/pages/optimize-lots-of-objects.html)
- [Three.js — LOD and hysteresis](https://threejs.org/docs/pages/LOD.html)
- [Three.js — WebGLRenderer statistics](https://threejs.org/docs/pages/WebGLRenderer)
- [Unity 6 — StaticBatchingUtility](https://docs.unity3d.com/6000.0/Documentation/ScriptReference/StaticBatchingUtility.html)
- [Unity 6 — LOD Group](https://docs.unity3d.com/6000.0/Documentation/Manual/class-LODGroup.html)
- [Unreal Engine — Instanced Static Mesh](https://dev.epicgames.com/documentation/unreal-engine/instanced-static-mesh-component-in-unreal-engine)
- [Unreal Engine — World Partition HLOD](https://dev.epicgames.com/documentation/unreal-engine/world-partition-hierarchical-level-of-detail-in-unreal-engine)

This is ordinary WebGL2-compatible geometry optimization, not an invocation
of Unity/Unreal proprietary runtime features or a claim of Nanite-equivalent
rendering.
