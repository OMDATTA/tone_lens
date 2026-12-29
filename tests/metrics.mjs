import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = (name) => JSON.parse(fs.readFileSync('public/' + name + '.json', 'utf8'));
const results = { ...read('report'), ...read('domains') };
const sum = (values) => values.reduce((a, b) => a + b, 0);
for (const [key, model] of Object.entries(read('models'))) {
  const { confusion, test, sizes } = results[key];
  assert.equal(confusion.length, model.names.length);
  assert.equal(sum(confusion.flat()), sizes.at(-1));
  const f1 = model.names.map((name, i) => {
    const predicted = sum(confusion.map((row) => row[i]));
    const actual = sum(confusion[i]);
    assert.equal(test[name].support, actual);
    const score = (2 * confusion[i][i]) / (predicted + actual);
    assert.ok(Math.abs(score - test[name]['f1-score']) < 1e-8, name);
    return score;
  });
  assert.ok(Math.abs(sum(f1) / f1.length - test['macro avg']['f1-score']) < 1e-8, key);
}
const { uk } = results;
assert.equal(sum(uk.counts), uk.rows);
uk.counts.forEach((count, i) => assert.equal(count, sum(uk.hours.map((row) => row[i + 1]))));
console.log('All six model reports and hourly totals verified');
