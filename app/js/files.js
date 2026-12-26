// Where the app gets its own files. The single-file copy swaps this module for
// scripts/packed/files.js, which reads them from inside the page instead.
const root = new URL('../', import.meta.url);

export async function readJson(path) {
  const res = await fetch(new URL(path, root));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Address of an example video in a format this browser plays. */
export function clipUrl(name) {
  const webm = document.createElement('video').canPlayType('video/webm; codecs="vp9"');
  return new URL(`sample/${name}.${webm ? 'webm' : 'mp4'}`, root).href;
}

/** The body-tracking library, and where it finds its engine. */
export async function loadVision() {
  const { PoseLandmarker } = await import(new URL('vendor/vision_bundle.mjs', root));
  return {
    PoseLandmarker,
    engine: () => ({
      wasmLoaderPath: new URL('vendor/vision_wasm_internal.js', root).href,
      wasmBinaryPath: new URL('vendor/vision_wasm_internal.wasm', root).href,
    }),
  };
}
