/**
 * A deliberate door-handling choice. E while crouched eases the original
 * animated door more slowly and with reduced, not zero, sound. All other
 * actors/actions use the original rates. Only the command that actually
 * changes direction owns the mode; immediate reset/reversal clears it.
 */
export const DOOR_MOTION=Object.freeze({
  normal:Object.freeze({gentle:false,speedScale:1,gain:1,noise:'door'}),
  gentle:Object.freeze({gentle:true,speedScale:.58,gain:.42,noise:'doorQuiet'})
});
export function commandDoor(door,open,gentle=false){
  if(!door||door.open===!!open)return null;
  door.open=!!open;
  door.pendingMotion={target:door.open,gentle:!!gentle};
  return gentle?DOOR_MOTION.gentle:DOOR_MOTION.normal;
}
export function commitDoorMotion(door){
  const pending=door.pendingMotion;
  door.motionGentle=!!(pending&&pending.target===door.open&&pending.gentle);
  door.pendingMotion=null;
  return motionProfile(door);
}
export function motionProfile(door){return door?.motionGentle?DOOR_MOTION.gentle:DOOR_MOTION.normal;}
export function clearDoorMotion(door){door.motionGentle=false;door.pendingMotion=null;}
export function doorMotionProgress(door){
  const progress=Math.max(0,Math.min(1,door?.progress||0));
  return door?.open?progress:1-progress;
}
