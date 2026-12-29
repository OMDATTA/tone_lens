import { analyze, infer, tokens } from './engine.mjs';
import { initBatch } from './batch.mjs';
import { initReport, initStudy } from './research.mjs';
import { wireExperiment } from './experiment.mjs';
const $ = (id) => document.getElementById(id);
let models, domains;
const pct = (x) => (100 * x).toFixed(1) + '%';
const pages = document.querySelectorAll('section'),
  tabs = document.querySelectorAll('nav button');
function showPage() {
  const active = [...tabs].find((b) => b.dataset.page === location.hash.slice(1)) || tabs[0];
  pages.forEach((p) => (p.hidden = p.id !== active.dataset.page));
  for (const b of tabs) {
    b.classList.toggle('active', b === active);
    if (b === active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  document.title = 'ToneLens | ' + active.textContent;
  window.scrollTo(0, 0);
}
tabs.forEach(
  (b) =>
    (b.onclick = () => {
      location.hash = b.dataset.page;
      showPage();
    }),
);
window.addEventListener('hashchange', showPage);
showPage();

// A decorative line engraving, independent of the inference scores.
const svg = $('wave');
for (let i = 0; i < 49; i++) {
  const u = i / 48;
  const path = document.createElementNS(svg.namespaceURI, 'path');
  const points = [];
  for (let x = 0; x <= 480; x += 2) {
    const t = x / 480,
      envelope = Math.sin(Math.PI * t) ** 1.6;
    const y =
      90 +
      0.84 *
        envelope *
        (55 * Math.sin(11 * t + 2.7 * u - 1) + 19 * Math.cos(17 * t - 2 * u) + 37 * (u - 0.5));
    points.push((x ? 'L' : 'M') + x + ' ' + y.toFixed(1));
  }
  path.setAttribute('d', points.join(''));
  svg.append(path);
}
const examples = {
  Sarcasm: 'Amazing, another meeting that could have been an email.',
  Praise: 'The support team was helpful and the service was excellent.',
  Complaint: 'I hate this terrible service. Worst experience ever.',
  Food: 'The coffee is rich and delicious, but the packaging was damaged.',
  Film: 'A brilliant performance trapped in a dull, predictable movie.',
};
function reset() {
  for (const b of $('examples').children)
    b.classList.toggle('selected', examples[b.textContent] === $('input').value);
  $('count').textContent = $('input').value.length + ' / 1200';
  $('result').textContent = 'Analyze a message to see its scores.';
  $('printed').textContent = '';
  $('save').onclick = null;
  $('exportBar').hidden = true;
  $('evidence').hidden = true;
  $('insight').hidden = true;
}
function render() {
  reset();
  const text = $('input').value.trim();
  if (!text || !models) return;
  const { sentiment: s, sarcasm: a, reason } = analyze(models, text, $('domain').value);

  if (!s.known && !a.known) {
    $('result').textContent = 'No recognized vocabulary. Try a longer English message.';
    return;
  }
  details(text);
  const colors = ['negative', 'neutral', 'positive'];
  const shares = [2, 1, 0].map((i) => ({
    name: models.sentiment.names[i],
    value: s.scores[i],
    cls: colors[i],
  }));
  const score = a.scores[1],
    cutoff = models.sarcasm.threshold;
  $('result').innerHTML = `
    <div class="row outcome"><div class="big">${s.label}</div>
    <span class="flag ${reason === 'No flag' ? 'ok' : ''}">${reason === 'No flag' ? 'No review flag' : reason}</span></div>
    ${
      s.known
        ? `<div class="stack" aria-hidden="true">${shares.map((v) => `<i class="${v.cls}" style="flex:${v.value} 1 0"></i>`).join('')}</div>
    <div class="legend">${shares.map((v) => `<span><i class="${v.cls}"></i>${v.name} <b>${pct(v.value)}</b></span>`).join('')}</div>`
        : ''
    }
    <hr><div class="row"><h3>Sarcasm score</h3><b class="num">${a.known ? pct(score) : 'Unavailable'}</b></div>
    ${
      a.known
        ? `<div class="gauge"><i style="width:${100 * score}%"></i><b style="left:${100 * cutoff}%"></b></div>
    <div class="row scale"><span>0%</span><span>Review threshold · ${Math.round(100 * cutoff)}%</span><span>100%</span></div>`
        : ''
    }
    <p class="reading">${!a.known ? 'Too few recognized terms to check for sarcasm.' : a.idx ? 'Check the context before relying on this label. In testing, only 1 in 5 flagged posts was sarcastic.' : 'Below the review threshold. Context may still change the meaning.'} <a href="#model-report">See limitations</a></p>`;
  $('evidence').hidden = false;
  $('evidence').innerHTML =
    '<div class="row"><h2>Word contributions</h2><div class="key"><span>Against</span><span>For</span></div></div><p>Select a term to test the message without it. Each chart has its own scale. Values are contributions to the raw class score.</p><div class="plots"></div>';

  for (const [name, v] of [
    [s.label + ' sentiment', s],
    ['Sarcasm', a],
  ]) {
    if (!v.known) continue;
    const max = Math.max(0.01, ...v.cues.map((c) => Math.abs(c.value)));
    const plot = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = name;
    plot.append(title);
    if (!v.cues.length) plot.append('No whole words or phrases matched.');
    for (const c of v.cues) {
      const bar = document.createElement('button');
      bar.className = 'term';
      bar.dataset.term = c.term;
      bar.title = 'Test without “' + c.term + '”';
      bar.innerHTML = '<span></span><span class="rail"><i></i></span><b></b>';
      bar.firstChild.textContent = c.term;
      const fill = bar.querySelector('i');
      fill.style.width = (49 * Math.abs(c.value)) / max + '%';
      if (c.value < 0) fill.className = 'against';
      bar.lastChild.textContent = (c.value >= 0 ? '+' : '') + c.value.toFixed(2);
      plot.append(bar);
    }
    $('evidence').querySelector('.plots').append(plot);
  }
  wireExperiment(models, text, $('domain').value, s, a);
}
$('input').oninput = reset;
$('domain').onchange = render;
$('input').onkeydown = (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) render();
};
$('clear').onclick = () => {
  $('input').value = '';
  reset();
  $('input').focus();
};
$('run').onclick = render;
for (const [name, t] of Object.entries(examples)) {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => {
    $('domain').value = { Food: 'food', Film: 'film' }[name] || 'sentiment';
    $('input').value = t;
    render();
  };
  $('examples').append(b);
}
$('input').value = examples.Sarcasm;
async function load(name) {
  const r = await fetch(name + '.json');
  if (!r.ok) throw Error(name);
  return r.json();
}
try {
  const [m, r, d] = await Promise.all([load('models'), load('report'), load('domains')]);
  models = m;
  domains = d;
  initBatch(m, examples);
  initReport(m, r, d);
  initStudy(m, d.uk);
  $('status').textContent = 'Local models ready';
  $('run').disabled = $('scan').disabled = false;
  render();
} catch (e) {
  $('status').textContent = 'Load failed';
  $('result').textContent = 'Serve this folder over HTTP and check the three JSON files.';
  console.error(e);
}
function details(text) {
  const panel = $('insight');
  const tasks = [
    ['sentiment', 'Social'],
    ['food', 'Food'],
    ['film', 'Film'],
    ['emotion', 'Emotion · 6'],
    ['mood', 'Mood · 13'],
  ];
  const cards = tasks.map(([k, title]) => {
    const result = infer(models[k], text);
    return `<div><small>${title}</small><b>${result.known ? result.label : '—'}</b><span>${result.known ? pct(result.scores[result.idx]) + ' score' : 'No match'}</span></div>`;
  });
  const words = tokens(text).filter((w) => Object.hasOwn(domains.lexicon, w));
  const avg = words.reduce((s, w) => s + domains.lexicon[w], 0) / words.length;
  panel.hidden = false;
  panel.innerHTML = `<h2>Model comparison</h2><div class="cards">${cards.join('')}</div>
  <p>These are the top labels for each model. The two emotion models use different categories. Scores cannot be compared across models. The 13-label model is experimental and often misses the correct mood.</p>
  ${$('domain').value === 'film' ? '<p>Movie word average · ' + (words.length ? avg.toFixed(2) + ' / 4 across ' + words.length + ' matched tokens' : 'No matches') + '. This simple baseline ignores word order and negation.</p>' : ''}`;
}
