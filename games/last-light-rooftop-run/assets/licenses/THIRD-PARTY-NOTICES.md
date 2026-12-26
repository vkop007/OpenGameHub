# Notices for bundled game runtime

The original Last Light static engine bundle (`../index-BQozMYvA.js`) includes
the following runtime components. Full upstream license texts are reproduced
unchanged from the exact released npm package tarballs; the original
engine executable was not changed.

| Component | Version / identification | License | Upstream |
|---|---|---|---|
| Three.js | r175 (0.175.0), original bundle's Three revision and MIT SPDX header | MIT | https://github.com/mrdoob/three.js/tree/r175 |
| lil-gui | 0.20.0, original bundle's version/author/MIT header | MIT | https://github.com/georgealways/lil-gui/tree/v0.20.0 |
| @dimforge/rapier3d-compat | 0.14.0, embedded WASM exactly matches published package; Rust Rapier 0.22.0 noted in embedded library strings | Apache-2.0 | https://github.com/dimforge/rapier.js |

- Three.js copyright 2010–2025 Three.js Authors; license: `THREE-0.175.0-MIT.txt`.
- lil-gui copyright and full license: `LIL-GUI-0.20.0-MIT.txt`.
- Rapier 3D compatible JavaScript/WASM package full license:
  `RAPIER3D-COMPAT-0.14.0-APACHE-2.0.txt`.

Exact package provenance (tarballs verified against official npm registry
SHA-512 integrity metadata before extracting the license files):

- https://registry.npmjs.org/three/-/three-0.175.0.tgz
- https://registry.npmjs.org/lil-gui/-/lil-gui-0.20.0.tgz
- https://registry.npmjs.org/@dimforge/rapier3d-compat/-/rapier3d-compat-0.14.0.tgz

The 1,439,831-byte embedded Rapier WASM binary and
`package/rapier_wasm3d_bg.wasm` in the published 0.14.0 package have identical
SHA-256:
`2f6816c5f7e56ab24b8d27be3b0e7b54925807fc93cc0e36e018df981dfe948e`.

Art and font attribution remains listed in `../CREDITS.md`; local font license
texts are in `../fonts/`. The original editable build project and complete
lockfile were not included by the contributor, so this notice identifies
the runtime components directly verified in the supplied bundle rather than
claiming an exhaustive transitive dependency or original-art license audit.
