/**
 * Conservative door-portal visibility for Honeycomb.
 *
 * The maze is a graph of opaque rooms connected by hinged doors. Only open or
 * moving portals can reveal another room. This reduces expensive documentary
 * wooden-door model rendering without changing collision, LOS, door progress,
 * AI, audio or the playable room graph.
 */
const OPEN_THRESHOLD = 0.008; // even a tiny animated opening is considered visible
export const isOpenPortal = (door) => !!door.open || door.progress > OPEN_THRESHOLD;
const distanceSq = (a,b) => (a.x-b.x)**2 + (a.z-b.z)**2;

/**
 * Precompute room-to-door adjacency. The function reads each live door's state
 * every frame; the graph and door progress remain owned by the game.
 */
export function createDoorVisibility(mazeGraph, doors, findRoomFn, roomRadius) {
  const rooms = mazeGraph.rooms;
  const adjacency = new Map(Array.from(rooms.keys(), (key) => [key, []]));
  const exterior = [];
  for (const door of doors) {
    adjacency.get(door.roomA)?.push(door);
    if (!door.isExterior && rooms.has(door.roomB)) adjacency.get(door.roomB)?.push(door);
    if (door.isExterior) exterior.push(door);
  }
  return (cameraPosition, disableCulling = false, maxDistance = 36) => {
    if (disableCulling || !cameraPosition) return { disabled: true };
    const exactRoom = findRoomFn(cameraPosition.x, cameraPosition.z);
    const visible = new Set();
    const queue = [];
    const seed = (key) => {
      if (!rooms.has(key) || visible.has(key)) return;
      visible.add(key);
      queue.push(key);
    };

    if (exactRoom) {
      seed(exactRoom.key);
    } else {
      // findRoomAt intentionally has a small gap near hex edges. Do not let
      // the scene pop while the camera crosses that gap or a near portal.
      let best = null;
      let bestSq = (roomRadius + 0.85)**2;
      for (const room of rooms.values()) {
        const d2 = distanceSq(cameraPosition, room.center);
        if (d2 <= bestSq) { best = room; bestSq = d2; }
      }
      if (best) seed(best.key);
      // Looking through any open nearby outer doorway from the forest/water
      // can reveal its room, even if several such entrances are in sight.
      const radiusSq = (maxDistance + 4.0)**2;
      for (const door of exterior) {
        if (isOpenPortal(door) && distanceSq(cameraPosition, door.center) <= radiusSq) {
          seed(door.roomA);
        }
      }
    }

    let maySeeExterior = !exactRoom;
    if (exactRoom) {
      // Camera positions can briefly straddle a portal plane. Include both
      // adjacent rooms if an animated/open door is extremely close.
      for (const door of adjacency.get(exactRoom.key) || []) {
        if (isOpenPortal(door) && distanceSq(cameraPosition,door.center) < 2.0**2) {
          seed(door.roomA);
          if (!door.isExterior) seed(door.roomB);
          else maySeeExterior = true;
        }
      }
    }

    for (let i = 0; i < queue.length; i++) {
      const roomKey = queue[i];
      for (const door of adjacency.get(roomKey) || []) {
        if (!isOpenPortal(door)) continue;
        if (door.isExterior) {
          // An open exit can reveal the lake and other exterior-facing doors.
          // Keep the exterior conservatively visible from that viewpoint.
          maySeeExterior = true;
        } else {
          seed(door.roomA === roomKey ? door.roomB : door.roomA);
        }
      }
    }
    return { disabled: false, visible, maySeeExterior, cameraPosition };
  };
}

export function canRenderDoorFrom(door, query) {
  if (!query || query.disabled) return true;
  if (query.visible.has(door.roomA) || query.visible.has(door.roomB)) return true;
  if (!door.isExterior || !query.maySeeExterior) return false;
  if (!door.normal || !query.cameraPosition || isOpenPortal(door)) return true;
  // A closed exterior door is embedded into an opaque facade. Its outward
  // side must face the external viewer; retain a generous corner margin,
  // and always render moving portals to avoid clipping a swinging leaf.
  const p=query.cameraPosition, n=door.normal;
  const side=(p.x-door.center.x)*n.x+(p.z-door.center.z)*n.z;
  return side>=-1.6;
}

/**
 * Group identical static props by spatial cell. The renderer frustum-culls each
 * instance batch (including shadow passes) based on calculated geometry bounds.
 * Scene placement and colliders are not changed by batching.
 */
export function binInstanceTransforms(matrices, cellSize = 32) {
  if (!Number.isFinite(cellSize) || cellSize <= 0) return [matrices];
  const bins=new Map();
  for (const matrix of matrices) {
    const x=matrix.elements[12], z=matrix.elements[14];
    const key=`${Math.floor(x/cellSize)},${Math.floor(z/cellSize)}`;
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(matrix);
  }
  return Array.from(bins.values());
}

/**
 * Exterior visibility is a separate conservative draw-only optimization.
 * A graph query that sees no exterior is necessary but not sufficient:
 * findRoomAt's radial approximation overlaps a little beyond the true
 * hexagonal wall faces. Also require the camera to be safely inside all six
 * half-spaces, above the floor and below the ceiling. On any seam, unknown
 * room, aerial view, moving/open external portal, or invalid input, keep
 * the complete exterior rendered. Never use this to change simulation.
 */
export function shouldRenderExterior(query, camera, room, roomRadius, wallHeight, wallThickness) {
  if (!query || query.disabled || query.maySeeExterior !== false || !room || !camera ||
      !query.visible?.has(room.key) ||
      ![camera.x,camera.y,camera.z,roomRadius,wallHeight,wallThickness].every(Number.isFinite)) return true;
  if (camera.y < .08 || camera.y > wallHeight - .12) return true;
  const apothem=roomRadius*Math.sqrt(3)*.5;
  const safetyMargin=wallThickness*.5+.20;
  const dx=camera.x-room.center.x,dz=camera.z-room.center.z;
  for(let dir=0;dir<6;dir++){
    const angle=-Math.PI*.5+dir*Math.PI/3;
    if(dx*Math.cos(angle)+dz*Math.sin(angle)>apothem-safetyMargin)return true;
  }
  return false;
}
