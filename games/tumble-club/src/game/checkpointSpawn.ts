/** Gate coordinates are independent of the authored spawn support.
 * Default behavior remains exactly the original checkpoint anchor; only a
 * checkpoint with explicitly authored static support elevation changes. */
export function checkpointSpawnAnchor(cp:{x:number;y:number;z:number;yaw:number;respawnGroundY?:number}){
  const groundY=typeof cp.respawnGroundY==="number"&&Number.isFinite(cp.respawnGroundY)?cp.respawnGroundY:cp.y;
  return {x:cp.x,y:groundY+.05,z:cp.z-.6,yaw:cp.yaw,groundY};
}
