import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { analyze, infer } from '../public/engine.mjs';

import { metrics, validMatrix, classes, thresholdReport } from './metrics.mjs';
import { segment, readDocument, documentLimits } from '../public/document.mjs';
import benchmarks from './thresholds.json' with { type: 'json' };
import { omit } from '../public/experiment.mjs';
let bundle;

function explain(models, text, domain) {
  const original = analyze(models, text, domain);
  const terms = new Set([...original.sentiment.cues, ...original.sarcasm.cues].map((c) => c.term));
  function result({ sentiment: s, sarcasm: a, reason }) {
    return {
      label: s.known ? s.label : null,
      originalClassScore: s.known && original.sentiment.known ? s.scores[original.sentiment.idx] : null,
      sarcasmScore: a.known ? a.scores[1] : null,
      reason,
    };
  }
  const baseline = result(original);
  const removals = Array.from(terms, (term) => {
    const after = result(analyze(models, omit(text, term), domain));
    function delta(key) {
      return after[key] === null || baseline[key] === null ? null : 100 * (after[key] - baseline[key]);
    }
    return {
      term,
      ...after,
      sentimentChangePP: delta('originalClassScore'),
      sarcasmChangePP: delta('sarcasmScore'),
    };
  });
  return { baseline, removals };
}

function compare(rows) {
  return Object.fromEntries(
    tasks.map((key) => {
      const [a, b] = rows.map((r) => r.predictions[key]);
      if (!a.scores || !b.scores) return [key, null];
      const changePP = Object.fromEntries(
        Object.keys(a.scores).map((label) => [label, 100 * (b.scores[label] - a.scores[label])]),
      );
      return [key, { changed: a.label !== b.label, changePP }];
    }),
  );
}

const domains = ['sentiment', 'food', 'film'];
const tasks = [...domains, 'sarcasm', 'emotion', 'mood'];
const limits = { characters: 1200, rows: 100, document: documentLimits };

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
  const method = ['health', 'models', 'benchmarks'].includes(route) ? 'GET' : 'POST';
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const error = (status, message) => res.status(status).json({ error: message });
    // Only explicitly listed browser origins can read inference results.
    const origin = req.headers?.origin;
    res.setHeader('Vary', 'Origin');
    const allowed =
      origin &&
      origin !== 'null' &&
      (process.env.TONELENS_ORIGINS || '')
        .split(',')
        .map((o) => o.trim())
        .includes(origin);
    if (allowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', method + ', OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') {
      if (!allowed) return error(403, 'Origin not enabled');
      return res.status(204).end();
    }
    if (req.method !== method) {
      res.setHeader('Allow', method);
      return error(405, 'Use ' + method);
    }
    try {
      if (route === 'benchmarks') {
        res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
        return res.status(200).json(benchmarks);
      }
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
      if (route === 'document') {
        let parts;
        try {
          parts = segment(body.text);
        } catch (e) {
          return error(400, e.message);
        }
        const { models, version } = load();
        return res.status(200).json({ version, ...readDocument(models, body.text, domain, parts) });
      }
      const { task = 'sentiment' } = body;
      if (route === 'evaluate' && !['sentiment', 'sarcasm'].includes(task))
        return error(400, 'Unknown evaluation task');
      if (route === 'evaluate' && 'matrix' in body) {
        if (task !== 'sentiment' || 'texts' in body || 'labels' in body)
          return error(400, 'Send only a sentiment matrix');
        if (!validMatrix(body.matrix))
          return error(400, 'Expected a nonempty 3 by 3 matrix of counts from 0 to 1000000');
        return res.status(200).json({ classes, ...metrics(body.matrix) });
      }
      const batch = !['analyze', 'explain'].includes(route);
      const texts = batch ? body.texts : [body.text];
      if (!Array.isArray(texts) || !texts.length || texts.length > limits.rows)
        return error(400, 'Supply 1–100 texts');
      const invalid = texts.findIndex(
        (t) => typeof t !== 'string' || !t.trim() || t.length > limits.characters,
      );
      if (invalid !== -1) return error(400, 'Expected 1–1200 characters at row ' + (invalid + 1));
      if (route === 'pair' && texts.length !== 2) return error(400, 'Supply exactly two texts');
      if (
        route === 'evaluate' &&
        (!Array.isArray(body.labels) ||
          body.labels.length !== texts.length ||
          !body.labels.every((label) =>
            (task === 'sarcasm' ? ['Unmarked', 'Sarcastic'] : classes).includes(label),
          ))
      )
        return error(400, 'Supply one valid ' + task + ' label per text');
      const { models, version } = load();
      if (route === 'evaluate') {
        if (task === 'sarcasm') {
          const scores = texts.map((t) => {
            const p = infer(models.sarcasm, t.trim());
            return p.known ? p.scores[1] : null;
          });
          return res
            .status(200)
            .json({ version, task, ...thresholdReport(scores, body.labels, models.sarcasm.threshold) });
        }
        const reports = {};
        for (const key of domains) {
          const matrix = classes.map(() => [0, 0, 0]);
          let scored = 0;
          texts.forEach((text, i) => {
            const result = infer(models[key], text);
            if (result.known) {
              matrix[classes.indexOf(body.labels[i])][classes.indexOf(result.label)]++;
              scored++;
            }
          });
          reports[key] = {
            scored,
            unscored: texts.length - scored,
            metrics: scored ? metrics(matrix) : null,
          };
        }
        return res.status(200).json({ version, classes, reports });
      }
      if (route === 'explain')
        return res.status(200).json({ version, domain, ...explain(models, texts[0].trim(), domain) });
      const cache = new Map();
      const rows = texts.map((t) => {
        const text = t.trim();
        if (!cache.has(text)) cache.set(text, classify(models, text, domain, !batch));
        return cache.get(text);
      });
      if (route === 'pair')
        return res.status(200).json({ version, domain, rows, changes: compare(rows) });
      if (!batch) return res.status(200).json({ version, domain, ...rows[0] });
      const summary = { Negative: 0, Neutral: 0, Positive: 0, unscored: 0, flagged: 0 };
      const reasons = {},
        sarcasm = { scored: 0, flagged: 0 };
      for (const row of rows) {
        reasons[row.reason] = (reasons[row.reason] ?? 0) + 1;
        if (row.predictions.sarcasm.scores) {
          sarcasm.scored++;
          if (row.predictions.sarcasm.scores.Sarcastic >= models.sarcasm.threshold) sarcasm.flagged++;
        }
        summary[row.predictions[domain].label ?? 'unscored']++;
        if (row.reason !== 'No flag') summary.flagged++;
      }
      return res
        .status(200)
        .json({ version, domain, summary, rows, reasons, sarcasm, unique: cache.size });
    } catch {
      return error(503, 'Classification service unavailable');
    }
  };
}
