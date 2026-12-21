import test from 'node:test';
import assert from 'node:assert/strict';
import { ProjectSession, emptyProject } from '../src/shared/projectSession.js';
import {
  newLevel,
  type AndroidDeploymentEvent,
  type AndroidDeploymentResult,
  type CampaignPublishDiff,
  type CampaignPublishPreview,
  type CampaignPublishProgressEvent,
  type CampaignPublishResult,
  type GameBuildResult,
  type GameProject,
  type PlayStoreReleasePreparation,
  type PlayStoreReleaseProgressEvent,
  type PlayStoreReleaseResult,
} from '../src/shared/game/types.js';
import { ProjectDelivery, type DeliveryAction } from '../src/renderer/game/ProjectDelivery.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(accept => { resolve = accept; });
  return { promise, resolve };
}
async function settle() { for (let i = 0; i < 12; i++) await Promise.resolve(); }
const buildResult: GameBuildResult = { target: 'android', artifact: 'test.apk', logPath: 'build.log', sha256: 'verified', bytes: 1048576, durationMs: 1, simulated: true };
const deployed: AndroidDeploymentResult = { ...buildResult, device: { serial: 'phone', name: 'Test', state: 'device' }, packageId: 'test.game', deploymentLogPath: 'deploy.log' };
const emptyDiff: CampaignPublishDiff = {
  assetsAdded: 1, assetsUpdated: 0, assetsUnchanged: 0,
  filmsAdded: 0, filmsUpdated: 0, filmsUnchanged: 0,
  orphanFilms: 1, orphanVersionedAssets: 0,
  contentChanged: true, startupScreenChanged: false,
  changedPaths: ['LunariaArtLibrary/pixel.png', 'content/design/game_content.json'],
};
const samplePreview: CampaignPublishPreview = {
  planId: 'plan-1', gameRoot: 'C:\\dev\\Lunaria\\game',
  steps: 1, levels: 1, films: 0, assets: 1, warnings: [],
  diff: emptyDiff, upToDate: false, godotAvailable: true,
};
const samplePublished: CampaignPublishResult = {
  path: 'C:\\dev\\Lunaria\\game\\content\\design\\game_content.json',
  gameRoot: 'C:\\dev\\Lunaria\\game',
  steps: 1, levels: 1, films: 0, assets: 1, warnings: [],
  diff: emptyDiff, cleanedOrphans: 1, importedGodot: false,
};
const samplePlayStorePrep: PlayStoreReleasePreparation = {
  planId: 'ps-plan-1',
  gameRoot: 'C:\\dev\\Lunaria\\game',
  repositoryRoot: 'C:\\dev\\Lunaria',
  outputDir: 'C:\\dev\\Lunaria\\build\\android\\play-store',
  packageName: 'com.savelunaria.game',
  currentVersionName: '7.2.0',
  presetVersionCode: 15,
  latestVersionCode: 17,
  suggestedVersionCode: 18,
  suggestedVersionName: '7.2.1',
  usedVersionCodes: [17],
  existingReleases: [],
  signingKeyPresent: true,
  signingKeyPath: 'upload-key.p12',
  signingAlias: 'lunaria-play-upload',
  preflightPassed: true,
  blockers: [],
  playConsoleUrl: 'https://play.google.com/console',
  campaignSteps: 1,
  campaignLevels: 1,
  campaignFilms: 0,
  campaignAssets: 1,
  campaignWarnings: [],
  campaignDiff: emptyDiff,
  defaultReleaseNotes: 'Mise à jour Lunaria.',
};
const samplePlayStoreResult: PlayStoreReleaseResult = {
  artifact: 'C:\\dev\\Lunaria\\build\\android\\play-store\\Lunaria-Founder-Edition-18.aab',
  reportPath: 'C:\\dev\\Lunaria\\build\\android\\play-store\\Lunaria-18-verification.json',
  logPath: 'play-store.log',
  packageName: 'com.savelunaria.game',
  versionCode: 18,
  versionName: '7.2.1',
  sha256: 'AABBCC',
  bytes: 85000000,
  durationMs: 100,
  signatureVerified: true,
  targetSdk: 36,
  minSdk: 24,
  pageAlignment: 'PAGE_ALIGNMENT_16K',
  permissions: [],
  levels: 1,
  films: 0,
  steps: 1,
  playConsoleUrl: 'https://play.google.com/console',
  releaseNotes: 'Mise à jour Lunaria.',
  simulated: true,
};

async function fixture(t: test.TestContext, beforeDeliver?: () => void) {
  const project = emptyProject(); project.levels = [newLevel(['radish'], 'runner')];
  const calls: { kind: string; project?: GameProject; argument?: unknown }[] = [];
  const saves: GameProject[] = [];
  const events = new Set<(progress: AndroidDeploymentEvent) => void>();
  const publishEvents = new Set<(progress: CampaignPublishProgressEvent) => void>();
  const playStoreEvents = new Set<(progress: PlayStoreReleaseProgressEvent) => void>();
  const io: ConstructorParameters<typeof ProjectSession>[0] = {
    async bootstrap() { return { recovery: null, recent: [] }; },
    async open() { return { project: { ...structuredClone(project), id: 'new-project' }, path: 'new.json', token: 'new-token' }; },
    async openRecent() { throw Error('unused'); },
    async save(value) { saves.push(value); return { project: value, path: 'project.json', token: 'saved-token' }; },
    async recover() {}, async clearRecovery() {}, async backup() { return null; },
    async inspectConflict() { return null; }, async reconcile() { throw Error('unused'); },
  };
  const session = new ProjectSession(io, async () => 'discard', project); await session.boot();
  const api: ConstructorParameters<typeof ProjectDelivery>[1] = {
    async publish(value) { calls.push({ kind: 'publish', project: value }); return samplePublished; },
    async preparePublish(value, gameRoot) { calls.push({ kind: 'preparePublish', project: value, argument: gameRoot }); return { ...samplePreview, ...(gameRoot ? { gameRoot } : {}) }; },
    async executePublish(value, options) { calls.push({ kind: 'executePublish', project: value, argument: options }); return samplePublished; },
    async choosePublishGameRoot() { calls.push({ kind: 'choosePublishGameRoot' }); return 'C:\\dev\\Lunaria-alt\\game'; },
    onPublishProgress(callback) { publishEvents.add(callback); return () => { publishEvents.delete(callback); }; },
    async playLevel(value, id) { calls.push({ kind: 'playLevel', project: value, argument: id }); return { path: 'test.json', levelId: id, title: 'Level', gameRoot: 'game', executable: 'godot', simulated: true }; },
    async build(value, target) { calls.push({ kind: 'build', project: value, argument: target }); return { ...buildResult, target }; },
    async importPlayAccount() { return 'studio@simulation.iam.gserviceaccount.com'; },
    async preparePlayStoreRelease(value) { calls.push({ kind: 'preparePlayStoreRelease', project: value }); return samplePlayStorePrep; },
    async buildPlayStoreRelease(value, request) { calls.push({ kind: 'buildPlayStoreRelease', project: value, argument: request }); return samplePlayStoreResult; },
    onPlayStoreReleaseProgress(callback) { playStoreEvents.add(callback); return () => { playStoreEvents.delete(callback); }; },
    async revealPlayStoreArtifact(filePath) { calls.push({ kind: 'revealPlayStoreArtifact', argument: filePath }); },
    async openPlayConsole() { calls.push({ kind: 'openPlayConsole' }); },
    async deployAndroid(value, id) { calls.push({ kind: 'deployAndroid', project: value, argument: id }); return deployed; },
    onAndroidDeploymentProgress(callback) { events.add(callback); return () => { events.delete(callback); }; },
  };
  const delivery = new ProjectDelivery(session, api, beforeDeliver), disconnect = delivery.connect();
  t.after(() => { disconnect(); session.dispose(); });
  return {
    project, calls, saves, events, publishEvents, playStoreEvents, io, session, api, delivery,
    emit(event: AndroidDeploymentEvent) { for (const listener of events) listener(event); },
    emitPublish(event: CampaignPublishProgressEvent) { for (const listener of publishEvents) listener(event); },
    emitPlayStore(event: PlayStoreReleaseProgressEvent) { for (const listener of playStoreEvents) listener(event); },
  };
}

const actions: DeliveryAction[] = [{ kind: 'publish' }, { kind: 'playLevel', levelId: '' }, { kind: 'build', target: 'windows' }, { kind: 'build', target: 'android' }, { kind: 'playStoreRelease' }, { kind: 'deployAndroid' }];
for (const action of actions) test(`${action.kind}${action.kind === 'build' ? ':' + action.target : ''} delivers exactly the saved project under the session lock`, async t => {
  const f = await fixture(t), value = f.session.project;
  const request = action.kind === 'playLevel' ? { ...action, levelId: value.levels[0].id } : action;
  let saved = false;
  f.io.save = async project => { assert.equal(f.session.getSnapshot().busy, true); f.saves.push(project); saved = true; return { project, path: 'copy.json', token: 'new-save-as-token' }; };
  await f.delivery.execute(request);
  assert.equal(saved, true); assert.equal(f.calls.length, 1); assert.equal(f.calls[0].project, f.saves[0]);
  assert.equal(f.session.getSnapshot().busy, false); assert.equal(f.session.getSnapshot().dirty, false);
  if (action.kind === 'publish') {
    assert.equal(f.calls[0].kind, 'preparePublish');
    assert.equal(f.delivery.getPublishSnapshot()?.status, 'ready');
    assert.equal(f.delivery.getPublishSnapshot()?.pruneOrphans, true);
  }
  if (action.kind === 'build' || action.kind === 'deployAndroid') {
    assert.equal(f.calls[0].kind, 'preparePublish');
    assert.deepEqual(f.delivery.getPublishSnapshot()?.localExport, action);
    await f.delivery.confirmPublish();
    assert.deepEqual(f.calls.map(c=>c.kind), ['preparePublish', action.kind]);
    if (action.kind === 'deployAndroid') assert.equal(f.delivery.getSnapshot()?.status, 'success');
    assert.equal(f.events.size, 0);
  }
});

test('comparison inspects the draft without saving or executing any plan', async t => {
  const f = await fixture(t);
  const dirty = f.session.getSnapshot().dirty;
  await f.delivery.execute({kind:'compare'});
  assert.equal(f.delivery.getPublishSnapshot()?.comparing, true);
  await f.delivery.confirmPublish();
  f.delivery.closePublishDialog();
  assert.equal(f.session.getSnapshot().dirty, dirty);
  assert.equal(f.saves.length, 0);
  assert.deepEqual(f.calls.map(c=>c.kind), ['preparePublish']);
});

test('publish dialog supports changing target folder, toggling options, streaming progress and confirming once', async t => {
  const f = await fixture(t);
  await f.delivery.execute({ kind: 'publish' });
  assert.equal(f.delivery.getPublishSnapshot()?.preview?.gameRoot, 'C:\\dev\\Lunaria\\game');
  await f.delivery.changePublishGameRoot();
  assert.equal(f.delivery.getPublishSnapshot()?.preview?.gameRoot, 'C:\\dev\\Lunaria-alt\\game');
  f.delivery.setPublishOption({ pruneOrphans: false, importGodot: true });
  assert.equal(f.delivery.getPublishSnapshot()?.pruneOrphans, false);
  assert.equal(f.delivery.getPublishSnapshot()?.importGodot, true);

  const pending = deferred<CampaignPublishResult>();
  let receivedRequestId = '';
  f.api.executePublish = async (project, options) => {
    receivedRequestId = options.requestId;
    f.calls.push({ kind: 'executePublish', project, argument: options });
    return pending.promise;
  };
  const running = f.delivery.confirmPublish();
  await settle();
  assert.equal(f.publishEvents.size, 1);
  assert.equal(f.delivery.getPublishSnapshot()?.status, 'running');
  f.emitPublish({ requestId: 'stale', phase: 'commit', message: 'WRONG' });
  assert.notEqual(f.delivery.getPublishSnapshot()?.message, 'WRONG');
  f.emitPublish({ requestId: receivedRequestId, phase: 'assets', message: 'Copie 1/1', completed: 1, total: 1 });
  assert.equal(f.delivery.getPublishSnapshot()?.completed, 1);
  pending.resolve({ ...samplePublished, cleanedOrphans: 0, importedGodot: true });
  await running;
  assert.equal(f.delivery.getPublishSnapshot(), null);
  assert.equal(f.publishEvents.size, 0);
  assert.match(f.session.getSnapshot().message, /Publié :.*import Godot terminé/);
});

test('beforeDeliver flushes valid pending drafts and blocks delivery on invalid draft', async t => {
  let valid = false;
  const f = await fixture(t, () => {
    if (!valid) throw Error('Corrige l’écran de démarrage.');
    f.session.change(project => { project.title = 'Draft appliqué'; }, '', 'Appliquer');
  });
  await f.delivery.execute({ kind: 'publish' });
  assert.equal(f.saves.length, 0);
  assert.equal(f.calls.length, 0);
  assert.match(f.session.getSnapshot().message, /écran de démarrage/);

  valid = true;
  await f.delivery.execute({ kind: 'publish' });
  assert.equal(f.saves.length, 1);
  assert.equal(f.saves[0].title, 'Draft appliqué');
  assert.equal(f.calls[0].project?.title, 'Draft appliqué');
});

test('playStoreRelease prepares version defaults, streams stages, keeps verified result and invokes reveal/console actions', async t => {
  const f = await fixture(t);
  await f.delivery.execute({ kind: 'playStoreRelease' });
  const ready = f.delivery.getPlayStoreSnapshot();
  assert.equal(ready?.status, 'ready');
  assert.equal(ready?.versionCode, 18);
  assert.equal(ready?.versionName, '7.2.1');
  f.delivery.setPlayStoreField({ versionCode: 19, versionName: '7.3.0', releaseNotes: 'Nouveau splash' });

  const pending = deferred<PlayStoreReleaseResult>();
  let receivedRequestId = '';
  f.api.buildPlayStoreRelease = async (project, req) => {
    receivedRequestId = req.requestId;
    f.calls.push({ kind: 'buildPlayStoreRelease', project, argument: req });
    return pending.promise;
  };
  const running = f.delivery.confirmPlayStoreRelease();
  await settle();
  assert.equal(f.playStoreEvents.size, 1);
  f.emitPlayStore({ requestId: receivedRequestId, phase: 'sign', message: 'Signature en cours…' });
  assert.equal(f.delivery.getPlayStoreSnapshot()?.phase, 'sign');
  pending.resolve({ ...samplePlayStoreResult, versionCode: 19, versionName: '7.3.0' });
  await running;
  assert.equal(f.playStoreEvents.size, 0);
  assert.equal(f.delivery.getPlayStoreSnapshot()?.status, 'success');
  assert.equal((f.calls.find(c => c.kind === 'buildPlayStoreRelease')?.argument as { publishToProduction: boolean }).publishToProduction, false);
  await f.delivery.revealPlayStoreArtifact();
  await f.delivery.openPlayConsole();
  assert.equal(f.calls.some(c => c.kind === 'revealPlayStoreArtifact'), true);
  assert.equal(f.calls.some(c => c.kind === 'openPlayConsole'), true);
  f.delivery.closePlayStoreDialog();
  assert.equal(f.delivery.getPlayStoreSnapshot(), null);
});

test('canceling the publish dialog clears state and reports cancellation', async t => {
  const f = await fixture(t);
  await f.delivery.execute({ kind: 'publish' });
  assert.equal(f.delivery.getPublishSnapshot()?.status, 'ready');
  f.delivery.closePublishDialog();
  assert.equal(f.delivery.getPublishSnapshot(), null);
  assert.match(f.session.getSnapshot().message, /annulée.*inchangé/);
});

test('canceling the save prevents every delivery action', async t => {
  const f = await fixture(t); f.io.save = async () => null;
  for (const action of actions) await f.delivery.execute(action.kind === 'playLevel' ? { ...action, levelId: f.project.levels[0].id } : action);
  assert.equal(f.calls.length, 0); assert.equal(f.events.size, 0);
  assert.equal(f.delivery.getSnapshot()?.status, 'canceled'); assert.equal(f.session.getSnapshot().busy, false);
  assert.match(f.session.getSnapshot().message, /Déploiement annulé/);
});

test('a failed save releases the lock and never starts native delivery', async t => {
  const f = await fixture(t); f.io.save = async () => { throw Error('Disk unavailable'); };
  await f.delivery.execute({ kind: 'deployAndroid' });
  assert.equal(f.calls.length, 0); assert.equal(f.delivery.getSnapshot()?.status, 'error');
  assert.match(f.session.getSnapshot().message, /Disk unavailable/); assert.equal(f.session.getSnapshot().busy, false);
});

test('edits made during save remain dirty and are never passed to the native publisher', async t => {
  const f = await fixture(t), pending = deferred<Awaited<ReturnType<typeof f.io.save>>>();
  f.io.save = async value => { f.saves.push(value); return pending.promise; };
  const operation = f.delivery.execute({ kind: 'publish' }); await settle();
  f.session.change(project => { project.title = 'New unsaved edit'; }, '', 'Asynchronous edit', undefined, true);
  pending.resolve({ project: f.saves[0], path: 'saved.json', token: 'saved' }); await operation;
  assert.equal(f.calls.length, 0); assert.equal(f.session.project.title, 'New unsaved edit');
  assert.equal(f.session.getSnapshot().dirty, true); assert.match(f.session.getSnapshot().message, /changé pendant l’enregistrement/);
});

test('a missing level is refused and the requested ID is preserved across selection changes', async t => {
  const f = await fixture(t);
  await f.delivery.execute({ kind: 'playLevel', levelId: 'missing' });
  assert.equal(f.saves.length, 0); assert.equal(f.calls.length, 0);
  const id = f.project.levels[0].id;
  await f.delivery.execute({ kind: 'playLevel', levelId: id });
  assert.equal(f.calls[0].argument, id);
});

test('double requests share the existing lock and save/deliver only once', async t => {
  const f = await fixture(t), pending = deferred<Awaited<ReturnType<typeof f.io.save>>>();
  f.io.save = async value => { f.saves.push(value); return pending.promise; };
  const first = f.delivery.execute({ kind: 'publish' });
  await f.delivery.execute({ kind: 'build', target: 'android' });
  assert.equal(f.saves.length, 1);
  pending.resolve({ project: f.saves[0], path: 'saved.json', token: 'saved' }); await first;
  assert.deepEqual(f.calls.map(call => call.kind), ['preparePublish']);
});

test('old progress cannot alter a newer deployment and listeners are removed after completion', async t => {
  const f = await fixture(t); assert.equal(f.events.size, 0);
  f.api.preparePublish = async () => ({ ...samplePreview, upToDate: true });
  await f.delivery.execute({ kind: 'deployAndroid' }); const oldId = String(f.calls[0].argument);
  const pending = deferred<AndroidDeploymentResult | null>();
  f.api.deployAndroid = async (project, requestId) => { f.calls.push({ kind: 'deployAndroid', project, argument: requestId }); return pending.promise; };
  const second = f.delivery.execute({ kind: 'deployAndroid' }); await settle();
  const currentId = String(f.calls[1].argument); assert.notEqual(currentId, oldId); assert.equal(f.events.size, 1);
  f.emit({ requestId: oldId, phase: 'build', message: 'OLD' }); assert.notEqual(f.session.getSnapshot().message, 'OLD');
  f.emit({ requestId: currentId, phase: 'install', message: 'CURRENT' }); assert.equal(f.session.getSnapshot().message, 'CURRENT');
  assert.equal(f.delivery.getSnapshot()?.phase, 'install');
  pending.resolve(deployed); await second; assert.equal(f.events.size, 0);
  f.emit({ requestId: currentId, phase: 'build', message: 'AFTER' }); assert.notEqual(f.session.getSnapshot().message, 'AFTER');
});

test('opening a project clears the previous completed Android status and publish dialog', async t => {
  const f = await fixture(t);
  await f.delivery.execute({ kind: 'deployAndroid' });
  await f.delivery.confirmPublish();
  await f.delivery.execute({ kind: 'publish' });
  assert.equal(f.delivery.getSnapshot()?.status, 'success');
  assert.equal(f.delivery.getPublishSnapshot()?.status, 'ready');
  await f.session.open();
  assert.equal(f.delivery.getSnapshot(), null);
  assert.equal(f.delivery.getPublishSnapshot(), null);
  assert.equal(f.events.size, 0);
});

test('native error or cancellation leaves no subscription and a later attempt can succeed', async t => {
  const f = await fixture(t);
  f.api.preparePublish = async () => ({ ...samplePreview, upToDate: true });
  f.api.deployAndroid = async () => { throw Error('Phone unavailable'); };
  await f.delivery.execute({ kind: 'deployAndroid' });
  assert.equal(f.events.size, 0); assert.equal(f.delivery.getSnapshot()?.status, 'error');
  f.api.deployAndroid = async () => null; await f.delivery.execute({ kind: 'deployAndroid' });
  assert.equal(f.events.size, 0); assert.equal(f.delivery.getSnapshot()?.status, 'canceled');
  f.api.deployAndroid = async () => deployed; await f.delivery.execute({ kind: 'deployAndroid' });
  assert.equal(f.delivery.getSnapshot()?.status, 'success'); assert.equal(f.session.getSnapshot().busy, false);
});
