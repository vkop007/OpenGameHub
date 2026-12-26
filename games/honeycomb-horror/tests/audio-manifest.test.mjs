import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {HorrorAudio} from '../src/audio.js';
const root=new URL('../',import.meta.url);

test('shipped audio manifest references only the bundled door creak; missing optional banks do not fetch',async()=>{
  const manifest=JSON.parse(readFileSync(new URL('assets/manifest.json',root),'utf8')).audio;
  assert.ok(existsSync(new URL(manifest.doorCreak,root)));
  assert.deepEqual(manifest.voices,{});
  assert.deepEqual(manifest.sfx,{});
  const audio=new HorrorAudio(manifest);
  audio.ctx={};
  const requests=[];
  audio._tryDecodeUrl=async url=>{requests.push(url);return {sample:true}};
  await audio._preloadCustomHorrorSamples();
  assert.deepEqual(requests,[]);
  assert.equal(audio.voiceBuffers.crawling_creature.length,0);
  assert.deepEqual(audio.sfxBuffers,{});
});
test('optional voice/SFX playback remains supported via explicit local manifest entries',async()=>{
  const audio=new HorrorAudio({voices:{
    crawling_creature:['assets/audio/voices/crawling_01.wav','https://example.invalid/remote.wav','assets/audio/../secret.wav']
  },sfx:{croc_growl:'assets/audio/sfx/croc_growl.mp3',bogus:'assets/audio/sfx/bogus.wav'}});
  audio.ctx={};
  const requests=[];
  audio._tryDecodeUrl=async url=>{requests.push(url);return {sample:true}};
  await audio._preloadCustomHorrorSamples();
  await audio._preloadCustomHorrorSamples();
  assert.deepEqual(requests,['assets/audio/voices/crawling_01.wav','assets/audio/sfx/croc_growl.mp3']);
  assert.equal(audio.voiceBuffers.crawling_creature.length,1);
  assert.ok(audio.sfxBuffers.croc_growl);
});
