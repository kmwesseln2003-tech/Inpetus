// Stands in for app/js/files.js in the single-file copy. Every file sits in the
// page as base64 text, because a page opened from disk may not fetch its neighbours.
import { PoseLandmarker } from '../../app/vendor/vision_bundle.mjs';
import ModuleFactory from 'packed:engine';

const element = (path) => document.querySelector(`script[data-file="${path}"]`);

function bytes(path) {
  const binary = atob(element(path).textContent);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < out.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

// The engine loader asks for its binary through this. See patchEngine in scripts/build.js.
globalThis.inpetusEngine = () => bytes('vendor/vision_wasm_internal.wasm');

export async function readJson(path) {
  return JSON.parse(new TextDecoder().decode(bytes(path)));
}

const urls = new Map();
export function clipUrl(name) {
  const video = document.createElement('video');
  const type = ['mp4', 'webm'].find((t) => element(`sample/${name}.${t}`) && (t === 'mp4'
    ? video.canPlayType('video/mp4; codecs="avc1.64001f"') : video.canPlayType('video/webm; codecs="vp8"')));
  if (!type) throw new Error('This browser cannot play the example.');
  const path = `sample/${name}.${type}`;
  if (!urls.has(path)) urls.set(path, URL.createObjectURL(new Blob([bytes(path)], { type: `video/${type}` })));
  return urls.get(path);
}

export async function loadVision() {
  return {
    PoseLandmarker,
    // The library clears the factory after each start, so hand it over again every time.
    engine: () => { globalThis.ModuleFactory = ModuleFactory; return { wasmLoaderPath: '', wasmBinaryPath: 'packed' }; },
  };
}
