/**
 * Ghost-quiet crouched locomotion is a mobility/noise tradeoff only.
 * It never changes monster vision/line-of-sight, wall collision or terrain.
 * Water always uses original swimming slowdown and noisy splashes.
 */
export const STANCE=Object.freeze({
  walk:Object.freeze({speed:4.4,eye:1.7,step:.48,bobRate:8.5,bob:.045,noise:'walk',label:'Standing'}),
  sprint:Object.freeze({speed:6.8,eye:1.7,step:.34,bobRate:12.5,bob:.045,noise:'sprint',label:'Sprinting'}),
  crouch:Object.freeze({speed:2.45,eye:1.12,step:.67,bobRate:5.6,bob:.023,noise:'crouch',label:'Crouched'})
});
function profile(stance,inWater){
  const selected=STANCE[stance];
  return Object.freeze({...selected,stance:inWater?'swim':stance,sprinting:stance==='sprint',crouching:stance==='crouch',
    speed:selected.speed*(inWater?.38:1),eye:inWater?.44:selected.eye,
    step:selected.step/(inWater?.65:1),bobRate:selected.bobRate*(inWater?.6:1),
    bob:inWater?.075:selected.bob,noise:inWater?'splash':selected.noise,label:inWater?'Swimming':selected.label});
}
// Immutable profiles: per-frame movement does not allocate stance objects.
const modes=Object.freeze({walk:profile('walk',false),sprint:profile('sprint',false),crouch:profile('crouch',false),
  swim:profile('walk',true),swimSprint:profile('sprint',true)});
export function resolveLocomotion(crouching,sprintHeld,inWater){
  // A held Shift never silently overrides a selected quiet stance. C to
  // stand is explicit. In water crouching is unavailable, no stealth exploit.
  if(inWater)return sprintHeld?modes.swimSprint:modes.swim;
  if(crouching)return modes.crouch;
  return sprintHeld?modes.sprint:modes.walk;
}
