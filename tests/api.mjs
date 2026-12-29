import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { infer } from '../public/engine.mjs';
const models = JSON.parse(readFileSync('public/models.json'));
async function call(route, body, code = 200, method = body ? 'POST' : 'GET', mime = 'application/json') {
  const { default: handler } = await import('../api/' + route + '.js');
  const res = {
    setHeader(k, v) {
      this[k] = v;
    },
    status(s) {
      this.code = s;
      return this;
    },
    json(data) {
      this.data = data;
    },
  };
  await handler({ method, body, headers: { 'content-type': mime } }, res);
  assert.equal(res.code, code);
  assert.equal(res['Cache-Control'], 'no-store');
  return res.data;
}
const health = await call('health');
assert.equal(health.models, 6);
assert.equal(health.version, (await call('models')).version);
const text = 'Amazing, another meeting that could have been an email.';
for (const domain of ['sentiment', 'food', 'film']) {
  const result = await call('analyze', { text, domain });
  const batch = await call('batch', { texts: [text, '@USER'], domain });
  assert.equal(batch.summary.unscored, 1);
  assert.equal(batch.rows[0].reason, result.reason);
  for (const [key, model] of Object.entries(models)) {
    const p = infer(model, text);
    assert.deepEqual(Object.values(result.predictions[key].scores), p.scores);
    assert.deepEqual(result.predictions[key].cues, p.cues);
    assert.equal(result.predictions[key].label, p.label);
    assert.deepEqual(batch.rows[0].predictions[key].scores, result.predictions[key].scores);
    assert.equal(batch.rows[1].predictions[key].scores, null);
  }
}
await call('analyze', undefined, 405);
await call('analyze', { text }, 415, 'POST', 'text/plain');
for (const body of [
  {},
  { text: ' ' },
  { text: 'a'.repeat(1201) },
  { text: [] },
  { text, domain: 'constructor' },
])
  await call('analyze', body, 400);
for (const texts of [[], ['ok', null], Array(101).fill(text)]) await call('batch', { texts }, 400);
assert.equal((await call('batch', { texts: Array(100).fill(text) })).rows.length, 100);
console.log('API parity, abstentions, limits and error responses passed');
