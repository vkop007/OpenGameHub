import { canCreateWebGL2 } from './graphics-capability.mjs';
import { showRuntimeHelp } from './last-light-shell.js';

// Keep the original supplied local engine byte-for-byte unchanged. The
// original catches its own asynchronous startup error internally; a true
// capability failure otherwise never reaches the shell or platform bridge.
async function bootstrap() {
  if (location.protocol!=='file:'&&!canCreateWebGL2()) {
    showRuntimeHelp('GRAPHICS UNAVAILABLE',
      'LAST LIGHT requires WebGL 2. Enable hardware acceleration or try a compatible recent browser, then retry the game.');
    return;
  }
  try { await import('./index-BQozMYvA.js'); }
  catch {
    showRuntimeHelp('GAME COULD NOT LOAD',
      'The local game engine files could not load. Retry the game.');
  }
}
bootstrap();
