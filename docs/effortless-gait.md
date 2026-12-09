# Effortless Gait

A single-owner stretch player and workout log for iPhone and desktop. Both devices use the same Cloudflare Worker and D1 database. The front end is vanilla JavaScript with no build step. The timer and set controls are designed for use during a session.

## Run locally

Use Node 22.13+ or Node 24 LTS. From the project directory:

    npm run dev

Open http://127.0.0.1:4173 and enter the development key `local-development-only-do-not-deploy`. Local development and tests use Node's built-in SQLite and run without installing dependencies. The local server binds to loopback. Data in .local/gait.sqlite stays separate from the cloud database.

## Deploy to your Cloudflare account

From the same directory:

    npm install
    npm run setup:cloudflare

1. Wrangler opens a browser for Cloudflare sign-in. Select your account if prompted.
2. Setup creates a uniquely named D1 database, binds it as DB, applies the migration, and deploys the Worker and static assets. Confirm Wrangler's prompts. For a first Worker, Wrangler may also ask you to register a workers.dev subdomain.
3. Setup generates a random app owner key in `.local/owner-key.txt` and sets that same key as a Cloudflare Worker secret. Open the workers.dev URL printed by Wrangler and enter the **app owner key** on each device. Keep the key in your password manager.
4. On iPhone, open the URL in Safari and choose **Share → Add to Home Screen → Open as Web App → Add**. Open the installed icon and sign in there.

Keep the generated `wrangler.jsonc` for future releases. Setup can resume using that file. Subsequent code-only releases use `npm run deploy`. When adding a migration, run `npx wrangler d1 migrations apply DB --remote` before deploying the revised code.

## Use

- **Stretch** starts a timed, illustrated sequence. Paired stretches get separate left and right holds. Pause freezes the shared timer; Skip records the hold as skipped. The timer runs until paused or ended, including while the screen is locked. Visible players sound a chime at transitions when the browser allows audio.
- **Workout** shows target sets and reps. Change a set's rep count, then tap **Log set**. A logged set supports **Save reps** after an edit; tapping **Done** on an unchanged set undoes it. **Finish workout** saves a partial or full session.
- **Edit routine** adds, edits, reorders, or removes exercises. Save before leaving the editor. The initial stretch examples and rep counts are placeholders you can replace with your own routine.
- **Calendar** shows completed sessions on their local start date. A date can have both markers. An empty workout or entirely skipped stretch leaves no marker. Tap the day, then expand the session to see what you did.

## How sync works

Each routine and session has its own database row and revision number. Writes go directly to D1. The other device checks for updates every four seconds while visible and when it regains focus. The stretch countdown is calculated locally from a shared deadline. A session keeps its original exercise names and targets even after a routine edit.

Opening the same routine on both devices resumes one active session. If both devices edit the same record at once, the server rejects the stale revision. The client loads the current record and you can reapply the change. Logging requires a connection.

## Source map

| File | Responsibility |
| --- | --- |
| public/app.js | Navigation, input handling, countdown display, sync scheduling |
| public/views.js | Today, stretch, workout, editor, and calendar markup |
| public/model.mjs | Routine defaults, session snapshots, timed holds, completion |
| public/store.js | Fetch, save, revision handling, and first-run setup |
| public/art.js | Original canvas illustrations for the included poses |
| server/worker.js | Same-origin API, authenticated reads, conditional writes |
| server/auth.js | Owner-key sign-in and signed, time-limited session cookies |
| migrations/0001_records.sql | D1 table and the one-active-session constraint |
| server/dev.js | Local HTTP and SQLite adapters for the same API |
| scripts/setup.js | Cloudflare login, provisioning, deployment, and secret setup |

Run `npm test` to check workout history, timer transitions, calendar markers, authentication, and concurrent saves against SQLite.
