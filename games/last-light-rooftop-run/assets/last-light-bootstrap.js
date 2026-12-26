import { canCreateWebGL2 } from './graphics-capability.mjs';
import { showRuntimeHelp } from './last-light-shell.js';
import { prepareSkyline, getSkylineState, disposeSkyline } from './scene-profile.mjs';
import { prepareCityArt, disposeCityArt } from './city-art.mjs';

// Keep the original supplied local engine byte-for-byte unchanged. The
// original catches its own asynchronous startup error internally; a true
// capability failure otherwise never reaches the shell or platform bridge.
async function bootstrap() {
  if (location.protocol!=='file:'&&!canCreateWebGL2()) {
    showRuntimeHelp('GRAPHICS UNAVAILABLE',
      'LAST LIGHT requires WebGL 2. Enable hardware acceleration or try a compatible recent browser, then retry the game.');
    return;
  }
  const artLabel=document.getElementById('loading-status');
  if(artLabel)artLabel.textContent='Preparing city façade materials…';
  await prepareCityArt();
  if (getSkylineState().requested==='night') {
    const label=document.getElementById('loading-status');
    if(label)label.textContent='Preparing City Night skyline…';
    await prepareSkyline();
  }
  try { await import('./index-BQozMYvA.js'); }
  catch {
    disposeSkyline();
    disposeCityArt();
    showRuntimeHelp('GAME COULD NOT LOAD',
      'The local game engine files could not load. Retry the game.');
  }
}
bootstrap();
