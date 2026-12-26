# City Night: CC0 photograph-derived skyline and image-based light

The optional Neon Zenith City Night profile uses an adapted high-dynamic-range
360° photo, not a filter or new camera/world geometry. Source:

- [Shanghai Bund](https://polyhaven.com/a/shanghai_bund), Greg Zaal, [CC0](https://polyhaven.com/license).
- Official [file metadata API](https://api.polyhaven.com/files/shanghai_bund), 2K Radiance HDR:
  `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/shanghai_bund_2k.hdr`
- Exact original file: 6,467,753 B, MD5 `7514519fbe8a917aa2e4829f3b52cdde`,
  SHA256 `ed4be21489e86a915bc872072e7e6d83c163a2d2fbb1c260979f7b9224a3322b`.

This release contains a single derived 2048×1024 Radiance RGBE panorama,
`assets/hdri/shanghai_bund/shanghai-bund-night-skyline_2k.hdr`, 4,691,333 B,
SHA256 `26f662632ff532d9527e4d87e93c2dff1c9bfb3e24a9cc8ab881f93ee3e97bf6`.
The original source photograph is not bundled as a duplicate. Rotate the
source by -512 horizontal texels (90°) so the distant illuminated skyline
faces the original forward route. The actual source RGBE texels above +3°
elevation (495 rows / 1,013,760 pixels) are exact rotated source bytes.
Below +3° a smooth blend, complete below −10°, introduces low-frequency
source radiance (horizontal/vertical Gaussian sigma 56/24 texels, linear
luma cap 3 before blur, deep lower-field gain .58). This gently reduces
inappropriate near-camera promenade pedestrians/ground from the original
street-level capture and provides atmospheric depth beyond real game roofs.
The visible high-rise silhouettes and authentic city lights remain actual
photo radiance. No invented city geometry or synthetic sky imagery.
Derived normalized solid-angle-weighted mean luminance retained 97.13%
of source; max RGB35466.54, no HalfFloat overflow; not a calibrated
photometric measurement. RGBE derivative re-decode verified lossless
in preserved upper region and <.004 pixel-peak-relative quantization error
in edited region. Same 2K dimensions as the original authored skyline.

Original native Three.js r175 loader consumes the **same derived HDR** for
background and PMREM image-based lighting/reflections. Actual native course
lighting/geometry/collisions unchanged; not a global screen filter or
additional post-processing. Only one sky is used at runtime. Default
`assets/manifest.json` and original Joburg Central Sunset HDR unchanged;
explicit `level=3&skyline=night` uses a validated single alternative manifest
and HDR, local package integrity checked at startup, original fallback if
alternate missing/corrupt. No external network or additional GPU render pass.

Only the source photograph and above derivative are CC0. Existing original
game assets retain their separate documented provenance and ownership.
