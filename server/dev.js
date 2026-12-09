// Local adapter for the production Worker. Node's built-in SQLite runs the same
// migration and SQL as D1. This server is bound to localhost for development only.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import worker from './worker.js';

await mkdir('.local', { recursive: true });
const sqlite = new DatabaseSync('.local/gait.sqlite');
if (!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='records'").get()) {
  sqlite.exec(await readFile('migrations/0001_records.sql', 'utf8'));
}

const DB = {
  prepare(sql) {
    const statement = sqlite.prepare(sql);
    return {
      all: () => ({ results: statement.all() }),
      bind: (...params) => ({ run: () => ({ meta: statement.run(...params) }) })
    };
  }
};

const root = resolve('public');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const port = Number(process.env.PORT || 4173);
const devKey = 'local-development-only-do-not-deploy';
createServer(async (req, res) => {
  try {
    const origin = 'http://' + req.headers.host;
    const url = new URL(req.url, origin);
    if (url.pathname.startsWith('/api/')) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const init = { method: req.method, headers: req.headers };
      if (req.method !== 'GET') init.body = Buffer.concat(chunks);
      const response = await worker.fetch(new Request(url, init), { DB, OWNER_KEY: process.env.OWNER_KEY || devKey });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
      return;
    }
    const file = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
    if (!file.startsWith(root + sep)) throw Error('Unknown path');
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    res.end(bytes);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log('Effortless Gait at http://127.0.0.1:' + port));
