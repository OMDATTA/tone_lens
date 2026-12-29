import { writeFile } from 'node:fs/promises';
import { specification } from './openapi.mjs';
import { cp, mkdir, rm } from 'node:fs/promises';
import { build } from 'esbuild';
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
await cp('public', 'dist', { recursive: true, filter: (p) => !p.endsWith('.mjs') });
await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  outfile: 'dist/site.js',
  define: { 'process.env.NODE_ENV': '"production"' },
});
await writeFile('dist/openapi.json', JSON.stringify(specification, null, 2));
