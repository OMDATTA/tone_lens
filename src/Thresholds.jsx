import React, { useState } from 'react';
import data from '../server/thresholds.json';
import { downloadCSV } from '../public/csv.mjs';

const fmt = (x) => (x === null ? '—' : (x * 100).toFixed(1) + '%');
const number = (n) => n.toLocaleString('en-US');
const x = (i) => (i * 600) / 18;
const y = (v) => 180 * (1 - v);
const measures = ['precision', 'recall'];
function Plot({ curve, index }) {
  return (
    <div className="curve">
      <div className="curveKey">
        {measures.map((k) => (
          <span key={k} className={k}>
            {k} <b>{fmt(curve[index][k])}</b>
          </span>
        ))}
      </div>
      <div className="graph">
        <div className="axisY">
          <span>100%</span>
          <span>50%</span>
          <span>0%</span>
        </div>
        <svg
          viewBox="0 0 600 180"
          preserveAspectRatio="none"
          role="img"
          aria-label="Precision and recall at cutoffs from five to ninety-five percent. Use the slider for exact values."
        >
          {[0, 45, 90, 135, 180].map((v) => (
            <line key={v} x1="0" y1={v} x2="600" y2={v} stroke="var(--line)" strokeWidth="1" />
          ))}
          {measures.map((key) => (
            <path
              key={key}
              className={key}
              d={curve
                .map((p, i) =>
                  p[key] === null
                    ? ''
                    : (i && curve[i - 1][key] !== null ? 'L' : 'M') + x(i) + ' ' + y(p[key]),
                )
                .join(' ')}
              strokeWidth="2.8"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <line
            x1={x(index)}
            x2={x(index)}
            y1="0"
            y2="180"
            strokeWidth="1.3"
            strokeDasharray="4 4"
            stroke="var(--ink)"
          />
        </svg>
        {measures.map(
          (key) =>
            curve[index][key] !== null && (
              <i
                key={key}
                className={key}
                style={{ left: x(index) / 6 + '%', top: (1 - curve[index][key]) * 100 + '%' }}
              />
            ),
        )}
      </div>
      <div className="axisX">
        {[5, 20, 35, 50, 65, 80, 95].map((n) => (
          <span key={n}>{n}%</span>
        ))}
      </div>
    </div>
  );
}
export default function Thresholds() {
  const [split, setSplit] = useState('test');
  const [index, setIndex] = useState(data.test.curve.findIndex((p) => p.threshold === data.threshold));
  const { curve, size } = data[split];
  const row = curve[index];
  const fields = ['threshold', 'tp', 'fp', 'tn', 'fn', 'precision', 'recall', 'f1'];
  function save() {
    downloadCSV('tonelens-cutoffs-' + split + '.csv', [
      ['version', 'split', ...fields],
      ...curve.map((p) => [data.version, split, ...fields.map((k) => p[k] ?? '')]),
    ]);
  }
  return (
    <article id="cutoffs">
      <div className="row">
        <h2>Which posts get flagged?</h2>
        <select
          aria-label="Sarcasm evaluation split"
          value={split}
          onChange={(e) => setSplit(e.target.value)}
        >
          <option value="test">Test · {number(data.test.size)} posts</option>
          <option value="validation">Validation · {number(data.validation.size)} posts</option>
        </select>
      </div>
      <div className="study-grid">
        <div>
          <p>
            Move the sarcasm cutoff to see how many cases a reviewer would have to check. The analyzer
            stays at {data.threshold * 100}%.
          </p>
          <div className="row boundary">
            <label htmlFor="cutoff">Review cutoff</label>
            <output htmlFor="cutoff">{Math.round(row.threshold * 100)}%</output>
          </div>
          <input
            id="cutoff"
            type="range"
            min={0}
            max={curve.length - 1}
            value={index}
            aria-valuetext={Math.round(row.threshold * 100) + ' percent'}
            onChange={(e) => setIndex(Number(e.target.value))}
          />
          <div className="finding" aria-live="polite">
            {row.tp + row.fp ? (
              <>
                <strong>
                  {number(row.tp)} of {number(row.tp + row.fp)}
                </strong>{' '}
                flagged posts were labeled sarcastic.
              </>
            ) : (
              'No posts were flagged. Precision is undefined.'
            )}{' '}
            The model missed <b>{number(row.fn)}</b> of {number(row.tp + row.fn)} sarcastic posts.
          </div>
          <div className="row">
            <button onClick={() => setIndex(curve.findIndex((p) => p.threshold === data.threshold))}>
              Reset cutoff
            </button>
            <button onClick={save}>Export curve</button>
          </div>
        </div>
        <Plot curve={curve} index={index} />
      </div>
      <p className="caption">
        {data.dataset} · {number(size)} posts.{' '}
        {split === 'test'
          ? 'Exploratory results. An earlier test run influenced model selection.'
          : 'This split informed model selection.'}{' '}
        The fixed test report below uses the original cutoff.
      </p>
    </article>
  );
}
