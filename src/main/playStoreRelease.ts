import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream, promises as fs } from 'node:fs';
import { finished } from 'node:stream/promises';
import path from 'node:path';
import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process';
import type {
  GameProject,
  PlayStoreExistingRelease,
  PlayStoreReleasePhase,
  PlayStoreReleasePreparation,
  PlayStoreReleaseProgress,
  PlayStoreReleaseResult,
} from '../shared/game/types.js';
import { defaultPlayStoreReleaseNotes } from '../shared/game/playStoreReleaseNotes.js';
import { planCampaign, type CampaignPlan } from './campaignPublisher.js';
import { isWithin, replaceWithRetry } from './files.js';
import { godotForBuild } from './gameBuild.js';
import { validGameRoot, validGodotExecutable } from './gamePreview.js';
import { cleanupBuildStagingDir, terminateProcessTree } from './processTree.js';

export const PLAY_CONSOLE_URL =
  'https://play.google.com/console/developers/5405703234635826736/app/4972160617239245491/app-dashboard';

// Browser session indexes change when Google accounts are added or removed.
export function playConsoleLink(account: unknown): string {
  const url = new URL(PLAY_CONSOLE_URL);
  if (typeof account === 'string' && /^[^\s@]+@[^\s@]+$/.test(account)) {
    url.searchParams.set('authuser', account);
  }
  return url.href;
}
export const DEFAULT_PLAY_SIGNING_ALIAS = 'lunaria-play-upload';

const VERSION_NAME_PATTERN = /^[0-9A-Za-z._-]{1,40}$/;
const PACKAGE_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const AAB_FILENAME_PATTERN = /^Lunaria-Founder-Edition-(\d+)\.aab$/i;
const EXPECTED_GODOT_COMMIT = 'ed1daf0bf001b61586d9930840f2f1394092c079';

const PLAY_STORE_STAGES: Record<string, { phase: PlayStoreReleasePhase; message: string }> = {
  key: { phase: 'key', message: 'Vérification de la clé d’envoi Google Play…' },
  copy: { phase: 'copy', message: 'Copie temporaire du projet Godot…' },
  clean: { phase: 'clean', message: 'Nettoyage des ressources inutilisées…' },
  compress: { phase: 'compress', message: 'Optimisation des images et des musiques…' },
  fonts: { phase: 'fonts', message: 'Préparation des polices…' },
  import: { phase: 'import', message: 'Import des médias dans Godot…' },
  reimport: { phase: 'import', message: 'Réimport des images optimisées…' },
  'verify-assets': { phase: 'verify-assets', message: 'Vérification des images et des originaux…' },
  export: { phase: 'export', message: 'Compilation du bundle Android (.aab) avec Gradle…' },
  sign: { phase: 'sign', message: 'Signature du bundle avec la clé d’envoi Google Play…' },
  'verify-bundle': {
    phase: 'verify-bundle',
    message: 'Vérification finale du bundle (.aab) avec bundletool…',
  },
};

export interface PlayStorePaths {
  repositoryRoot: string;
  script: string;
  outputDir: string;
  workDir: string;
  presetsPath: string;
}

export interface AndroidPresetVersion {
  packageName: string;
  versionCode: number;
  versionName: string;
}

export interface PlayStoreSigningInfo {
  keystorePath: string;
  alias: string;
  dpapiPasswordFile: string;
  hasEnvPassword: boolean;
  present: boolean;
}

export interface PlayStoreBuildOptions {
  gameRoot: string;
  godotExecutable: string;
  versionCode: number;
  versionName: string;
  packageName: string;
  releaseNotes: string;
  updatePresetVersion?: boolean;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
  onProgress?: (progress: PlayStoreReleaseProgress) => void;
  start?: (command: string, args: string[], options: SpawnOptions) => ChildProcess;
}

export function playStorePaths(gameRoot: string): PlayStorePaths {
  if (!path.isAbsolute(gameRoot)) throw Error('Dossier Godot invalide.');
  const repositoryRoot = path.resolve(gameRoot, '..');
  return {
    repositoryRoot,
    script: path.join(repositoryRoot, 'tools', 'build', 'build-play-store.ps1'),
    outputDir: path.join(repositoryRoot, 'build', 'android', 'play-store'),
    workDir: path.join(repositoryRoot, 'tools', 'build', '.local'),
    presetsPath: path.join(gameRoot, 'export_presets.cfg'),
  };
}

export function validatePlayStoreVersionCode(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 2100000000) {
    throw Error('Le code de version Google Play doit être un entier entre 1 et 2 100 000 000.');
  }
  return value;
}

export function validatePlayStoreVersionName(value: unknown): string {
  if (typeof value !== 'string' || !VERSION_NAME_PATTERN.test(value.trim())) {
    throw Error(
      'Le nom de version doit contenir 1 à 40 caractères (lettres, chiffres, points, tirets ou underscores).',
    );
  }
  return value.trim();
}

export function suggestNextVersionName(current: string): string {
  const trimmed = current.trim();
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(trimmed);
  if (!match) return trimmed || '1.0.0';
  return `${match[1]}.${match[2]}.${Number(match[3]) + 1}`;
}

export async function readAndroidPresetVersion(presetsPath: string): Promise<AndroidPresetVersion> {
  const raw = await fs.readFile(presetsPath, 'utf8');
  let section = '';
  let packageName = '';
  let versionCode = 1;
  let versionName = '';
  for (const line of raw.split(/\r?\n/)) {
    const header = /^\[([^\]]+)\]\s*$/.exec(line);
    if (header) {
      section = header[1];
      continue;
    }
    if (section !== 'preset.0.options') continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^"|"$/g, '');
    if (key === 'package/unique_name') packageName = val;
    else if (key === 'version/code' && /^\d+$/.test(val)) versionCode = Number(val);
    else if (key === 'version/name') versionName = val;
  }
  if (!PACKAGE_PATTERN.test(packageName)) {
    throw Error('Identifiant de package Android absent ou invalide dans export_presets.cfg.');
  }
  if (!versionName) versionName = '1.0.0';
  return { packageName, versionCode, versionName };
}

/** Update version/code and version/name in [preset.0.options] atomically without touching other presets. */
export async function updateAndroidPresetVersion(
  presetsPath: string,
  versionCode: number,
  versionName: string,
): Promise<void> {
  const safeCode = validatePlayStoreVersionCode(versionCode);
  const safeName = validatePlayStoreVersionName(versionName);
  const raw = await fs.readFile(presetsPath, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(/\r?\n/);
  let section = '';
  let updatedCode = false;
  let updatedName = false;
  for (let i = 0; i < lines.length; i++) {
    const header = /^\[([^\]]+)\]\s*$/.exec(lines[i]);
    if (header) {
      section = header[1];
      continue;
    }
    if (section !== 'preset.0.options') continue;
    if (lines[i].startsWith('version/code=')) {
      lines[i] = `version/code=${safeCode}`;
      updatedCode = true;
    } else if (lines[i].startsWith('version/name=')) {
      lines[i] = `version/name="${safeName}"`;
      updatedName = true;
    }
  }
  if (!updatedCode || !updatedName) {
    throw Error('Les clés version/code ou version/name sont introuvables dans export_presets.cfg.');
  }
  const temporary = `${presetsPath}.${randomUUID()}.tmp`;
  let handle;
  try {
    handle = await fs.open(temporary, 'wx', 0o600);
    await handle.writeFile(lines.join(eol), 'utf8');
    await handle.sync();
    await handle.close();
    handle = undefined;
    await replaceWithRetry(temporary, presetsPath);
  } finally {
    if (handle) await handle.close().catch(() => undefined);
    await fs.unlink(temporary).catch(() => undefined);
  }
}

export async function scanExistingPlayStoreReleases(
  outputDir: string,
): Promise<PlayStoreExistingRelease[]> {
  const entries = await fs.readdir(outputDir, { withFileTypes: true }).catch(() => []);
  const releases: PlayStoreExistingRelease[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const match = AAB_FILENAME_PATTERN.exec(entry.name);
    if (!match) continue;
    const versionCode = Number(match[1]);
    const fullPath = path.join(outputDir, entry.name);
    const stat = await fs.stat(fullPath).catch(() => null);
    if (!stat?.isFile()) continue;
    let versionName: string | undefined;
    let signed = true;
    const reportPath = path.join(outputDir, `Lunaria-${versionCode}-verification.json`);
    const rawReport = await fs.readFile(reportPath, 'utf8').catch(() => null);
    if (rawReport) {
      try {
        const parsed = JSON.parse(rawReport.replace(/^\uFEFF/, '')) as {
          manifest?: { versionName?: unknown };
          signatureVerified?: unknown;
        };
        if (typeof parsed.manifest?.versionName === 'string') {
          versionName = parsed.manifest.versionName;
        }
        if (typeof parsed.signatureVerified === 'boolean') {
          signed = parsed.signatureVerified;
        }
      } catch {
        // Keep filesystem metadata if report JSON is unreadable.
      }
    }
    releases.push({
      versionCode,
      versionName,
      fileName: entry.name,
      path: fullPath,
      bytes: stat.size,
      modifiedAt: stat.mtime.toISOString(),
      signed,
    });
  }
  return releases.sort((a, b) => b.versionCode - a.versionCode);
}

async function isRegularFile(filePath: string): Promise<boolean> {
  if (!filePath) return false;
  try {
    return (await fs.stat(filePath)).isFile();
  } catch {
    return false;
  }
}

export async function discoverPlayStoreSigning(
  env: NodeJS.ProcessEnv = process.env,
): Promise<PlayStoreSigningInfo> {
  const envKeystore = env.GODOT_ANDROID_KEYSTORE_RELEASE_PATH?.trim() ?? '';
  const envAlias = env.GODOT_ANDROID_KEYSTORE_RELEASE_USER?.trim() ?? '';
  const hasEnvPassword = Boolean(env.GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD?.trim());
  if (envKeystore && (await isRegularFile(envKeystore))) {
    const alias = envAlias || DEFAULT_PLAY_SIGNING_ALIAS;
    return {
      keystorePath: envKeystore,
      alias,
      dpapiPasswordFile: '',
      hasEnvPassword,
      present: Boolean(alias && alias !== 'androiddebugkey' && hasEnvPassword),
    };
  }
  const localAppData = env.LOCALAPPDATA?.trim() ?? '';
  if (localAppData) {
    const signingDir = path.join(localAppData, 'Lunaria', 'AndroidSigning');
    const defaultKeystore = path.join(signingDir, 'upload-key.p12');
    const defaultDpapi = path.join(signingDir, 'upload-password.dpapi');
    const hasKeystore = await isRegularFile(defaultKeystore);
    const hasDpapi = await isRegularFile(defaultDpapi);
    return {
      keystorePath: hasKeystore ? defaultKeystore : defaultKeystore,
      alias: envAlias || DEFAULT_PLAY_SIGNING_ALIAS,
      dpapiPasswordFile: hasDpapi ? defaultDpapi : '',
      hasEnvPassword,
      present: hasKeystore && (hasDpapi || hasEnvPassword),
    };
  }
  return {
    keystorePath: '',
    alias: envAlias || DEFAULT_PLAY_SIGNING_ALIAS,
    dpapiPasswordFile: '',
    hasEnvPassword,
    present: false,
  };
}

export async function inspectPlayStorePrerequisites(
  gameRoot: string,
  godotExecutable: string | null,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ passed: boolean; blockers: string[]; signing: PlayStoreSigningInfo }> {
  const blockers: string[] = [];
  const paths = playStorePaths(gameRoot);
  const signing = await discoverPlayStoreSigning(env);

  if (process.platform !== 'win32') {
    blockers.push('La construction Google Play (.aab) de Lunaria est configurée pour Windows.');
  }
  if (!(await isRegularFile(paths.script))) {
    blockers.push('Script build-play-store.ps1 introuvable dans tools/build/.');
  }
  const godot = godotExecutable ? await godotForBuild(godotExecutable) : null;
  if (!godot) {
    blockers.push('Exécutable Godot introuvable.');
  }

  const javaSdk = env.LUNARIA_JAVA_SDK?.trim() || 'C:\\Program Files\\Java\\jdk-17';
  const androidSdk =
    env.ANDROID_SDK_ROOT?.trim() ||
    env.ANDROID_HOME?.trim() ||
    (env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Android', 'Sdk') : '');

  const requiredFiles: [string, string][] = [
    [path.join(paths.workDir, 'venv', 'Scripts', 'python.exe'), 'Python (.local/venv) manquant'],
    [path.join(paths.workDir, 'bundletool-all-1.18.3.jar'), 'bundletool 1.18.3 manquant'],
    [path.join(javaSdk, 'bin', 'java.exe'), 'JDK 17 (java.exe) manquant'],
    [path.join(javaSdk, 'bin', 'jarsigner.exe'), 'JDK 17 (jarsigner.exe) manquant'],
    [path.join(javaSdk, 'bin', 'keytool.exe'), 'JDK 17 (keytool.exe) manquant'],
  ];
  if (androidSdk) {
    requiredFiles.push(
      [path.join(androidSdk, 'platforms', 'android-36', 'android.jar'), 'Android SDK API 36 manquant'],
      [path.join(androidSdk, 'build-tools', '36.1.0', 'aapt2.exe'), 'Android build-tools 36.1.0 (aapt2) manquant'],
    );
  } else {
    blockers.push('Dossier Android SDK introuvable.');
  }
  for (const [file, message] of requiredFiles) {
    if (!(await isRegularFile(file))) blockers.push(message + '.');
  }

  const templateDir = path.join(paths.workDir, 'templates-2d');
  const manifestPath = path.join(templateDir, 'manifest.json');
  if (!(await isRegularFile(manifestPath))) {
    blockers.push(
      'Templates release 2D manquants (exécute tools/build/compile-play-store-templates.ps1).',
    );
  } else {
    try {
      const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8')) as {
        godot_commit?: string;
        disable_3d?: boolean;
      };
      if (manifest.godot_commit !== EXPECTED_GODOT_COMMIT || manifest.disable_3d !== true) {
        blockers.push('Le manifeste templates-2d ne correspond pas à Godot 4.7.2 sans 3D.');
      }
      for (const name of ['android_release.apk', 'android_source.zip']) {
        if (!(await isRegularFile(path.join(templateDir, name)))) {
          blockers.push(`Template release manquant : ${name}.`);
        }
      }
    } catch {
      blockers.push('Manifeste templates-2d/manifest.json illisible.');
    }
  }

  if (!signing.keystorePath || !(await isRegularFile(signing.keystorePath))) {
    blockers.push(
      'Clé d’envoi Google Play introuvable (%LOCALAPPDATA%\\Lunaria\\AndroidSigning\\upload-key.p12).',
    );
  }
  if (!signing.alias || signing.alias === 'androiddebugkey') {
    blockers.push('Alias de clé release Google Play invalide.');
  }
  if (!signing.hasEnvPassword && !signing.dpapiPasswordFile) {
    blockers.push(
      'Secret de signature Google Play introuvable (upload-password.dpapi ou GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD).',
    );
  }

  return { passed: blockers.length === 0, blockers, signing };
}

export async function preparePlayStoreReleaseState(
  project: GameProject,
  gameRoot: string,
  libraryRoot: string,
  godotExecutable: string | null,
  options: { simulated?: boolean; env?: NodeJS.ProcessEnv } = {},
): Promise<{ preparation: Omit<PlayStoreReleasePreparation, 'planId'>; plan: CampaignPlan }> {
  const root = await validGameRoot(gameRoot);
  if (!root) throw Error('Projet Godot Lunaria introuvable.');
  const paths = playStorePaths(root);
  const plan = await planCampaign(project, libraryRoot, root);
  const preset = await readAndroidPresetVersion(paths.presetsPath);
  const existingReleases = await scanExistingPlayStoreReleases(paths.outputDir);
  const usedVersionCodes = existingReleases.map((item) => item.versionCode);
  const latestVersionCode = Math.max(preset.versionCode, ...usedVersionCodes, 0);
  const suggestedVersionCode = latestVersionCode + 1;
  const suggestedVersionName = suggestNextVersionName(preset.versionName);

  const prereq = options.simulated
    ? {
        passed: true,
        blockers: [] as string[],
        signing: {
          keystorePath: path.join(paths.workDir, 'simulated-upload-key.p12'),
          alias: DEFAULT_PLAY_SIGNING_ALIAS,
          dpapiPasswordFile: path.join(paths.workDir, 'simulated-upload-password.dpapi'),
          hasEnvPassword: false,
          present: true,
        },
      }
    : await inspectPlayStorePrerequisites(root, godotExecutable, options.env);

  const defaultReleaseNotes = defaultPlayStoreReleaseNotes({
    levels: plan.check.levels,
    films: plan.check.films,
  });

  return {
    plan,
    preparation: {
      gameRoot: root,
      repositoryRoot: paths.repositoryRoot,
      outputDir: paths.outputDir,
      packageName: preset.packageName,
      currentVersionName: preset.versionName,
      presetVersionCode: preset.versionCode,
      latestVersionCode,
      suggestedVersionCode,
      suggestedVersionName,
      usedVersionCodes,
      existingReleases,
      signingKeyPresent: prereq.signing.present,
      signingKeyPath: prereq.signing.keystorePath,
      signingAlias: prereq.signing.alias,
      preflightPassed: prereq.passed,
      blockers: prereq.blockers,
      playConsoleUrl: PLAY_CONSOLE_URL,
      campaignSteps: plan.check.steps,
      campaignLevels: plan.check.levels,
      campaignFilms: plan.check.films,
      campaignAssets: plan.check.assets,
      campaignWarnings: plan.check.warnings,
      campaignDiff: plan.diff,
      defaultReleaseNotes,
    },
  };
}

interface VerificationJson {
  passed?: boolean;
  artifact?: string;
  sha256?: string;
  bytes?: number;
  signatureVerified?: boolean;
  pageAlignment?: string;
  manifest?: {
    package?: string;
    versionCode?: number;
    versionName?: string;
    targetSdk?: number;
    minSdk?: number;
    permissions?: string[];
  };
  publishedContent?: {
    levels?: number;
    films?: number;
    steps?: number;
  };
}

export async function runPlayStoreBuild(
  options: PlayStoreBuildOptions,
): Promise<PlayStoreReleaseResult> {
  if (process.platform !== 'win32') {
    throw Error('La construction Google Play (.aab) de Lunaria est configurée pour Windows.');
  }
  const started = Date.now();
  const env = options.env ?? process.env;
  const root = await validGameRoot(options.gameRoot);
  if (!root) throw Error('Projet Godot Lunaria introuvable.');
  const godot = await godotForBuild(options.godotExecutable);
  if (!godot) throw Error('Exécutable Godot introuvable.');
  const versionCode = validatePlayStoreVersionCode(options.versionCode);
  const versionName = validatePlayStoreVersionName(options.versionName);
  if (!PACKAGE_PATTERN.test(options.packageName)) {
    throw Error('Identifiant de package Android invalide.');
  }

  const paths = playStorePaths(root);
  const script = await fs.realpath(paths.script).catch(() => null);
  if (!script || !isWithin(paths.repositoryRoot, script) || !(await isRegularFile(script))) {
    throw Error('Script build-play-store.ps1 introuvable dans tools/build/.');
  }
  const aabPath = path.join(paths.outputDir, `Lunaria-Founder-Edition-${versionCode}.aab`);
  if (await isRegularFile(aabPath)) {
    throw Error(
      `Le bundle ${path.basename(aabPath)} existe déjà. Choisis un code de version supérieur.`,
    );
  }

  const signing = await discoverPlayStoreSigning(env);
  if (!signing.present) {
    throw Error(
      'Clé d’envoi Google Play ou secret DPAPI introuvable dans %LOCALAPPDATA%\\Lunaria\\AndroidSigning.',
    );
  }

  const systemRoot = env.SystemRoot ?? 'C:\\Windows';
  const powershell = path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  if (!(await isRegularFile(powershell))) {
    throw Error('Windows PowerShell est introuvable.');
  }

  const logPath = path.join(paths.workDir, `lunaria-play-store-${versionCode}.log`);
  await fs.mkdir(path.dirname(logPath), { recursive: true });

  const args = [
    '-NoLogo',
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    script,
    '-VersionCode',
    String(versionCode),
    '-VersionName',
    versionName,
    '-PackageName',
    options.packageName,
    '-Godot',
    godot,
    '-UploadKeystore',
    signing.keystorePath,
    '-UploadAlias',
    signing.alias,
  ];
  if (!signing.hasEnvPassword && signing.dpapiPasswordFile) {
    args.push('-UploadPasswordDpapiFile', signing.dpapiPasswordFile);
  }

  const start = options.start ?? spawn;
  const timeoutMs = options.timeoutMs ?? 45 * 60 * 1000;
  await new Promise<void>((resolve, reject) => {
    const output = createWriteStream(logPath);
    const written = finished(output);
    void written.catch(() => {});
    const child = start(powershell, args, {
      cwd: paths.repositoryRoot,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env,
    });
    let text = '';
    let lastMessage = '';
    let stageDir: string | undefined;
    let settled = false;
    const fatal: string[] = [];

    const append = () => {
      let pending = '';
      return (chunk: unknown) => {
        if (settled) return;
        const value = String(chunk);
        output.write(value);
        text = (text + value).slice(-120000);
        const lines = (pending + value).split(/\r?\n/);
        pending = (lines.pop() ?? '').slice(-4096);
        for (const line of lines) {
          const clean = line.replace(/\x1B\[[0-9;?]*[ -/]*[@-~]/g, '');
          const stageDirMatch = /^LUNARIA_PLAY_STORE_STAGE_DIR (.+?)\s*$/.exec(clean);
          if (stageDirMatch) stageDir = stageDirMatch[1];
          const stage = /^LUNARIA_PLAY_STORE_STAGE ([\w-]+)\s*$/.exec(clean);
          const info = stage ? PLAY_STORE_STAGES[stage[1]] : undefined;
          if (info && info.message !== lastMessage) {
            lastMessage = info.message;
            options.onProgress?.(info);
          }
          if (/^SCRIPT ERROR:|^ERROR:/.test(clean) && fatal.length < 30) {
            fatal.push(clean);
          }
        }
      };
    };

    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', append());
    child.stderr?.on('data', append());

    const finish = async (error?: Error, cleanup?: () => Promise<void>) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (cleanup) await cleanup().catch(() => undefined);
      output.end();
      try {
        await written;
      } catch (logError) {
        if (!error) {
          error = Error('Impossible de conserver le journal Play Store : ' + String(logError));
        }
      }
      if (error) reject(error);
      else resolve();
    };

    const timer = setTimeout(() => {
      const minutes = Math.max(1, Math.round(timeoutMs / 60_000));
      const detail = lastMessage ? ` (étape en cours : ${lastMessage.replace(/…$/, '')})` : '';
      void finish(
        Error(
          `La construction du bundle Google Play a dépassé ${minutes} minute${minutes > 1 ? 's' : ''} et a été interrompue${detail}.\nJournal : ${logPath}`,
        ),
        async () => {
          await terminateProcessTree(child);
          await cleanupBuildStagingDir(paths.workDir, stageDir);
        },
      );
    }, timeoutMs);

    child.once('error', (error) => {
      void finish(Error('Impossible de démarrer build-play-store.ps1 : ' + error.message));
    });
    child.once('close', (code) => {
      if (code === 0) {
        void finish();
        return;
      }
      const tail = (
        fatal.join('\n') ||
        text.replace(/\x1B\[[0-9;?]*[ -/]*[@-~]/g, '').trim()
      ).slice(-2000);
      void finish(
        Error(
          `Échec de la construction Google Play${lastMessage ? ' — ' + lastMessage.replace(/…$/, '') : ''}.\n${tail}\nJournal : ${logPath}`,
        ),
      );
    });
  });

  const reportPath = path.join(paths.outputDir, `Lunaria-${versionCode}-verification.json`);
  const stat = await fs.stat(aabPath).catch(() => null);
  if (!stat?.isFile() || stat.size === 0) {
    throw Error(`Le bundle Google Play n’a pas été généré (${aabPath}).\nJournal : ${logPath}`);
  }
  const rawReport = await fs.readFile(reportPath, 'utf8').catch(() => {
    throw Error(`Rapport de vérification introuvable : ${reportPath}`);
  });
  const report = JSON.parse(rawReport.replace(/^\uFEFF/, '')) as VerificationJson;
  if (!report.passed || !report.signatureVerified) {
    throw Error(`La vérification du bundle Google Play a échoué.\nRapport : ${reportPath}`);
  }

  // Only update export_presets.cfg once the signed AAB is verified so failed runs never skip a versionCode.
  if (options.updatePresetVersion !== false) {
    options.onProgress?.({
      phase: 'version',
      message: `Mise à jour de export_presets.cfg (version ${versionName}, code ${versionCode})…`,
    });
    await updateAndroidPresetVersion(paths.presetsPath, versionCode, versionName);
  }

  return {
    artifact: aabPath,
    reportPath,
    logPath,
    packageName: report.manifest?.package ?? options.packageName,
    versionCode: report.manifest?.versionCode ?? versionCode,
    versionName: report.manifest?.versionName ?? versionName,
    sha256: (report.sha256 ?? '').toUpperCase(),
    bytes: report.bytes ?? stat.size,
    durationMs: Date.now() - started,
    signatureVerified: true,
    targetSdk: report.manifest?.targetSdk ?? 36,
    minSdk: report.manifest?.minSdk ?? 24,
    pageAlignment: report.pageAlignment ?? 'PAGE_ALIGNMENT_16K',
    permissions: report.manifest?.permissions ?? [],
    levels: report.publishedContent?.levels ?? 0,
    films: report.publishedContent?.films ?? 0,
    steps: report.publishedContent?.steps ?? 0,
    playConsoleUrl: PLAY_CONSOLE_URL,
    releaseNotes: options.releaseNotes.trim(),
    simulated: false,
  };
}

/** Isolated E2E simulation: writes a verified synthetic AAB and report inside the temp repo. */
export async function simulatePlayStoreBuild(options: {
  gameRoot: string;
  versionCode: number;
  versionName: string;
  packageName: string;
  releaseNotes: string;
  levels: number;
  films: number;
  steps: number;
  updatePresetVersion?: boolean;
  onProgress?: (progress: PlayStoreReleaseProgress) => void;
}): Promise<PlayStoreReleaseResult> {
  const started = Date.now();
  const root = await validGameRoot(options.gameRoot);
  if (!root) throw Error('Projet Godot Lunaria introuvable.');
  const versionCode = validatePlayStoreVersionCode(options.versionCode);
  const versionName = validatePlayStoreVersionName(options.versionName);
  const paths = playStorePaths(root);
  const aabPath = path.join(paths.outputDir, `Lunaria-Founder-Edition-${versionCode}.aab`);
  if (await isRegularFile(aabPath)) {
    throw Error(
      `Le bundle ${path.basename(aabPath)} existe déjà. Choisis un code de version supérieur.`,
    );
  }
  options.onProgress?.({ phase: 'export', message: 'Compilation du bundle Android (.aab)…' });
  await fs.mkdir(paths.outputDir, { recursive: true });
  await fs.mkdir(paths.workDir, { recursive: true });
  const payload = Buffer.from(`Lunaria Play Store AAB E2E v${versionCode} (${versionName})\n`);
  await fs.writeFile(aabPath, payload);
  const sha256 = createHash('sha256').update(payload).digest('hex').toUpperCase();
  const reportPath = path.join(paths.outputDir, `Lunaria-${versionCode}-verification.json`);
  const logPath = path.join(paths.workDir, `lunaria-play-store-${versionCode}.log`);
  const report: VerificationJson = {
    passed: true,
    artifact: aabPath,
    sha256: sha256.toLowerCase(),
    bytes: payload.length,
    signatureVerified: true,
    pageAlignment: 'PAGE_ALIGNMENT_16K',
    manifest: {
      package: options.packageName,
      versionCode,
      versionName,
      targetSdk: 36,
      minSdk: 24,
      permissions: [],
    },
    publishedContent: {
      levels: options.levels,
      films: options.films,
      steps: options.steps,
    },
  };
  await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  await fs.writeFile(logPath, 'Simulated Play Store build OK\n', 'utf8');
  options.onProgress?.({
    phase: 'verify-bundle',
    message: 'Vérification finale du bundle (.aab) terminée.',
  });
  if (options.updatePresetVersion !== false) {
    options.onProgress?.({
      phase: 'version',
      message: `Mise à jour de export_presets.cfg (version ${versionName}, code ${versionCode})…`,
    });
    await updateAndroidPresetVersion(paths.presetsPath, versionCode, versionName);
  }
  return {
    artifact: aabPath,
    reportPath,
    logPath,
    packageName: options.packageName,
    versionCode,
    versionName,
    sha256,
    bytes: payload.length,
    durationMs: Date.now() - started,
    signatureVerified: true,
    targetSdk: 36,
    minSdk: 24,
    pageAlignment: 'PAGE_ALIGNMENT_16K',
    permissions: [],
    levels: options.levels,
    films: options.films,
    steps: options.steps,
    playConsoleUrl: PLAY_CONSOLE_URL,
    releaseNotes: options.releaseNotes.trim(),
    simulated: true,
  };
}

/** Validate that a requested artifact path is a real .aab strictly inside build/android/play-store. */
export async function resolveSafePlayStoreArtifact(
  gameRoot: string,
  candidate: unknown,
): Promise<string> {
  if (typeof candidate !== 'string' || !path.isAbsolute(candidate)) {
    throw Error('Chemin de bundle invalide.');
  }
  const root = await validGameRoot(gameRoot);
  if (!root) throw Error('Projet Godot Lunaria introuvable.');
  const { outputDir } = playStorePaths(root);
  const realDir = await fs.realpath(outputDir).catch(() => null);
  if (!realDir) throw Error('Dossier des bundles Play Store introuvable.');
  const realFile = await fs.realpath(candidate).catch(() => null);
  if (!realFile || !isWithin(realDir, realFile) || !/\.aab$/i.test(realFile)) {
    throw Error('Le fichier demandé n’est pas un bundle Play Store valide.');
  }
  if (!(await isRegularFile(realFile))) throw Error('Bundle introuvable.');
  return realFile;
}

export { validGodotExecutable };
