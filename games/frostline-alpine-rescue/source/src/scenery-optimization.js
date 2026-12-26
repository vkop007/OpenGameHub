import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Spatial static batching (not a global merge). Only compatible, visible,
 * opaque static meshes supplied by the world are merged. Animated/hidden
 * mission objects, gates, instancing, custom per-object draw hooks and
 * partially drawn geometry remain independent.
 *
 * The merged attributes preserve every source vertex/normal/UV. Grouping by
 * material, static draw state and spatial tile limits the loss of fine
 * frustum culling. World matrices are baked into tile-relative coordinates
 * to avoid precision loss while moving along the course.
 */
export function batchStaticScenery(scene, roots, {
  excluded = [],
  tileSize = 96,
  minBatchSize = 2
} = {}) {
  const stats = { considered: 0, sourceMeshes: 0, outputMeshes: 0, batches: 0, skippedMerges: 0, vertices: 0 };
  if (!scene?.isScene || !Array.isArray(roots) || !Number.isFinite(tileSize) || tileSize <= 0) return stats;
  const protectedRoots = new Set(excluded.filter(Boolean));
  const partitions = new Map();
  const center = new THREE.Vector3();
  const shift = new THREE.Matrix4();
  scene.updateMatrixWorld(true);

  function visit(node, blocked = false) {
    if (blocked || protectedRoots.has(node) || !node.visible) return;
    if (node.isMesh) {
      stats.considered++;
      const g = node.geometry, material = node.material;
      const count = g?.index?.count ?? g?.attributes?.position?.count;
      const attributeNames = Object.keys(g?.attributes ?? {}).sort();
      const compatible =
        !node.isInstancedMesh && !node.isBatchedMesh && !node.isSkinnedMesh &&
        g?.isBufferGeometry && g.attributes.position && count > 0 &&
        g.drawRange.start === 0 && (g.drawRange.count === Infinity || g.drawRange.count >= count) &&
        Object.values(g.morphAttributes ?? {}).every(entries => entries.length === 0) &&
        !Array.isArray(material) && material?.isMaterial && !material.transparent &&
        !node.customDepthMaterial && !node.customDistanceMaterial &&
        node.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
        node.onAfterRender === THREE.Object3D.prototype.onAfterRender &&
        node.matrixWorld.determinant() > 0 &&
        attributeNames.every(name => {
          const a = g.attributes[name];
          return a.isBufferAttribute && !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute;
        });
      if (compatible) {
        if (!g.boundingBox) g.computeBoundingBox();
        center.copy(g.boundingBox.getCenter(center)).applyMatrix4(node.matrixWorld);
        const gx = Math.floor(center.x / tileSize), gz = Math.floor(center.z / tileSize);
        const signature = attributeNames.map(name => {
          const a = g.attributes[name];
          return [name,a.itemSize,a.normalized,a.array.constructor.name,a.gpuType].join(':');
        }).join(';');
        const key = [
          gx,gz,material.uuid,g.index ? 'indexed' : 'nonindexed',signature,
          Number(node.castShadow),Number(node.receiveShadow),node.renderOrder,node.layers.mask,
          Number(node.frustumCulled)
        ].join('|');
        if (!partitions.has(key)) partitions.set(key,{gx,gz,meshes:[],material});
        partitions.get(key).meshes.push(node);
      }
    }
    for (const child of node.children) visit(child);
  }
  for (const root of roots) {
    // A world group may be static while direct root terrain/road meshes are
    // already efficient. The caller chooses eligible groups explicitly.
    if (root?.isObject3D) visit(root);
  }

  const removedGeometries = new Set();
  for (const cell of partitions.values()) {
    if (cell.meshes.length < minBatchSize) continue;
    const sample = cell.meshes[0];
    const ox = cell.gx * tileSize, oz = cell.gz * tileSize;
    const geometryCopies = [];
    let merged = null;
    try {
      for (const mesh of cell.meshes) {
        shift.makeTranslation(-ox, 0, -oz).multiply(mesh.matrixWorld);
        geometryCopies.push(mesh.geometry.clone().applyMatrix4(shift));
      }
      merged = mergeGeometries(geometryCopies,false);
    } catch {
      // A rare unsupported attribute/index combination simply stays unmerged.
      // The game never loses scenery because an optimization failed.
    } finally {
      for (const g of geometryCopies) g.dispose();
    }
    if (!merged) { stats.skippedMerges++; continue; }
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const batch = new THREE.Mesh(merged, cell.material);
    batch.position.set(ox,0,oz);
    batch.name = 'Static scenery tile ' + cell.gx + '/' + cell.gz;
    batch.castShadow = sample.castShadow;
    batch.receiveShadow = sample.receiveShadow;
    batch.renderOrder = sample.renderOrder;
    batch.layers.mask = sample.layers.mask;
    batch.frustumCulled = sample.frustumCulled;
    batch.matrixAutoUpdate = false;
    batch.updateMatrix();
    scene.add(batch);
    for (const item of cell.meshes) {
      removedGeometries.add(item.geometry);
      item.removeFromParent();
    }
    stats.batches++;
    stats.sourceMeshes += cell.meshes.length;
    stats.outputMeshes++;
    stats.vertices += merged.attributes.position.count;
  }
  // Only dispose source buffers after confirming that no live scene object
  // shares them. Other geometry instances and materials retain their ownership.
  const retained = new Set();
  scene.traverse(o=>{if(o.geometry)retained.add(o.geometry)});
  for(const g of removedGeometries) if(!retained.has(g))g.dispose();
  stats.removedDrawables = stats.sourceMeshes - stats.outputMeshes;
  return stats;
}

/**
 * Distance hysteresis keeps high-quality needle cards around the actual rover
 * (not all 2 km of road simultaneously). More distant trees simplify only
 * after a threshold band; when the camera approaches they regain detail.
 */
export function treeTier(previous, distance, nearRoad, quality = 'medium') {
  const d=Number.isFinite(distance)?Math.max(0,distance):0;
  // High preserves detailed silhouettes farther down the valley; Low limits
  // distant vertex/alpha work while still keeping the player's nearby trees.
  const scale=quality==='high'?1.35:quality==='low'?.90:1;
  if(nearRoad&&(d<145*scale||(previous==='near'&&d<185*scale)))return 'near';
  if(d>525*scale||(previous==='ultra'&&d>465*scale))return 'ultra';
  return 'medium';
}

export function distanceToHorizontalBounds(bounds, position) {
  const dx = Math.max(bounds.minX-position.x,0,position.x-bounds.maxX);
  const dz = Math.max(bounds.minZ-position.z,0,position.z-bounds.maxZ);
  return Math.hypot(dx,dz);
}
