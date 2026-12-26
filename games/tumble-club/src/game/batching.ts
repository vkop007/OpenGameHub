import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Course } from "./course";

/** Rendering-only optimisation. Spatial cells retain useful frustum and
 * shadow culling; identical cached meshes within each cell are instanced,
 * then remaining compatible static geometries share a local material batch.
 * The simulation's surfaces and collision data are never changed. Dynamic,
 * transparent, hidden, custom or negatively-scaled meshes are left alone. */
export interface StaticBatches {
  instances: THREE.InstancedMesh[];
  merged: THREE.Mesh[];
  sourceMeshes: number;
  /** Release instance buffers only (source geometry/material caches are shared). */
  dispose(): void;
}

interface Candidate {
  mesh: THREE.Mesh;
  matrix: THREE.Matrix4;
  region: string;
}

export function batchStaticMeshes(
  root: THREE.Group,
  excluded: ReadonlySet<THREE.Object3D>,
  cellSize = 24,
): StaticBatches {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const buckets = new Map<string, Candidate[]>();
  const cursor = new THREE.Vector3();

  function visit(o: THREE.Object3D) {
    // Every descendant of an animated/visibility-driven root must stay live.
    if (excluded.has(o) || !o.visible) return;
    if (o instanceof THREE.Mesh &&
        !(o instanceof THREE.InstancedMesh) &&
        !(o instanceof THREE.SkinnedMesh) &&
        o.children.length === 0 &&
        !Array.isArray(o.material) &&
        o.material.visible &&
        !o.material.transparent &&
        !o.material.alphaHash &&
        o.material.opacity === 1 &&
        !o.customDepthMaterial &&
        !o.customDistanceMaterial &&
        !o.morphTargetInfluences &&
        o.geometry.drawRange.start === 0 &&
        o.geometry.drawRange.count === Infinity &&
        o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
        o.onAfterRender === THREE.Object3D.prototype.onAfterRender
    ) {
      const matrix = new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld);
      // InstancedMesh cannot represent a negative determinant instance.
      if (matrix.determinant() > 0) {
        cursor.setFromMatrixPosition(matrix);
        // Each coarse cell culls separately in the main and sun-shadow cameras.
        const region = [
          o.material.uuid,
          o.castShadow, o.receiveShadow, o.renderOrder, o.layers.mask,
          o.frustumCulled,
          // Center the cells on the narrow course rather than splitting every
          // left/right railing at x=0.
          Math.floor(cursor.x / cellSize + .5), Math.floor(cursor.z / cellSize + .5),
        ].join(":");
        const key = o.geometry.uuid + ":" + region;
        const bucket = buckets.get(key) || [];
        bucket.push({ mesh: o, matrix, region });
        if (!buckets.has(key)) buckets.set(key, bucket);
      }
    }
    for (const child of o.children) visit(child);
  }
  for (const child of root.children) visit(child);

  const instances: THREE.InstancedMesh[] = [];
  const merged: THREE.Mesh[] = [];
  const remaining = new Map<string, Candidate[]>();
  let sourceMeshes = 0;
  for (const bucket of buckets.values()) {
    if (bucket.length < 2) {
      // Different geometries using the same material and vertex layout can
      // still share one regional draw via an ordinary merged BufferGeometry.
      for (const c of bucket) {
        const entries = Object.entries(c.mesh.geometry.attributes);
        if (entries.some(([,attr]) => (attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute)) continue;
        const signature = entries.sort(([a],[b])=>a.localeCompare(b)).map(([name,attr]) =>
          [name,attr.itemSize,attr.normalized,(attr as THREE.BufferAttribute).array.constructor.name].join(",")
        ).join(":");
        const k = c.region + ":" + signature;
        if (!remaining.has(k)) remaining.set(k, []);
        remaining.get(k)!.push(c);
      }
      continue;
    }
    const source = bucket[0].mesh;
    const batch = new THREE.InstancedMesh(source.geometry, source.material, bucket.length);
    batch.name = "static course props (" + bucket.length + ")";
    batch.castShadow = source.castShadow;
    batch.receiveShadow = source.receiveShadow;
    batch.renderOrder = source.renderOrder;
    batch.layers.mask = source.layers.mask;
    batch.frustumCulled = source.frustumCulled;
    batch.matrixAutoUpdate = false;
    batch.updateMatrix();
    bucket.forEach(({ matrix }, i) => batch.setMatrixAt(i, matrix));
    batch.instanceMatrix.needsUpdate = true;
    batch.computeBoundingBox();
    batch.computeBoundingSphere();
    for (const { mesh } of bucket) mesh.removeFromParent();
    root.add(batch);
    instances.push(batch);
    sourceMeshes += bucket.length;
  }
  // Merge only small local groups. Original cached resources are not disposed;
  // the baked per-level copies are released when that course is destroyed.
  for (const bucket of remaining.values()) {
    if (bucket.length < 2) continue;
    let vertices = 0;
    for (const {mesh} of bucket) vertices += mesh.geometry.index?.count || mesh.geometry.attributes.position.count;
    if (vertices > 96_000) continue;
    const geos: THREE.BufferGeometry[] = [];
    for (const {mesh,matrix} of bucket) {
      let g = mesh.geometry.clone();
      if (g.index) { const indexed = g; g = g.toNonIndexed(); indexed.dispose(); }
      g.clearGroups();
      g.applyMatrix4(matrix);
      geos.push(g);
    }
    const baked = mergeGeometries(geos,false);
    geos.forEach(g => g.dispose());
    // A differing layout or unsupported geometry must leave originals alone.
    if (!baked) continue;
    baked.computeBoundingBox();
    baked.computeBoundingSphere();
    const sample = bucket[0].mesh;
    const batch = new THREE.Mesh(baked,sample.material);
    batch.name = "merged static course props (" + bucket.length + ")";
    batch.castShadow = sample.castShadow;
    batch.receiveShadow = sample.receiveShadow;
    batch.renderOrder = sample.renderOrder;
    batch.layers.mask = sample.layers.mask;
    batch.frustumCulled = sample.frustumCulled;
    batch.matrixAutoUpdate = false;
    batch.updateMatrix();
    for (const {mesh} of bucket) mesh.removeFromParent();
    root.add(batch);
    merged.push(batch);
    sourceMeshes += bucket.length;
  }
  return {
    instances, merged,
    sourceMeshes,
    dispose() {
      for (const mesh of instances) {
        mesh.removeFromParent();
        mesh.dispose();
      }
      instances.length = 0;
      for (const mesh of merged) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      merged.length = 0;
    },
  };
}

export function batchCourse(course: Course): StaticBatches {
  const dynamic = new Set<THREE.Object3D>();
  const reserve = (o?: THREE.Object3D) => { if (o) dynamic.add(o); };
  for (const s of course.surfaces) {
    if (s.kind === "moving" || s.kind === "seesaw" || s.sink || s.bounce || s.belt) reserve(s.mesh);
  }
  for (const s of [...course.movers, ...course.pads, ...course.seesaws, ...course.sinks, ...course.belts]) reserve(s.mesh);
  for (const w of course.walls) {
    if (w.kind === "slider" || w.kind === "pillar" || w.kind === "piston") reserve(w.mesh);
  }
  for (const bar of course.bars) reserve(bar.mesh);
  for (const h of course.hammers) reserve(h.group);
  for (const tile of course.tiles) reserve(tile.mesh);
  for (const wind of course.winds) reserve(wind.streaks);
  for (const geyser of course.geysers) { reserve(geyser.mesh); reserve(geyser.column); }
  for (const bumper of course.bumpers) reserve(bumper.mesh);
  reserve(course.rl?.toy);
  return batchStaticMeshes(course.group, dynamic);
}
