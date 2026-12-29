export const classes = ['Negative', 'Neutral', 'Positive'];
export function validMatrix(matrix) {
  return (
    Array.isArray(matrix) &&
    matrix.length === 3 &&
    matrix.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 3 &&
        row.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000000),
    ) &&
    matrix.flat().some((n) => n > 0)
  );
}
const sum = (values) => values.reduce((a, b) => a + b, 0);
export function metrics(matrix) {
  const total = sum(matrix.flat());
  const perClass = classes.map((name, i) => {
    const tp = matrix[i][i],
      support = sum(matrix[i]),
      predicted = sum(matrix.map((row) => row[i]));
    return {
      name,
      support,
      predicted,
      precision: predicted ? tp / predicted : null,
      recall: support ? tp / support : null,
      f1: support + predicted ? (2 * tp) / (support + predicted) : null,
    };
  });
  const hits = sum(matrix.map((row, i) => row[i]));
  const included = perClass.filter((c) => c.f1 !== null);
  const expected = sum(perClass.map((c) => c.support * c.predicted)) / total ** 2;
  const accuracy = hits / total;
  return {
    matrix,
    total,
    hits,
    accuracy,
    perClass,
    macroF1: sum(included.map((c) => c.f1)) / included.length,
    weightedF1: sum(perClass.map((c) => c.support * (c.f1 ?? 0))) / total,
    kappa: expected === 1 ? null : (accuracy - expected) / (1 - expected),
  };
}

// Scores are generated once. Only the decision boundary changes between rows.
export function thresholdReport(scores, labels, defaultThreshold) {
  const observed = scores.flatMap((score, i) =>
    score === null ? [] : [{ score, positive: labels[i] === 'Sarcastic' }],
  );
  const thresholds = [
    ...new Set([...Array.from({ length: 19 }, (_, i) => (i + 1) / 20), defaultThreshold]),
  ].sort((a, b) => a - b);
  const curve = thresholds.map((threshold) => {
    let tp = 0,
      fp = 0,
      tn = 0,
      fn = 0;
    for (const { score, positive } of observed) {
      if (score >= threshold) {
        if (positive) tp++;
        else fp++;
      } else if (positive) fn++;
      else tn++;
    }
    return {
      threshold,
      tp,
      fp,
      tn,
      fn,
      precision: tp + fp ? tp / (tp + fp) : null,
      recall: tp + fn ? tp / (tp + fn) : null,
      f1: 2 * tp + fp + fn ? (2 * tp) / (2 * tp + fp + fn) : null,
    };
  });
  return { scored: observed.length, unscored: scores.length - observed.length, defaultThreshold, curve };
}
