# Fern 02 variant placement (1.14.0)

The original Poly Haven [Fern 02](https://polyhaven.com/a/fern_02) by Rob
Tuytel and Rico Cilliers is CC0. Its source scene contains four independent,
source-authored ferns (`fern_02_a`, `_b`, `_c`, `_d`) positioned in a 2×2
showcase grid. The original game loaded and height-normalized that complete
showcase as one model, then placed it repeatedly on rooftops. This made a
nominal 0.9m-wide plant a 5.765×1.25×5.039m normalized four-fern sheet even
before authored placement yaw and scaling. The original source files and
all texture, geometry, shading and source attribution remain unchanged:

| Exact original file | SHA-256 |
|---|---|
| `models/prop_plant/fern_02_1k.gltf` | `6a32513cecbb6789f1bfdbe54564462219c7af03d8a85e91e97665f7fe5c337c` |
| `models/prop_plant/fern_02.bin` | `fe1abb762bcbbc7ad9e86925c8080437a62add257d9280e9142fdc85c226e64c` |
| `models/prop_plant/textures/fern_02_nor_gl_1k.jpg` | `d3ef380821e97fb13afde3b3c9f53fd89e7bb13999c90a7af310344fd6a296c1` |
| `models/prop_plant/textures/fern_02_diff_1k.png` | `2a67c3b05876a64d8793990809c98e91e5bc4b0c51fc95ce0960b6995d9a54da` |
| `models/prop_plant/textures/fern_02_arm_1k.png` | `0e255c901e3c0bfd5b2ef829c37ddf1d48170e97dd9b59b1b68792958ea8feab` |

The optional `fern-variants.mjs` callback chooses one authentic source mesh
at each of the sixteen exact existing **noncollidable** decorative plant
placements, based deterministically on authored placement identity. It
removes only the showcase grid offset, uniformly sizes the selected mesh
from its native geometric bounds to a 0.9m maximum local footprint (rather
than stretching a naturally short fern to the manifest's legacy 1.25m
height), centers and grounds the mesh, and then the original native
`placeProp` applies the unchanged authored position/yaw/scale. It retains
original native source geometry/material/UV/normal/index references,
texture/alpha semantics and shadow flags. All collision, route, timer,
level, physics and other prop behavior is unchanged. Any unexpected model,
placement, geometry, texture/material guard or failure retains the original
native clone. No new downloaded images, models, sound or third-party assets.

The exact source CPU native parser audit observed the sixteen authored
placements across three different courses, with original four-mesh sheets
64 plant mesh-instances / 99,712 instance triangles total and corrected
individual true variants 16 / 26,360. Those totals are across distinct
courses, not simultaneous rendered frames, native GPU draw calls, frame rate,
wire size, startup time, physical memory or full-world benchmark claims.
