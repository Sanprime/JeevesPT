import { fresh } from './model.mjs';

// The browser holds a read cache. D1 owns the records and assigns each revision.
let records = new Map();
let generation = 0;

export async function request(path, method = 'GET', body) {
  const response = await fetch('./api/' + path, {
    method,
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || 'Could not save.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function refresh() {
  const ticket = ++generation;
  const rows = await request('data');
  if (ticket !== generation) return false;
  const changed = rows.length !== records.size || rows.some(row => records.get(row.id)?.revision !== row.revision);
  records = new Map(rows.map(row => [row.id, row]));
  return changed;
}

export function version(id) { return records.get(id)?.revision || 0; }

export function state() {
  return {
    stretch: records.get('routine:stretch')?.body || [],
    workout: records.get('routine:workout')?.body || [],
    sessions: [...records.values()].filter(row => row.id.startsWith('session:')).map(row => row.body)
  };
}

export async function save(id, body, revision = version(id)) {
  ++generation;
  const row = await request('data', 'PUT', { id, revision, body });
  ++generation;
  records.set(id, row);
}

// Seed only missing routines. Two devices arriving together may race on the
// first insert. The winner's defaults are authoritative for both.
export async function initialize() {
  await refresh();
  const starter = fresh();
  for (const kind of ['stretch', 'workout']) {
    if (version('routine:' + kind)) continue;
    try {
      await save('routine:' + kind, starter[kind], 0);
    } catch (error) {
      if (error.status !== 409) throw error;
    }
  }
  await refresh();
}
