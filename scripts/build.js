// Packs the whole app into one page, dist/Inpetus.html, that opens with a
// double-click and works without a server or a connection. Run `npm run setup` first.
// `--webm` also packs the WebM examples, for test browsers that cannot play MP4.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const at = (path) => new URL(path, root);
const text = (path) => readFile(at(path), 'utf8');
const base64 = async (path) => (await readFile(at(path))).toString('base64');

/** Replaces text that must occur exactly once, so an update that moves it fails loudly. */
function swap(source, from, to) {
  if (source.split(from).length !== 2) throw new Error(`Expected exactly one: ${from}`);
  return source.replace(from, () => to);
}

const patchEngine = (source) => swap(source,
  'async function instantiateAsync(binary, binaryFile, imports) {',
  'async function instantiateAsync(binary, binaryFile, imports) {\n  return WebAssembly.instantiate(globalThis.inpetusEngine(), imports);');

const packed = {
  name: 'packed',
  setup(b) {
    b.onResolve({ filter: /^\.\/files\.js$/ }, () => ({ path: fileURLToPath(at('scripts/packed/files.js')) }));
    b.onResolve({ filter: /^packed:engine$/ }, () => ({ path: 'engine', namespace: 'packed' }));
    b.onLoad({ filter: /.*/, namespace: 'packed' }, async () => ({ contents: patchEngine(await text('app/vendor/vision_wasm_internal.js')), loader: 'js' }));
  },
};
const bundle = await build({
  entryPoints: [fileURLToPath(at('app/js/main.js'))], plugins: [packed],
  bundle: true, write: false, minify: true, format: 'iife', target: ['safari16', 'chrome110', 'firefox115'],
  external: ['node:*'], logLevel: 'warning',
});

const fonts = await Promise.all([['Barlow', 'barlow', 400], ['Barlow', 'barlow', 500], ['Barlow', 'barlow', 600],
  ['Barlow Condensed', 'barlow-condensed', 600], ['Barlow Condensed', 'barlow-condensed', 700]].map(async ([family, id, weight]) =>
  `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${await base64(`node_modules/@fontsource/${id}/files/${id}-latin-${weight}-normal.woff2`)}) format('woff2')}`));

const clips = JSON.parse(await text('app/sample/sample.json')).flatMap((s) => s.clips.map((c) => c.file));
const types = process.argv.includes('--webm') ? ['mp4', 'webm'] : ['mp4'];
const paths = ['vendor/pose_landmarker_full.json', 'vendor/vision_wasm_internal.wasm', 'sample/sample.json',
  ...clips.flatMap((c) => types.map((t) => `sample/${c}.${t}`))];
const files = await Promise.all(paths.map(async (p) => `<script type="text/plain" data-file="${p}">${await base64(`app/${p}`)}</script>`));

// Stricter than the policy in app/index.html: this copy needs no network at all.
const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src blob: data:; media-src blob:; font-src data:">`;
const licenses = `<!--\nBody tracking: MediaPipe, Apache License 2.0\n${(await text('app/vendor/LICENSE.txt')).replaceAll('--', '- -')}\nFonts: Barlow, SIL Open Font License 1.1\n-->`;

let page = await text('app/index.html');
page = page.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, () => policy);
if (!page.includes(policy)) throw new Error('The page has no content policy to replace.');
page = page.replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]*>\n/, '').replace(/<meta name="claude:search"[^>]*>\n/, '');
page = swap(page, '<link rel="stylesheet" href="styles.css">', `<style>${fonts.join('')}\n${await text('app/styles.css')}</style>`);
page = swap(page, '<script type="module" src="js/main.js"></script>',
  `${files.join('\n')}\n<script>${bundle.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>\n${licenses}`);

await mkdir(at('dist/'), { recursive: true });
await writeFile(at('dist/Inpetus.html'), page);
console.log(`dist/Inpetus.html, ${(Buffer.byteLength(page) / 1e6).toFixed(0)} MB`);
