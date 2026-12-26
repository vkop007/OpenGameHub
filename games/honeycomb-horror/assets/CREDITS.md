# Asset Credits

All assets below are CC0 (Public Domain) from [Poly Haven](https://polyhaven.com/), downloaded via the official Poly Haven API.

| Asset ID | Type | License | Source Page | Downloaded Date | Notes |
|---|---|---|---|---|---|
| dikhololo_night | HDRI | CC0 | https://polyhaven.com/a/dikhololo_night | 2026-11-23 | Clear natural night sky HDRI for moonlight & reflections |
| castle_brick_07 | PBR Texture | CC0 | https://polyhaven.com/a/castle_brick_07 | 2026-11-23 | Weathered dark stone/brick walls for hexagonal rooms |
| cobblestone_05 | PBR Texture | CC0 | https://polyhaven.com/a/cobblestone_05 | 2026-11-23 | Dirty dungeon stone floor tiles |
| brown_mud_leaves_01 | PBR Texture | CC0 | https://polyhaven.com/a/brown_mud_leaves_01 | 2026-11-23 | Dark forest floor mud and fallen leaves |
| metal_plate | PBR Texture | CC0 | https://polyhaven.com/a/metal_plate | 2026-11-23 | Weathered heavy metal plating for hexagonal room doors |
| fir_tree_01 | 3D Model (glTF) | CC0 | https://polyhaven.com/a/fir_tree_01 | 2026-11-23 | Primary tall conifer for dense surrounding night forest |
| fir_sapling_medium | 3D Model (glTF) | CC0 | https://polyhaven.com/a/fir_sapling_medium | 2026-11-23 | Mid-height fir sapling for forest understory density |
| dead_tree_trunk | 3D Model (glTF) | CC0 | https://polyhaven.com/a/dead_tree_trunk | 2026-11-23 | Fallen dead tree trunk for eerie forest floor detail |
| boulder_01 | 3D Model (glTF) | CC0 | https://polyhaven.com/a/boulder_01 | 2026-11-23 | Natural forest boulder near maze perimeter & entrance |
| Lantern_01 | 3D Model (glTF) | CC0 | https://polyhaven.com/a/Lantern_01 | 2026-11-23 | Weathered lantern prop at maze entrance & landmarks |
| Barrel_01 | 3D Model (glTF) | CC0 | https://polyhaven.com/a/Barrel_01 | 2026-11-23 | Old barrel prop scattered in maze rooms |

## Inherited local door sound effect (verified 26 Dec 2026)

- **Old Wooden Door Creaking 42** — SFXMint, [asset page](https://sfxmint.com/sounds/door-creak-42), [CC0 1.0 license](https://sfxmint.com/license). Original shipped file: `audio/sfxmint-door-creak-42.wav`. Official page embedded WAV metadata and local file both report **176,478 bytes, 1,000 ms, 44,100 Hz, SHA-256 `c7db4a51db6f102d61a25bb23f9e65ff544b3d467b6cf2e53e95c46a20738b1d`**, exact hash match. The file is an existing CC0 foley effect, unchanged; no external audio fetch or new music is used at runtime.

## Cycle 3: authentic room dressing (verified 26 Dec 2026)

- **Industrial Pipe Lamp** — Mateusz Sadek, [Poly Haven source](https://polyhaven.com/a/industrial_pipe_lamp), [CC0](https://polyhaven.com/license). Original 1K glTF, bin, author diffuse/normal/ARM/emission maps (2,408,199 bytes; 8,626 indexed triangles). Exact official Poly Haven API MD5/SHA-256 verified before copying; runtime-local only.
- **Utility Box 01** — James Ray Cock, [Poly Haven source](https://polyhaven.com/a/utility_box_01), [CC0](https://polyhaven.com/license). Original 1K glTF, bin and author diffuse/normal/ARM maps (1,977,061 bytes; 4,404 indexed triangles). Exact official Poly Haven API file hashes verified; runtime-local only.
- Wall signs, shelf/metal conduit geometry, mounting and lighting are original project procedural elements. No external runtime requests or new audio.

## Cycle 6: medical station and lossless texture transport

- **Medical Box** — Ulan Cabanilla, [Poly Haven source](https://polyhaven.com/a/medical_box), [CC0](https://polyhaven.com/license). Original authored 1K glTF/bin/diffuse/normal/ARM package (1,975,384 bytes; 3,718 indexed triangles), complete official API MD5/SHA-256 verified. The game mounts the portable case upright using a scene transform; original mesh and PBR maps are untouched. No external runtime requests.
- All 41 pre-existing JPEG maps were losslessly entropy-optimized in the coefficient domain with official Debian jpegtran 2.1.5. Pixel-exact decoded data, quantization tables, dimensions, metadata (including ICC/EXIF) and exact Chromium RGBA decoding verified; original licensors and sources unchanged. Saved 2,297,981 bytes of local transfer data (9.0% of original JPEG payload), not a GPU-memory or hardware FPS claim. Per-file original/current SHA-256 and sizes in JPEG_OPTIMIZATION.json.
- Mounting hardware, worn station label, gameplay interaction and restrained synthesized latch cue are original project elements; no added music or remote sound.

## Cycle 7: physically mounted route placards

- All warning/entry/exit placard lettering, industrial plate geometry, painted wear and screw detail are original project-created procedural art. Existing CC0 metal texture is reused, no external source or runtime network. The original Medical Box source textures, mesh and material treatment remain unchanged after the experimental finish was not visually validated.

## Cycle 8: exact local HorrorGirl transport

- The inherited user/project HorrorGirl, CrawlingCreature, Butcher, and Nurse GLB sources and licenses are unchanged. One local gzip transport copy per character expands to every original byte, verified full original SHA-256 before stock local Three.js r170 GLTFLoader.parseAsync. No quantization, mesh reorder, texture modification or animation/skin changes. All other models stay their original raw files; only the four exact packed representations are shipped, reversible from the preserved original lengths/SHA. See GLB_TRANSPORT.json for exact raw/packed fingerprints.
- Native Compression Streams where supported, otherwise local **fflate 0.8.4** [MIT](https://github.com/101arrowz/fflate) Gunzip-only tree-shaken distribution and retained vendor/FFLATE-LICENSE.txt. No remote runtime request.

## Cycle 10: exact local used-channel PBR packing

- Existing four verified opaque unprofiled Poly Haven JPEG PBR sets and all original credited source files remain byte-identical. Runtime option packs only decoded ARM red (actual AO) and independent standalone roughness green (not ARM green) into one shared local RG8 texture for the stock PBR maps, preserving sampler transforms and native shaders. No source texture resize, JPEG re-encode, wire reduction, GPU FPS or hardware memory claim. Original textures remain the fallback when source/sampler/format/Canvas guard fails or packing disabled.

## Cycle 19: authentic weathered exit pier

- **Wood Planks Grey** — Rob Tuytel, [Poly Haven source](https://polyhaven.com/a/wood_planks_grey), [CC0 1.0](https://polyhaven.com/license). Exact original 1K diffuse/OpenGL normal/ARM JPEGs, 540,896 bytes; official API file MD5 and size verified, SHA-256 in PIER_DECK_PROVENANCE.json. Source 1.5m × 1.5m, five plank courses per tile. Native dielectric PBR on the original walkable pier slab, physical 1.5m UV, no re-encode, no new external runtime request. Existing pile/marker/beacon, geometry dimensions, gameplay classification and escape threshold unchanged.
