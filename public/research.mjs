import { downloadCSV } from './csv.mjs';

const $ = (id) => document.getElementById(id);
const pct = (value) => (100 * value).toFixed(1) + '%';
const fmt = (value) => value.toLocaleString('en-US');
const total = (values) => values.reduce((sum, n) => sum + n, 0);
const catalog = {
  sentiment: 'Social sentiment',
  sarcasm: 'Intended sarcasm',
  food: 'Food reviews',
  film: 'Movie reviews',
  emotion: 'Six emotions',
  mood: 'Thirteen moods',
};
export function initReport(models, report, domains) {
  const data = { ...report, ...domains };
  const matrix = $('metrics');
  matrix.innerHTML = `<article>
    <div class="row"><h2>Test set explorer</h2>
    <select id="task" aria-label="Model to evaluate">${Object.entries(catalog)
      .map(([k, v]) => `<option value="${k}">${v}</option>`)
      .join('')}</select></div>
    <div id="scorecard" aria-live="polite"></div>
    <div class="row"><h3>Confusion matrix</h3><label><input type="checkbox" id="normalize"> Show percentages by row</label></div>
    <p>Read across each true label to see how the model classified it. Darker cells account for more of the row.</p>
    <div class="scroll" id="matrix"></div>
    <div class="row"><h3>Results by label</h3><button id="classCSV">Export class metrics</button></div>
    <div class="scroll" id="classes"></div>
  </article>`;
  function draw() {
    const key = $('task').value,
      result = data[key],
      names = models[key].names;
    const metric = key === 'sarcasm' ? 'Sarcastic' : 'macro avg';
    const score = result.test[metric];
    const matrix = result.confusion;
    const normalized = $('normalize').checked;
    const rows = names.map((name) => [
      name,
      ...['precision', 'recall', 'f1-score', 'support'].map((k) => result.test[name][k]),
    ]);
    const header = ['Label', 'Precision', 'Recall', 'F1', 'Support'];
    $('scorecard').innerHTML =
      `<p>${key === 'sarcasm' ? 'Sarcastic class only' : 'Macro average across ' + names.length + ' classes'} · ${result.sizes.map(fmt).join(' / ')} ${result.sizes.length === 3 ? 'train / validation / test' : 'train / test'}</p>
      <div class="cards">${[
        ['F1', score['f1-score'].toFixed(3)],
        ['Precision', pct(score.precision)],
        ['Recall', pct(score.recall)],
        ['Test records', fmt(result.sizes.at(-1))],
      ]
        .map(([label, val]) => `<div><small>${label}</small><b>${val}</b></div>`)
        .join('')}</div>`;
    $('matrix').innerHTML =
      `<table><thead><tr><th>True / predicted</th>${names.map((n) => '<th>' + n + '</th>').join('')}</tr></thead>
      <tbody>${matrix
        .map(
          (row, i) =>
            `<tr><th scope="row">${names[i]}</th>${row
              .map((n, j) => {
                const share = n / total(row);
                return `<td title="${names[i]} → ${names[j]} · ${fmt(n)} (${pct(share)})" style="background:rgba(36,80,187,${0.035 + 0.9 * share});color:${share > 0.64 ? 'white' : '#0c1a31'}">${normalized ? pct(share) : fmt(n)}</td>`;
              })
              .join('')}</tr>`,
        )
        .join('')}</tbody></table>`;
    $('classes').innerHTML =
      '<table><thead><tr>' +
      header.map((k) => '<th>' + k + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows
        .map(
          ([n, p, r, f, c]) =>
            `<tr><th>${n}</th><td>${pct(p)}</td><td>${pct(r)}</td><td>${f.toFixed(3)}</td><td>${fmt(c)}</td></tr>`,
        )
        .join('') +
      '</tbody></table>';
    $('classCSV').onclick = () => downloadCSV('tonelens-' + key + '.csv', [header, ...rows]);
  }
  $('task').onchange = $('normalize').onchange = draw;
  draw();
  const audit = report.paired_audit;
  $('paired').innerHTML = `<h2>Does a literal rewrite change the result?</h2>
    <p>In ${audit.pairs} validation pairs, authors rewrote their own sarcastic posts literally. The detector gave the original a higher score in <strong>${pct(audit.rank_correct)}</strong> of pairs. Only <strong>${pct(audit.both_correct)}</strong> placed both versions on the correct side of the cutoff.</p>
    <p>The mean difference was ${audit.mean_score_gap.toFixed(3)} on a 0–1 scale (95% bootstrap interval ${audit.bootstrap_95_interval.map((n) => n.toFixed(3)).join(' to ')}). The same validation split informed model selection.</p>`;
  $('compare').innerHTML = `<h2>Does specialization help?</h2>
    <p>Each pair compares the original social model with a specialist on the same held-out reviews. Both use macro F1.</p>
    ${['food', 'film']
      .map((k) => {
        const v = domains[k],
          a = v.social_baseline_f1,
          b = v.test['macro avg']['f1-score'];
        return `<div class="benchmark"><h3>${catalog[k]} · ${fmt(v.sizes[1])} reviews</h3>
      ${[
        [a, 'Social'],
        [b, 'Specialist'],
      ]
        .map(
          ([n, title]) =>
            `<div class="hour"><span>${title}</span><div class="bar"><i style="width:${100 * n}%"></i></div><b>${n.toFixed(3)}</b></div>`,
        )
        .join('')}</div>`;
      })
      .join('')}
    <p>Additional check · Six-emotion accuracy was ${pct(domains.transfer.accuracy)} on ${fmt(domains.transfer.rows)} unique examples of joy, anger and fear. Matching text was excluded from training. The sources overlap, so this check cannot establish external validity.</p>`;
}

export function initStudy(models, u) {
  const names = models.sentiment.names;
  const days = [...new Set(u.hours.map((h) => h[0].slice(0, 10)))];
  const classes = ['negative', 'neutral', 'positive'];
  $('uk').innerHTML =
    `<h2>Hourly activity</h2><p>${fmt(u.rows)} unique English posts across ${u.hours.length} observed hours, filtered from ${fmt(u.raw)} records. All timestamps use UTC.</p>
  <div class="cards">${u.counts.map((x, i) => `<div><small><i class="${classes[i]}"></i>${names[i]} · overall</small><b>${fmt(x)}</b><span>${pct(x / u.rows)} of posts</span></div>`).join('')}</div>
  <div class="row"><label>Day<select id="day">${days.map((x) => '<option>' + x + '</option>').join('')}</select></label>
  <label><input type="checkbox" id="share"> Compare hourly shares</label>
  <button id="hourlyCSV">Export selected day</button></div>
  <p id="dayNote" role="status"></p><div id="chart"></div>
  <p>Counts scale to the busiest hour on the selected day. Shares use the total for each hour. Missing hours are omitted. The sample reflects posting activity and model errors, so it cannot measure public opinion.</p>`;
  function draw() {
    const rows = u.hours.filter((h) => h[0].startsWith($('day').value));
    const sums = rows.map((row) => total(row.slice(1))),
      peak = Math.max(...sums);
    $('dayNote').textContent =
      fmt(total(sums)) +
      ' posts · ' +
      rows.length +
      ' observed hours · Peak at ' +
      rows[sums.indexOf(peak)][0].slice(-5) +
      ' UTC. Select an hour to inspect the breakdown.';
    $('chart').innerHTML = rows
      .map(([stamp, ...counts], j) => {
        const label = counts
          .map((v, i) => names[i] + ' ' + fmt(v) + ' (' + pct(v / sums[j]) + ')')
          .join(' · ');
        return `<details><summary class="hour" title="${label}"><span>${stamp.slice(-5)}</span><span class="bar">${counts.map((v, i) => `<i class="${classes[i]}" style="width:${(100 * v) / ($('share').checked ? sums[j] : peak)}%"></i>`).join('')}</span><span>${fmt(sums[j])}</span></summary><p>${label}</p></details>`;
      })
      .join('');
    $('hourlyCSV').onclick = () =>
      downloadCSV('tonelens-' + $('day').value + '.csv', [
        ['Hour UTC', ...names, 'Total'],
        ...rows.map((row, j) => [...row, sums[j]]),
      ]);
  }
  $('day').onchange = $('share').onchange = draw;
  $('day').value = days.at(-1);
  draw();
}
