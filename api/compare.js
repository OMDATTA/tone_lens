function validScores(value, count) {
  return (
    typeof value?.label === 'string' &&
    value.label.length <= 48 &&
    Array.isArray(value.scores) &&
    value.scores.length === count &&
    value.scores.every((n) => Number.isFinite(n) && n >= 0 && n <= 1) &&
    Math.abs(value.scores.reduce((x, y) => x + y, 0) - 1) < 0.001
  );
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const url = process.env.TONELENS_API?.trim().replace(/\/$/, '');
  const ready = /^https:\/\/[a-z0-9-]+\.hf\.space$/i.test(url || '');
  if (req.method === 'GET') return res.status(200).json({ configured: ready });
  if (!ready) return res.status(503).json({ error: 'Service unavailable' });
  if (req.method !== 'POST') return res.status(405).end();
  const text = req.body?.text;
  if (typeof text !== 'string' || !text.trim() || text.length > 1200) return res.status(400).end();
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (process.env.HF_TOKEN) headers.Authorization = 'Bearer ' + process.env.HF_TOKEN;
    const r = await fetch(url + '/predict', {
      method: 'POST',
      headers,
      body: JSON.stringify({ text }),
      redirect: 'error',
      signal: AbortSignal.timeout(25000),
    });
    if (!r.ok) return res.status(502).end();
    const { sentiment, sarcasm } = await r.json();
    if (
      !validScores(sentiment, 3) ||
      !validScores(sarcasm, 2) ||
      !Number.isFinite(sarcasm.threshold) ||
      sarcasm.threshold < 0 ||
      sarcasm.threshold > 1
    )
      return res.status(502).json({ error: 'Invalid upstream prediction' });
    return res
      .status(200)
      .json({
        sentiment: { label: sentiment.label, scores: sentiment.scores },
        sarcasm: { label: sarcasm.label, scores: sarcasm.scores, threshold: sarcasm.threshold },
      });
  } catch {
    return res.status(502).end();
  }
}
