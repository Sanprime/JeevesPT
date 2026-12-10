// Validate data at the write boundary so both clients can rely on the same shape.
const poses = new Set(['custom', 'butterfly', 'reach', 'calf']);
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const timestamp = value => Number.isSafeInteger(value) && value >= 0;
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);

function exercise(item, kind) {
  if (!item || !uuid(item.id) || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 80) return false;
  if (kind === 'stretch') return integer(item.seconds, 1, 3600) && typeof item.paired === 'boolean' && poses.has(item.pose);
  return integer(item.sets, 1, 30) && integer(item.reps, 1, 999);
}

export function validRecord(id, body) {
  if (id === 'plan:daily-mobility-mwf') return body === true;
  if (id === 'routine:stretch' || id === 'routine:workout') {
    return Array.isArray(body) && body.every(item => exercise(item, id.slice(8)));
  }
  if (!body || !uuid(body.id) || id !== 'session:' + body.id) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(body.day) || !timestamp(body.started)) return false;
  if (body.finished !== null && !timestamp(body.finished)) return false;

  if (body.kind === 'workout') {
    return Array.isArray(body.items) && body.items.length > 0 && body.items.every(item =>
      exercise(item, 'workout') && Array.isArray(item.log) && item.log.length === item.sets &&
      item.log.every(set => set && integer(set.reps, 1, 999) && typeof set.done === 'boolean'));
  }
  if (body.kind !== 'stretch' || !Array.isArray(body.steps) || !body.steps.length) return false;
  const validStep = step => exercise(step, 'stretch') && ['', 'Left', 'Right'].includes(step.side) &&
    [null, 'done', 'skipped'].includes(step.result);
  return body.steps.every(validStep) && integer(body.index, 0, body.finished ? body.steps.length : body.steps.length - 1) &&
    (body.deadline === null || timestamp(body.deadline)) && (body.remaining === null || timestamp(body.remaining));
}
