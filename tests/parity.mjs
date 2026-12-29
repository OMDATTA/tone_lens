import { infer, analyze } from '../public/engine.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const load = (name) => JSON.parse(fs.readFileSync('public/' + name + '.json'));
const m = load('models'),
  r = { ...load('report'), ...load('domains') };
for (const k of Object.keys(m)) {
  for (const [s, expected] of Object.entries(r[k].parity)) {
    const p = infer(m[k], s);
    assert.ok(
      expected.every((v, i) => Math.abs(v - p.scores[i]) < 1e-6),
      s,
    );
  }
}
assert.equal(analyze(m, '@user').reason, 'Limited vocabulary');
console.log('Python and JS scores match');
for (const s of [
  'I love waiting for the bus in the rain!',
  'I love it when my laptop crashes right before a deadline.',
  'Amazing, another meeting that could have been an email.',
  'The support team was helpful and the service was excellent.',
  'My order is late and nobody has answered my emails.',
  'The train arrives at noon.',
  'Oh great, another Monday. Just what I needed.',
  'Absolutely love being stuck in traffic for two hours.',
]) {
  const a = analyze(m, s);
  console.log(s, a.sentiment.label, a.sarcasm.scores[1].toFixed(2), a.reason);
}
