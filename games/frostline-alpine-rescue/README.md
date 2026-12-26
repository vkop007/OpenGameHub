# FROSTLINE — Alpine Rescue · 2.15

A self-contained Three.js alpine driving and rescue game. A crew is stranded beyond the winter pass, and a relief supply cache needs collecting. Follow the radio relays through the valley, safely load the crew and cargo, and deliver them to the rescue base before the weather window closes.

## Missions

| Mission | Deadline | Transfer hold | Ice sector limit |
|---|---:|---:|---:|
| Mountain Rescue | 5:00 | 3 seconds | 50 km/h |
| Whiteout Response | 3:50 | 5 seconds | 42 km/h |
| Nightfall Dispatch | 4:30 | 4 seconds | 44 km/h |

All three profiles have six sequential objectives: relay contact, crew pickup, supply transfer, avalanche pass, ridge radio relay and delivery at base. The three transfers require a genuinely stationary rover within the loading zone. On relevant forward approaches the loading panel now provides an earlier speed-sensitive brake advisory based on the current game conditions. The cue is optional; it neither applies the brakes nor changes the actual transfer rules. The Whiteout profile reduces visibility and traction. Nightfall Dispatch offers the complete rescue at actual photographic late-dusk lighting, distinct grip and icy limits, with physically placed twin headlamps and warm local station/road cues. Excess speed on ice, fast off-road driving, obstacle impacts and route recovery reduce vehicle condition; running out of time or condition ends the mission.

Successful runs earn time/condition-based scores and Gold, Silver, or Bronze medals. Personal records and successful mission counts are tracked separately per profile for the current game session. No sign-in, localStorage access, or persistent browser permissions are required.

## Controls

- **W / Up:** accelerate; **S / Down:** brake or reverse.
- **A / D / Left / Right:** steer. **Space:** brake and hold at a loading zone.
- **R:** recover onto the safe route (time and condition penalty). **C:** chase/hood camera.
- **P / Esc:** pause. **M:** toggle synthesized engine and weather sound effects.
- Touch driving controls are available on compatible devices. Fullscreen or landscape orientation is more comfortable than a very small embedded frame.

## Technology

- Three.js 0.187.0 and Vite 7 production build, with relative asset URLs for OpenGameHub’s strictly sandboxed iframe.
- Photographic, locally bundled openly licensed material/lighting assets and detailed PBR rover model adapted for the rescue setting. See asset-directory credit notices and rendering-techniques.md.
- Original generated alpine course, rescue mission and interface implementation; speed-sensitive terrain handling, fixed 60 Hz integration, ice slip, braking distance and obstacle response.
- Scalable lighting and graphics quality, physically based material response, atmospheric perspective, camera-following shadows and adaptive resolution. Eight exact original unprofiled 1K world roughness maps retain full decoded green-channel resolution, sampling and mipmaps in two-channel data textures; untouched color/normal/site/vehicle/rig maps. The source/asset bytes and visible physical roughness are unchanged, with estimated 21.33 MiB lower logical full-mip allocation when all eight resident, not measured device VRAM. Original image texture format is retained if packing eligibility or the local pixel read fails. The original compressed rover and crew textures share a renderer-bound stock KTX2 boot transcoder with one worker, retaining their decoded formats and local assets while avoiding competing startup decoders. Spatially batched scenery and camera-distance forest detail reduce distant rendering work while preserving the close-range rescue rover, landmarks and materials. Hardware capability affects visual fidelity and frame rate.
- Analytic ground-contact occlusion subtly grounds the real roadside props, rocks and trees without an extra screen-space rendering pass. The two rear tires leave bounded, projected wet/snow tread marks on the actual rendered surface; fresh snowfall clears them faster in Whiteout. Recovery and mission restart never leave artificial connecting trails.
- Close-range roadside landmarks include individually credited CC0 photogrammetric rocks/cliffs, utility cabinets, first-aid cargo, and two rigged stranded hikers with real idle/occasional wave animations. Stationary rescue SUVs reuse the existing detailed vehicle model and PBR atlas without duplicate downloads. Authored geometry LODs, shared instances and distance limits preserve the cheaper environment outside the local objective. See `premium-assets/CREDITS.md` and exact provenance records.
- Distant alpine terrain uses adapted public-domain USGS 3DEP measured geological relief, with natural erosion shapes and ridgelines. The original fictional route, terrain and collision valley are protected within 135 m of the road; measured mountains blend in beyond that distance. Exact local heightfield/source attribution is in `terrain-assets/`. No additional render pass or terrain GPU texture.
- Surface response adapts to the rescue weather profile: exposed packed-road lanes have localized damp/icy albedo, roughness and normal changes, the ice-sector glaze follows the actual mission hazard, and Whiteout adds powder. Derived real geological macro-normal detail restores measured surface relief omitted by the distant mesh while preserving existing rock/snow PBR texture detail; Low bypasses the extra normal sample. All effects are cosmetic and do not alter friction, road heights or mission rules.
- Change the camera with C or the HUD camera button: Chase, Hood, and optional Cockpit. The cockpit uses the player rover’s real modeled wheel, windshield, surfaces and source instrument screen, with live speed, gear, mission checkpoint and condition. If the real cabin/display is unavailable, the two original views remain. Exterior camera, mission physics and route navigation are unchanged.
- During the real pickup/supply holds, the two skinned hikers approach the stopped rover from the shoulder, and a rigged supply technician walks a modeled medical case toward the rover’s rear-side transfer point. Walking, idle and wave actions blend smoothly, actor feet follow the rendered terrain, and chase camera attention follows the actual interaction. Moving off interrupts the hold; stage, deadline, road physics and scoring remain unchanged. Transfer is represented by approach/handoff and mission state, not a fully modeled opening vehicle interior.
- Nightfall uses a third local CC0 natural dusk panorama and matching HDR image lighting. Two real inverse-square headlights respond to the vehicle pose; Low retains broad beams without projected texture sampling. A single nearest local station light fades with distance and adds no shadow map. Returning to the daytime profiles restores the original single day beam, lighting and weather settings.
- Alpine service stations use genuine local CC0 timber and slate PBR materials, exposed eaves, thin irregular modeled roof snow caps and window/fixture details; station geometry remains original, not a claimed scanned building.
- No remote runtime asset requests, analytics, accounts or external service dependencies. Original procedural Web Audio reproduces changing engine pitch/load, virtual gear changes, wind, road noise, snow crunch and tire slip, with short synthesized mission and impact cues. Audio starts after a user gesture and honors mute/pause. No music, recordings or external audio files.

## Develop and test

The deployed root contains the actual static Vite production output. Editable code, dependency lockfile and deterministic mission tests are under source/. Runtime assets have **one canonical copy** in the release’s root asset directories (see the reconstruction commands below), rather than a second committed copy within the source folder.

From a checkout of the game folder:

```sh
cd source
mkdir -p public
cp -R ../world-assets ../vehicle ../cinematic ../premium-assets ../terrain-assets public/
npm ci
npm test
npm run dev
npm run build
```

To regenerate the optional measured normal residual from the canonical credited R16 terrain, after reconstructing public assets run `node scripts/build-geology-normal.mjs` before building. Its exact output manifest includes source SHA-256 and numerical normal comparison.

Node 22 or later is recommended. The production build appears in source/dist/; to update the contribution, replace the generated root entry, JS/CSS assets and changed runtime asset directories from that build. Retain the manifest, thumbnail, source, tests and license/credit notices. Increment the manifest version for a new immutable game release.

The OpenGameHub static adapter copies the tested static production output; it does not install or execute the development project on deployment.

Frostline uses original game design and code alongside credited, legally reusable assets. It aims for cinematic realism within browser GPU constraints, not a claim of studio-produced AAA assets.

### Drawing-buffer budget

The manual High, Medium and Low presets retain the existing art, tier settings and physical resolution policy whenever its rounded ratio is within budget. Extreme large or high-DPR viewports are now strictly bounded to 2.75 million, 1.6 million or 0.8 million physical backing pixels respectively. Resize updates the logical dimensions and ratio together without changing canvas CSS, camera aspect, HUD or controls. A synchronous one-pixel bridge is used only for unsafe intermediate browser canvas setter cross-products. This is a physical pixel allocation correction, not a measured hardware FPS gain.

### Human-scale rescue wayfinding

Six grounded direction boards and fourteen small roadside markers replace the overhead frames. Two existing snowbank loading access openings are made by tapering the original berm height, without adding transparent overlays or changing road, collision or mission rules.

### Authentic parked crew scout

The stranded crew pickup now features a properly scaled, offline CC0 snowmobile in place of the duplicate orange service rover. The original compact support rover remains the fallback and the base site vehicle is unchanged. Only the visible validated scout uses its measured local collision envelope. No new mission or interactive vehicle.

### Road-follow route guidance

The driving HUD now guides toward a short look-ahead point on the actual curving road, rather than straight across terrain to a distant checkpoint. The true objective distance and original mission stop eligibility are unchanged. Compact views retain the visible route cue inline with the objective. Off-route, passed marker and in-zone directions explicitly reflect the original road and mission state.

### Roadside snow material transition

The existing CC0 snow material now follows the original plow bank texture phase at the road edge, using the same original texture read. A subtle smooth transition restores clean undriven snow beside the dark packed road without moving the road, changing traction or adding geometry or textures.
