import { analyze, infer } from './engine.mjs';
import { parseCSV, downloadCSV } from './csv.mjs';

const $ = (id) => document.getElementById(id);
const pct = (x) => (100 * x).toFixed(1) + '%';
const fields = [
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
export function initBatch(models, examples) {
  let results = [],
    revision = 0,
    fileRequest = 0;
  function clear() {
    revision++;
    results = [];
    for (const id of ['filter', 'stats', 'reviewHint']) $(id).hidden = true;
    $('flagged').checked = $('pending').checked = false;
    $('search').value = '';
    $('download').disabled = true;
    $('scan').disabled = false;
    $('rows').replaceChildren();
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
      draw();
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
    for (const id of ['filter', 'stats', 'reviewHint']) $(id).hidden = false;
    $('scan').disabled = $('download').disabled = false;
    draw();
  };
  function draw() {
    const query = $('search').value.trim().toLowerCase();
    const list = results.filter(
      (r) =>
        (!$('flagged').checked || r[4] !== 'No flag') &&
        (!$('pending').checked || !r[8]) &&
        r[0].toLowerCase().includes(query),
    );
    $('rows').replaceChildren();
    const update = () =>
      ($('progress').textContent =
        list.length +
        ' shown · ' +
        results.filter((r) => r[8]).length +
        ' of ' +
        results.length +
        ' reviewed');
    update();
    if (!list.length) {
      $('rows').textContent = 'No rows match these filters.';
      return;
    }
    const table = document.createElement('table');
    const head = table.createTHead().insertRow();
    for (const name of [
      'Message',
      'Your label',
      'Sentiment',
      'Score',
      'Sarcasm',
      'Review flag',
      'Domain',
      'Emotion',
      'Mood',
    ]) {
      const th = document.createElement('th');
      th.textContent = name;
      head.append(th);
    }
    const body = table.createTBody();
    list.forEach((row, index) => {
      const tr = body.insertRow();
      tr.insertCell().textContent = row[0];
      const select = document.createElement('select');
      select.setAttribute('aria-label', 'Your sentiment for row ' + (index + 1));
      select.add(new Option('Unreviewed', ''));
      for (const option of ['Positive', 'Neutral', 'Negative', 'Unclear'])
        select.add(new Option(option, option));
      select.value = row[8];
      select.onchange = () => {
        row[8] = select.value;
        if ($('pending').checked) draw();
        else update();
      };
      tr.insertCell().append(select);
      for (const value of row.slice(1, 8)) tr.insertCell().textContent = value;
    });
    $('rows').append(table);
  }
  $('search').oninput = $('flagged').onchange = $('pending').onchange = draw;
  $('download').onclick = () => downloadCSV('tonelens-results.csv', [fields, ...results]);
}
