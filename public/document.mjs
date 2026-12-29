import { analyze } from './engine.mjs';
export const documentLimits = { characters: 12000, sentences: 80, perSentence: 1200 };
export function segment(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > documentLimits.characters)
    throw Error('Enter 1–12,000 characters.');
  const parts = [];
  const splitter = new Intl.Segmenter('en', { granularity: 'sentence' });
  for (const { index, segment } of splitter.segment(text)) {
    const value = segment.trim();
    if (!value) continue;
    if (parts.length >= documentLimits.sentences)
      throw Error('Split this passage into groups of at most 80 sentences.');
    if (value.length > documentLimits.perSentence)
      throw Error(
        'Sentence ' + (parts.length + 1) + ' exceeds 1,200 characters. Split it with a line break.',
      );
    const start = index + segment.indexOf(value);
    parts.push({ start, end: start + value.length });
  }
  return parts;
}
export function readDocument(models, text, domain, parts = segment(text)) {
  const totals = { Positive: 0, Neutral: 0, Negative: 0, unscored: 0, flagged: 0, changes: 0 };
  let previous = null;
  const sentences = parts.map(({ start, end }) => {
    const { sentiment: s, sarcasm: a, reason } = analyze(models, text.slice(start, end), domain);
    const label = s.known ? s.label : null;
    const change = Boolean(previous && label && label !== previous);
    totals[label ?? 'unscored']++;
    if (reason !== 'No flag') totals.flagged++;
    if (change) totals.changes++;
    previous = label;
    return {
      start,
      end,
      label,
      score: s.known ? s.scores[s.idx] : null,
      sarcasm: a.known ? a.scores[1] : null,
      reason,
      change,
    };
  });
  return { domain, totals, sentences };
}
