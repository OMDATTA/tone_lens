export function parseCSV(src) {
  const rows = [];
  let row = [],
    field = '',
    quoted = false;
  src = src.replace(/^\uFEFF/, '');
  for (let i = 0; i <= src.length; i++) {
    const c = src[i];
    if (c === '"') {
      if (quoted && src[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === ',' || c === '\n' || c === '\r' || c === undefined)) {
      row.push(field);
      field = '';
      if (c !== ',') {
        if (row.some((s) => s.trim())) rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted) throw Error('Unclosed CSV quote.');
  const header = rows.shift() || [];
  const idx = header.findIndex((s) => s.trim().toLowerCase() === 'text');
  if (!(idx >= 0)) throw Error('A text column is required.');
  if (header.filter((s) => s.trim().toLowerCase() === 'text').length > 1)
    throw Error('Use exactly one text column.');
  if (rows.some((r) => r.length !== header.length))
    throw Error('Inconsistent CSV columns. Wrap messages containing commas in double quotes.');
  return rows.map((r) => (r[idx] || '').replace(/[\r\n]+/g, ' ').trim()).filter(Boolean);
}
export function csvCell(value) {
  let s = String(value);
  if (/^\s*[=+@-]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
export function downloadCSV(name, rows) {
  const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
