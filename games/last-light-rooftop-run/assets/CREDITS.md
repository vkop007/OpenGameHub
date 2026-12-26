# Asset Credits — LAST LIGHT: Rooftop Run

Generated: 2026-11-21T12:13:37.088Z

The environment prop models, PBR textures, and HDRI listed below are sourced from [Poly Haven](https://polyhaven.com) under the **CC0 1.0 Universal (Public Domain)** license. The inherited game-specific rigs are documented separately below; they are not represented as verified Poly Haven assets.

| Asset | Type | Author | License | Source |
|---|---|---|---|---|
| Joburg Central Sunset | HDRI | Greg Zaal, Dimitrios Savva | CC0 | https://polyhaven.com/a/sunset_jhbcentral |
| City Night skyline (Shanghai Bund, 2K derived) | HDRI panorama &amp; IBL | Greg Zaal | CC0 | https://polyhaven.com/a/shanghai_bund (see licenses/NIGHT-SKYLINE.md) |
| Overgrown Concrete Pavers (concrete_roof) | PBR Texture | Dimitrios Savva | CC0 | https://polyhaven.com/a/overgrown_concrete_pavers |
| Asphalt 02 (asphalt_roof) | PBR Texture | Rob Tuytel | CC0 | https://polyhaven.com/a/asphalt_02 |
| Corrugated Iron (corrugated_metal) | PBR Texture | Jenelle van Heerden, Dimitrios Savva | CC0 | https://polyhaven.com/a/corrugated_iron |
| Metal Plate (weathered_metal) | PBR Texture | Rob Tuytel | CC0 | https://polyhaven.com/a/metal_plate |
| Planks Brown 10 (wood_planks) | PBR Texture | Rob Tuytel | CC0 | https://polyhaven.com/a/planks_brown_10 |
| Plaster Grey 04 (facade_concrete) | PBR Texture | Rob Tuytel | CC0 | https://polyhaven.com/a/plaster_grey_04 |
| Barrel_01 (prop_barrel) | 3D Model (glTF) | Jorge Camacho | CC0 | https://polyhaven.com/a/Barrel_01 |
| Fern 02 (prop_plant) | 3D Model (glTF) | Rob Tuytel, Rico Cilliers | CC0 | https://polyhaven.com/a/fern_02 |
| Power Box 01 (prop_utility) | 3D Model (glTF) | Rico Cilliers, Yann Kervran | CC0 | https://polyhaven.com/a/power_box_01 |
| Modular Chainlink Fence (prop_barrier) | 3D Model (glTF) | James Ray Cock, Amal Kumar | CC0 | https://polyhaven.com/a/modular_chainlink_fence |
| Facade021B / Facade018A / Facade002 (decorative skyline) | Source-authored PBR material atlases, 512² derived | ambientCG | CC0 | https://ambientcg.com/a/Facade021B · https://ambientcg.com/a/Facade018A · https://ambientcg.com/a/Facade002 |

## Inherited game-specific rigs

- `models/player/fps_arms.glb` — original supplied Blender-exported player arms/animations.
- `models/chaser/hollow_stalker.glb` — original supplied Blender-exported chaser rig/animations.

The original individual source, author, and license for these two GLBs are not specified in the supplied asset manifest, individual credits, or embedded glTF asset metadata. Both files are retained byte-for-byte as supplied in this existing game; no separate CC0 or Poly Haven provenance claim is made for them. Confirm the original provenance before any separate reuse or redistribution.

## Browser interface fonts (v1.1.0)

- **Inter** — The Inter Project Authors (https://github.com/rsms/inter), SIL Open Font License 1.1. Local Latin variable WOFF2 (weights 300–700), served from the original Google Fonts download: https://fonts.gstatic.com/s/inter/v21/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2. License included at `fonts/Inter-OFL.txt`.
- **JetBrains Mono** — The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono), SIL Open Font License 1.1. Local Latin variable WOFF2 (weights 400–700), served from the original Google Fonts download: https://fonts.gstatic.com/s/jetbrainsmono/v24/tDbv2o-flEEny0FZhsfKu5WU4zr3E_BX0PnT8RD8yKwBNntkaToggR7BYRbKPxDcwg.woff2. License included at `fonts/JetBrainsMono-OFL.txt`.

These fonts are unchanged distributor-provided WOFF2 files and no external font service is contacted at runtime. Source license copies: https://github.com/google/fonts/tree/main/ofl/inter and https://github.com/google/fonts/tree/main/ofl/jetbrainsmono.

The original CC0 JPEG texture images were losslessly entropy-optimized in v1.1.0 (retaining DCT coefficients, original dimensions, ICC and EXIF, and identical decoded pixel arrays); their source attribution remains unchanged. Later index-only optimizations to the CC0 fence and utility props and any adopted texture derivations are documented in `licenses/`. The original engine bundle, game-specific rigs and HDRI are retained unchanged.

The optional v1.13.0 native single-channel roughness storage uses the exact unchanged CC0 JPEG files above; see `licenses/ROUGHNESS-RG8-STORAGE.md` for the fixed source hashes, native sampler scope and fallback. No change to the inherited rig or audio provenance claims.

The optional v1.14.0 decorative Fern 02 variant placement retains the exact original CC0 source GLTF/binary/textures and author attribution. See `licenses/FERN-VARIANT-CORRECTNESS.md` for the source closure and native visual-only scope.

### Close rooftop crane lattice (v1.17)
Tevy, **Tower Crane**, v2 LOD2, CC0 1.0 Universal: https://tevy.dev/models/tower-crane . Original source and derivative SHA/pixel provenance in licenses/TOWER-CRANE-PROVENANCE.json. The adapted source mast and lattice are limited to exact native decorative envelopes; source PBR atlas and native counterweight, pivot and route physics retained.
