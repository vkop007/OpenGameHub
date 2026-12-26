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

## 2.2 — Terrain contact and winter tread traces

- A small mipmapped single-channel `DataTexture` estimates static sky accessibility from actual tree, rock and grounded architecture footprints. The world-space sample is applied in the terrain's standard PBR AO shader path to indirect diffuse and indirect specular only; the sun and its moving directional shadow map remain unchanged. No depth texture, ray-tracing, full-screen ambient occlusion pass or added opaque draw call. Overlap takes the minimum accessibility instead of accumulating black. Desktop texture 1024×2048 R8 (~2.67 MiB full-mip payload estimate), coarse-pointer/small screens 512×1024 (~0.67 MiB). Volatile crew/supply groups are excluded. This is analytic approximation, not baked path-traced AO.
- Actual rear-axle centers follow the fixed-step vehicle position and yaw. Local spatial triangle projection uses the rendered terrain grid plus road/plow-bank strips; the physics height stays unchanged. The two tracks share a fixed circular dynamic vertex/index buffer (720 segment pairs desktop, 480 mobile; 316.8/211.2 KB attribute+index arrays). An original repeating tread mask distinguishes wet packed-road marks and stronger compacted snow marks, with a PBR receive-shadow material, distance-based spacing, bounded mark lifetime (68/30 simulation seconds), weather-dependent fade, and no streak on a recovery teleport. It adds at most one active draw call and 2,880 triangles (1,920 on mobile) regardless of drive duration. Marks are cosmetic only; no false terrain deformation or extra collision geometry.
- Controlled real WebGL A/B at 384×216 Low and 640×360 Medium on Chromium SwiftShader found terrain AO added no calls/triangles: spawn 465 calls / 690,700 triangles; crew 176 / 508,133. A controlled 54-pair trace added 1 call and 216 triangles. At 960×540 or on a Mac M4 real GPU timings can differ; software rendering submission/synchronization was noisy, not a hardware FPS claim.

Official references: [Three.js MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html), [DataTexture](https://threejs.org/docs/pages/DataTexture.html), [BufferAttribute](https://threejs.org/docs/pages/BufferAttribute.html), [DecalGeometry](https://threejs.org/docs/pages/DecalGeometry.html), [Unity baked ambient occlusion](https://docs.unity3d.com/Manual/LightingBakedAmbientOcclusion.html), [Unreal contact shadows](https://dev.epicgames.com/documentation/unreal-engine/contact-shadows-in-unreal-engine), [Unreal decal materials](https://dev.epicgames.com/documentation/unreal-engine/decal-materials-in-unreal-engine). Frostline uses its own inexpensive static contact field and bounded tire ribbon geometry, not those engines' exact implementations.

## 2.3 — Credited hero environment and animated rescue crew

- Six local openly licensed model files: Poly Haven Boulder 01, Rock Face 01, Concrete Road Barrier 02, Medical Box and Utility Box 01, plus Tevy Hiker v1 LOD1. Exact source pages/publisher/creator and verified CDN/API file sizes/hashes in `premium-assets/CREDITS.md`, `PROVENANCE.json`, `HIKER-PROVENANCE.json`. Rock/cliff/barrier each have shared texture/material hero/medium geometry in a single packed GLB; desktop 1K PBR texture detail, compact/coarse-pointer devices downscale to 512. The hiker uses one 8,999-triangle skinned source mesh and embedded compressed 1024/512/256 KTX2 maps; two clones reuse geometry/material/texture while independently animating idle, look-around and intermittent wave using local existing Basis/Meshopt decoder files. Animation mixers update only active, near, visible rescue objective characters (paused and completed pickup do not animate).
- A limited selection of actual large roadside boulders and carefully clear rock-face outcrops gain scan detail. Snow cap shader blends scanned normal/albedo with existing snow map according to the real world-space upward-facing surface, micro-noise and roughness; preserves directional/light/shadows and has no extra screen pass. Far rock-face backs are culled when viewer is outside their authored road-facing angle. Original coarse procedural rock instance cells retain their full matrices and compact only the locally substituted scan instances, so distant fallback tiles do not all add draw calls. Three authored launch shoulder boulders establish close scenery. Only one LOD draws per placement, with distance/quality hysteresis. No new drivable obstacles or route/collider changes.
- Scene-specific rescue details: scanned medical cases atop real supplies at transfer points, repeated cases and relay utility cabinets drawn as local shared instances, scanned barriers replace selected existing hazard-cluster shapes. Support vehicles near crew and base use the real existing CC0 coachwork/texture geometry, distinct weathered paint and static amber beacons mounted to actual model roof dimensions, without extra atlas copies. Detailed footwear/coats, layered backpacks and cold-weather goggles on fallback alpine workers. Hiker/support placement follows rendered terrain height; close hiker and coachwork shadow caster receive physically coherent grounding. Existing mission crew/cargo visibility and collider updates remain unchanged.

Official Three.js references [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html), [SkeletonUtils](https://threejs.org/docs/pages/SkeletonUtils.html), [AnimationMixer](https://threejs.org/docs/pages/AnimationMixer.html), [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html), [LOD](https://threejs.org/docs/pages/LOD.html). Poly Haven asset license https://polyhaven.com/license and Tevy exact model https://tevy.dev/models/hiker. Selective local asset substitution and quality-specific LOD limit far rendering; actual SwiftShader comparison measures draw calls and triangles, not a hardware FPS claim.

## 2.4 — Measured geological skyline, exact authored course

- Official public-domain USGS 3DEP bare-earth elevation raster from the San Juan Mountains at 11.3957m sample spacing, 720×800 height samples, normalized little-endian 16-bit CPU heightfield (~1.152 MB binary, ~0.019 m source quantization). Exact original export URL, source checksum, map tags, packed checksum and attribution in `terrain-assets/CREDITS.md` / manifest. The real relief is rotated and horizontally/vertically adapted into a **fictional** world, not a geographic match to an actual road/location. A softly filtered local valley reference removes the source absolute elevation grade from the designed fictional valley.
- Original terrain preserved exactly within 135m of the authored road centerline, with true truncated route segment distance smoothstep blend to390m; no discontinuity from the old near-cell spatial sentinel. Same existing irregular terrain mesh resolution/normals/materials, no additional GPU height texture, shadows or post-processing. Runtime samples local R16 on CPU during scenery generation; optional malformed/unavailable data fallback uses original terrain. Near geometry, height and physics unchanged; baseline deterministic near scenery placements preserved and only implausible distant trees/rocks pruned as real slopes/elevations rise.
- CPU dense validation 8,970 protected height samples exact zero difference, dimensional route/checkpoint equality and 3,319 near instance positions identical hash, all five cliff coordinates unchanged. Actual two profiles deterministic route simulations retain all six stages and successful crew/cargo delivery with identical prior Gold/time/100 condition. Source relief shape changed significantly far away, natural mountain slope p95 lower than artificial domes.

References: official [USGS 3DEP](https://www.usgs.gov/3dep-product-news), [USGS 3DEP bare-earth DEM service](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer), [Unity working with heightmaps](https://docs.unity3d.com/Manual/terrain-Heightmaps.html), [Unreal Engine 5.9 Landscape Technical Guide](https://dev.epicgames.com/documentation/unreal-engine/landscape-technical-guide-in-unreal-engine), [Unreal heightmap import/export](https://dev.epicgames.com/documentation/unreal-engine/importing-and-exporting-landscape-heightmaps-in-unreal-engine), [Three.js BufferGeometry](https://threejs.org/docs/pages/BufferGeometry.html). We use compact CPU-adapted height data and existing indexed mesh, not UE Landscape streaming or Nanite.

## 2.5 — Local winter surface response and measured macro-normal correction

Road PBR uses existing photographic asphalt/churn/shoulder textures and existing world-space track/noise values. Standard profile damp exposed tracks; Whiteout adds powder coverage with stronger localized ice-sector glaze matched to existing mission sector bounds. Film darkens linear base color, lowers roughness, reduces local normal perturbation so actual HDR environment reflection responds. No metallic fake water, no geometry change, no new texture or pass, no change to traction/speed/mission balance. Optional effect control for actual matched testing.

Real geological slope correction derived offline from credited USGS R16 field: compute exact existing indexed terrain mesh smooth vertex normals, then bilinear terrain world coordinates and barycentric interpolate those normals; estimate fine height derivatives ±5.7m and encode only signed slopes omitted by the coarse rendered normal. Compact 512×672 RG8 688,128B, ~917,504B full-mip payload estimate; compact devices average to half resolution. 128 exactly neutral per channel, guard neutral≤188m from course and smooth fade to345m, preserve foreground. Shader samples one conditional map on Medium/High, footprint-fades coarse distant detail, adjusts terrain material slope/mix, rotates existing detailed PBR normal from base geometric frame to corrected macro frame by shortest arc, retaining authored normal-map microdetail. Low skips correction/uses measured Snow02 mean roughness .80236 instead of extra snow roughness texture fetch; authored rock/asphalt/churn normals and roughness retained. No extra shadow, draw, displacement or fullscreen pass.

Offline native coarse angular error to true high-resolution DEM derivative p95 15.66°→0.69° full correction after slope clipping, before 8-bit quantization; conservative runtime strength .62 Medium/.90 High. Independent held-out 5,000-point analysis confirms bilinear encoded residual error lower than original: source-scale derivative p95 14.15°→3.34° full,3.33° at85%; no protected sample leak. These are CPU geometry/normal errors, not FPS or visual claim; real WebGL A/B required. `terrain-assets/geology-normal.json` exact SHA/metrics and `source/scripts/build-geology-normal.mjs` reproducible from local public-domain elevation metadata.

Three.js [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html), [DataTexture](https://threejs.org/docs/pages/DataTexture.html), [BufferGeometry](https://threejs.org/docs/pages/BufferGeometry.html). Unreal 5.9 [Physically Based Materials](https://dev.epicgames.com/documentation/unreal-engine/physically-based-materials-in-unreal-engine), [Landscape Overview](https://dev.epicgames.com/documentation/unreal-engine/landscape-overview) discusses high-resolution per-pixel terrain normal data independent of coarser geometry. Unity PBR material normal/smoothness practice; catalog material research exact independent r187 measured Snow02 roughness mean near image error MAE .0096/255, p95 0 in controlled lab, not an actual hardware FPS benchmark. Frostline uses its own conditional local material method, not full wet-material simulation or Unreal Landscape renderer.

## V2.6 scene interaction and sound

The two existing rigged hikers and a newly licensed Tevy Race Marshal
share the existing local Meshopt/KTX2 loading pipeline. Independent
skeleton clones reuse geometry and textures, and nearby AnimationMixers
crossfade idle, wave and walk clips. The original mission state remains
authoritative: shoulder staging begins only when the correct objective is
approached, and the real stopped-vehicle hold triggers side-door/rear
handoff targets. Visual actor positions are projected to the rendered
terrain, not separately simulated collision bodies. The technician's
medical case follows the real hand bone after animation evaluation.
A bounded completion handoff window, distance-limited animation, original
legacy-figure fallback, and gentle chase-look focus avoid another render
pass or changes to driving/mission rules. The source SUV is not a modeled
opening-door interior, so transfer is visual approach/handoff rather
than a full door-opening or boarding animation.

The engine and terrain effects are fully original procedural Web Audio:
seven persistent sources (a harmonic engine, subharmonic, turbo tone and
four deterministic filtered noise buffers), smoothed parameter changes,
a virtual gear/RPM mapping for pitch only, and bounded short mission
cues. Road, snow, ice slip and Whiteout wind follow actual vehicle
inputs/route conditions. No additional audio downloads, copyrighted
recordings, or music. The motion bus fades on pause/title, and mute
controls the master bus. Art sources and exact credit/license records
are bundled locally.

References:

- [Three.js game animation and cloned skeletons](https://threejs.org/manual/pages/game.html)
- [Three.js AnimationAction](https://threejs.org/docs/pages/AnimationAction.html)
- [Three.js AnimationMixer](https://threejs.org/docs/pages/AnimationMixer.html)
- [Unity animation blend trees](https://docs.unity3d.com/6000.0/Documentation/Manual/class-BlendTree.html)
- [Unreal Engine locomotion-based blending](https://dev.epicgames.com/documentation/unreal-engine/locomotion-based-blending-in-unreal-engine)
- [Web Audio parameter automation](https://developer.mozilla.org/en-US/docs/Web/API/AudioParam/setTargetAtTime)
- [Web Audio OfflineAudioContext](https://developer.mozilla.org/en-US/docs/Web/API/OfflineAudioContext)
- [Tevy Race Marshal, CC0](https://tevy.dev/models/race-marshal)

## V2.8 Nightfall Dispatch and authentic site materials

Independent from the unmerged cockpit experiment, this candidate starts
from the verified v2.6 game and adds a third complete mission profile:
270 s / stationary 4 s transfers / 44 km/h ice sector / intermediate cold
grip. Existing Standard and Whiteout rules, the real route and mission
mechanics remain unchanged.

The third natural CC0 sky-only dusk photographic survey (Poly Haven
Qwantani Dusk 1, Greg Zaal and Jarod Guest) is locally bundled as exact
original 1K HDR and matching derived 2048×1024 display JPEG. Its actual
FloatType source luminance peak is about 4.03, mean .801, so no concentrated
photometric moon/sun disk overflow. This is an actual dusk sky, not a
winter location photograph. Existing alpine terrain supplies the landscape.
Directional horizon colors measured from 16 azimuth bins, softly matched
sky light/directional/fog and restrained exposure maintain a real
low-contrast dusk mood without unplayable black surfaces. Separate
day-profile values restore exactly on selection. Native inverse-square
headlights at the actual SUV lamp positions provide two broad road
beams during Nightfall; the original single day beam restores exactly,
and Medium/High use a small original 64² soft beam texture with upper
and near-ground cutoff. Low uses native falloff, no cookie texture sample.
The beam values are art settings, not measured vehicle photometry.
Catalog's actual independent low-light renders exposed overly harsh
foreground pools at a brighter initial setting; this candidate starts
with restrained 900cd-scale lamps and further soft cutoff (actual game
visuals still required). One reusable nearest real station lamp provides
local warm cues with distance fade, no extra per-light shadow maps,
no always-on extra lights on daytime profiles. Existing road markings
and route gates remain readable; no forced unproven retroreflector shader.

Site art: Exact CC0 Beam Wall 01 and Grey Roof Tiles 02 photographs from
Rob Tuytel are local 1K PBR textures on authored station geometry.
Mobile asset path resizes to 512 where appropriate. Six modeled thin
irregular roof snow patches reveal believable weathered slate at wind-
scoured eaves; source wall scale, window mullions and lamp fixtures
provide tangible detail. Original route, terrain height, near natural
instances and gameplay collider invariants unchanged. No claim to
photogrammetric building geometry. Actual local asset provenance records
in cinematic and world-assets/site.

Sources:
- https://threejs.org/docs/pages/HDRLoader.html
- https://threejs.org/docs/pages/SpotLight.html
- https://threejs.org/docs/pages/FogExp2.html
- https://threejs.org/docs/pages/MeshStandardMaterial.html
- https://polyhaven.com/a/qwantani_dusk_1_puresky
- https://polyhaven.com/a/beam_wall_01
- https://polyhaven.com/a/grey_roof_tiles_02

## 2.12 — exact world roughness G channel logical texture memory reduction

Only eight exact pinned existing opaque unprofiled orientation1 RGB WebP 1024² world roughness maps are eligible (specific local SHA-256 source whitelist, static tests check no ICCP/EXIF/ALPH). Three r187 MeshStandardMaterial and exact existing terrain/road custom shaders sample roughness G only. Before first GPU use, copy unchanged actual decoded opaque G from local Canvas to R0/G RGFormat/UnsignedByte DataTexture, manual row flip to match original DOM image upload; texture flipY=false, same UV transform, RepeatWrapping, anisotropic/trilinear mip filtering and complete mip chain, NoColorSpace, exact source resolution. Stock WebGL2 chooses native RG8 from RG/UnsignedByte (Three r187 WebGLTextures.js). No new image/wire file, no downsampling, no material/sample/pass/draw change. Site beam rough ICC, site slate ARM, any other map/color/normal/vehicle/rig untouched. Exact original fallback if unsupported id/size/format/alpha/sampler or Canvas pixel read failure. pbr texture clones share same source. Local actual decoded CPU 8,388,608 samples exactly match packed G placement, all 8 maps. Logical full normal RGBA8 mip storage estimate5,592,404B→2,796,202B each (total saved22,369,616B, 21.33MiB): not measured live VRAM or hardware performance. Actual browser-native texture allocation/roughness sample and stock PBR readbacks plus genuine gameplay regression required. No extra network or external asset. Source official docs https://threejs.org/docs/pages/MeshStandardMaterial.html (roughness G channel), https://threejs.org/docs/pages/Texture.html and https://threejs.org/docs/pages/DataTexture.html .

## Strict drawing-buffer pixel budget (2.13)

The pure `chooseFrostlineBacking` computes integer physical extents using the exact Three r187 native floor behavior. It preserves the previous rounded DPR if its actual extents respect the tier budget and native viewport/renderbuffer/texture axis caps, otherwise computes a safe exact ratio. `applyFrostlineBacking` avoids stale-ratio resizing via `setDrawingBufferSize` and guards the intermediate width-first browser setter allocation with a synchronous 1×1 bridge only when necessary. CSS sizing and camera aspect remain unchanged. See `source/tests/pixel-budget.test.js` for deterministic 3,000-case CPU tests, tier boundaries, manual quality preservation and width-first allocation tracing. No media assets, shaders, shadows, mission settings, UI/input semantics or target quality levels change.


## 2.14 — speed-sensitive rescue approach advisory

The existing loading panel suggests when to prepare and brake on eligible forward, aligned stop/delivery approaches, based on the actual signed rover/velocity speed, current game grip, profile, integrity and local terrain grade. The estimate uses the fixed-step longitudinal movement model and a nominal 0.55 s reaction delay, without predicting collisions or steering. A same-objective held brake cue can persist while slowing, but clears when released, wrong-way, off-route, paused, recovered, restarted or within the original near-zone panel. No auto-control, physics/route/mission/scoring/transfer-rule or asset change. The actual marked zone, motion and complete transfer hold remain authoritative. Text is explicit and the same existing compact panel is retained, with polite limited-status announcement. This is in-game assistance, not real driving guidance.


## 2.15 — shared renderer-bound KTX2 boot transcoder

The actual concurrent original rover and rigged crew GLTF consumers use one renderer-bound stock Three r187 KTX2Loader with the same local Basis JS/WASM path, compression capability detection and one-worker policy. Independent ownership leases preserve the ordinary concurrent static asset load and each GLTF fallback/error path; the stock worker is disposed only when all consumer leases and outstanding parse/load callbacks settle. Released consumers cannot start additional work, and an uninitialized loader never decrements the stock r187 initialization counter. All original compressed source image bytes, Meshopt geometry, texture format selection, and assets remain unchanged. Controlled actual stock CPU decoding compared all eight source embedded KTX2 images and every mip byte under two capability sets; this is not a measured native GPU memory or FPS claim. Gameplay source, objective rules and visible art are unchanged.


## 2.16 — human-scale rescue route wayfinding and access openings

Six original authored overhead frames are replaced by grounded human-scale PBR direction boards (2.52 × 1.20 m), sharing a single original locally generated text/arrow atlas, and fourteen small actual marker posts. Board placement precedes the existing ordered objective markers, outside the unchanged road corridor. The original crew and supply loading areas gain two practical openings made solely by tapering the height of the existing snow berm geometry on the appropriate shoulder, with no secondary overlay, added transparent sheet, material or texture sample. Existing local credited snow material is retained, including the exact eight-map RG8 packing policy. No new physical light, collision or road/terrain/mission rule change. Original practical HUD guidance and actual transfer hold remain primary; tiny distant sign text is not guaranteed readable in compact viewports.

## 2.18 — one authentic parked winter scout

Pinned Tevy CC0 Snowmobile v1 LOD1: original 1,078,528-byte GLB, original embedded Basis KTX2 material maps and Meshopt; exact authored static pose, six merged same-material meshes (17 source primitives, 10,778 indexed triangles), disabled parked transmission and lamp/screen emission. Source-local one shared renderer-bound Basis lease covers rover, crew and scout, no additional worker/decoder. Same exact crew site center and original route, actual measured 1.77m localized conservative circular collision envelope, original 2.4m van fallback unchanged. No new light, mission rule, interaction or external request.

## 2.19 — truthful road-follow HUD guidance

Use actual nearest road progress and a short 22m source route lookahead; return toward actual road when off-route, guide back after overshoot, direct to existing nearby objective only when true radial and along-route distance agree; suppress arrow inside the original 14m stop zone. True objective distance, existing early C14 brake/hold, mission/scoring/physics/records untouched. No automatic control or game input change. Compact cue inline in objective data row without adding vertical height or showing hidden GPS.

## 2.20 — road-to-plow-bank material continuity

Exact original snow_02 source maps and existing road clean shoulder lookup; align to actual bank ribbon UV (1×2 repeat, distance/10), transition final .85m to white undriven snow at physical 7.2m join, verified Snow02 mean roughness .80236 and gentle normal amplitude/metalness fade. Original central lane, weather wetness/ice/powder computations, shader texture fetch count, source geometry, road surface/traction/mission unchanged. No extra textures/samplers/geometry. Actual native visual acceptance must compare the source material scalar0/1 at the same pose/profile; logical sampling proof is not a measured hardware performance claim.

## 2.21 — optional genuine source cockpit camera

Player-only rigid driver eye (.32,1.60,-.31), 72-degree vertical FOV and .095 near plane in the original credited CC0 Tevy SUV; immediate .42 exterior lens and original materials/steering wheel restored when leaving. Real source glass uses thin one-pass tint (no transmission target); source paint backface and cabin trim get a charcoal liner and derivative-faded original shader grain without another texture lookup. The actual 288-vertex/264-triangle source screen swaps to projected UVs and a locally generated 1024×160 CanvasTexture while active; actual rounded signed speed/gear, mission checkpoint and condition update only on changed signature. Console information rows are placed in the upper left of the actual source display, where the nominal driver sightline and existing desktop HUD leave room; raw geometry plus CPU glyph bounds inform the layout, not a guarantee of all-angle or native readability. One emissive sample, no added overlay or physical geometry or network asset. Optional unavailable real source or 2D context retains original chase/hood; original drive, route, transfer and scoring unchanged. Logical atlas/mip and CPU geometry/label measurements are not hardware VRAM or frame-rate evidence.
