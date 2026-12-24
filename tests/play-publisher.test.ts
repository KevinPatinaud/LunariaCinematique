import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, verify } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PlayAccountStore } from '../src/main/playAccount.js';
import { PlayPublisher } from '../src/main/playPublisher.js';
import { PLAY_PRODUCTION_PACKAGE, type PlayStoreReleaseResult } from '../src/shared/game/types.js';

const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const account = {
  client_email: 'publisher@offline.iam.gserviceaccount.com',
  private_key: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
};
const version = { packageName: PLAY_PRODUCTION_PACKAGE, versionCode: 22, versionName: '7.2.5' };
const bytes = Buffer.from('offline bundle');
const sha256 = createHash('sha256').update(bytes).digest('hex');
const app = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/' + version.packageName;
const track = app + '/edits/123/tracks/production';
const commit = app + '/edits/123:commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW';
const statusUrl = app + '/tracks/production/releases';

async function fixture(t: TestContext) {
  const dir = await mkdtemp(path.join(tmpdir(), 'lunaria-production-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const artifact = path.join(dir, 'game.aab');
  await writeFile(artifact, bytes);
  const build: PlayStoreReleaseResult = {
    ...version, artifact, releaseNotes: 'Nouvelles fleurs 🌿', sha256: sha256.toUpperCase(),
    bytes: bytes.length, simulated: false, signatureVerified: true, reportPath: '', logPath: '',
    durationMs: 1, targetSdk: 36, minSdk: 24, pageAlignment: '', permissions: [],
    levels: 10, films: 10, steps: 21, playConsoleUrl: '',
  };
  return { dir, build };
}

type Reply = (url: string, method: string, committed: boolean) => Response | undefined;
const releases = (state: string, code = 22) => Response.json({
  releases: [{ releaseLifecycleState: 'RELEASE_LIFECYCLE_STATE_' + state, activeArtifacts: [{ versionCode: code }] }],
});

function fake(reply?: Reply) {
  const calls: { url: string; init: RequestInit }[] = [];
  const delays: number[] = [];
  let committed = false;
  const publisher = new PlayPublisher(account, async (url, init) => {
    calls.push({ url, init });
    const overridden = reply?.(url, init.method!, committed);
    if (overridden) return overridden;
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'offline' });
    if (url === statusUrl) return committed ? releases('IN_REVIEW') : releases('PUBLISHED', 21);
    if (url.endsWith('bundles?uploadType=media')) return Response.json({ versionCode: 22, sha256 });
    if (url === commit) committed = true;
    if (url === track) return Response.json({ releases: [{ status: 'completed', versionCodes: ['21'] }] });
    return Response.json({ id: '123' });
  }, async ms => { delays.push(ms); });
  return { publisher, calls, delays };
}

test('the account store keeps only encrypted credentials and never reflects invalid key data', async t => {
  const { dir } = await fixture(t);
  const file = path.join(dir, 'stored.json'), source = path.join(dir, 'input.json');
  let saved = '';
  const store = new PlayAccountStore(file, {
    async isAsyncEncryptionAvailable() { return true; },
    async encryptStringAsync(s) { saved = s; return Buffer.from('encrypted'); },
    async decryptStringAsync() { return { result: saved }; },
  });
  await writeFile(source, JSON.stringify({ type: 'service_account', ...account, token_uri: 'https://example.invalid' }));
  assert.equal(await store.importFile(source), account.client_email);
  assert.deepEqual(await store.load(), account);
  assert.equal(JSON.parse(await readFile(file, 'utf8')), Buffer.from('encrypted').toString('base64'));
  assert.doesNotMatch(saved, /token_uri/);
  await writeFile(source, 'secret-invalid-json');
  await assert.rejects(store.importFile(source), e => !String(e).includes('secret-invalid-json'));
  assert.deepEqual(await store.load(), account);
});

test('one signed AAB goes to production with its notes, then Google review is reported', async t => {
  const { build } = await fixture(t);
  const { publisher, calls } = fake();
  const phases: string[] = [];
  await publisher.checkAccess(version);
  const result = await publisher.publish(build, version, p => phases.push(p.phase));
  assert.equal(result.status, 'review');
  assert.deepEqual(phases, ['play-upload', 'play-submit', 'play-status']);
  assert.deepEqual(calls.map(c => [c.init.method, c.url]), [
    ['POST', 'https://oauth2.googleapis.com/token'], ['GET', statusUrl],
    ['POST', app + '/edits'], ['GET', track],
    ['POST', app.replace('.com/androidpublisher', '.com/upload/androidpublisher') + '/edits/123/bundles?uploadType=media'],
    ['PUT', track], ['POST', app + '/edits/123:validate'], ['POST', commit], ['GET', statusUrl],
  ]);
  assert.ok(calls.every(c => c.init.redirect === 'error'));
  assert.ok(calls.slice(1).every(c => new Headers(c.init.headers).get('Authorization') === 'Bearer offline'));
  const assertion = (calls[0].init.body as URLSearchParams).get('assertion')!;
  const [header, payload, sig] = assertion.split('.');
  assert.ok(verify('RSA-SHA256', Buffer.from(header + '.' + payload), keys.publicKey, Buffer.from(sig, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(payload, 'base64url').toString()).scope, 'https://www.googleapis.com/auth/androidpublisher');
  assert.deepEqual(calls[4].init.body, bytes);
  assert.deepEqual(JSON.parse(String(calls[5].init.body)), {
    track: 'production',
    releases: [{ name: '7.2.5 (22)', status: 'completed', versionCodes: ['22'],
      releaseNotes: [{ language: 'fr-FR', text: build.releaseNotes }] }],
  });
});

test('wrong application, version conflicts, ongoing review and access denied stop before any edit', async () => {
  const { publisher, calls } = fake();
  await assert.rejects(publisher.checkAccess({ ...version, packageName: 'org.another.game' }), /limitée/);
  assert.equal(calls.length, 0);
  await assert.rejects(publisher.checkAccess({ ...version, versionCode: 21 }), /supérieur/);
  assert.equal(calls.length, 2);
  for (const response of [releases('IN_REVIEW', 20), new Response('private data', { status: 403 })]) {
    const f = fake(url => url === statusUrl ? response : undefined);
    await assert.rejects(f.publisher.checkAccess(version), e => /examen|403/.test(String(e)) && !String(e).includes('private data'));
    assert.equal(f.calls.length, 2);
  }
});

test('wrong version, unsigned, simulated or modified AAB never reaches Google', async t => {
  const { build } = await fixture(t);
  const { publisher, calls } = fake();
  await publisher.checkAccess(version);
  for (const patch of [{ signatureVerified: false }, { simulated: true }, { versionCode: 25 }, { packageName: 'x.y' }, { sha256: 'a'.repeat(64) }]) {
    assert.equal((await publisher.publish({ ...build, ...patch }, version, () => {})).status, 'failed');
  }
  assert.equal(calls.length, 2);
});

test('upload mismatch, ongoing rollout, validation or commit rejection discard the edit and preserve the AAB', async t => {
  const { build } = await fixture(t);
  for (const target of ['bundles?uploadType=media', '/tracks/production', ':validate', ':commit']) {
    const { publisher, calls } = fake(url => {
      if (!url.includes(target)) return;
      if (target.startsWith('bundles')) return Response.json({ versionCode: 22, sha256: 'wrong' });
      if (url === track) return Response.json({ releases: [{ status: 'inProgress' }] });
      if (target.startsWith(':')) return new Response('sensitive', { status: 400 });
    });
    await publisher.checkAccess(version);
    const result = await publisher.publish(build, version, () => {});
    assert.equal(result.status, 'failed');
    assert.doesNotMatch(result.message, /sensitive/);
    assert.deepEqual(await readFile(build.artifact), bytes);
    assert.equal(calls.at(-1)?.init.method, 'DELETE');
    assert.equal(calls.filter(c => c.url === commit).length, target === ':commit' ? 1 : 0);
  }
});

test('commit timeout never resends, deletes or claims public availability', async t => {
  const { build } = await fixture(t);
  const { publisher, calls } = fake(url => {
    if (url === commit) throw Error('timeout');
    return undefined;
  });
  await publisher.checkAccess(version);
  const result = await publisher.publish(build, version, () => {});
  assert.equal(result.status, 'unknown');
  assert.equal(calls.filter(c => c.url === commit).length, 1);
  assert.equal(calls.filter(c => c.init.method === 'DELETE').length, 0);
});

test('only the matching version can confirm public availability', async t => {
  const { build } = await fixture(t);
  for (const [response, expected] of [
    [releases('PUBLISHED'), 'published'],
    [releases('PUBLISHED', 21), 'submitted'],
    [releases('APPROVED_NOT_PUBLISHED'), 'action'],
    [releases('NOT_SENT_FOR_REVIEW'), 'action'],
    [new Response('', { status: 503 }), 'submitted'],
  ] as const) {
    const { publisher } = fake((url, _method, committed) => url === statusUrl && committed ? response.clone() : undefined);
    await publisher.checkAccess(version);
    assert.equal((await publisher.publish(build, version, () => {})).status, expected);
  }
});

test('a transient draft after commit is checked again by GET only, without causing a second upload', async t => {
  const { build } = await fixture(t);
  const states = ['DRAFT', 'NOT_SENT_FOR_REVIEW', 'IN_REVIEW'];
  const { publisher, calls, delays } = fake((url, _method, committed) =>
    url === statusUrl && committed ? releases(states.shift()!) : undefined);
  await publisher.checkAccess(version);
  const result = await publisher.publish(build, version, () => {});
  assert.equal(result.status, 'review');
  assert.deepEqual(delays, [3000, 9000]);
  assert.equal(calls.filter(c => c.url.endsWith('bundles?uploadType=media')).length, 1);
  assert.equal(calls.filter(c => c.url === commit).length, 1);
  const reads = calls.slice(calls.findIndex(c => c.url === commit) + 1);
  assert.equal(reads.length, 3);
  assert.ok(reads.every(c => c.init.method === 'GET' && c.url === statusUrl));
});

test('a release-list quota response does not imply missing credentials or start another edit', async () => {
  const { publisher, calls } = fake(url => url === statusUrl
    ? Response.json({ error: { message: 'Listing releases quota exceeded.', status: 'PERMISSION_DENIED' } }, { status: 403 })
    : undefined);
  await assert.rejects(publisher.checkAccess(version), /limite temporairement la consultation des versions/);
  assert.deepEqual(calls.map(c => c.url), ['https://oauth2.googleapis.com/token', statusUrl]);
});

test('a long build refreshes the OAuth2 access token before uploading to Google Play', async t => {
  const { build } = await fixture(t);
  let clock = 1_700_000_000_000;
  let tokenCount = 0;
  let committed = false;
  const authHeaders: (string | null)[] = [];
  const publisher = new PlayPublisher(
    account,
    async (url, init) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        tokenCount++;
        return Response.json({ access_token: `token-${tokenCount}`, expires_in: 3600 });
      }
      authHeaders.push(new Headers(init.headers).get('Authorization'));
      if (url === statusUrl) return committed ? releases('IN_REVIEW') : releases('PUBLISHED', 21);
      if (url.endsWith('bundles?uploadType=media')) return Response.json({ versionCode: 22, sha256 });
      if (url === commit) committed = true;
      if (url === track) return Response.json({ releases: [{ status: 'completed', versionCodes: ['21'] }] });
      return Response.json({ id: '123' });
    },
    async () => {},
    () => clock,
  );
  await publisher.checkAccess(version);
  // Simulate a 52-minute local build before publish() runs.
  clock += 52 * 60_000;
  const result = await publisher.publish(build, version, () => {});
  assert.equal(result.status, 'review');
  assert.equal(tokenCount, 2);
  assert.equal(authHeaders[0], 'Bearer token-1');
  assert.ok(authHeaders.slice(1).every(header => header === 'Bearer token-2'));
});
