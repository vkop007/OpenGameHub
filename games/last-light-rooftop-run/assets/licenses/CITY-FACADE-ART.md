# Source-authored CC0 skyline façades and decorative roofs (1.9)

Only the existing non-collidable city skyline is enhanced. The original
playable roof route, physics/colliders, authored positions, native lighting,
skyline tower base count/transforms/colors and all other engine code remain.
[ambientCG free CC0 license](https://docs.ambientcg.com/license/), source-authored
procedural architectural PBR materials (not claimed as photographic scans):

- [Facade021B](https://ambientcg.com/a/Facade021B), ambientCG / CC0. Official 1K PNG archive
  https://ambientcg.com/get?file=Facade021B_1K-PNG.zip
  3,514,733 B; exact archive SHA256 `bbbfdf8d937e4ddf26513035e14629d1035b275dddc11888badfe030c7cea338`, MD5 `6ff41d96c62086254b178e6288aa7c48`.
- [Facade018A](https://ambientcg.com/a/Facade018A), ambientCG / CC0. Official 1K PNG archive
  https://ambientcg.com/get?file=Facade018A_1K-PNG.zip
  6,823,190 B; exact archive SHA256 `51bf9a63694836ee948eb2de63d784293ebf521c7330ead0e07f552647d72d60`, MD5 `affe4b9a8c3360e27c96795d2fb65234`.
- [Facade002](https://ambientcg.com/a/Facade002), ambientCG / CC0. Official 1K PNG archive
  https://ambientcg.com/get?file=Facade002_1K-PNG.zip
  2,263,637 B; exact archive SHA256 `0e3e4bf0da9ae1d8162c82f8d9fe0caab021395e72631f8a6116f683eb3224e7`, MD5 `6480550d59e936e9286e62f59f7616f1`.

Color and emissive source sRGB reflectance/radiance maps resampled from
1024² to 512² via linear-light 2×2 averaging, then sRGB8; source linear
AO/roughness/metalness channels averaged and packed RGB (AO red, roughness
green, metalness blue; missing AO = 1); original OpenGL tangent normals
averaged and renormalized, RGB8. Each encoded PNG lossless exact derived
pixels. No displacement, DX normals, source archive or unrelated maps shipped.
Three source roof/wall materials remain exact existing CC0 Poly Haven Asphalt02,
Metal Plate and original PBR maps under `assets/CREDITS.md`.

Actual source architecture module grid: Facade021B 16 columns ×12 floors
(real mixed illuminated interior windows, 32.65% derived emission occupied
pixels); Facade018A 6×6 stone/brick office (all-zero original emission,
no emission texture/sample); Facade002 16×10 dark curtainwall (13.91%
derived emission occupied). UVs computed per original skyline face physical
width and tower height: round to approximately 3.2 metre real floor rows,
1.85–2.2 metre window bays depending style. Whole column/floor offsets vary
per original tower deterministically while source maps stay registered.
Native Three StandardMaterial source roughness/metalness/normal/AO/emission,
restrained emissive/environment gains. Same city surfaces rendered as three
merged façade batches, one neutral CC0 asphalt roof layer, optional one
roof-metal equipment batch, physically correct roof top UVs. Decorative
inset setbacks and equipment remain inside original horizontal tower
footprints, no new playable geometry/colliders. No per-frame shader patch,
no arbitrary new external sources or game audio.

Exact derived output PNG checksums and dimensions are frozen in local
`assets/city-art-assets.mjs`. Derived aggregate 1,226,626 encoded bytes.

The only native compiled-source edit is one uniquely anchored art callback
after original `buildCitySkyline` adds original two noncollidable instanced
meshes. Its SHA-anchored reversible insertion restores every other native
bundle byte exactly if removed. The separate source module `city-art.mjs`
validates all local texture files before native import, then builds complete
native mesh batches transactionally; any missing/corrupt image, unsupported
geometry or merge failure retains original city. No physics/route touches.
