import { localDay, countDone } from './model.mjs';

// The only user-written text rendered as markup is the exercise name.
// Escape it both in visible labels and in HTML attributes.
function escape(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, char => entities[char]);
}

const title = kind => kind === 'stretch' ? 'Stretch' : 'Workout';
const plural = (n, singular, multiple = singular + 's') => `${n} ${n === 1 ? singular : multiple}`;
const prettyDay = date => date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', weekday: 'long' });
const illustration = pose => `<canvas class="art" data-pose="${escape(pose)}" aria-hidden="true"></canvas>`;
const back = '<button class="textbtn back" data-action="back">‹ &nbsp; Today</button>';

export function loginView() {
  return `<h1>Effortless Gait</h1>
    <form id="login" class="panel auth">
      <h2>Open your routines</h2>
      <p class="muted line">Use the same owner key on your phone and laptop.</p>
      <label>Owner key <input type="password" name="key" autocomplete="current-password" required></label>
      <button class="primary">Sign in</button>
    </form>`;
}

function routineCard(state, kind) {
  const list = state[kind];
  const active = state.sessions.some(session => session.kind === kind && !session.finished);
  let summary;
  if (kind === 'stretch') {
    const seconds = list.reduce((total, step) => total + step.seconds * (step.paired ? 2 : 1), 0);
    summary = `${plural(list.length, 'stretch', 'stretches')} · ${Math.ceil(seconds / 60)} min`;
  } else {
    const sets = list.reduce((total, item) => total + item.sets, 0);
    summary = `${plural(list.length, 'exercise')} · ${plural(sets, 'set')}`;
  }

  return `<article class="card ${kind}">
    ${illustration(kind === 'stretch' ? 'reach' : 'weights')}
    <div class="card-body">
      <h2>${title(kind)}</h2>
      <p class="meta">${summary}</p>
      <div class="actions">
        <button class="primary" data-action="start" data-kind="${kind}" ${!active && !list.length ? 'disabled' : ''}>
          ${active ? 'Resume' : 'Start'} ${kind}
        </button>
        <button class="textbtn" data-action="edit" data-kind="${kind}">Edit routine</button>
      </div>
    </div>
  </article>`;
}

export function todayView(state, date = new Date()) {
  const strengthDay = [1, 3, 5].includes(date.getDay());
  const activeWorkout = state.sessions.some(s => s.kind === 'workout' && !s.finished);
  const workout = routineCard(state, 'workout');
  return `<div class="eyebrow">${prettyDay(date)}</div>
    <h1>Today</h1>
    <p class="meta">Daily mobility · Strength on Mon, Wed &amp; Fri</p>
    <div class="cards">${routineCard(state, 'stretch')}${strengthDay || activeWorkout ? workout : ''}</div>
    ${strengthDay || activeWorkout ? '' : `<details class="panel"><summary>Optional workout</summary>${workout}</details>`}
    <section class="section"><h2>Today’s activity</h2>${history(state.sessions, localDay())}</section>`;
}

// A session owns a copy of its exercises. History never looks up today's routine.
function history(sessions, day) {
  const completed = sessions.filter(s => s.day === day && s.finished && countDone(s));
  if (!completed.length) return '<div class="panel muted">No completed sessions yet.</div>';

  return completed.sort((a, b) => a.started - b.started).map(session => {
    const isStretch = session.kind === 'stretch';
    const details = isStretch
      ? session.steps.filter(step => step.result === 'done').map(step =>
          [escape(step.name), step.side, step.seconds + 's'].filter(Boolean).join(' · '))
      : session.items.filter(item => item.log.some(set => set.done)).map(item => {
          const reps = item.log.filter(set => set.done).map(set => set.reps).join(' / ');
          return `${escape(item.name)} · ${reps} reps`;
        });
    return `<details class="panel">
      <summary><strong>${title(session.kind)}</strong> · ${plural(countDone(session), isStretch ? 'hold' : 'set')}</summary>
      ${details.map(text => `<p class="line">${text}</p>`).join('')}
    </details>`;
  }).join('');
}

export function playerView(session) {
  const step = session.steps[session.index];
  const next = session.steps[session.index + 1];
  const upNext = next ? ['Up next', escape(next.name), next.side].filter(Boolean).join(' · ') : 'Final stretch';
  return `${back}<section class="player">
    <div class="eyebrow">Stretch ${session.index + 1} of ${session.steps.length} ${step.side ? '· ' + step.side + ' side' : ''}</div>
    ${illustration(step.pose)}
    <h2>${escape(step.name)}</h2>
    <div class="clock" id="clock"></div>
    <div class="progress"><i id="progress"></i></div>
    <p>${upNext}</p>
    <div class="actions">
      <button class="primary" data-action="pause">${session.deadline === null ? 'Resume' : 'Pause'}</button>
      <button data-action="skip">Skip</button>
    </div>
  </section><button class="textbtn" data-action="end">End session</button>`;
}

export function workoutView(session) {
  const exercises = session.items.map((item, i) => {
    const sets = item.log.map((set, j) => `<div class="set ${set.done ? 'done' : ''}">
      <label>Set ${j + 1}
        <input aria-label="${escape(item.name)}, set ${j + 1} reps" type="number" inputmode="numeric"
          min="1" max="999" value="${set.reps}" data-reps data-item="${i}" data-set="${j}">
      </label>
      <button data-action="set" data-item="${i}" data-set="${j}" aria-pressed="${set.done}">
        ${set.done ? '✓ Done' : 'Log set'}
      </button>
    </div>`).join('');
    return `<article class="panel"><h3>${escape(item.name)}</h3>
      <p class="meta">Target ${item.sets} × ${item.reps}</p><div class="sets">${sets}</div></article>`;
  }).join('');
  return `${back}<h1>Workout</h1>${exercises}<button class="primary" data-action="end">Finish workout</button>`;
}

function numberField(label, key, value, max) {
  return `<label>${label}<input type="number" inputmode="numeric" min="1" max="${max}"
    required data-field="${key}" value="${value}"></label>`;
}

function stretchFields(step) {
  const poses = { custom: 'Timer rings', butterfly: 'Butterfly', reach: 'Seated reach', calf: 'Standing calf' };
  const options = Object.entries(poses).map(([value, label]) =>
    `<option value="${value}" ${value === step.pose ? 'selected' : ''}>${label}</option>`).join('');
  return `${numberField('Seconds per hold', 'seconds', step.seconds, 3600)}
    <label>Sides<select data-field="paired">
      <option value="false">Single hold</option><option value="true" ${step.paired ? 'selected' : ''}>Left and right</option>
    </select></label>
    <label>Illustration<select data-field="pose">${options}</select></label>`;
}

export function editorView(kind, items) {
  const fields = items.map((item, index) => `<div class="panel" data-index="${index}">
    <label>Exercise ${index + 1}<input data-field="name" class="name" required maxlength="80" value="${escape(item.name)}"></label>
    <div class="fields">${kind === 'stretch' ? stretchFields(item) :
      numberField('Sets', 'sets', item.sets, 30) + numberField('Reps', 'reps', item.reps, 999)}</div>
    <div class="row">
      <button type="button" data-action="up" ${index === 0 ? 'disabled' : ''}>Move up</button>
      <button type="button" data-action="down" ${index === items.length - 1 ? 'disabled' : ''}>Move down</button>
      <button type="button" data-action="remove" class="textbtn">Remove</button>
    </div>
  </div>`).join('');
  return `${back}<h1>Edit ${kind}</h1><form class="editor" id="editor">
    ${kind === 'stretch' ? '<button type="button" data-action="load-mobility">Load gait mobility routine</button>' : '<button type="button" data-action="add-gait-strength">Add gait strength exercises</button>'}
    ${fields}
    <div class="actions"><button type="button" data-action="add">Add exercise</button>
    <button class="primary" type="submit">Save routine</button></div></form>`;
}

export function calendarView(state, day) {
  const selected = new Date(day + 'T12:00:00');
  const month = selected.getMonth();
  const year = selected.getFullYear();
  const first = new Date(year, month, 1);
  const count = new Date(year, month + 1, 0).getDate();
  const logged = new Map();
  for (const session of state.sessions) {
    if (!session.finished || !countDone(session)) continue;
    if (!logged.has(session.day)) logged.set(session.day, new Set());
    logged.get(session.day).add(session.kind);
  }

  const cells = Array.from({ length: count }, (_, i) => {
    const date = localDay(new Date(year, month, i + 1));
    const kinds = logged.get(date) || new Set();
    const label = [date, ...kinds].join(' ');
    return `<button class="day ${date === day ? 'selected' : ''} ${date === localDay() ? 'current' : ''}"
      data-action="day" data-date="${date}" aria-label="${label}" aria-pressed="${date === day}">
      ${i + 1}<span class="dots">${kinds.has('stretch') ? '<i class="dot"></i>' : ''}
      ${kinds.has('workout') ? '<i class="dot w"></i>' : ''}</span>
    </button>`;
  }).join('');
  const weekdays = ['S','M','T','W','T','F','S'].map(d => `<span class="weekday">${d}</span>`).join('');
  return `<h1>Calendar</h1><section class="panel"><div class="spread">
    <button data-action="prev" aria-label="Previous month">‹</button>
    <h3>${selected.toLocaleDateString(undefined, { year: 'numeric', month: 'long' })}</h3>
    <button data-action="next" aria-label="Next month">›</button></div>
    <div class="calendar">${weekdays}${'<span></span>'.repeat(first.getDay())}${cells}</div>
    <div class="legend"><span><i class="dot"></i>Stretch</span><span><i class="dot w"></i>Workout</span></div>
    </section><h2>${prettyDay(selected)}</h2>${history(state.sessions, day)}`;
}

