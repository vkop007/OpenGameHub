import { build } from 'vite';
import { copyFile, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The OpenGameHub adapter intentionally never installs game dependencies.
// Regenerate its checked-in self-contained runtime from the readable template
// and source. A failed build or incomplete inline payload cannot replace it.
const root = fileURLToPath(new URL('.', import.meta.url));
process.chdir(root);
await build();
const compiledPath = new URL('dist/index.source.html', import.meta.url);
const compiled = await readFile(compiledPath, 'utf8');
if (!compiled.includes('<script type="module"') || !compiled.includes('id="root"') ||
    /<script[^>]+\bsrc\s*=/.test(compiled) || /fonts\.googleapis\.com|fonts\.gstatic\.com/.test(compiled)) {
  throw new Error('Expected a fully inlined, offline Tumble Club runtime.');
}
const candidate = new URL('index.html.next', import.meta.url);
try {
  await writeFile(candidate, compiled);
  await copyFile(compiledPath, new URL('dist/index.html', import.meta.url));
  await rename(candidate, new URL('index.html', import.meta.url));
} finally {
  await rm(candidate, {force:true});
}
console.log('Updated self-contained index.html and dist/index.html.');
