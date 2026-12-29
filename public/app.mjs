import { initBatch } from './batch.mjs';
import { initReport, initStudy } from './research.mjs';

const $ = (id) => document.getElementById(id);
let models, domains;

const examples = {
  Sarcasm: 'Amazing, another meeting that could have been an email.',
  Praise: 'The support team was helpful and the service was excellent.',
  Complaint: 'I hate this terrible service. Worst experience ever.',
  Food: 'The coffee is rich and delicious, but the packaging was damaged.',
  Film: 'A brilliant performance trapped in a dull, predictable movie.',
};
export async function initialize(display, review, ready) {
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
    const r = await fetch(name === 'models' ? MODEL_URL : name + '.json');
    if (!r.ok) throw Error(name);
    return r.json();
  }
  try {
    const [m, r, d] = await Promise.all([load('models'), load('report'), load('domains')]);
    models = m;
    domains = d;
    ready(m);
    initBatch(m, examples, review);
    initReport(m, r, d);
    initStudy(m, d.uk);
    $('status').textContent = 'Local models ready';
    $('run').disabled = $('scan').disabled = false;
    render();
  } catch (e) {
    $('status').textContent = 'Load failed';
    const retry = document.createElement('button');
    retry.textContent = 'Retry loading models';
    retry.onclick = () => location.reload();
    $('result').replaceChildren('The model files could not be loaded. ', retry);
    console.error(e);
  }
}
