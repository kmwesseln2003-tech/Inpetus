// Copies the body-tracking library into app/vendor and downloads its model.
import { mkdir, copyFile, writeFile, access } from 'node:fs/promises';

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';

const root = new URL('../', import.meta.url);
const vendor = new URL('app/vendor/', root);
const pkg = new URL('node_modules/@mediapipe/tasks-vision/', root);

await mkdir(vendor, { recursive: true });
await copyFile(new URL('vision_bundle.mjs', pkg), new URL('vision_bundle.mjs', vendor));
await copyFile(new URL('LICENSE', pkg), new URL('LICENSE.txt', vendor));
for (const name of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  await copyFile(new URL(`wasm/${name}`, pkg), new URL(name, vendor));
}

// Some web hosts refuse to serve unknown binary types, so the model is stored as text.
const model = new URL('pose_landmarker_full.json', vendor);
if (await access(model).then(() => false, () => true)) {
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`Model download failed: HTTP ${res.status}`);
  const base64 = Buffer.from(await res.arrayBuffer()).toString('base64');
  await writeFile(model, JSON.stringify({ base64 }));
}
console.log('Body tracking is ready in app/vendor.');
