import { courseId } from './run-insights.mjs';
import { AUTHORED_SUN, NATIVE_CONTROL_LIMITS, applyNativeLighting, findNativeControl } from './scenic-lighting-presets.mjs';

// Physically grounded art-direction controls for the original renderer.
// The original environment, sky color, sun azimuth/elevation, shadow logic
// and geometry stay intact; balanced stronger sunlight and lower exposure,
// modest aerial haze and controlled bloom use the original native setters.
const profile=(id,sunIntensity,exposure,fogDensity,bloomStrength)=>Object.freeze({
 ...AUTHORED_SUN[id],sunIntensity,exposure,fogDensity,bloomStrength
});
export const MISSION_CINEMATIC=Object.freeze({
 1:profile(1,4.4,1.02,.0030,.20),
 2:profile(2,3.8,1.08,.0034,.26),
 3:profile(3,3.0,1.14,.0028,.34)
});
export function missionLook(course){return MISSION_CINEMATIC[courseId(course)]??null;}
export function originalMissionUrl(course,href=location.href){
 const url=new URL(href);
 for(const p of ['view','clean','scenic','inspect','cam','bench'])url.searchParams.delete(p);
 url.searchParams.set('level',String(courseId(course)??1));return url;
}

/**
 * Apply only through the original native lil-gui controls in a regular
 * mission. Unlike scenic camera controls, NEVER call teleportToView in
 * gameplay: the normal engine already refreshes its sun shadow focus.
 * A selected look follows course selection in this session. Exact original
 * reset reloads from the untimed launch menu (explicitly disclosed).
 */
export function createMissionLighting({buttons,status,getState,getCourse,getReady,getGui}){
 let selected='authored',appliedCourse=null,failed=false,available=null;
 function setStatus(text){if(status.textContent!==text)status.textContent=text;}
 function updateButtons(){
  for(const b of buttons){
   b.setAttribute('aria-pressed',String(b.dataset.missionLook===selected));
   b.disabled=b.dataset.missionLook==='cinematic'&&!available;
  }
 }
 function compatibility(force=false){
  if(!getReady())return false;
  if(available!==null&&!force)return available;
  const gui=getGui(),okay=Object.keys(NATIVE_CONTROL_LIMITS).every(k=>findNativeControl(gui,k));
  if(available!==okay){
   available=okay;updateButtons();
   if(!okay)setStatus('Cinematic unavailable · original renderer controls retained');
   else if(selected==='authored')setStatus('Original authored lighting.');
  }
  return okay;
 }
 function apply(course){
  if(!compatibility(true))return false;
  const id=courseId(course),values=missionLook(id);
  if(!values)return false;
  let success=false;
  try{success=applyNativeLighting(getGui(),values);}catch{}
  appliedCourse=id;failed=!success;selected=success?'cinematic':'custom';
  updateButtons();
  setStatus(success?'Cinematic · richer sun, balanced exposure and aerial haze.':'Native lighting changed incompletely. Original reload restores the scene.');
  return success;
 }
 function update(course=getCourse(),state=getState()){
  if(!getReady())return;
  compatibility();
  const id=courseId(course);if(!id)return;
  // Course selection rebuilds original lighting. Reapply only at a new
  // course and only if explicitly selected; not every frame or attempt.
  if(selected==='cinematic'&&!failed&&appliedCourse!==id&&['menu','ready','running'].includes(state))apply(id);
 }
 function select(value){
  const course=courseId(getCourse());
  if(!course||!getReady()||getState()!=='menu')return;
  if(value==='authored'){
   if(selected!=='authored')location.replace(originalMissionUrl(course).href);
  }else if(value==='cinematic'&&selected!=='cinematic')apply(course);
 }
 buttons.forEach(b=>b.addEventListener('click',()=>select(b.dataset.missionLook)));
 updateButtons();
 return {update};
}
