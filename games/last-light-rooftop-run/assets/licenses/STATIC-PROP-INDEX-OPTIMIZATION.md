# Original CC0 static prop index optimization
Original game asset sources retained in assets/CREDITS.md and manifest.json:
- [Poly Haven Modular Chainlink Fence](https://polyhaven.com/a/modular_chainlink_fence), CC0.
- [Poly Haven Power Box 01](https://polyhaven.com/a/power_box_01), CC0.
Both originally supplied in this game. No new external runtime asset or dependency.
Offline developer tool: [meshoptimizer 1.3.0](https://github.com/zeux/meshoptimizer)
(MIT), official npm package meshoptimizer@1.3.0, package integrity
sha512-2oZqMAcEEiCtXWUjIGtZ71oPx1B0ZxYGTqIKsXB1wzWFhleNsCFxQuUJzgCV706bRcwPWtMGf1odmQvAcqKkIw==.
No meshoptimizer code/WASM is bundled.
The opaque triangle index count is reduced with attribute-aware simplification
using the original positions, normal and UV values, weight 1 for each attribute,
relative error target 0.001, original extremal vertex locks, LockBorder and
PreserveFolds. Transparent fence wire primitives are unchanged. Original
vertices, position accessor bounds, node transforms, materials, textures,
and even referenced per-primitive min/max remain exactly unchanged. Existing
original scene normalization and collider derivation use those bounds.
Standard glTF accessors are retained; no decoder or format extension needed.
