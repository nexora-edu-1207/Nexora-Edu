/**
 * Generate a 180-day (6-month maximum) ES256 client secret JWT for Supabase Sign in with Apple.
 * Usage:
 *   node scripts/generate-apple-secret.mjs <TEAM_ID> <KEY_ID> <SERVICES_ID> <PATH_TO_AUTHKEY.p8>
 * Example:
 *   node scripts/generate-apple-secret.mjs ABC123XYZ9 DEF456UVW7 in.co.nexoraedu.auth ./AuthKey_DEF456UVW7.p8
 */
import fs from 'node:fs';
import crypto from 'node:crypto';

const [, , teamId, keyId, clientId, p8Path] = process.argv;

if (!teamId || !keyId || !clientId || !p8Path) {
  console.error('Usage: node scripts/generate-apple-secret.mjs <TEAM_ID> <KEY_ID> <SERVICES_ID> <PATH_TO_P8>');
  process.exit(1);
}

const privateKeyPem = fs.readFileSync(p8Path, 'utf8');
const now = Math.floor(Date.now() / 1000);
// Apple enforces a maximum lifetime of 15,777,000 seconds (~6 months); 180 days stays safely under the cap.
const expiresInSeconds = 180 * 24 * 60 * 60;
const exp = now + expiresInSeconds;

const b64url = (input) =>
  Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

const header = b64url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
const payload = b64url(
  JSON.stringify({
    iss: teamId,
    iat: now,
    exp,
    aud: 'https://appleid.apple.com',
    sub: clientId,
  })
);

const signingInput = `${header}.${payload}`;
const signature = crypto.sign('sha256', Buffer.from(signingInput), {
  key: privateKeyPem,
  dsaEncoding: 'ieee-p1363',
});

const jwt = `${signingInput}.${b64url(signature)}`;
const renewalDate = new Date((now + 170 * 24 * 60 * 60) * 1000).toISOString().split('T')[0];

console.log('\n=== Apple OAuth Secret Key (paste into Supabase -> Auth -> Apple -> Secret Key) ===\n');
console.log(jwt);
console.log(`\nExpires at: ${new Date(exp * 1000).toISOString()}`);
console.log(`Recommended next rotation date (10 days early): ${renewalDate}\n`);
