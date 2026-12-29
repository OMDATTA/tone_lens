import React, { useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal, flushSync } from 'react-dom';
import { initialize } from '../public/app.mjs';
import '../public/compare.mjs';
import { analyze, infer, tokens } from '../public/engine.mjs';
import Passages from './Passages.jsx';
import { omit, wireExperiment } from '../public/experiment.mjs';
import Thresholds from './Thresholds.jsx';
import Navigation from './Navigation.jsx';
import Reviews from './Reviews.jsx';
import PairTest from './PairTest.jsx';

const pct = (x) => (100 * x).toFixed(1) + '%';
const el = (id) => document.getElementById(id);
const tasks = {
  sentiment: 'Social',
  food: 'Food',
  film: 'Film',
  emotion: 'Emotion · 6',
  mood: 'Mood · 13',
};

function Breakdown({ models, text, domain, domains }) {
  const [selected, select] = useState(domain);
  const predictions = Object.entries(tasks).map(([key, title]) => ({
    key,
    title,
    ...infer(models[key], text),
  }));
  const active = predictions.find((p) => p.key === selected);
  const words = tokens(text).filter((w) => Object.hasOwn(domains.lexicon, w));
  const avg = words.reduce((v, w) => v + domains.lexicon[w], 0) / words.length;
  return (
    <>
      <div className="row">
        <h2>Model comparison</h2>
        <a href="#pair-test">Compare two messages →</a>
      </div>
      <div className="cards">
        {predictions.map((p) => (
          <div key={p.key}>
            <button className="pick" aria-pressed={p.key === selected} onClick={() => select(p.key)}>
              <small>{p.title}</small>
              <b>{p.known ? p.label : '—'}</b>
              <span>{p.known ? pct(p.scores[p.idx]) + ' score' : 'No match'}</span>
            </button>
          </div>
        ))}
      </div>
      <div className="distribution" aria-live="polite">
        {active.known
          ? models[selected].names.map((name, i) => (
              <div key={name}>
                <span>{name}</span>
                <i>
                  <i style={{ width: pct(active.scores[i]) }} />
                </i>
                <b>{pct(active.scores[i])}</b>
              </div>
            ))
          : 'No recognized terms for this model.'}
      </div>
      <p>
        Select a model to inspect all its labels. Scores use different scales across models. The 13-label
        mood model is experimental and often misses the correct mood.
      </p>
      {domain === 'film' && (
        <p>
          Movie word average ·{' '}
          {words.length
            ? avg.toFixed(2) + ' / 4 across ' + words.length + ' matched tokens'
            : 'No matches'}
          . This simple baseline ignores word order and negation.
        </p>
      )}
    </>
  );
}

function Evidence({ models, text, domain, s, a }) {
  useLayoutEffect(() => {
    const panel = el('evidence');
    panel.hidden = el('insight').hidden = false;
    wireExperiment(models, text, domain, s, a);
    return () => panel.querySelector('.experiment')?.remove();
  }, [models, text, domain, s, a]);
  return (
    <>
      <div className="row">
        <h2>Word contributions</h2>
        <div className="key">
          <span>Against</span>
          <span>For</span>
        </div>
      </div>
      <p>
        Select a term to test the message without it. Each chart has its own scale. Values are
        contributions to the raw class score.
      </p>
      <div className="plots">
        {[
          [s.label + ' sentiment', s],
          ['Sarcasm', a],
        ].map(([title, p]) => {
          if (!p.known) return null;
          const max = Math.max(0.01, ...p.cues.map((c) => Math.abs(c.value)));
          return (
            <div key={title}>
              <h3>{title}</h3>
              {!p.cues.length && 'No whole words or phrases matched.'}
              {p.cues.map((c) => (
                <button
                  key={c.term}
                  className="term"
                  data-term={c.term}
                  title={'Test without “' + c.term + '”'}
                >
                  <span>{c.term}</span>
                  <span className="rail">
                    <i
                      className={c.value < 0 ? 'against' : ''}
                      style={{ width: (49 * Math.abs(c.value)) / max + '%' }}
                    />
                  </span>
                  <b>
                    {c.value >= 0 ? '+' : ''}
                    {c.value.toFixed(2)}
                  </b>
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}

function WordNote({ models, text, domain, s }) {
  const cue = s.cues[0];
  if (!cue) return <Note />;
  const after = infer(models[domain], omit(text, cue.term));
  if (!after.known) return <Note />;
  const delta = 100 * (after.scores[s.idx] - s.scores[s.idx]);
  function inspect() {
    const button = Array.from(el('evidence').querySelectorAll('.term')).find(
      (b) => b.dataset.term === cue.term,
    );
    if (!button) return;
    if (button.getAttribute('aria-pressed') !== 'true') button.click();
    el('evidence')
      .querySelector('.experiment')
      ?.scrollIntoView({
        block: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    button.focus({ preventScroll: true });
  }
  return (
    <button className="wordnote" onClick={inspect}>
      <span className="note-title">
        <span className="effect">
          {s.label} score{' '}
          <b>
            {delta > 0 ? '+' : ''}
            {delta.toFixed(1)} pp
          </b>
        </span>
        <span>Test removal ↘</span>
      </span>
      {[
        ['Original', s.scores[s.idx]],
        ['Without “' + cue.term + '”', after.scores[s.idx]],
      ].map(([label, v]) => (
        <span className="note-line" key={label}>
          <span>{label}</span>
          <i>
            <i style={{ width: pct(v) }} />
          </i>
          <b>{pct(v)}</b>
        </span>
      ))}
    </button>
  );
}
function Note() {
  return (
    <a className="note-link" href="#passages">
      Working with a longer review?
      <br />
      Read it sentence by sentence →
    </a>
  );
}
function Empty({ children }) {
  return (
    <>
      {children}
      {createPortal(<Note />, el('margin-note'))}
    </>
  );
}
function Prediction(props) {
  const { models, text, domain } = props;
  const { sentiment: s, sarcasm: a, reason } = analyze(models, text, domain);
  if (!s.known && !a.known)
    return <Empty>No recognized vocabulary. Try a longer English message.</Empty>;
  const names = models[domain].names;
  const cutoff = models.sarcasm.threshold;
  return (
    <>
      {createPortal(<WordNote {...props} s={s} />, el('margin-note'))}
      <div className="row outcome">
        <div className="big">{s.label}</div>
        <span className={'flag ' + (reason === 'No flag' ? 'ok' : '')}>
          {reason === 'No flag' ? 'No review flag' : reason}
        </span>
      </div>
      {!!s.known && (
        <>
          <div className="stack" aria-hidden="true">
            {[2, 1, 0].map((i) => (
              <i key={i} className={names[i].toLowerCase()} style={{ flex: s.scores[i] + ' 1 0' }} />
            ))}
          </div>
          <div className="legend">
            {[2, 1, 0].map((i) => (
              <span key={i}>
                <i className={names[i].toLowerCase()} />
                {names[i]} <b>{pct(s.scores[i])}</b>
              </span>
            ))}
          </div>
        </>
      )}
      <hr />
      <div className="row">
        <h3>Sarcasm score</h3>
        <b className="num">{a.known ? pct(a.scores[1]) : 'Unavailable'}</b>
      </div>
      {!!a.known && (
        <>
          <div className="gauge">
            <i style={{ width: pct(a.scores[1]) }} />
            <b style={{ left: pct(cutoff) }} />
          </div>
          <div className="row scale">
            <span>0%</span>
            <span>Review threshold · {Math.round(cutoff * 100)}%</span>
            <span>100%</span>
          </div>
        </>
      )}
      <p className="reading">
        {!a.known
          ? 'Too few recognized terms to check for sarcasm.'
          : a.idx
            ? 'Check the context. Only 74 of 371 flagged test posts were labeled sarcastic.'
            : 'Below the review threshold. Context may still change the meaning.'}{' '}
        <a href="#model-report">Inspect the cutoff</a>
      </p>
      {createPortal(<Evidence {...props} s={s} a={a} />, el('evidence'))}
      {createPortal(<Breakdown {...props} />, el('insight'))}
    </>
  );
}
createRoot(el('threshold-study')).render(<Thresholds />);
const reviews = createRoot(el('reviews'));
createRoot(document.querySelector('nav')).render(<Navigation />);
const root = createRoot(el('result'));
createRoot(el('pair-test')).render(<PairTest />);
initialize(
  (data) =>
    flushSync(() =>
      root.render(data ? <Prediction {...data} /> : <Empty>Analyze a message to see its scores.</Empty>),
    ),
  (rows) => flushSync(() => reviews.render(rows ? <Reviews rows={rows} /> : null)),
  (models) => createRoot(el('passages')).render(<Passages models={models} />),
);
