import handler from '../api/compare.js';
import assert from 'node:assert/strict';
const res = {
  setHeader() {},
  status(x) {
    this.code = x;
    return this;
  },
  end() {},
  json(x) {
    this.payload = x;
  },
};
const req = { method: 'POST', body: { text: 'hello' } };
delete process.env.TONELENS_API;
await handler(req, res);
assert.equal(res.code, 503);
process.env.TONELENS_API = 'https://example-test.hf.space';
globalThis.fetch = async (url, opt) => {
  assert.equal(url, 'https://example-test.hf.space/predict');
  assert.equal(JSON.parse(opt.body).text, 'hello');
  return {
    ok: true,
    json: () => ({
      sentiment: { label: 'Positive', scores: [0.1, 0.2, 0.7] },
      sarcasm: { label: 'Unmarked', scores: [0.9, 0.1], threshold: 0.5 },
      private: 'discard',
    }),
  };
};
await handler(req, res);
assert.equal(res.code, 200);
assert.equal(res.payload.private, undefined);
globalThis.fetch = async () => ({
  ok: true,
  json: () => ({ sentiment: { scores: [1] }, sarcasm: null }),
});
await handler(req, res);
assert.equal(res.code, 502);
await handler({ ...req, body: { text: ' ' } }, res);
assert.equal(res.code, 400);
console.log('Proxy checks passed');
await handler({ method: 'GET' }, res);
assert.deepEqual(res.payload, { configured: true });
process.env.TONELENS_API = 'https://example.hf.space/other';
await handler({ method: 'GET' }, res);
assert.deepEqual(res.payload, { configured: false });
await handler(req, res);
assert.equal(res.code, 503);
