# Lossless roughness-channel storage (1.13.0)

The four listed 1024×1024 grayscale JPEGs remain the exact original CC0
Poly Haven files. No network transfer, asset bytes, image dimensions, source
credit, shader equation, draw count, UV transforms, or visual quality is
intentionally changed. A single optional callback immediately after the
native Three.js r175 texture-set loader stores its freshly loaded textures
packs the already locally decoded green channel into the native `DataTexture`
RG / UnsignedByte format. The original stock shader multiplies roughness by
`texture2D(roughnessMap, vRoughnessMapUv).g`, and the existing user-provided
bundle maps this native RG/UnsignedByte pair to WebGL2 RG8. The other channels
are not used by these separate scalar roughness maps. The original JPEG
row orientation, repeat, filtering, anisotropy, mip generation and UV
transform are retained. The unchanged source file is the fallback for any
unapproved source, canvas/read failure or unexpected texture/sampler state.

| Source map | Original asset / author | License | Original SHA-256 |
|---|---|---|---|
| `asphalt_roof/roughness.jpg` | Asphalt 02 / Rob Tuytel | CC0 | `8da5254df82a8040d4c9b4517aa5ff09866e112ce05ef434616d13035aa610a2` |
| `concrete_roof/roughness.jpg` | Overgrown Concrete Pavers / Dimitris Savva | CC0 | `7ab3809a6e51eede7d685a8c97c17238c8efcf312b4a6fa91b5b1f96af1ba9a5` |
| `facade_concrete/roughness.jpg` | Plaster Grey 04 / Rob Tuytel | CC0 | `6755a60dea12c73b29ea2e693b4c4c8e9d14110d63af9419c8d401fedb72d524` |
| `weathered_metal/roughness.jpg` | Metal Plate / Rob Tuytel | CC0 | `15e77d98fe02465e63044fafa60b612d5831875195f9e2f6d426bdeac34c03ee` |

The four file hashes, grayscale mode, opaque decoding, orientation and absence
of an ICC profile are release-tested. The `corrugated_metal` and `wood_planks`
ICC-profiled originals and all GLTF/GLB, multi-channel ARM, diffuse/color,
normal, emissive and skyline assets are excluded. In r175 the mip chain is
logically 5,592,404 bytes per RGBA8 source versus 2,796,202 for RG8; the four
unique sources have a logical allocation difference of 11,184,808 bytes
(~10.67 MiB) if uploaded. This is not a measurement of physical GPU memory,
frame rate, startup time, or downloaded bytes. See `../CREDITS.md` for source
links and `THREE-0.175.0-MIT.txt` for the bundled runtime's license.
