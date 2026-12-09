// A single-owner app uses one high-entropy secret. Only a time-limited, signed
// cookie crosses the wire after sign-in. Rotating OWNER_KEY invalidates every cookie.
const encoder = new TextEncoder();
const cookieName = 'gait_session';
const lifetime = 60 * 60 * 24 * 14;

async function signingKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function matchesSecret(input, secret) {
  if (typeof input !== 'string' || input.length > 1024) return false;
  const key = await signingKey(secret);
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(secret));
  return crypto.subtle.verify('HMAC', key, digest, encoder.encode(input));
}

export async function sessionCookie(secret, secure) {
  const expires = Math.floor(Date.now() / 1000) + lifetime;
  const key = await signingKey(secret);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode('session/' + expires)));
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return cookieName + '=' + expires + '.' + hex + '; Path=/api; HttpOnly; SameSite=Strict; Max-Age=' + lifetime + (secure ? '; Secure' : '');
}

export async function signedIn(request, secret) {
  const match = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)gait_session=(\d+)\.([a-f0-9]{64})(?:;|$)/);
  if (!match || Number(match[1]) <= Date.now() / 1000) return false;
  const bytes = Uint8Array.from(match[2].match(/../g), pair => parseInt(pair, 16));
  return crypto.subtle.verify('HMAC', await signingKey(secret), bytes, encoder.encode('session/' + match[1]));
}
