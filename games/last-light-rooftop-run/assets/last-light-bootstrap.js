import { canCreateWebGL2 } from './graphics-capability.mjs';
import { showRuntimeHelp, isTerminalGraphicsFailure } from './last-light-shell.js';
import { prepareSkyline, getSkylineState, disposeSkyline } from './scene-profile.mjs';
import { prepareCityArt, disposeCityArt } from './city-art.mjs';
import { installRoughnessRG8, disposeRoughnessRG8 } from './roughness-rg8.mjs';
import { installFernVariants, disposeFernVariants } from './fern-variants.mjs';
import { installCraneLattice, disposeCraneLattice } from './crane-lattice.mjs';
import { installStreetGrade, disposeStreetGrade } from './street-grade.mjs';

// Native engine keeps original startup with scoped city / roughness / fern hooks. The
// original catches its own asynchronous startup error internally; a true
// capability failure otherwise never reaches the shell or platform bridge.
async function bootstrap() {
  if (isTerminalGraphicsFailure()) return;
  if (location.protocol!=='file:'&&!canCreateWebGL2()) {
    showRuntimeHelp('GRAPHICS UNAVAILABLE',
      'LAST LIGHT requires WebGL 2. Enable hardware acceleration or try a compatible recent browser, then retry the game.');
    return;
  }
  const artLabel=document.getElementById('loading-status');
  if(artLabel)artLabel.textContent='Preparing city façade materials…';
  await prepareCityArt(isTerminalGraphicsFailure);
  if (isTerminalGraphicsFailure()) { disposeCityArt(); return; }
  if (getSkylineState().requested==='night') {
    const label=document.getElementById('loading-status');
    if(label)label.textContent='Preparing City Night skyline…';
    await prepareSkyline();
    if (isTerminalGraphicsFailure()) { disposeSkyline(); disposeCityArt(); return; }
  }
  installRoughnessRG8();
  installFernVariants();
  installCraneLattice(isTerminalGraphicsFailure);
  installStreetGrade(isTerminalGraphicsFailure);
  try { await import('./index-BQozMYvA.js'); }
  catch {
    disposeSkyline();
    disposeCityArt();
    disposeRoughnessRG8();
    disposeFernVariants();
    disposeCraneLattice();
    disposeStreetGrade();
    showRuntimeHelp('GAME COULD NOT LOAD',
      'The local game engine files could not load. Retry the game.');
  }
}
bootstrap();
