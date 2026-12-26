/**
 * Test capability on a detached 1x1 surface, NOT the engine's canvas.
 * Creating the real canvas context first would lock its antialias/alpha/
 * depth/power preference options and change original renderer behavior.
 * Accept hardware or software WebGL2; a slow GPU is still a valid context.
 */
export function canCreateWebGL2(createCanvas=()=>document.createElement('canvas')) {
  let gl=null,probe=null;
  try {
    probe=createCanvas();probe.width=1;probe.height=1;
    gl=probe.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,failIfMajorPerformanceCaveat:false});
    return !!gl;
  } catch {return false;}
  finally {
    // Only release the detached temporary probe, never the actual game's
    // context. Some compatible implementations have no lose-context ext.
    if(gl)try{gl.getExtension('WEBGL_lose_context')?.loseContext();}catch{}
    probe=null;gl=null;
  }
}
