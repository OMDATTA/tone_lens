import { analyze, infer, tokens } from './engine.mjs';

const $ = (id) => document.getElementById(id);
const percent = (x) => (100 * x).toFixed(1) + '%';

export function omit(text, phrase) {
  const words = tokens(text),
    pattern = phrase.split(' '),
    kept = [];
  for (let i = 0; i < words.length;) {
    if (pattern.every((word, j) => word === words[i + j])) i += pattern.length;
    else kept.push(words[i++]);
  }
  return kept.join(' ');
}

export function wireExperiment(models, text, domain, sentiment, sarcasm) {
  const panel = document.createElement('div');
  panel.className = 'experiment';
  panel.hidden = true;
  panel.setAttribute('role', 'status');
  $('evidence').append(panel);
  const buttons = $('evidence').querySelectorAll('.term');
  let experiment = null;
  function select(term) {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(term === b.dataset.term)));
    panel.hidden = !term;
    experiment = null;
    if (!term) return;
    const changed = omit(text, term);
    const trial = analyze(models, changed, domain);
    panel.innerHTML =
      '<div class="row"><h3></h3><button>Reset experiment</button></div><p></p><div class="deltas"></div>';
    panel.querySelector('h3').textContent = 'Without “' + term + '”';
    panel.querySelector('button').onclick = () => select(null);
    panel.querySelector('p').textContent = changed ? 'Normalized input · ' + changed : 'No tokens left.';
    const lines = panel.querySelector('.deltas');
    function delta(label, first, second, index) {
      const el = document.createElement('span');
      el.textContent = label + ' · ';
      if (!first.known || !second.known) el.append('Insufficient vocabulary');
      else {
        const a = first.scores[index],
          b = second.scores[index];
        el.append(
          percent(a) +
            ' → ' +
            percent(b) +
            ' (' +
            (b > a ? '+' : '') +
            ((b - a) * 100).toFixed(1) +
            ' pp)',
        );
      }
      lines.append(el);
    }
    delta(sentiment.label + ' score', sentiment, trial.sentiment, sentiment.idx);
    delta('Sarcasm', sarcasm, trial.sarcasm, 1);
    const note = document.createElement('p');
    note.textContent =
      'Revised sentiment: ' +
      trial.sentiment.label +
      '. All non-overlapping matches removed. Changes are in percentage points (pp).';
    panel.append(note);
    experiment = { removed: term, normalized: changed, ...trial };
  }
  for (const button of buttons) {
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () =>
      select(button.getAttribute('aria-pressed') === 'true' ? null : button.dataset.term);
  }
  $('exportBar').hidden = false;
  $('printed').textContent = text;
  $('print').onclick = () => window.print();
  $('save').onclick = () => {
    const all = Object.fromEntries(
      Object.entries(models).map(([id, model]) => {
        const output = infer(model, text);
        return [
          id,
          {
            label: output.label,
            scores: output.known
              ? Object.fromEntries(model.names.map((n, i) => [n, output.scores[i]]))
              : null,
            terms: output.cues,
          },
        ];
      }),
    );
    const payload = {
      version: MODEL_RELEASE,
      created: new Date().toISOString(),
      text,
      domain,
      models: all,
      sarcasmThreshold: models.sarcasm.threshold,
      experiment,
      note: 'Uncalibrated model scores. The experimental score arrays follow the label order of their source models. Review flags manually.',
    };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    );
    link.download = 'tonelens-analysis.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  };
}
