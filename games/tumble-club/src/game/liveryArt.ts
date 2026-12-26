import * as THREE from "three";
import type { CharacterDef } from "./core";
export const LIVERY_WIDTH=512,LIVERY_HEIGHT=256;
/** Satin toy shell retains a highlight without washing out the racing kit. */
export const LIVERY_FINISH={roughness:.47,clearcoat:.26,clearcoatRoughness:.33,sheen:.10} as const;
export const racerBibNumber=(id:number)=>String(Number.isInteger(id)&&id>0?id:1).padStart(2,"0");

/** Original sports racing livery designed for the existing spherical body
 * UV. No new meshes, labels, shader passes or material slots. The larger
 * white-on-ink numeral reads from the actual behind-player camera. Broad
 * wrap bands and tapered accents stay recognizable at small mip levels. */
export function paintRaceLivery(ctx:CanvasRenderingContext2D,def:CharacterDef,id:number){
  const base=new THREE.Color(def.color),accent=new THREE.Color(def.accent);
  const ink=new THREE.Color(0x173b46);
  const css=(c:THREE.Color)=>"#"+c.getHexString();
  const coat=ctx.createLinearGradient(0,0,0,LIVERY_HEIGHT);
  coat.addColorStop(0,css(base.clone().multiplyScalar(.90).lerp(new THREE.Color(0xffffff),.035)));
  coat.addColorStop(.38,css(base.clone().multiplyScalar(.78)));
  coat.addColorStop(.74,css(base.clone().multiplyScalar(.71)));
  coat.addColorStop(1,css(base.clone().multiplyScalar(.45)));
  ctx.fillStyle=coat;ctx.fillRect(0,0,LIVERY_WIDTH,LIVERY_HEIGHT);

  // Seamless broad racing belt remains readable through mip filtering.
  ctx.fillStyle=css(base.clone().multiplyScalar(.24).lerp(ink,.15));
  ctx.fillRect(0,158,LIVERY_WIDTH,32);
  ctx.fillStyle=css(accent);ctx.fillRect(0,159,LIVERY_WIDTH,6);
  ctx.fillStyle="#fff6e6";ctx.fillRect(0,166,LIVERY_WIDTH,2);
  ctx.fillStyle=css(accent.clone().multiplyScalar(.75));ctx.fillRect(0,184,LIVERY_WIDTH,4);
  ctx.fillStyle=css(base.clone().multiplyScalar(.48));ctx.fillRect(0,191,LIVERY_WIDTH,3);

  // Two swept panels beside the rear number, painted on the same shell.
  // Keep front face zone and the U seam clear of any discontinuous shapes.
  const sweep=(left:boolean)=>{
    const x=left?324:444,sign=left?-1:1;
    ctx.beginPath();ctx.moveTo(x,66);ctx.lineTo(x+sign*37,85);ctx.lineTo(x+sign*31,143);ctx.lineTo(x,151);ctx.closePath();
    ctx.fillStyle=css(base.clone().multiplyScalar(.43));ctx.fill();
    ctx.beginPath();ctx.moveTo(x+sign*9,74);ctx.lineTo(x+sign*29,86);ctx.lineTo(x+sign*24,101);ctx.lineTo(x+sign*9,91);ctx.closePath();
    ctx.fillStyle=css(accent);ctx.fill();
  };sweep(true);sweep(false);

  // Larger two-digit race badge. A bright edge and the dense ink center
  // hold contrast under all three original world lighting conditions.
  ctx.save();ctx.translate(384,112);
  ctx.fillStyle=css(base.clone().multiplyScalar(.30));ctx.beginPath();ctx.roundRect(-58,-42,116,86,19);ctx.fill();
  ctx.fillStyle="#fff6e6";ctx.beginPath();ctx.roundRect(-54,-39,108,79,16);ctx.fill();
  ctx.fillStyle="#173b46";ctx.beginPath();ctx.roundRect(-49,-34,98,69,12);ctx.fill();
  ctx.fillStyle=css(accent);ctx.beginPath();ctx.roundRect(-26,-30,52,6,3);ctx.fill();
  ctx.font="bold 44px Fredoka, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.fillStyle="#fff9ec";ctx.fillText(racerBibNumber(id),0,4);
  ctx.fillStyle=css(accent);ctx.fillRect(-30,26,18,3);ctx.fillRect(12,26,18,3);
  ctx.restore();
}
