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
  assert.equal(
    res['Cache-Control'],
    route === 'benchmarks' ? 'public, max-age=60, s-maxage=300' : 'no-store',
  );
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
const matrix = [
  [3, 0, 1],
  [0, 2, 0],
  [1, 0, 3],
];
const audit = await call('evaluate', { matrix });
assert.equal(audit.accuracy, 0.8);
assert.equal(audit.macroF1, 2.5 / 3);
assert.equal(audit.weightedF1, 0.8);
assert.equal(audit.total, 10);
assert.equal(audit.perClass[0].precision, 0.75);
const one = await call('evaluate', {
  matrix: [
    [1, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ],
});
assert.equal(one.kappa, null);
assert.equal(one.perClass[1].f1, null);
assert.equal(one.macroF1, 1);
for (const invalid of [
  [],
  null,
  [[1]],
  matrix.map((r) => r.map(() => 0)),
  [[-1, 0.5, 1], matrix[1], matrix[2]],
])
  await call('evaluate', { matrix: invalid }, 400);
const evaluation = await call('evaluate', { texts: [text, '@USER'], labels: ['Positive', 'Neutral'] });
for (const key of ['sentiment', 'food', 'film']) {
  assert.equal(evaluation.reports[key].scored, 1);
  assert.equal(evaluation.reports[key].unscored, 1);
}
await call('evaluate', { texts: [text], labels: [] }, 400);
await call('pair', { texts: [text] }, 400);
const pair = await call('pair', { texts: ['bad', 'good'] });
assert.equal(pair.changes.sentiment.changed, true);
assert.ok(pair.changes.sentiment.changePP.Positive > 0);
assert.equal((await call('pair', { texts: ['@USER', text] })).changes.sentiment, null);
const repeated = await call('batch', { texts: [text, text] });
assert.equal(repeated.unique, 1);
assert.equal(repeated.sarcasm.flagged, 2);
assert.equal(repeated.reasons['Possible sarcasm'], 2);
console.log('Evaluation, pair deltas, duplicate accounting and abstentions passed');
const sweep = await call('evaluate', {
  task: 'sarcasm',
  texts: [text, '@USER'],
  labels: ['Sarcastic', 'Unmarked'],
});
assert.equal(sweep.scored, 1);
assert.equal(sweep.unscored, 1);
assert.equal(sweep.curve.find((p) => p.threshold === 0.5).tp, 1);
assert.equal(sweep.curve.find((p) => p.threshold === 0.95).fn, 1);
assert.equal(sweep.curve.find((p) => p.threshold === 0.95).precision, null);
await call('evaluate', { task: 'sarcasm', texts: [text], labels: ['Neutral'] }, 400);
await call('evaluate', { matrix, texts: [text] }, 400);
console.log('Sarcasm decision thresholds passed');
const passage = '  😊 Great service!\r\n  @USER\nI hate this.  ';
const doc = await call('document', { text: passage });
assert.deepEqual(
  doc.sentences.map((s) => passage.slice(s.start, s.end)),
  ['😊 Great service!', '@USER', 'I hate this.'],
);
assert.equal(doc.totals.unscored, 1);
assert.equal(doc.totals.changes, 0);
assert.equal(doc.sentences[1].score, null);
assert.equal((await call('document', { text: 'I love this! I hate this.' })).totals.changes, 1);
for (const value of ['', 123, 'a'.repeat(1201), 'Test. '.repeat(81), 'a'.repeat(12001)])
  await call('document', { text: value }, 400);
assert.equal((await call('document', { text: 'Test. '.repeat(80) })).sentences.length, 80);
const { default: handler } = await import('../api/document.js');
process.env.TONELENS_ORIGINS = 'https://demo.example';
for (const [origin, expected] of [
  ['https://demo.example', 204],
  ['https://demo.example.invalid', 403],
  ['null', 403],
]) {
  const res = {
    setHeader(k, v) {
      this[k] = v;
    },
    status(code) {
      this.code = code;
      return this;
    },
    json() {},
    end() {},
  };
  await handler({ method: 'OPTIONS', headers: { origin } }, res);
  assert.equal(res.code, expected);
  assert.equal(res['Access-Control-Allow-Origin'], expected === 204 ? origin : undefined);
}
delete process.env.TONELENS_ORIGINS;
const { specification } = await import('../server/openapi.mjs');
for (const [path, actions] of Object.entries(specification.paths)) {
  const action = actions.post || actions.get;
  await call(path.split('/').pop(), action.requestBody?.content['application/json'].example);
}
console.log('Passage offsets, limits, origin policy and API examples passed');
const evidence = await call('explain', { text });
const changed = evidence.removals.find((r) => r.term === 'amazing');
assert.equal(changed.label, 'Neutral');
assert.equal(changed.sentimentChangePP.toFixed(1), '-76.8');
assert.equal((await call('explain', { text: '@USER' })).removals.length, 0);
assert.equal((await call('explain', { text: 'great' })).removals[0].sentimentChangePP, null);
const study = await call('benchmarks');
assert.equal(study.version, health.version);
for (const split of [study.validation, study.test]) {
  assert.equal(split.curve.length, 19);
  let previous = split.size;
  for (const row of split.curve) {
    assert.equal(row.tp + row.tn + row.fp + row.fn, split.size);
    assert.ok(row.tp + row.fp <= previous);
    previous = row.tp + row.fp;
  }
}
console.log('Term sensitivity and reference cutoff counts passed');
