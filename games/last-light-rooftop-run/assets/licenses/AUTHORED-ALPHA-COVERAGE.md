# Original CC0 authored opacity — fence wire and fern foliage
Sources already individually documented in assets/CREDITS.md:
- [Modular Chainlink Fence](https://polyhaven.com/a/modular_chainlink_fence), James Ray Cock / Amal Kumar, CC0.
- [Fern 02](https://polyhaven.com/a/fern_02), Rob Tuytel / Rico Cilliers, CC0.
- [Poly Haven license](https://polyhaven.com/license).

The inherited glTF image names explicitly identify wire diffuse-opacity
and fern diffuse-alpha combinations, but the supplied JPG files have
only RGB. glTF 2.0 specifies default alpha coverage 1 when absent,
base RGB sRGB and alpha linear, unpremultiplied:
https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#material-alpha-coverage
Original native Three.js r175 GLTFLoader BLEND/MASK code:
https://github.com/mrdoob/three.js/blob/r175/examples/jsm/loaders/GLTFLoader.js

Official API exact 1K diffuse source JPGs downloaded and MD5 verified,
decoded RGB exact original local images; original opacity maps:
- https://dl.polyhaven.org/file/ph-assets/Models/png/1k/modular_chainlink_fence/modular_chainlink_fence_wire_alpha_1k.png
  MD5 60de816363ee08a40d88a2db5aac4c9c, SHA256 92ea700345a61f78fdbc3d4ff2ba4ea580f7fdfa167b3963b1167e9aaba88255.
  Official wire_opacity map PNG has identical MD5.
- https://dl.polyhaven.org/file/ph-assets/Models/png/1k/fern_02/fern_02_alpha_1k.png
  MD5 1421e5e36946c23a7ddcc907de89025c, SHA256 ea3c64284c7ebdeedf484d2d816eae92825ec526140c3bb83859ddc7a64001f9.

Composited exact original local decoded 1024x1024 RGB with authored
same-size 16-bit grayscale alpha converted to nearest normalized 8-bit
coverage (data, not color; no gamma transformation/premultiplication).
PNG lossless RGB/alpha verified. Image URI + MIME replaced from JPG to
standard PNG only. All original material parameters/texture index/sampler/
UV transforms, native wire BLEND and fern MASK cutoff .5, other geometry,
positions, indices, original bounds and collisions unchanged. Same
image dimensions/resident RGBA upper-bound, no extra runtime texture
sampler or separate mask asset. Original JPG superseded by PNG; original
source credits retained. No external runtime URLs.

Version 1.7 follow-up: [LOSSLESS-SOURCE-MATERIALS.md](LOSSLESS-SOURCE-MATERIALS.md)
documents the later source RGB/ARM refinement; this note describes the
previous version and its originally verified inputs.
