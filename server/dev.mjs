import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const handlers = new Map();
for (const route of [
  'health',
  'models',
  'analyze',
  'batch',
  'compare',
  'pair',
  'evaluate',
  'document',
  'benchmarks',
  'explain',
]) {
  handlers.set('/api/' + route, (await import('../api/' + route + '.js')).default);
}
const mime = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (value) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(value));
  };
  if (handlers.has(path)) {
    try {
      let data = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        data += chunk;
        if (data.length > 1000000) return res.status(413).end();
      }
      if (data) req.body = JSON.parse(data);
    } catch {
      return res.status(400).json({ error: 'Invalid body' });
    }
    return handlers.get(path)(req, res);
  }
  try {
    const file = path === '/' ? '/index.html' : path;
    if (!Object.hasOwn(mime, extname(file)) || file.includes('..')) throw Error();
    const content = await readFile('dist' + file);
    res.setHeader('Content-Type', mime[extname(file)]);
    res.end(content);
  } catch {
    res.status(404).end();
  }
}).listen(Number(process.env.PORT || 8095), '127.0.0.1', () => console.log('ToneLens ready'));
