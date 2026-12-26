# Original CC0 lossless photo/PBR material channels

Follow-up to [AUTHORED-ALPHA-COVERAGE.md](AUTHORED-ALPHA-COVERAGE.md) and
[PBR-AMBIENT-OCCLUSION.md](PBR-AMBIENT-OCCLUSION.md). These source-native
materials retain original [Modular Chainlink Fence](https://polyhaven.com/a/modular_chainlink_fence)
and [Fern 02](https://polyhaven.com/a/fern_02), artists and [CC0 license](https://polyhaven.com/license)
in `assets/CREDITS.md`. Exact 1K source lossless PNGs independently downloaded
and checked against the official Poly Haven file API bytes and MD5:

- https://dl.polyhaven.org/file/ph-assets/Models/png/1k/modular_chainlink_fence/modular_chainlink_fence_wire_diff_1k.png
  MD5 c61cb853b712031ddbb60ea6196684c0, SHA256 4769cd159ec7475c57b05ef94db4d7152a12432b650d04ee2fb47bbcbfe37525.
- https://dl.polyhaven.org/file/ph-assets/Models/png/1k/fern_02/fern_02_diff_1k.png
  MD5 49925bd8393b4a7c93380ab7474764ab, SHA256 f8f504bce117647f1df386cd7bc99a79c664bb49f82d1dd6412c83a700c48e94.
- https://dl.polyhaven.org/file/ph-assets/Models/png/1k/modular_chainlink_fence/modular_chainlink_fence_wire_arm_1k.png
  MD5 3c088a4b9f8bf2523299b44e80fae7f0, SHA256 24195ec31f1f56daa40cb925868cd69577606093d2e961d3cffc9b840a8ebee3.
- https://dl.polyhaven.org/file/ph-assets/Models/png/1k/fern_02/fern_02_arm_1k.png
  MD5 2056caf57c0081d97b3e8860eeeafaa1, SHA256 669019fa5996ed6ba0423b63e3d61a021dd07b192d93c683ac4ee1ad7790a66b.
- https://dl.polyhaven.org/file/ph-assets/Models/png/1k/modular_chainlink_fence/modular_chainlink_fence_posts_arm_1k.png
  MD5 0b8bb1cddf025641259a83c3a26c4b5c, SHA256 52e04de9eacca20df2045dde5bf9ce7a815d7eb9723c5238003696a42235335d.

Base color uses actual original lossless sRGB RGB instead of the JPEG
round-trip, plus **the identical source-authored alpha coverage bytes**
introduced in the prior alpha correction. Source fence diffuse PNG includes
nearly identical alpha; retained prior separately authored opacity mask
quantized bytes exactly, no changes to coverage. Original fern RGB is
16-bit; nearest normalized RGB8 is encoded as a standard lossless PNG.
ARM data RGB is source-native red AO / green roughness / blue metallic;
no color transform or premultiplication, no additional alpha channel
needed. The fence sources' 16-bit RGB channels are nearest-quantized to
8-bit (maximum error <=0.5/255), fern source 8-bit RGB exact. All output
RGB/alpha verified lossless. Same 1024×1024 sizes, no new image count,
no extra asset/sampler definitions. No runtime external fetches.

The wire and fern now use the original packed red occlusion channel via
standard glTF 2.0 `occlusionTexture` with strength 1; wire copies the exact
existing KHR_texture_transform from its metallic/roughness map. Existing
fence-post AO binding retained; original alpha modes, texture transforms,
geometry/indices/vertex arrays and bounding-box collision remain unchanged.
Indirect-light modulation can add a shader sample; no measured FPS claim.
[glTF 2.0 material spec](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html),
[original Three r175 loader](https://github.com/mrdoob/three.js/blob/r175/examples/jsm/loaders/GLTFLoader.js),
[Poly Haven model standards](https://docs.polyhaven.com/en/technical-standards/models).

Five source fidelity changes collectively reduce encoded texture bytes
by 41,326. All original other material maps, native engine/media, collisions
and original source credits retained. The native wire BLEND behavior is
intentional for subpixel coverage; no alpha mode change. More accurate
linear sampled channels and restored baked indirect shading; not SSAO,
new geometry, or a claim of global renderer replacement.
