import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { infer } from '../public/engine.mjs';
import { thresholdReport } from '../server/metrics.mjs';

const raw = readFileSync('public/models.json');
const model = JSON.parse(raw).sarcasm;
const reference = JSON.parse(readFileSync('public/report.json')).sarcasm;
const input = JSON.parse(readFileSync(0, 'utf8'));
const output = {
  version: createHash('sha256').update(raw).digest('hex').slice(0, 12),
  dataset: 'iSarcasmEval English A',
  threshold: model.threshold,
};
for (const split of ['validation', 'test']) {
  const records = input[split];
  assert.equal(records.length, reference.sizes[split === 'validation' ? 1 : 2]);
  const scores = records.map(([text]) => infer(model, text).scores[1]);
  const labels = records.map(([, label]) => model.names[label]);
  const { curve } = thresholdReport(scores, labels, model.threshold);
  output[split] = { size: records.length, curve };
}
const { tn, fp, fn, tp } = output.test.curve.find((p) => p.threshold === output.threshold);
assert.deepEqual(
  [
    [tn, fp],
    [fn, tp],
  ],
  reference.confusion,
);
writeFileSync('server/thresholds.json', JSON.stringify(output, null, 2) + '\n');
console.log('Reproduced test confusion matrix:', [
  [tn, fp],
  [fn, tp],
]);
