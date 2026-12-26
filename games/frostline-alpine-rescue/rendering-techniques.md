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
