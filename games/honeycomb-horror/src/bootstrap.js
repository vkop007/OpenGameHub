import {initializeGameBridge,showBootFailure,WebGLUnavailableError,WEBGL_RECOVERY,LOAD_RECOVERY} from './game-boot.js?v=1';
window.__READY=false;
window.__BOOT_FAILED=false;
initializeGameBridge();
// Catch module/renderer startup failures as well as asynchronous game init.
import('./main.js?v=45').catch(error=>{
  if(location.protocol==='file:')return; // main's explicit local server guidance remains visible
  if(error instanceof WebGLUnavailableError)showBootFailure(WEBGL_RECOVERY,'Graphics unavailable');
  else{
    console.warn('Honeycomb boot failed:',error);
    showBootFailure(LOAD_RECOVERY);
  }
});
