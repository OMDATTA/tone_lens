import React, { useState } from 'react';
import { readDocument } from '../public/document.mjs';
import { downloadCSV } from '../public/csv.mjs';

const example =
  'I loved the first version of this app. The new layout is beautiful. Unfortunately, the update deleted my saved files. Great, just what I needed. Support restored everything within an hour. I really appreciate their help.';
const pct = (value) => (value === null ? '—' : (value * 100).toFixed(1) + '%');
function Reading({ data, text }) {
  const { sentences, totals } = data;
  const [selected, select] = useState(0);
  const [filter, setFilter] = useState('all');
  const active = sentences[selected];
  const shown = sentences
    .map((s, i) => i)
    .filter(
      (i) =>
        filter === 'all' ||
        (filter === 'changes' ? sentences[i].change : sentences[i].reason !== 'No flag'),
    );
  function save() {
    downloadCSV('tonelens-passage.csv', [
      ['sentence', 'domain', 'text', 'sentiment', 'score', 'sarcasm_score', 'review', 'label_change'],
      ...sentences.map((s, i) => [
        i + 1,
        data.domain,
        text.slice(s.start, s.end),
        s.label ?? '',
        s.score ?? '',
        s.sarcasm ?? '',
        s.reason,
        s.change,
      ]),
    ]);
  }
  return (
    <>
      <div className="row">
        <h2>Sentence by sentence</h2>
        <button onClick={save}>Export CSV</button>
      </div>
      <p>
        {sentences.length} sentences · {totals.changes} label changes · {totals.flagged} flagged for
        review
      </p>
      <div className="sequence" aria-label="Sentiment in reading order">
        {sentences.map((s, i) => (
          <button
            key={i}
            title={i + 1 + ' · ' + (s.label ?? 'Unscored')}
            aria-label={'Sentence ' + (i + 1) + ', ' + (s.label ?? 'Unscored')}
            aria-pressed={selected === i}
            onClick={() => select(i)}
          >
            <i className={s.label?.toLowerCase()} />
            {i + 1}
          </button>
        ))}
      </div>
      <div className="excerpt">
        <small>
          Sentence {selected + 1} · {active.reason}
        </small>
        <blockquote>{text.slice(active.start, active.end)}</blockquote>
        <div className="row">
          <b>
            {active.label ?? 'Unscored'} {pct(active.score)}
          </b>
          <span>Sarcasm {pct(active.sarcasm)}</span>
        </div>
      </div>
      <div className="row">
        <h3>Reading order</h3>
        <select aria-label="Show sentences" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All sentences</option>
          <option value="changes">Label changes</option>
          <option value="flagged">Review flags</option>
        </select>
      </div>
      <div className="sentences">
        {shown.map((i) => (
          <button key={i} aria-pressed={selected === i} onClick={() => select(i)}>
            <span>{String(i + 1).padStart(2, '0')}</span>
            <span>{text.slice(sentences[i].start, sentences[i].end)}</span>
            <b>{sentences[i].label ?? 'Unscored'}</b>
          </button>
        ))}
        {!shown.length && <p>No sentences match this filter.</p>}
      </div>
      <p>
        Each sentence is scored independently. A change means two consecutive scored sentences have
        different top labels. Review the passage for context.
      </p>
    </>
  );
}
export default function Passages({ models }) {
  const [text, setText] = useState(example);
  const [domain, setDomain] = useState('sentiment');
  const supported = typeof Intl.Segmenter === 'function';
  const [data, setData] = useState(() =>
    supported ? readDocument(models, example, 'sentiment') : null,
  );
  const [error, setError] = useState('');
  if (!supported)
    return (
      <article>
        <h1>Passages</h1>
        <p>
          This browser lacks sentence segmentation. Use a newer browser or{' '}
          <a href="#batch-review">review one sentence per line</a>.
        </p>
      </article>
    );
  function update(value) {
    setText(value);
    setData(null);
    setError('');
  }
  function run() {
    try {
      setData(readDocument(models, text, domain));
      setError('');
    } catch (e) {
      setData(null);
      setError(e.message);
    }
  }
  return (
    <>
      <div className="intro">
        <div className="eyebrow">Passages</div>
        <h1>Where does the tone turn?</h1>
        <p>Read a review in sequence. Select a sentence to inspect its scores.</p>
      </div>
      <div className="grid">
        <article>
          <div className="row">
            <h2>Source text</h2>
            <select
              aria-label="Passage domain"
              value={domain}
              onChange={(e) => {
                setDomain(e.target.value);
                update(text);
              }}
            >
              <option value="sentiment">Social posts</option>
              <option value="film">Movie reviews</option>
              <option value="food">Food reviews</option>
            </select>
          </div>
          <textarea
            aria-label="English passage"
            value={text}
            onChange={(e) => update(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) run();
            }}
          />
          <div className="row">
            <button onClick={() => update(example)}>Load example</button>
            <span>{text.length.toLocaleString('en-US')} / 12,000</span>
          </div>
          <p>Up to 80 sentences, each at most 1,200 characters. Your text stays in this browser.</p>
          <div className="row action">
            <a href="https://github.com/OMDATTA/tone_lens/blob/main/docs/API.md#passages">
              Use the API ↗
            </a>
            <button className="primary" onClick={run}>
              Read passage
            </button>
          </div>
        </article>
        <article aria-live="polite">
          {data ? (
            <Reading data={data} text={text} />
          ) : (
            <>
              <h2>Sentence by sentence</h2>
              <p>{error || 'Select Read passage to score the revised text.'}</p>
            </>
          )}
        </article>
      </div>
    </>
  );
}
