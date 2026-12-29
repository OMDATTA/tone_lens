import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { analyze, infer } from '../public/engine.mjs';

let bundle;
const domains = ['sentiment', 'food', 'film'];
const tasks = [...domains, 'sarcasm', 'emotion', 'mood'];
const limits = { characters: 1200, rows: 100 };

function load() {
  if (bundle) return bundle;
  const raw = readFileSync(process.cwd() + '/public/models.json');
  const models = JSON.parse(raw);
  const catalog = Object.fromEntries(
    tasks.map((key) => {
      const model = models[key];
      if (!infer(model, 'great service').known) throw Error('Model check failed');
      return [
        key,
        {
          labels: model.names,
          features: Object.keys(model.table).length,
          threshold: model.threshold ?? null,
        },
      ];
    }),
  );
  bundle = { models, version: createHash('sha256').update(raw).digest('hex').slice(0, 12), catalog };
  return bundle;
}

function classify(models, text, domain, explain) {
  const { sentiment, sarcasm, reason } = analyze(models, text, domain);
  const predictions = Object.fromEntries(
    tasks.map((key) => {
      const p = key === domain ? sentiment : key === 'sarcasm' ? sarcasm : infer(models[key], text);
      const scores = p.known
        ? Object.fromEntries(models[key].names.map((name, i) => [name, p.scores[i]]))
        : null;
      return [
        key,
        {
          label: p.known ? p.label : null,
          scores,
          features: p.known,
          ...(explain ? { cues: p.cues } : {}),
        },
      ];
    }),
  );
  return { reason, predictions };
}

export function endpoint(route) {
  const method = ['health', 'models'].includes(route) ? 'GET' : 'POST';
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const error = (status, message) => res.status(status).json({ error: message });
    if (req.method !== method) {
      res.setHeader('Allow', method);
      return error(405, 'Use ' + method);
    }
    try {
      if (method === 'GET') {
        const { catalog, version } = load();
        return res
          .status(200)
          .json(
            route === 'health'
              ? { ready: true, version, models: tasks.length }
              : { version, domains, limits, models: catalog },
          );
      }
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
        return error(415, 'Expected application/json');
      let body;
      try {
        body = req.body;
      } catch {
        return error(400, 'Invalid JSON');
      }
      if (!body || typeof body !== 'object' || Array.isArray(body))
        return error(400, 'Expected a JSON object');
      const { domain = 'sentiment' } = body;
      if (!domains.includes(domain)) return error(400, 'Unsupported sentiment domain');
      const batch = route === 'batch';
      const texts = batch ? body.texts : [body.text];
      if (!Array.isArray(texts) || !texts.length || texts.length > limits.rows)
        return error(400, 'Supply 1–100 texts');
      const invalid = texts.findIndex(
        (t) => typeof t !== 'string' || !t.trim() || t.length > limits.characters,
      );
      if (invalid !== -1) return error(400, 'Expected 1–1200 characters at row ' + (invalid + 1));
      const { models, version } = load();
      const rows = texts.map((t) => classify(models, t.trim(), domain, !batch));
      if (!batch) return res.status(200).json({ version, domain, ...rows[0] });
      const summary = { Negative: 0, Neutral: 0, Positive: 0, unscored: 0, flagged: 0 };
      for (const row of rows) {
        summary[row.predictions[domain].label ?? 'unscored']++;
        if (row.reason !== 'No flag') summary.flagged++;
      }
      return res.status(200).json({ version, domain, summary, rows });
    } catch {
      return error(503, 'Classification service unavailable');
    }
  };
}
