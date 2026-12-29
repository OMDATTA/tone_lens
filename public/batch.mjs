import { analyze, infer } from './engine.mjs';
import { parseCSV } from './csv.mjs';

const $ = (id) => document.getElementById(id);
const pct = (x) => (100 * x).toFixed(1) + '%';
export const fields = [
  'text',
  'sentiment',
  'top_score',
  'sarcasm_score',
  'review',
  'domain',
  'emotion_6',
  'mood_13',
  'human_sentiment',
];
export function initBatch(models, examples, review) {
  let results = [],
    revision = 0,
    fileRequest = 0;
  function clear() {
    revision++;
    results = [];
    $('stats').hidden = true;
    review(null);
    $('download').disabled = true;
    $('scan').disabled = false;
    $('summary').textContent = '';
  }
  $('batch').oninput = $('batchDomain').onchange = clear;
  $('sample').onclick = () => {
    clear();
    $('batch').value = Object.values(examples).join('\n');
    $('scan').click();
  };
  $('file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const ticket = revision,
      request = ++fileRequest;
    try {
      if (file.size > 3000000) throw Error('CSV exceeds 3 MB.');
      const rows = parseCSV(await file.text());
      if (ticket !== revision || request !== fileRequest) return;
      if (!rows.length) throw Error('The text column is empty.');
      clear();
      $('batch').value = rows.join('\n');
      $('summary').textContent = rows.length + ' rows loaded. Select Analyze batch.';
    } catch (err) {
      if (ticket === revision && request === fileRequest) $('summary').textContent = err.message;
    } finally {
      e.target.value = '';
    }
  };
  $('scan').onclick = async () => {
    const messages = $('batch')
      .value.split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
    if (!messages.length || messages.length > 1000 || messages.some((t) => t.length > 1200)) {
      $('summary').textContent = 'Enter 1–1,000 messages, each up to 1,200 characters.';
      return;
    }
    const domain = $('batchDomain').value;
    if (results.length) {
      return;
    }
    clear();
    const ticket = revision,
      counts = new Map(),
      next = [];
    $('scan').disabled = true;
    let flags = 0;
    for (const t of messages) {
      const { sentiment: s, sarcasm: a, reason } = analyze(models, t, domain);
      counts.set(s.label, (counts.get(s.label) || 0) + 1);
      if (reason !== 'No flag') flags++;
      next.push([
        t,
        s.label,
        s.known ? pct(s.scores[s.idx]) : '',
        a.known ? pct(a.scores[1]) : '',
        reason,
        domain,
        infer(models.emotion, t).label,
        infer(models.mood, t).label,
        '',
      ]);
      if (next.length % 40 === 0) {
        $('summary').textContent = 'Analyzing ' + next.length + ' of ' + messages.length;
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (ticket !== revision) return;
      }
    }
    results = next;
    $('summary').textContent = results.length + ' analyzed · ' + flags + ' flagged for review';
    $('stats').replaceChildren();
    for (const [label, n] of counts) {
      const item = document.createElement('span');
      item.textContent = label + ' ' + n + ' (' + pct(n / results.length) + ')';
      $('stats').append(item);
    }
    $('stats').hidden = false;
    $('scan').disabled = $('download').disabled = false;
    review(results);
  };
}
