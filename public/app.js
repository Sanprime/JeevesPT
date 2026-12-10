import { localDay, addGaitExercises, gaitMobility, makeStretch, makeLift, uid, advance, catchUp, startSession } from './model.mjs';
import { initialize, refresh, request, save, state, version } from './store.js';
import { todayView, calendarView, playerView, workoutView, editorView, loginView } from './views.js';
import { draw } from './art.js';

const main = document.querySelector('#main');
const status = document.querySelector('#status');
let ready = false;
let saving = false;
let polling = false;
let draft = null;
let day = localDay();
let audio;
// Unsubmitted rep edits survive a background refresh until the user logs the set.
const repDrafts = new Map();
let lastErrorTimer;
const route = () => location.hash.slice(1) || 'today';
const active = kind => state().sessions.find(s => s.kind === kind && !s.finished);

function notice(text) {
  document.querySelector('#notice').textContent = text;
  clearTimeout(lastErrorTimer);
  lastErrorTimer = setTimeout(() => document.querySelector('#notice').textContent = '', 6500);
}

function login() {
  ready = false;
  status.textContent = 'Signed out';
  main.innerHTML = loginView();
}

// Navigation and rendering stay separate from database writes. A draft has its
// own revision so a background refresh cannot silently replace unsaved edits.
function render() {
  if (!ready) return;
  const page = route();
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on',
    a.dataset.nav === (page === 'calendar' ? 'calendar' : 'today')));
  if (page === 'calendar') main.innerHTML = calendarView(state(), day);
  else if (page === 'edit-stretch' || page === 'edit-workout') {
    const kind = page.slice(5);
    if (!draft || draft.kind !== kind) {
      draft = { kind, items: structuredClone(state()[kind]), revision:version('routine:' + kind) };
    }
    main.innerHTML = editorView(kind, draft.items);
  } else if (page === 'stretch' || page === 'workout') {
    const session = active(page);
    if (!session) { location.hash = 'today'; return; }
    main.innerHTML = page === 'stretch' ? playerView(session) : workoutView(session);
    paintClock();
  } else main.innerHTML = todayView(state());
  if (page === 'workout') {
    main.querySelectorAll('[data-reps]').forEach(input => {
      const key = repKey(input);
      if (repDrafts.has(key)) {
        input.value = repDrafts.get(key);
        labelRepButton(input);
      }
    });
  }
  main.querySelectorAll('canvas').forEach(c => draw(c,c.dataset.pose));
}

async function boot() {
  try {
    await initialize();
    ready = true;
    status.textContent = 'Synced';
    render();
  } catch (err) {
    if (err.status === 401) login();
    else {
      status.textContent = 'Unavailable';
      main.innerHTML = '<h1>Effortless Gait</h1><button data-action="retry">Retry connection</button>';
      notice(err.message);
    }
  }
}

// Serialize local writes. If the other device wins a race, show its latest
// state and ask for a fresh action instead of replaying a stale edit.
async function update(task) {
  if (saving) return;
  saving = true;
  status.textContent = 'Saving…';
  try {
    await task();
    status.textContent = 'Synced';
  } catch (err) {
    status.textContent = 'Save failed';
    if (err.status === 401) login();
    if (err.status === 409) {
      await refresh();
      draft = null;
      status.textContent = 'Synced';
    }
    notice(err.message);
  } finally {
    saving = false;
    render();
  }
}

async function mutateSession(kind, edit) {
  const current = active(kind);
  if (!current) return;
  const session = structuredClone(current);
  edit(session);
  await save('session:' + session.id, session);
}

function readDraftField(input) {
  if (!draft || !input.dataset.field) return;
  const item = draft.items[Number(input.closest('[data-index]').dataset.index)];
  const key = input.dataset.field;
  if (key === 'paired') item[key] = input.value === 'true';
  else if (input.type === 'number') item[key] = input.value === '' ? '' : Number(input.value);
  else item[key] = input.value;
}

function editList(action, target) {
  const list = draft.items;
  const i = Number(target.closest('[data-index]')?.dataset.index);
  if (action === 'add') list.push(draft.kind === 'stretch' ? makeStretch() : makeLift());
  if (action === 'remove') list.splice(i,1);
  if (action === 'up' || action === 'down') {
    const to = i + (action === 'up' ? -1 : 1);
    [list[i],list[to]] = [list[to],list[i]];
  }
  render();
}

// Keep Web Audio initialization inside the start/resume tap for Safari.
function enableChime() {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    audio ||= new Audio();
    audio.resume().catch(()=>{});
  } catch { /* Visual cues remain available when audio is disabled. */ }
}

function chime() {
  if (audio?.state !== 'running') return;
  const tone = audio.createOscillator();
  const gain = audio.createGain();
  tone.frequency.value = 660;
  gain.gain.setValueAtTime(.1,audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.25);
  tone.connect(gain).connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime+.26);
}

function paintClock() {
  const clock = document.querySelector('#clock');
  const s = active('stretch');
  if (!clock || !s) return;
  const remaining = Math.max(0,s.deadline === null ? s.remaining : s.deadline-Date.now());
  const seconds = Math.ceil(remaining/1000);
  clock.textContent = Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0');
  document.querySelector('#progress').style.width = (100*remaining/(s.steps[s.index].seconds*1000)) + '%';
}

// Write a transition only at a boundary. A timer tick just paints the clock.
// A returning tab uses the saved deadline to catch up after iOS suspends it.
let nextTimerAttempt = 0;
async function tick() {
  if (!ready || saving || document.hidden) return;
  if (route() === 'stretch') paintClock();
  const s = active('stretch');
  if (!s || s.deadline === null || Date.now() < Math.max(s.deadline,nextTimerAttempt)) return;
  nextTimerAttempt = Date.now()+2000;
  if (route() === 'stretch') chime();
  await update(() => mutateSession('stretch',session => catchUp(session,Date.now())));
}

async function sync() {
  if (!ready || saving || polling || document.hidden) return;
  // Let an in-progress rep edit finish before replacing its input element.
  if (document.activeElement?.matches('[data-reps]')) return;
  polling = true;
  try {
    const changed = await refresh();
    if (!saving) {
      status.textContent = 'Synced';
      if (changed && !route().startsWith('edit-')) render();
    }
  } catch (err) {
    if (err.status === 401) login();
    else status.textContent = 'Offline';
  } finally {
    polling = false;
  }
}

function repKey(input) {
  return [active('workout')?.id, input.dataset.item, input.dataset.set].join('/');
}

function labelRepButton(input) {
  const group = input.closest('.set');
  if (!group.classList.contains('done')) return;
  const set = active('workout').items[input.dataset.item].log[input.dataset.set];
  group.querySelector('button').textContent = Number(input.value) === set.reps ? '✓ Done' : 'Save reps';
}

main.addEventListener('input', e => {
  readDraftField(e.target);
  if (e.target.matches('[data-reps]')) {
    repDrafts.set(repKey(e.target), e.target.value);
    labelRepButton(e.target);
  }
});

main.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'login') {
    try {
      await request('login','POST',{key:e.target.elements.key.value});
      await boot();
    } catch(err) { notice(err.message); }
  }
  if (e.target.id === 'editor') {
    if (draft.items.some(x=>!x.name.trim())) { notice('Give each exercise a name.'); return; }
    await update(async () => {
      await save('routine:' + draft.kind,draft.items,draft.revision);
      draft = null;
      location.hash = 'today';
    });
  }
});

function validReps(input) {
  const reps = Number(input.value);
  return Number.isInteger(reps) && reps > 0 && reps <= 999;
}

main.addEventListener('click', async e => {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  const { action,kind } = target.dataset;
  if (action === 'retry') return boot();
  if (saving) return;
  if (action === 'back') { location.hash = 'today'; return; }
  if (action === 'edit') { location.hash = 'edit-' + kind; return; }
  if (action === 'add-gait-strength' && draft?.kind === 'workout') {
    addGaitExercises(draft.items);
    render();
    notice('Choose your exercises and adjust targets before saving.');
    return;
  }
  if (action === 'load-mobility' && draft?.kind === 'stretch') {
    draft.items = gaitMobility();
    render();
    notice('Mobility routine loaded. Save to use it on both devices.');
    return;
  }
  if (['add','remove','up','down'].includes(action)) return editList(action,target);
  if (action === 'day') { day = target.dataset.date; render(); return; }
  if (action === 'prev' || action === 'next') {
    const date = new Date(day + 'T12:00:00');
    day = localDay(new Date(date.getFullYear(),date.getMonth()+(action==='next'?1:-1),1));
    render();
    return;
  }
  if (action === 'start') {
    if (kind === 'stretch') enableChime();
    return update(async () => {
      await refresh();
      if (!active(kind)) {
        const data = state(), id = uid();
        startSession(data,kind,id,Date.now(),localDay());
        await save('session:' + id,data.sessions.at(-1),0);
      }
      location.hash = kind;
    });
  }
  if (action === 'set') {
    const i = Number(target.dataset.item), j = Number(target.dataset.set);
    const input = target.closest('.set').querySelector('input');
    if (!validReps(input)) { notice('Enter 1–999 reps.'); return; }
    const key = repKey(input);
    return update(async () => {
      await mutateSession('workout', session => {
        const set = session.items[i].log[j];
        const reps = Number(input.value);
        // Tapping an unchanged, logged set undoes it. Editing its reps keeps it logged.
        set.done = !set.done || reps !== set.reps;
        set.reps = reps;
      });
      repDrafts.delete(key);
    });
  }
  if (action === 'pause' || action === 'skip') {
    enableChime();
    return update(() => mutateSession('stretch',s => {
      const now = Date.now();
      const before = s.index;
      catchUp(s,now);
      if (s.finished || before !== s.index) return;
      if (action === 'skip') advance(s,now,'skipped');
      else if (s.deadline !== null) { s.remaining = s.deadline-now; s.deadline = null; }
      else { s.deadline = now+s.remaining; s.remaining = null; }
    }));
  }
  if (action === 'end') {
    const type = route();
    if (type === 'workout' && [...main.querySelectorAll('[data-reps]')].some(input => repDrafts.has(repKey(input)))) {
      notice('Save your edited reps using the button beside each set.');
      return;
    }
    if (type === 'stretch' && !confirm('End this stretch session and keep completed holds?')) return;
    return update(() => mutateSession(type,s => {
      s.finished = Date.now();
      if (s.kind === 'stretch') s.deadline = null;
    }));
  }
});

window.addEventListener('hashchange',() => {
  if (draft && route() !== 'edit-' + draft.kind) draft = null;
  render();
});
window.addEventListener('resize',() => main.querySelectorAll('canvas').forEach(c=>draw(c,c.dataset.pose)));
window.addEventListener('focus',sync);
document.addEventListener('visibilitychange',sync);
setInterval(sync,4000);
setInterval(tick,250);
boot();
