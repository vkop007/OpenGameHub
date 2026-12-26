/** Hard physical pixel and per-axis cap for Three r187 WebGL drawing
 * buffer. Preserve the exact prior rounded DPR whenever it actually
 * meets all limits. Only waive the old .5 floor or nearest rounding when
 * they would over-allocate. No asset resolution or HUD/CSS changes. */
function positiveInt(n,label){if(!Number.isFinite(n)||n<1)throw RangeError('Invalid '+label);return Math.floor(n);}
export function chooseFrostlineBacking(width,height,wanted,cap,maxPixels,limits={}){
 const cssWidth=positiveInt(width,'CSS width'),cssHeight=positiveInt(height,'CSS height'),budget=positiveInt(maxPixels,'pixel budget');
 if(!Number.isFinite(wanted)||wanted<=0||!Number.isFinite(cap)||cap<=0)throw RangeError('Invalid desired DPR/cap');
 const maxW=limits.maxWidth===undefined?Number.MAX_SAFE_INTEGER:positiveInt(limits.maxWidth,'axis width'),maxH=limits.maxHeight===undefined?Number.MAX_SAFE_INTEGER:positiveInt(limits.maxHeight,'axis height');
 const budgetDpr=Math.sqrt(budget/(cssWidth*cssHeight));
 const compatibilityRatio=Math.round(Math.min(Math.max(Math.min(wanted,cap,budgetDpr),.5),cap)*100)/100;
 const dim=ratio=>[Math.floor(cssWidth*ratio),Math.floor(cssHeight*ratio)];
 const safe=(w,h)=>w>=1&&h>=1&&w<=maxW&&h<=maxH&&w*h<=budget;
 const result=(ratio,w,h,reason,logicalWidth=cssWidth,logicalHeight=cssHeight)=>({cssWidth,cssHeight,logicalWidth,logicalHeight,pixelRatio:ratio,backingWidth:w,backingHeight:h,pixels:w*h,budget,maxWidth:maxW,maxHeight:maxH,compatibilityRatio,reason,waivedFloor:Math.min(w/cssWidth,h/cssHeight)<.5});
 const [legacyW,legacyH]=dim(compatibilityRatio);
 if(compatibilityRatio>0&&compatibilityRatio<=cap&&safe(legacyW,legacyH))return result(compatibilityRatio,legacyW,legacyH,'legacy-safe');
 // Exact positive cap ratio avoids unnecessary hundredth-DPR loss on a
 // near-budget normal display and handles very large CSS dimensions.
 const hardMax=Math.min(Math.max(wanted,.5),cap,budgetDpr,maxW/cssWidth,maxH/cssHeight);
 let ratio=hardMax;
 for(let step=0;step<4;step++){
  const [w,h]=dim(ratio);if(safe(w,h))return result(ratio,w,h,'hard-cap');
  if(w<1||h<1)break;
  ratio*=1-1e-11;
 }
 // Extremely narrow CSS can be impossible with one uniform ratio and a
 // minimum physical pixel. Keep the actual backing nonzero and strictly
 // bounded, with CSS aspect still owned by the caller/camera. Ordinary
 // browser/game viewport sizes use the ratio path above.
 let w=Math.max(1,Math.min(maxW,Math.floor(cssWidth*hardMax))),h=Math.max(1,Math.min(maxH,Math.floor(cssHeight*hardMax)));
 if(w*h>budget){if(w>=h)w=Math.max(1,Math.min(w,Math.floor(budget/h)));else h=Math.max(1,Math.min(h,Math.floor(budget/w)));}
 if(w*h>budget){w=1;h=1;}
 return result(1,w,h,'extreme-aspect-safe-backing',w,h);
}

/** Atomic actual Three call: avoids setSize at stale DPR or setPixelRatio
 * at stale larger dimensions. CSS remains width/height:100% in Frostline. */
export function applyFrostlineBacking(renderer,plan,sizeTarget){
 const previous=renderer.getSize(sizeTarget);
 if(previous.x===plan.logicalWidth&&previous.y===plan.logicalHeight&&renderer.getPixelRatio()===plan.pixelRatio&&renderer.domElement.width===plan.backingWidth&&renderer.domElement.height===plan.backingHeight)return false;
 // Three r187 assigns canvas.width before canvas.height internally.
 // A rare landscape/portrait cross-product or tier drop could otherwise
 // momentarily exceed the new cap even with two valid endpoints. Use a
 // synchronous, no-render 1×1 bridge only for that unsafe cross product.
 // Real WebGL per-axis limits are far below the minimum tier pixel budget.
 const oldHeight=renderer.domElement.height;
 if(plan.backingWidth*oldHeight>plan.budget||oldHeight>plan.maxHeight)renderer.setDrawingBufferSize(1,1,1);
 renderer.setDrawingBufferSize(plan.logicalWidth,plan.logicalHeight,plan.pixelRatio);
 return true;
}
