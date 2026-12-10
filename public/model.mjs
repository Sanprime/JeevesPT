// A calendar date belongs to the device's local day when the session starts.
export function localDay(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return [year, month, day].join('-');
}

export const uid = () => crypto.randomUUID();
export function makeStretch(name = 'New stretch', seconds = 30, paired = false, pose = 'custom') {
  return { id: uid(), name, seconds, paired, pose };
}
export function makeLift(name = 'New exercise', sets = 2, reps = 10) {
  return { id: uid(), name, sets, reps };
}

// The editor previews this preset before the owner saves it to the shared routine.
export function gaitMobility() {
  return [
    makeStretch('Seated ankle eversion · slowly turn foot out and return', 20, true),
    makeStretch('Wall calf stretch · back knee straight', 30, true, 'calf'),
    makeStretch('Wall calf stretch · back knee bent', 30, true),
    makeStretch('Wall-supported hamstring stretch · heel on low step', 20, true),
    makeStretch('Half-kneeling hip flexor stretch · rear foot low', 20, true),
    makeStretch('Pelvic tilts · gently rock and release', 30)
  ];
}

// Add previously discussed options to the draft without replacing custom targets.
export function addGaitExercises(items) {
  const targets = [
    ['Heel raises', 2, 10],
    ['Tibialis raises', 2, 10],
    ['Quad isometrics', 2, 10],
    ['Terminal knee extensions', 2, 12],
    ['Supported sit-to-stands', 2, 10],
    ['Banded dorsiflexion', 2, 10],
    ['Glute bridges', 2, 10],
    ['Big-toe lifts', 2, 8],
    ['Supported single-leg balance (30 seconds per side)', 2, 1]
  ];
  const names = new Set(items.map(item => item.name.trim().toLowerCase()));
  for (const [name, sets, reps] of targets) {
    if (!names.has(name.toLowerCase())) items.push(makeLift(name, sets, reps));
  }
}

// Editable starter content. It is inserted only on the owner's first visit.
export function fresh() {
  return {
    stretch: [
      makeStretch('Butterfly stretch', 30, false, 'butterfly'),
      makeStretch('Seated hamstring stretch', 30, true, 'reach'),
      makeStretch('Standing calf stretch', 30, true, 'calf')
    ],
    workout: [makeLift('Heel raises'), makeLift('Tibialis raises')],
    sessions: []
  };
}

export function startSession(state, kind, id, at, day) {
  if (state.sessions.some(session => session.kind === kind && !session.finished)) return;
  if (!state[kind].length) throw Error('Add an exercise first.');

  // Snapshot the routine. Later edits must never rewrite a past or active session.
  const items = structuredClone(state[kind]);
  const session = { id, kind, day, started: at, finished: null };
  if (kind === 'workout') {
    session.items = items.map(item => ({
      ...item,
      log: Array.from({ length: item.sets }, () => ({ reps: item.reps, done: false }))
    }));
  } else {
    session.steps = items.flatMap(item => {
      const sides = item.paired ? ['Left', 'Right'] : [''];
      return sides.map(side => ({ ...item, side, result: null }));
    });
    session.index = 0;
    session.remaining = null;
    session.deadline = at + session.steps[0].seconds * 1000;
  }
  state.sessions.push(session);
}

// Advance using the scheduled boundary so sleep or a late tick cannot add drift.
export function advance(session, at, result = 'done') {
  if (session.finished) return;
  session.steps[session.index].result = result;
  session.index++;
  session.remaining = null;
  if (session.index === session.steps.length) {
    session.finished = at;
    session.deadline = null;
  } else {
    session.deadline = at + session.steps[session.index].seconds * 1000;
  }
}

export function catchUp(session, at) {
  while (!session.finished && session.deadline !== null && session.deadline <= at) {
    advance(session, session.deadline);
  }
}

export function countDone(session) {
  if (session.kind === 'stretch') return session.steps.filter(step => step.result === 'done').length;
  return session.items.reduce((total, item) => total + item.log.filter(set => set.done).length, 0);
}
