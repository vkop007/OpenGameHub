import { courseId } from './run-insights.mjs';
// Values in the original r175 game's applyLightingTheme per course.
// Native lil-gui NumberController snaps to its declared step; authored reset
// reloads the exact original scene (not an approximate inverse transform).
export const AUTHORED_SUN = Object.freeze({
  1:Object.freeze({sunElevation:16,sunAzimuth:228}),
  2:Object.freeze({sunElevation:9.5,sunAzimuth:245}),
  3:Object.freeze({sunElevation:18,sunAzimuth:210})
});
const look=(sunElevation,sunAzimuth,sunIntensity,exposure,fogDensity,bloomStrength)=>Object.freeze({
  sunElevation,sunAzimuth,sunIntensity,exposure,fogDensity,bloomStrength
});
export const SCENIC_LOOKS = Object.freeze({
  1:Object.freeze({contrast:look(16,228,4.5,1.00,.0014,.18),haze:look(16,228,2.5,1.12,.0042,.18)}),
  2:Object.freeze({contrast:look(9.5,245,3.8,1.04,.0018,.22),haze:look(9.5,245,2.1,1.18,.0040,.24)}),
  3:Object.freeze({contrast:look(18,210,3.3,1.10,.0014,.24),haze:look(18,210,1.8,1.24,.0040,.42)})
});
export const NATIVE_CONTROL_LIMITS = Object.freeze({
  sunElevation:[4,45,.5],sunAzimuth:[0,360,1],sunIntensity:[.5,6,.1],
  exposure:[.5,1.8,.02],fogDensity:[0,.008,.0002],bloomStrength:[0,1.2,.02]
});
export function isValidNativeValue(key,v) {
  const a=NATIVE_CONTROL_LIMITS[key];
  if(!a||!Number.isFinite(v))return false;
  const [min,max,step]=a,n=(v-min)/step;
  return v>=min-1e-8&&v<=max+1e-8&&Math.abs(n-Math.round(n))<1e-6;
}
export function scenicLook(course,id){return SCENIC_LOOKS[courseId(course)]?.[id]??null;}
export function findNativeControl(gui,key){
  if(!gui||!NATIVE_CONTROL_LIMITS[key])return null;
  const controller=Array.from(gui.querySelectorAll('.controller')).find(c=>c.querySelector('.name')?.textContent.trim()===key);
  const input=controller?.querySelector('input');
  return input?{controller,input,fill:controller.querySelector('.slider .fill')}:null;
}
// Uses only the already-instantiated original lil-gui input. The native
// NumberController listens on 'input', snaps and calls its renderer callback.
// No access to private renderer/material internals and no CSS filter.
export function applyNativeLighting(gui,values) {
  if(!gui||!values||typeof values!=='object')return false;
  const controls=Object.entries(values).map(([key,value])=>({key,value,native:findNativeControl(gui,key)}));
  if(!controls.length||controls.some(c=>!c.native||!isValidNativeValue(c.key,c.value)))return false;
  for(const {value,native} of controls){
    native.input.value=String(value);
    native.input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  return controls.every(({value,native})=>Math.abs(Number(native.input.value)-value)<1e-6);
}
export function nativeLightingSnapshot(gui,keys=Object.keys(NATIVE_CONTROL_LIMITS)){
  return keys.map(key=>{
    const c=findNativeControl(gui,key);
    return c?[key,c.input.value,c.fill?.style.width??''].join(':'):key+':missing';
  }).join('|');
}
