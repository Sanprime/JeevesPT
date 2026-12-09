// Run from the project root. Wrangler owns the OAuth flow; the app never sees
// Cloudflare credentials. The generated owner key stays in .local and Worker Secrets.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const cli = resolve('node_modules/wrangler/bin/wrangler.js');
if (!existsSync(cli)) throw Error('Run npm install first.');
const configFile = 'wrangler.jsonc';
const keyFile = '.local/owner-key.txt';

function wrangler(args, { capture = false, input } = {}) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
    input,
    stdio: [input ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit', 'inherit']
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error('Wrangler failed during ' + args.slice(0, 2).join(' ') + '. Fix the reported issue and rerun setup.');
  return result.stdout;
}

// Persist unique resource names before provisioning so restarting setup reuses them.
mkdirSync('.local', { recursive: true, mode: 0o700 });
if (!existsSync(configFile)) {
  const config = JSON.parse(readFileSync('wrangler.template.json', 'utf8'));
  const suffix = randomBytes(4).toString('hex');
  config.name += '-' + suffix;
  config.d1_databases[0].database_name = config.name;
  config.d1_databases[0].database_id = '00000000-0000-0000-0000-000000000000';
  writeFileSync(configFile, JSON.stringify(config, null, 2) + '\n');
}
const config = JSON.parse(readFileSync(configFile, 'utf8'));
const database = config.d1_databases[0];

wrangler(['login']);
if (database.database_id === '00000000-0000-0000-0000-000000000000') {
  const databases = JSON.parse(wrangler(['d1', 'list', '--json'], { capture: true }));
  if (!databases.some(row => row.name === database.database_name)) {
    wrangler(['d1', 'create', database.database_name, '--no-update-config']);
  }
  const afterCreate = JSON.parse(wrangler(['d1', 'list', '--json'], { capture: true }));
  const provisioned = afterCreate.find(row => row.name === database.database_name);
  if (!provisioned?.uuid) throw Error('Wrangler returned no database UUID. Rerun setup after the database appears.');
  database.database_id = provisioned.uuid;
  writeFileSync(configFile, JSON.stringify(config, null, 2) + '\n');
}

// An unconfigured Worker refuses every API request. Publish it first, then
// attach the secret; this also works for an entirely new workers.dev account.
if (!existsSync(keyFile)) writeFileSync(keyFile, randomBytes(32).toString('base64url'), { mode: 0o600, flag: 'wx' });
wrangler(['d1', 'migrations', 'apply', 'DB', '--remote']);
wrangler(['deploy']);
wrangler(['secret', 'put', 'OWNER_KEY'], { input: readFileSync(keyFile, 'utf8') + '\n' });
console.log('Ready. Open the workers.dev URL from the deploy output. Your app login key is in ' + keyFile + '.');
