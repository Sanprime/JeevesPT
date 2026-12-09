import { validRecord } from './records.js';
import { matchesSecret, sessionCookie, signedIn } from './auth.js';

function json(status, data, headers = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

// Only the owner can reach data endpoints. Reject cross-origin writes, even with a cookie.
export async function api(request, env) {
  const url = new URL(request.url);
  if (!env.OWNER_KEY || env.OWNER_KEY.length < 32) return json(503, { error: 'The owner key has not been configured.' });
  if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) return json(403, { error: 'Origin mismatch.' });
  if (url.pathname === '/api/login' && request.method === 'POST') {
    const { key } = await request.json();
    if (!await matchesSecret(key, env.OWNER_KEY)) return json(401, { error: 'Incorrect owner key.' });
    return json(200, { ok: true }, { 'Set-Cookie': await sessionCookie(env.OWNER_KEY, url.protocol === 'https:') });
  }
  if (!await signedIn(request, env.OWNER_KEY)) return json(401, { error: 'Sign in to open your routines.' });
  if (url.pathname === '/api/data' && request.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, revision, body FROM records ORDER BY id').all();
    return json(200, results.map(row => ({ ...row, body: JSON.parse(row.body) })));
  }
  if (url.pathname !== '/api/data' || request.method !== 'PUT') return json(404, { error: 'Unknown endpoint.' });

  // Compare-and-swap at the row level. Updating a set never overwrites a newer
  // session or routine from the other device. A conflict makes the UI reload.
  const { id, revision, body } = await request.json();
  if (!validRecord(id, body) || !Number.isSafeInteger(revision) || revision < 0) {
    return json(400, { error: 'Invalid record.' });
  }
  const data = JSON.stringify(body);
  if (data.length > 200000) return json(413, { error: 'This routine or session is too large.' });
  const query = revision === 0
    ? env.DB.prepare('INSERT OR IGNORE INTO records(id,body) VALUES (?,?)').bind(id, data)
    : env.DB.prepare('UPDATE records SET body=?, revision=revision+1 WHERE id=? AND revision=?').bind(data, id, revision);
  const result = await query.run();
  if (!result.meta.changes) return json(409, { error: 'Changed on another device. The latest version has been loaded.' });
  return json(200, { id, revision: revision + 1, body });
}

export default {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await api(request, env);
    } catch (error) {
      if (error instanceof SyntaxError) return json(400, { error: 'Invalid JSON.' });
      return json(500, { error: 'The database request failed. Check the connection and try again.' });
    }
  }
};
