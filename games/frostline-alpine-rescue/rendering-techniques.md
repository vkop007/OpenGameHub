# Frostline rendering direction

Frostline uses browser-realistic rendering choices rather than costly
desktop-only AAA techniques. All lighting/reflections are generated locally;
there are no remote textures, licensed game assets or runtime asset services.

## What is implemented in the cinematic rig

- **Linear color and cinematic exposure.** Materials are shaded in the
  working linear color space, then ACES filmic tone mapping and sRGB output
  retain color in warm highlights without hard clipping.
- **Physically based materials and indirect reflections.** A small original
  half-float equirectangular HDR environment models an alpine sky, snowy
  ground and warm sun lobe. Three.js prefilters this for its physical materials
  (including vehicle paint, metal, and glass). A hemispherical fill light
  provides a non-HDR fallback on contexts lacking suitable render targets.
- **Golden-hour directional lighting and atmospheric perspective.** One
  shadow-casting sun follows the same direction as the procedural sky. A
  cool hemisphere plus soft blue-gray exponential distance fog separates
  the near terrain from mountain silhouettes.
- **Stable local shadows.** The directional light's orthographic shadow
  bounds follow the rover and snap in light-space to a texel grid. This
  preserves useful shadow resolution around the active gameplay area
  without spending a large shadow map on distant terrain.
- **Adaptive GPU cost.** High uses 2048² PCF shadows and up to 1.5 DPR;
  medium uses a 1024² local shadow map with a 30 Hz update target and up to
  1.05 DPR; low uses non-shadowed direct light and up to 0.8 DPR. Pixel-area
  budgets reduce DPR further on large displays. Material shading and fog
  stay consistent across all tiers. The game controller may select a tier
  automatically based on measured frame time.

## Why not use several full-screen effects?

This design prioritizes a responsive driving game. Spatially varying fog,
warm/cool PBR light, resolution scaling / supersampling and careful art direction are
preferable to heavy screen-space ambient occlusion, ray tracing, volumetric
raymarching or multi-pass bloom in a sandboxed browser iframe. Such effects
can be considered in future work after measuring GPU performance. The
vehicle/world use geometry/material detail to provide visual depth.
No particular frame rate or true photorealism is guaranteed; device and
browser GPU capability matter.

## Official Three.js resources

Verified against installed Three.js r187. In particular, r187's
`WebGLShadowMap` maps the removed `PCFSoftShadowMap` option to
`PCFShadowMap`, so Frostline uses the supported option directly.

- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html)
- [Color management](https://threejs.org/manual/pages/color-management.html)
- [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html)
- [PMREMGenerator](https://threejs.org/docs/pages/PMREMGenerator.html)
- [DirectionalLight](https://threejs.org/docs/pages/DirectionalLight.html)
- [Shadows](https://threejs.org/manual/pages/shadows.html)
- [Fog](https://threejs.org/manual/pages/fog.html)
