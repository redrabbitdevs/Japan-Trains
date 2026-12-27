// Tiny static server for local use: npm run serve
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../site/', import.meta.url)), port = process.env.PORT || 8080;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
http.createServer((q, r) => {
  const p = path.join(root, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html'));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end('Not found'); }
  r.writeHead(200, { 'content-type': (T[path.extname(p)] || 'application/octet-stream') + ';charset=utf-8' }); fs.createReadStream(p).pipe(r);
}).listen(port, () => console.log(`http://localhost:${port}`));
