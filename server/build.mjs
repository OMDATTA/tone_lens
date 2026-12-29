import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { specification } from './openapi.mjs';
import { cp, mkdir, rm } from 'node:fs/promises';
import { build } from 'esbuild';
const weights = await readFile('public/models.json');
const version = createHash('sha256').update(weights).digest('hex').slice(0, 12);
const benchmark = JSON.parse(await readFile('server/thresholds.json'));
const reference = JSON.parse(await readFile('public/report.json')).sarcasm;
assert.equal(version, benchmark.version, 'Rebuild the threshold study for these weights');
assert.equal(reference.threshold, benchmark.threshold);
const { tn, fp, fn, tp } = benchmark.test.curve.find((point) => point.threshold === reference.threshold);
assert.deepEqual(
  [
    [tn, fp],
    [fn, tp],
  ],
  reference.confusion,
);
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
await cp('public', 'dist', { recursive: true, filter: (p) => !p.endsWith('.mjs') });
await mkdir('dist/weights');
const weightURL = 'weights/' + version + '.json';
await writeFile('dist/' + weightURL, weights);
const html = await readFile('dist/index.html', 'utf8');
await writeFile(
  'dist/index.html',
  html.replace(
    '</head>',
    `<link rel="preload" as="fetch" href="${weightURL}" crossorigin="anonymous" /></head>`,
  ),
);
await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  outfile: 'dist/site.js',
  define: {
    MODEL_URL: JSON.stringify(weightURL),
    MODEL_RELEASE: JSON.stringify(version),
    'process.env.NODE_ENV': '"production"',
  },
});
await writeFile('dist/openapi.json', JSON.stringify(specification, null, 2));
