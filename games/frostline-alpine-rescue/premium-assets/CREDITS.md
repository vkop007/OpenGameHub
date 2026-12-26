# Premium alpine scenery assets — CC0 1.0

Local, offline models from [Poly Haven](https://polyhaven.com/), each source released under the [Poly Haven CC0 license](https://polyhaven.com/license) / [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/legalcode). Original human-created assets are individually sourced and credited here; this is not an affiliation or endorsement. No external runtime requests.

| Asset | Original artist | Exact source page | Local modification |
|---|---|---|---|
| Boulder 01 | Rico Cilliers | https://polyhaven.com/a/boulder_01 | Geometry welded/decimated into 8,500/2,200-triangle LODs, one shared 1K PBR texture set; original snow shading |
| Rock Face 01 | Dario Barresi | https://polyhaven.com/a/rock_face_01 | Geometry decimated into 9,500/2,600-triangle LODs, shared texture material; original snow coating and route placement |
| Concrete Road Barrier 02 | Amal Kumar | https://polyhaven.com/a/concrete_road_barrier_02 | 3,800/1,000-triangle LODs, shared original 1K PBR texture set, snow dusting |
| Medical Box | Ulan Cabanilla | https://polyhaven.com/a/medical_box | Complete 3,718-triangle source model, repacked into one GLB and reuses one texture set; placed as actual first-aid cargo |
| Utility Box 01 | James Ray Cock | https://polyhaven.com/a/utility_box_01 | Complete 4,404-triangle source model, repacked into one GLB and reuses one texture set; relay/utility landmark props |

Original full 1K glTF downloads were MD5/byte-verified from official API `https://api.polyhaven.com/files/<id>` and official `dl.polyhaven.org` CDN. See PROVENANCE.json for exact source links and checksums, packed SHA-256, geometry and texture comparison metrics. Offline Blender decimation and local GLB repacking; JPEG quality93/no chroma subsampling, same 1K dimensions. Three.js runtime downscales these maps only for compact/coarse-pointer devices. The game never fetches the Poly Haven website, API or CDN at runtime. Runtime chooses one authored LOD at a time. Additional vehicle support assets are derived from the existing CC0 model credited in `../vehicle/CREDITS.md`; source model and textures are not duplicated.

## Rigged stranded hikers

[Tevy Hiker v1, LOD1](https://tevy.dev/models/hiker) — publisher Tevy, released CC0 1.0 (asset header: `CC0 1.0, https://tevy.dev`). Exact official [download](https://tevy.dev/models/hiker/v1/lod1.glb), original 614,708 bytes; SHA-256 `bbf5f07bf23991a967cd29ef6c692d852047f1fc0d6860f689108e8e485b2f6e`. Actual local GLB has 8,999 indexed triangles, one skinned mesh/material, 55 skin joint nodes, four authored clips (`idle`, `look_around`, `walk`, `wave`), three embedded KTX2 PBR textures (1024/512/256). All resources are embedded; no third-party runtime service. Two independent skeleton clones share the same geometry/texture atlas; in-scene positioning, scaling, idle and occasional wave sequencing by OpenGameHub. The existing local Basis/Meshopt decoders and their notices are in `../vehicle/`. `HIKER-PROVENANCE.json` records exact downloaded file/clip/texture metadata and checksums. No unverified personal likeness or game rip.

## Rigged supply technician / base worker

[Tevy Race Marshal v1, LOD1](https://tevy.dev/models/race-marshal) — publisher Tevy, CC0 1.0. Exact official [download](https://tevy.dev/models/race-marshal/v1/lod1.glb), 655,812 bytes; SHA-256 `844addc791fb60999523231d4680fa931ac0efa7df8c92a84aad5ac3be677fdc`. Actual model has 9,000 indexed triangles, 55 skin joints, authored idle/look-around/walk/wave clips and embedded KTX2/Meshopt. `MARSHAL-PROVENANCE.json` has exact official source/license/checksums and clip/texture records. The generic orange safety-clothed figure is staged as an original fictional alpine supply technician/base worker, not racing-game branding. Independent skeletons share the same local source atlas and geometry, existing Basis/Meshopt notices in `../vehicle/`. Source clips and real hand bone help animate an actual CC0 medical case during a timed game objective; source asset does not include our game interaction, role, movement or mission logic. No copied proprietary game characters or audio/music.
