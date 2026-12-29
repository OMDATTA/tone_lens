import React, { useState, useRef } from 'react';
import { downloadCSV } from '../public/csv.mjs';

const cases = {
  Service: [
    'The support team fixed my problem.',
    'The support team never fixed my problem.',
    'sentiment',
  ],
  Irony: ['Great, the train is on time.', 'Great, the train is late again.', 'sentiment'],
  Food: ['The coffee is rich and delicious.', 'The coffee is rich but far too bitter.', 'food'],
  Film: [
    'A predictable story with a brilliant ending.',
    'A predictable story with a disappointing ending.',
    'film',
  ],
};
const names = {
  sentiment: 'Social posts',
  food: 'Food reviews',
  film: 'Movie reviews',
  sarcasm: 'Sarcasm',
  emotion: 'Emotion',
  mood: 'Mood',
};
const pct = (x) => (x * 100).toFixed(1) + '%';
function Results({ data }) {
  const [task, setTask] = useState(data.domain);
  const [a, b] = data.rows.map((r) => r.predictions[task]);
  const labels = Object.keys(a.scores || b.scores || {});
  function save() {
    const rows = [['version', 'model', 'class', 'score_a', 'score_b', 'change_pp']];
    for (const key of Object.keys(names)) {
      const [x, y] = data.rows.map((r) => r.predictions[key].scores);
      for (const label of Object.keys(x || y || {}))
        rows.push([
          data.version,
          key,
          label,
          x?.[label] ?? '',
          y?.[label] ?? '',
          x && y ? data.changes[key].changePP[label].toFixed(3) : '',
        ]);
    }
    downloadCSV('tonelens-pair.csv', rows);
  }
  return (
    <>
      <div className="row">
        <h2>Score shifts</h2>
        <select aria-label="Inspect model" value={task} onChange={(e) => setTask(e.target.value)}>
          {Object.entries(names).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div className="pairlabels">
        {[a, b].map((p, i) => (
          <div key={i}>
            <small>Message {'AB'[i]}</small>
            <strong>{p.label ?? 'No match'}</strong>
          </div>
        ))}
      </div>
      {a.scores && b.scores ? (
        <>
          <div className="shift">
            <span>Class</span>
            <span>A</span>
            <span>B</span>
            <span>Change</span>
          </div>
          {labels.map((label) => {
            const x = a.scores[label],
              y = b.scores[label];
            return (
              <div key={label} className="shift">
                <b>{label}</b>
                <span>{pct(x)}</span>
                <span>{pct(y)}</span>
                <b>
                  {y > x ? '+' : ''}
                  {data.changes[task].changePP[label].toFixed(1)} pp
                </b>
                <div>
                  <i style={{ width: pct(x) }} />
                  <i style={{ width: pct(y) }} />
                </div>
              </div>
            );
          })}
        </>
      ) : (
        <p>Both messages need recognizable vocabulary for this model. Try adding more context.</p>
      )}
      <p>
        Change is B minus A in percentage points. Scores are uncalibrated. Compare labels within one
        model at a time.
      </p>
      <div className="row">
        <small>Model set · {data.version}</small>
        <button onClick={save}>Export all scores</button>
      </div>
    </>
  );
}
export default function PairTest() {
  const [[a, b, domain], setPair] = useState(cases.Service);
  const [data, setData] = useState(null),
    [status, setStatus] = useState('');
  const request = useRef(null);
  function edit(next) {
    request.current?.abort();
    request.current = null;
    setData(null);
    setStatus('');
    setPair(next);
  }
  async function run() {
    const controller = new AbortController();
    request.current = controller;
    setStatus('Comparing…');
    setData(null);
    try {
      const r = await fetch('/api/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain, texts: [a, b] }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      });
      if (!r.ok) throw Error();
      const payload = await r.json();
      if (request.current !== controller) return;
      if (
        !payload.changes ||
        payload.rows?.length !== 2 ||
        !payload.rows.every((row) => row.predictions?.[domain])
      )
        throw Error();
      setData(payload);
      setStatus('');
    } catch {
      if (request.current === controller)
        setStatus('Could not reach the comparison service. Retry or use the local analyzer.');
    }
  }
  return (
    <>
      <div className="intro">
        <div className="eyebrow">Paired experiment</div>
        <h1>What changed?</h1>
        <p>Keep one message fixed, edit the other and trace the shift across six classifiers.</p>
      </div>
      <div className="grid">
        <article>
          <div className="row">
            <h2>Test a revision</h2>
            <select
              aria-label="Pair domain"
              value={domain}
              onChange={(e) => edit([a, b, e.target.value])}
            >
              {Object.keys(names)
                .slice(0, 3)
                .map((k) => (
                  <option value={k} key={k}>
                    {names[k]}
                  </option>
                ))}
            </select>
          </div>
          <div className="presets">
            {Object.entries(cases).map(([key, pair]) => (
              <button key={key} onClick={() => edit(pair)}>
                {key}
              </button>
            ))}
          </div>
          {[a, b].map((text, i) => (
            <label key={i}>
              Message {'AB'[i]}
              <textarea
                aria-label={'Message ' + 'AB'[i]}
                maxLength={1200}
                value={text}
                onChange={(e) => edit(i ? [a, e.target.value, domain] : [e.target.value, b, domain])}
              />
            </label>
          ))}
          <p>
            Compare sends both messages to the ToneLens API on Vercel. Avoid sensitive information. The
            app does not save your messages.
          </p>
          <div className="row">
            <button onClick={() => edit([b, a, domain])}>Swap A and B</button>
            <button
              className="primary"
              disabled={!a.trim() || !b.trim() || status === 'Comparing…'}
              onClick={run}
            >
              Compare pair
            </button>
          </div>
        </article>
        <article aria-live="polite">
          {data ? (
            <Results data={data} />
          ) : (
            <>
              <h2>Score shifts</h2>
              <div className="pairGuide">
                <small>Experiment 01 &nbsp; / &nbsp; Negation</small>
                <h2>Can one word reverse the prediction?</h2>
                <p>
                  Try the Service example. The only change is “never”. Compare the pair, then switch
                  between the social and movie models to check whether both pick up the negation.
                </p>
                <a href="#model-report">Review model performance →</a>
              </div>
              <p role="status">{status}</p>
            </>
          )}
        </article>
      </div>
    </>
  );
}
