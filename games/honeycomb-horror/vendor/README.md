# Three.js runtime

The game uses the official [Three.js npm release 0.170.0](https://www.npmjs.com/package/three/v/0.170.0) (r170), exactly matching the previous pinned CDN version. The original minified ES module distribution and the transitive closure of the imported add-ons are vendored here so the game's strict sandbox can boot without third-party runtime requests.

This copy is MIT-licensed; see [THREE-LICENSE.txt](THREE-LICENSE.txt). The original upstream source lives at <https://github.com/mrdoob/three.js/tree/r170>.

When updating the dependency, verify the exact release, retain the license, regenerate the required add-on closure, and test the real game entry, including landmarks, animated monsters, door models and post-processing.

## Local optional gzip fallback

The exact local character transport primarily uses browser DecompressionStream. The isolated Gunzip-only browser ESM from official MIT-licensed [fflate 0.8.4](https://www.npmjs.com/package/fflate/v/0.8.4) is loaded only if native gzip is unavailable, after checking the trusted packed length and SHA-256. License: FFLATE-LICENSE.txt. No remote runtime dependency. Original full GLB bytes verified after both paths.
