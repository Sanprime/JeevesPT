import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../server/worker.js';
import { fresh, uid, startSession, advance, catchUp, countDone } from '../public/model.mjs';
import { calendarView, workoutView } from '../public/views.js';

test('a session snapshots its routine and preserves actual reps independently', () => {
  const state = fresh();
  startSession(state, 'workout', uid(), 1000, '2026-12-09');
  const session = state.sessions[0];
  state.workout[0].name = 'Renamed';
  session.items[0].log[0] = { reps: 7, done: true };
  assert.equal(session.items[0].name, 'Heel raises');
  assert.equal(session.items[0].log[1].reps, 10);
  assert.equal(countDone(session), 1);
  assert.match(workoutView(session), /value="7"/);
});

test('paired holds alternate, skipped holds stay skipped and paused sessions do not advance', () => {
  const state = fresh();
  startSession(state, 'stretch', uid(), 1000, '2026-12-09');
  const s = state.sessions[0];
  advance(s, 2000, 'skipped');
  assert.equal(s.steps[s.index].side, 'Left');
  s.deadline = null;
  catchUp(s, 1000000);
  assert.equal(s.index, 1);
  s.deadline = 32000;
  catchUp(s, 32000);
  assert.equal(s.steps[s.index].side, 'Right');
  catchUp(s, 1000000);
  assert.equal(s.finished, 122000);
  assert.equal(countDone(s), 4);
});

test('calendar shows both types on the original day even after later routine edits', () => {
  const state = fresh();
  for (const kind of ['stretch', 'workout']) startSession(state, kind, uid(), 1000, '2026-12-09');
  const [stretch, workout] = state.sessions;
  catchUp(stretch, 1000000);
  workout.items[0].log[0].done = true;
  workout.finished = 10000;
  const calendar = calendarView(state, '2026-12-09');
  assert.match(calendar, /aria-label="2026-12-09 stretch workout"/);
  assert.match(calendar, /Heel raises · 10 reps/);
});

test('two authenticated clients share one database, lose no edits and cannot start duplicate active sessions', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../migrations/0001_records.sql', import.meta.url), 'utf8'));
  const env = {
    OWNER_KEY: 'this-is-only-an-automated-test-credential',
    DB: { prepare(sql) {
      const stmt = sqlite.prepare(sql);
      return { all: () => ({results: stmt.all()}), bind: (...args) => ({run: () => ({meta: stmt.run(...args)})}) };
    }}
  };
  const origin = 'https://app.example';
  function send(path, method, body, cookie = '', from = origin) {
    const headers = {Origin: from, Cookie: cookie, 'Content-Type': 'application/json'};
    return worker.fetch(new Request(origin + '/api/' + path, {method, headers, body: body && JSON.stringify(body)}), env);
  }
  async function login() {
    const result = await send('login', 'POST', {key:env.OWNER_KEY});
    assert.equal(result.status, 200);
    assert.match(result.headers.get('Set-Cookie'), /HttpOnly/);
    return result.headers.get('Set-Cookie').split(';')[0];
  }
  const phone = await login(), laptop = await login();
  const state = fresh();
  const record = {id:'routine:workout', revision:0, body:state.workout};
  assert.equal((await send('data','GET')).status,401);
  assert.equal((await send('data','PUT',record,phone,'https://elsewhere.example')).status,403);
  assert.equal((await send('data','PUT',record,phone)).status,200);
  const [copied] = await (await send('data','GET',undefined,laptop)).json();
  assert.deepEqual(copied.body,record.body);
  copied.body[0].reps = 12;
  assert.equal((await send('data','PUT',copied,laptop)).status,200);
  assert.equal((await send('data','PUT',{...record,revision:1},phone)).status,409);
  startSession(state,'workout',uid(),1000,'2026-12-09');
  const session = state.sessions[0];
  const write = {id:'session:' + session.id, revision:0, body:session};
  assert.equal((await send('data','PUT',write,phone)).status,200);
  const duplicate = {...session,id:uid()};
  assert.equal((await send('data','PUT',{id:'session:'+duplicate.id,revision:0,body:duplicate},laptop)).status,409);
  sqlite.close();
});
