export function tokens(text) {
  return (
    text
      .toLowerCase()
      .replaceAll('’', "'")
      .replace(/https?:\/\/[^ \t\r\n]+|@[a-z0-9_]+|#(?:sarcasm|sarcastic|irony)(?![a-z0-9_])/g, ' ')
      .match(/[a-z]+(?:'[a-z]+)?|[0-9]+|[!?]+|[🙄😂😭😍😒💀😊😡😢👍❤🤣]/gu) || []
  );
}
export function infer(model, text) {
  const words = tokens(text),
    counts = new Map();
  function add(k) {
    if (Object.hasOwn(model.table, k)) counts.set(k, 1 + (counts.get(k) || 0));
  }
  words.forEach((w, j) => {
    add(w);
    if (!model.enriched) return;
    if (j) add(words[j - 1] + ' ' + w);
    const str = [...w];
    if (str.length >= 4) {
      const t = ['^', ...str, '$'];
      str.forEach((_, i) => add('~' + t.slice(i, i + 3).join('')));
    }
  });
  const items = [...counts].map(([key, n]) => {
    const [idf, ...coef] = model.table[key];
    return { key, tfidf: (1 + Math.log(n)) * idf, coef };
  });
  const norm = Math.sqrt(items.reduce((v, f) => v + f.tfidf ** 2, 0)) || 1;
  const logits = model.bias.map((b, i) => items.reduce((s, f) => s + (f.coef[i] * f.tfidf) / norm, b));
  const binary = logits.length === 1;
  if (binary) logits.unshift(0);
  const ex = logits.map((x) => Math.exp(x - Math.max(...logits)));
  const scores = ex.map((x) => x / ex.reduce((a, b) => a + b, 0));
  const idx = binary ? Number(scores[1] >= model.threshold) : scores.indexOf(Math.max(...scores));
  const cues = items
    .filter((f) => !f.key.startsWith('~'))
    .map((f) => ({
      term: f.key,
      value: (f.tfidf / norm) * f.coef[binary ? 0 : idx],
    }))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 5);
  return {
    scores,
    idx,
    cues,
    known: items.length,
    label: items.length ? model.names[idx] : 'Insufficient text',
  };
}
export function analyze(m, text, domain = 'sentiment') {
  const sentiment = infer(m[domain], text),
    sarcasm = infer(m.sarcasm, text);
  const reason =
    !sentiment.known || !sarcasm.known
      ? 'Limited vocabulary'
      : sarcasm.idx
        ? 'Possible sarcasm'
        : Math.max(...sentiment.scores) < 0.55
          ? 'Mixed signals'
          : 'No flag';
  return { sentiment, sarcasm, reason };
}
