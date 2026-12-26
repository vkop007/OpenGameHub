# FROSTLINE — Alpine Rescue

An original, self-contained Three.js browser driving game. Carry an emergency supply load through a snowbound alpine road and secure six rescue radio beacons before the storm deadline.

## Play

- **W / Up:** accelerate; **S / Down:** brake or reverse.
- **A / D / Left / Right:** steer. **Space:** brake.
- **R:** return to the road (+7 seconds). **C:** chase/hood camera.
- **P / Esc:** pause. **M:** toggle procedural engine and wind audio.
- Touch controls are available on compatible touch devices.

The mission lasts 210 seconds. Checkpoints must be secured in order. Recovering to the road adds a seven-second time penalty and never moves past the active checkpoint.

## Implementation

- Three.js 0.187.0 with generated mountain terrain, original procedural models, mesh-standard materials, shadows, fog and atmospheric snow.
- Fixed 60 Hz driving integration, speed-sensitive steering, traction loss on snow, uphill grade resistance, camera damping and wheel animation.
- Quality controls balance pixel resolution, shadow detail and performance. No external assets, fonts, music, tracking, accounts, or network dependency at runtime.
- Engine/wind sound effects are synthesized locally on a user gesture.
- Compatible with OpenGameHub's sandboxed iframe; optional game-status message bridge.
- The static release contains the Vite production output at its root and the editable development project under `source/`.

To develop from the source folder (Node.js 22 or later):

```sh
npm ci
npm run dev
npm run build
```

The production build is written to `source/dist/`, with relative asset paths. To update the OpenGameHub release, replace only the generated root `index.html` and `assets/` directory with that build, keeping the manifest, thumbnail, source, and license. The OpenGameHub static adapter does not install or execute this source project in production.

Visual fidelity is designed for browser hardware, not a claim of studio-produced AAA assets. All game code, design and generated geometry are original; Three.js is MIT licensed.
