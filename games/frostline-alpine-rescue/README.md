# FROSTLINE — Alpine Rescue · 2.4

A self-contained Three.js alpine driving and rescue game. A crew is stranded beyond the winter pass, and a relief supply cache needs collecting. Follow the radio relays through the valley, safely load the crew and cargo, and deliver them to the rescue base before the weather window closes.

## Missions

| Mission | Deadline | Transfer hold | Ice sector limit |
|---|---:|---:|---:|
| Mountain Rescue | 5:00 | 3 seconds | 50 km/h |
| Whiteout Response | 3:50 | 5 seconds | 42 km/h |

Both profiles have six sequential objectives: relay contact, crew pickup, supply transfer, avalanche pass, ridge radio relay and delivery at base. The three transfers require a genuinely stationary rover within the loading zone. The Whiteout profile reduces visibility and traction. Excess speed on ice, fast off-road driving, obstacle impacts and route recovery reduce vehicle condition; running out of time or condition ends the mission.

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
- Scalable lighting and graphics quality, physically based material response, atmospheric perspective, camera-following shadows and adaptive resolution. Spatially batched scenery and camera-distance forest detail reduce distant rendering work while preserving the close-range rescue rover, landmarks and materials. Hardware capability affects visual fidelity and frame rate.
- Analytic ground-contact occlusion subtly grounds the real roadside props, rocks and trees without an extra screen-space rendering pass. The two rear tires leave bounded, projected wet/snow tread marks on the actual rendered surface; fresh snowfall clears them faster in Whiteout. Recovery and mission restart never leave artificial connecting trails.
- Close-range roadside landmarks include individually credited CC0 photogrammetric rocks/cliffs, utility cabinets, first-aid cargo, and two rigged stranded hikers with real idle/occasional wave animations. Stationary rescue SUVs reuse the existing detailed vehicle model and PBR atlas without duplicate downloads. Authored geometry LODs, shared instances and distance limits preserve the cheaper environment outside the local objective. See `premium-assets/CREDITS.md` and exact provenance records.
- Distant alpine terrain uses adapted public-domain USGS 3DEP measured geological relief, with natural erosion shapes and ridgelines. The original fictional route, terrain and collision valley are protected within 135 m of the road; measured mountains blend in beyond that distance. Exact local heightfield/source attribution is in `terrain-assets/`. No additional render pass or terrain GPU texture.
- No remote runtime asset requests, analytics, accounts or external service dependencies. Engine and wind sound effects are synthesized locally on a user gesture.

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

Node 22 or later is recommended. The production build appears in source/dist/; to update the contribution, replace the generated root entry, JS/CSS assets and changed runtime asset directories from that build. Retain the manifest, thumbnail, source, tests and license/credit notices. Increment the manifest version for a new immutable game release.

The OpenGameHub static adapter copies the tested static production output; it does not install or execute the development project on deployment.

Frostline uses original game design and code alongside credited, legally reusable assets. It aims for cinematic realism within browser GPU constraints, not a claim of studio-produced AAA assets.
