# Original authored AO — Poly Haven PBR props
This update binds the existing red ambient-occlusion channel of the same
already-supplied CC0 packed ARM texture on opaque fence posts, power box
and barrel materials via standard glTF 2.0 occlusionTexture (strength 1).
Poly Haven model standards identify ARM as Ambient / Roughness / Metallic:
https://docs.polyhaven.com/en/technical-standards/models
glTF 2.0 occlusion texture uses red channel:
https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
The actual Three.js r175 loader assigns this standard material input to
aoMap / aoMapIntensity on the existing PBR material (not a CSS shadow):
https://github.com/mrdoob/three.js/blob/r175/examples/jsm/loaders/GLTFLoader.js

Original CC0 sources (individual authors retained in assets/CREDITS.md):
- https://polyhaven.com/a/modular_chainlink_fence — original posts ARM
- https://polyhaven.com/a/power_box_01 — original ARM
- https://polyhaven.com/a/Barrel_01 — original explosive barrel ARM
License: https://polyhaven.com/license

Official API 1K packed JPG source files downloaded and hash-verified for
provenance; decoded RGB pixels exactly matched inherited losslessly
optimized local maps. Separate official fence-post and power-box AO maps
also verified: correlation of packed red to separate grayscale AO .97077
and .99401, respectively (JPEG encoding explains minor differences).
Local ARM images, roughness/metal channels, normal/albedo maps, texture
index/sampler/UV0, original transparent wire/fern, all nodes, positions,
indices and colliders are unchanged. No extra source media or runtime
dependency bundled. AO modulation applies to indirect light only in the
standard shader; not real-time SSAO, ray-traced GI, or baked geometry change.
Adds a standard material AO sample on the selected opaque materials.

Version 1.7 follow-up: [LOSSLESS-SOURCE-MATERIALS.md](LOSSLESS-SOURCE-MATERIALS.md)
documents the later source RGB/ARM refinement; this note describes the
previous version and its originally verified inputs.
