import { fresh, gaitMobility, addGaitExercises } from './model.mjs';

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

// Apply the weekly plan once per account. The shared marker lets later edits
// (including deletions) survive reloads and sign-ins on other devices.
const planId = 'plan:daily-mobility-mwf';

export async function initialize() {
  const starter = fresh();
  for (let attempt = 0; attempt < 3; attempt++) {
    await refresh();
    if (version(planId)) return;
    try {
      for (const kind of ['stretch', 'workout']) {
        const id = 'routine:' + kind;
        const current = records.get(id);
        let items = structuredClone(current?.body || []);
        if (kind === 'workout') {
          addGaitExercises(items);
        } else {
          // Replace only the unedited example sequence. Merge into custom lists.
          const withoutIds = list => list.map(({ id, ...exercise }) => exercise);
          if (JSON.stringify(withoutIds(items)) === JSON.stringify(withoutIds(starter.stretch))) items = [];
          const names = new Set(items.map(item => item.name.trim().toLowerCase()));
          items.push(...gaitMobility().filter(item => !names.has(item.name.toLowerCase())));
        }
        if (!current || JSON.stringify(current.body) !== JSON.stringify(items)) {
          await save(id, items, current?.revision || 0);
        }
      }
      await save(planId, true, 0);
      return;
    } catch (error) {
      if (error.status !== 409 || attempt === 2) throw error;
    }
  }
}
