import { initBatch } from './batch.mjs';
import { initReport, initStudy } from './research.mjs';

const $ = (id) => document.getElementById(id);
let models, domains;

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
export async function initialize(display) {
  function reset() {
    for (const b of $('examples').children)
      b.classList.toggle('selected', examples[b.textContent] === $('input').value);
    $('count').textContent = $('input').value.length + ' / 1200';
    display(null);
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
    display({ models, domains, text, domain: $('domain').value });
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
}
