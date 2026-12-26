# Tumble Club

A self-contained four-world obstacle-course race, built with Three.js and React.
The OpenGameHub runtime is the checked-in `index.html` (a single-file Vite
production build). No external network services, fonts or game assets are needed.

## Development

Use Node 22 (recent patch release) or Node 24 and npm in this folder.

- `npm install` — install development dependencies.
- `npm run dev` — open the editable `index.source.html` entry in Vite.
- `npm test` — deterministic rendering-budget and static-batching regression checks.
- `npm run build` — build the source template, verify its HTML is offline/self-contained,
  then update both `dist/index.html` and the tracked runtime `index.html`.

Update both the package version and `opengamehub.json` when shipping changes to
the runtime. The isolated platform adapter does not execute dependency installers
and serves the checked-in runtime directly under the versioned game URL.

## Rendering and physics

- Course collision and player movement remain a fixed 60 Hz simulation.
- Static compatible meshes are batched within local cells; dynamic obstacles,
  moving surfaces, transparent objects, collision records and effect meshes remain separate.
- Auto resolution uses sustained frame timing with hysteresis and recovery.
  Canvas pixels and shadow size can change; the DOM HUD and simulation remain independent.
- Artwork, textures and sounds are generated locally, with the original licensed
  Fredoka and Nunito typefaces embedded. License notices ship in
  `public/font-licenses` and `public/third-party-licenses`.

## Course presentation and controls

- Waves, magma fissures, coast foam, stylized mountain/foliage meshes, character
  liveries and atmospheric effects are procedurally authored and self-contained.
  The ocean uses one opaque PBR surface with filtered world-space slopes and
  physically coherent sky image-based lighting; no extra scene reflection pass.
- Escape or P (or the pause button) pauses a countdown or race. Resume,
  restart and course selection are available from the pause menu.
- Touch inputs use pointer capture, cancel and lost-capture handling. A compact
  layout keeps primary controls reachable in short embedded game frames.

## Personal progression and hazard readability

- A completed race earns bronze, a podium earns silver, and a win earns gold.
  Personal times and clean-run achievements are kept for each course. The game
  keeps progress in memory when sandbox security denies Web Storage; the UI
  explicitly labels it **Session best**, and reloading resets that session.
  Outside an opaque embed, supported local storage may save times and medals.
- A fully finished run captures a bounded 10 Hz pose clip. The fastest recorded
  run per course is available as an optional, visual-only session ghost; it
  never touches physics, the AI, or collisions and is not uploaded or saved
  to persistent storage.
- Original floor warning arrows/rings follow actual piston travel, geyser
  phases and occupied sinking surfaces. Shape and pulse reinforce color;
  warnings never modify obstacle timing or collision.

## Art and platform lifecycle

Course presentation is dressed after RaceSim creates all collision and gameplay
records, before static batching. Modular rubber/ice/metal deck materials and
inlaid edges, sculpted gate/piston details, iced floe cracks and molten geyser
plumes/sparks are original local geometry and textures. Dressing does not add
physical hazards or change gameplay timing. The optional OpenGameHub v1
lifecycle bridge sends readiness and fixed graphics-error messages; incoming
bridge initialization requires the authentic parent WindowProxy and namespace.
The game retains the opaque sandbox, and standalone unsupported graphics
shows only the actionable WebGL error card, not unusable controls.

## Race director presentation

Actual simulation countdown state drives the world-space starting lamps, visual
ready poses and a compact, text-labeled HUD cue. Crossing the actual finish
plane triggers a bounded, pooled, folded-foil confetti effect; all race
placement and award calculations remain unchanged. At rest the genuinely finished player gives
a place-sensitive salute; wider landscape results gently ease the normal
follow camera to frame the finished player beside the card, with no camera
cut or gameplay camera change. Results actions remain immediately available. The OS reduced-motion preference disables the
new moving foil and medal animation; sound remains the existing local game
effects. Restart/course select resets the visual pool.

## Checkpoint route guidance

The real respawn checkpoint index, course-distance ticks, upcoming section
label and signed distance drive the route status. Passing under a checkpoint
does not award it. Previous/superseded checkpoints are marked from the actual
simulation state, not guessed progress. Verified CC0 Kenney Starter Kit flag
geometry and palette (pinned source + exact originals + license/credit) are
locally converted into two nearby instance batches, with the actual next
flag highlighted and an original in-world text badge. Original flag geometry
is replaced only when the course's known legacy noncolliding flag matches.
The exact race simulation, course collision, checkpoint locations and camera
remain unchanged. No remote game asset is fetched.

## Session checkpoint split comparisons

Actual fixed-step saved checkpoint times are recorded only when the real
checkpoint index advances. The fastest completed run per course in the
current iframe session is the reference for later attempts, frozen at the
start of each race; tie/slower results never replace it. Live checkpoint
feedback shows ahead/behind/reference matched using actual elapsed split
time. The results recap reports cumulative checkpoint delta and adjacent
sector delta only when both runs saved the required points; skipped points
are unavailable, not estimated from positions or ghost samples. Abandoned
races do not save a reference, restart clears live data, course references
are independent, and reload clears session split history (even when device
best-time storage is available). No new physics, network, storage or GPU
pass is involved.

## Festival scenery

Original locally authored themed spectator pavilions and skyline landmarks
outside the playable corridor: Cove striped boardwalk awnings/lighthouse,
Frost crystal lodge/ice spires, and Forge copper/steel furnace lookout.
Actual local course envelope and existing scenery island reservations inform
safe offshore placement; no playable surfaces, rules or collision records
added. Architecture merges shared textured/vertex-colored materials in
local groups; one low-poly instanced audience batch per pavilion has
adaptive count, far spectator density cap and distance/frustum visibility. No extra light, remote
assets, or postprocess pass. Camera route and race progression unchanged.


Sunset Sprint is an optional fourth individual course with Bouncy Bay and Treadmills. The original three-round Club Tour is unchanged.
