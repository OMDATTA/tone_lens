import React, { useState, useMemo, useLayoutEffect, useEffect } from 'react';
import { fields } from '../public/batch.mjs';
import { downloadCSV } from '../public/csv.mjs';

const classes = ['Negative', 'Neutral', 'Positive'];
const pageSize = 50;
const fmt = (x) => (x == null ? '—' : (100 * x).toFixed(1) + '%');
function Agreement({ matrix, count }) {
  const [report, setReport] = useState(null);
  const [status, setStatus] = useState('');
  const [controller] = useState(() => new AbortController());
  useEffect(() => () => controller.abort(), [controller]);
  async function evaluate() {
    setStatus('Calculating…');
    try {
      const response = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ matrix }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (data.total !== count || !data.perClass) throw Error();
      setReport(data);
      setStatus('');
    } catch {
      if (!controller.signal.aborted)
        setStatus('Evaluation unavailable. Your labels are still here. Please retry.');
    }
  }
  return (
    <div className="audit">
      <div className="row">
        <h3>Reviewer agreement</h3>
        {report ? (
          <button
            onClick={() =>
              downloadCSV('tonelens-agreement.csv', [
                ['Reviewer / predicted', ...classes, 'Precision', 'Recall', 'F1', 'Support'],
                ...report.perClass.map((c, i) => [
                  c.name,
                  ...report.matrix[i],
                  c.precision ?? '',
                  c.recall ?? '',
                  c.f1 ?? '',
                  c.support,
                ]),
              ])
            }
          >
            Export metrics
          </button>
        ) : (
          <button disabled={!count || status === 'Calculating…'} onClick={evaluate}>
            Evaluate labels
          </button>
        )}
      </div>
      <p>
        {count} comparable {count === 1 ? 'row' : 'rows'} across the full batch. Only the nine counts go
        to the API. Unclear, unreviewed and unscored rows are excluded.
      </p>
      <div role="status">{status}</div>
      {report && (
        <>
          <div className="cards">
            {[
              ['Agreement', fmt(report.accuracy)],
              ['Macro F1', fmt(report.macroF1)],
              ['Weighted F1', fmt(report.weightedF1)],
              ['Cohen’s κ', report.kappa?.toFixed(3) ?? '—'],
            ].map(([name, value]) => (
              <div key={name}>
                <small>{name}</small>
                <b>{value}</b>
              </div>
            ))}
          </div>
          <div className="audit-table">
            <table>
              <thead>
                <tr>
                  {['Reviewer / predicted', ...classes, 'Precision', 'Recall', 'F1'].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.perClass.map((c, i) => (
                  <tr key={c.name}>
                    <th>{c.name}</th>
                    {report.matrix[i].map((v, j) => (
                      <td className={i === j ? 'hit' : ''} key={j}>
                        {v}
                      </td>
                    ))}
                    <td>{fmt(c.precision)}</td>
                    <td>{fmt(c.recall)}</td>
                    <td>{fmt(c.f1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Rows are your labels, columns are model predictions. A dash means the metric is undefined.
            Small or selectively reviewed samples can give misleading estimates.
          </p>
        </>
      )}
    </div>
  );
}
export default function Reviews({ rows }) {
  const [labels, setLabels] = useState(() => rows.map(() => ''));
  const [query, setQuery] = useState('');
  const [flagged, setFlagged] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState(false);
  const [page, setPage] = useState(0);
  const { matrix, reviewed, count, disagreements } = useMemo(() => {
    const matrix = classes.map(() => [0, 0, 0]),
      disagreements = new Set();
    let reviewed = 0,
      count = 0;
    labels.forEach((label, index) => {
      if (label) reviewed++;
      const i = classes.indexOf(label),
        j = classes.indexOf(rows[index][1]);
      if (i >= 0 && j >= 0) {
        matrix[i][j]++;
        count++;
        if (i !== j) disagreements.add(index);
      }
    });
    return { matrix, reviewed, count, disagreements };
  }, [rows, labels]);
  const search = query.toLowerCase().trim();
  const visible = rows
    .map((_, i) => i)
    .filter(
      (i) =>
        (!flagged || rows[i][4] !== 'No flag') &&
        (!pending || !labels[i]) &&
        (!errors || disagreements.has(i)) &&
        rows[i][0].toLowerCase().includes(search),
    );
  const pages = Math.ceil(visible.length / pageSize);
  const current = Math.max(0, Math.min(page, pages - 1));
  useLayoutEffect(() => {
    const button = document.getElementById('download');
    button.onclick = () =>
      downloadCSV('tonelens-results.csv', [
        fields,
        ...rows.map((row, i) => [...row.slice(0, 8), labels[i]]),
      ]);
    return () => {
      button.onclick = null;
    };
  }, [rows, labels]);
  return (
    <>
      <div id="filter" className="row">
        <label>
          <input
            type="checkbox"
            id="flagged"
            checked={flagged}
            onChange={(e) => {
              setFlagged(e.target.checked);
              setPage(0);
            }}
          />
          Flagged only
        </label>
        <label>
          <input
            type="checkbox"
            id="pending"
            checked={pending}
            onChange={(e) => {
              setPending(e.target.checked);
              setErrors(false);
              setPage(0);
            }}
          />
          Unreviewed only
        </label>
        <label>
          <input
            type="checkbox"
            id="disagree"
            checked={errors}
            onChange={(e) => {
              setErrors(e.target.checked);
              setPending(false);
              setPage(0);
            }}
          />
          Disagreements ({disagreements.size})
        </label>
        <input
          id="search"
          type="search"
          placeholder="Search messages"
          aria-label="Search messages"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
        />
        <span id="progress">
          {visible.length} matched · {reviewed} of {rows.length} reviewed
        </span>
      </div>
      <p id="reviewHint">
        Assign your labels below. Export all rows before editing the input, reloading or closing the tab.
      </p>
      <div id="rows">
        {!visible.length ? (
          'No rows match these filters.'
        ) : (
          <table>
            <thead>
              <tr>
                {[
                  'Message',
                  'Your label',
                  'Sentiment',
                  'Score',
                  'Sarcasm',
                  'Review flag',
                  'Domain',
                  'Emotion',
                  'Mood',
                ].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.slice(current * pageSize, (current + 1) * pageSize).map((i) => (
                <tr key={i} className={disagreements.has(i) ? 'mismatch' : ''}>
                  <td>{rows[i][0]}</td>
                  <td>
                    <select
                      aria-label={'Your sentiment for row ' + (i + 1)}
                      value={labels[i]}
                      onChange={(e) => {
                        const next = labels.slice();
                        next[i] = e.target.value;
                        setLabels(next);
                      }}
                    >
                      <option value="">Unreviewed</option>
                      {[...classes, 'Unclear'].map((label) => (
                        <option key={label}>{label}</option>
                      ))}
                    </select>
                  </td>
                  {rows[i].slice(1, 8).map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {pages > 1 && (
        <div className="row pager">
          <button disabled={!current} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          <span>
            Page {current + 1} of {pages}
          </span>
          <button disabled={current + 1 === pages} onClick={() => setPage(current + 1)}>
            Next
          </button>
        </div>
      )}
      <Agreement key={JSON.stringify(matrix)} matrix={matrix} count={count} />
    </>
  );
}
