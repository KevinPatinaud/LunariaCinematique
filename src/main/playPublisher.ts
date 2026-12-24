import { createHash, sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import {
  PLAY_PRODUCTION_PACKAGE,
  type PlayPublication,
  type PlayStoreReleaseProgress,
  type PlayStoreReleaseResult,
} from '../shared/game/types.js';
import type { PlayAccount } from './playAccount.js';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const HOST = 'https://androidpublisher.googleapis.com';
const APP = '/androidpublisher/v3/applications/' + PLAY_PRODUCTION_PACKAGE;
const API = HOST + APP;
type Progress = (event: PlayStoreReleaseProgress) => void;
type Transport = (url: string, init: RequestInit) => Promise<Response>;
type Release = { releaseLifecycleState?: string; activeArtifacts?: { versionCode: number }[] };
type Version = Pick<PlayStoreReleaseResult, 'packageName' | 'versionCode' | 'versionName'>;

class PlayError extends Error {
  constructor(message: string, readonly httpStatus?: number) { super(message); }
}

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

function requestToken(account: PlayAccount, nowMs = Date.now()) {
  const now = Math.floor(nowMs / 1000);
  const claims = {
    iss: account.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: TOKEN_URL, iat: now, exp: now + 3600,
  };
  const input = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode(claims);
  const signature = sign('RSA-SHA256', Buffer.from(input), account.private_key).toString('base64url');
  return new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: input + '.' + signature,
  });
}

function requireProduction(version: Version) {
  if (version.packageName !== PLAY_PRODUCTION_PACKAGE) {
    throw new PlayError('Publication limitée à ' + PLAY_PRODUCTION_PACKAGE + '. Vérifie le projet Android.');
  }
}

// Never echo request bodies, tokens, or arbitrary Google error payloads to the renderer.
function responseError(status: number, stage: string, detail: string) {
  let reason = 'Vérifie la fiche et les conditions de publication dans la Play Console.';
  if (status === 401 || stage === 'Authentification') reason = 'Vérifie la clé du compte de service et l’heure du PC.';
  else if (status === 403 && /listing releases quota exceeded/i.test(detail)) {
    reason = 'Google limite temporairement la consultation des versions. Réessaie plus tard ou consulte la Play Console.';
  } else if (status === 403) reason = 'Vérifie l’activation de Google Play Developer API et les droits de lecture et de production sur Lunaria.';
  else if (status === 404) reason = 'Vérifie l’application com.savelunaria.game et son accès dans la Play Console.';
  else if (status === 409 || /already have changes in review/i.test(detail)) reason = 'Une autre modification est en cours. Vérifie la Play Console.';
  else if (/version code.*used/i.test(detail)) reason = 'Ce code de version est déjà utilisé. Choisis un code supérieur.';
  else if (/draft/i.test(detail)) reason = 'Termine la configuration de la première publication dans la Play Console.';
  else if (/changesNotSentForReview/i.test(detail)) reason = 'Google demande une intervention dans la Play Console avant l’envoi pour examen.';
  else if (status === 429 || status >= 500) reason = 'Service Google temporairement indisponible.';
  return new PlayError(stage + ' refusé par Google (HTTP ' + status + '). ' + reason, status);
}

const TOKEN_REFRESH_MARGIN_MS = 10 * 60_000;

export class PlayPublisher {
  private token = '';
  private tokenExpiresAt = 0;

  constructor(
    private readonly account: PlayAccount,
    private readonly transport: Transport = fetch,
    private readonly wait: (ms: number) => Promise<void> = delay,
    private readonly now: () => number = Date.now,
  ) {}

  private async authenticate(): Promise<void> {
    const started = this.now();
    const auth = await this.request<{ access_token?: string; expires_in?: number }>(
      'Authentification',
      TOKEN_URL,
      'POST',
      requestToken(this.account, started),
    );
    if (!auth.access_token) throw new PlayError('Google n’a pas fourni de jeton d’accès.');
    const lifetimeSeconds =
      typeof auth.expires_in === 'number' && Number.isFinite(auth.expires_in) && auth.expires_in > 0
        ? auth.expires_in
        : 3600;
    this.token = auth.access_token;
    this.tokenExpiresAt = started + lifetimeSeconds * 1000;
  }

  private async ensureFreshToken(): Promise<void> {
    if (!this.token || this.now() >= this.tokenExpiresAt - TOKEN_REFRESH_MARGIN_MS) {
      await this.authenticate();
    }
  }

  private async request<T>(stage: string, url: string, method = 'GET', body?: BodyInit, contentType?: string): Promise<T> {
    const headers: Record<string, string> = {};
    if (url !== TOKEN_URL) headers.Authorization = 'Bearer ' + this.token;
    if (contentType) headers['Content-Type'] = contentType;
    try {
      const response = await this.transport(url, {
        method, headers, body, redirect: 'error',
        signal: AbortSignal.timeout(contentType === 'application/octet-stream' ? 600_000 : 45_000),
      });
      if (!response.ok) throw responseError(response.status, stage, await response.text());
      return method === 'DELETE' ? undefined as T : await response.json() as T;
    } catch (error) {
      if (error instanceof PlayError) throw error;
      throw new PlayError(stage + ' — aucune réponse exploitable de Google. Vérifie la connexion.');
    }
  }

  private async releases(): Promise<Release[]> {
    const data = await this.request<{ releases?: Release[] }>('Lecture des versions', API + '/tracks/production/releases');
    return data.releases ?? [];
  }

  async checkAccess(version: Version): Promise<void> {
    requireProduction(version);
    await this.authenticate();
    const releases = await this.releases();
    const highest = Math.max(0, ...releases.flatMap(r => (r.activeArtifacts ?? []).map(a => a.versionCode)));
    if (version.versionCode <= highest) {
      throw new PlayError('Google Play connaît déjà le code ' + highest + '. Choisis un code supérieur.');
    }
    if (releases.some(r => ['IN_REVIEW', 'APPROVED_NOT_PUBLISHED', 'NOT_SENT_FOR_REVIEW', 'DRAFT']
      .some(state => r.releaseLifecycleState === 'RELEASE_LIFECYCLE_STATE_' + state))) {
      throw new PlayError('Une version attend déjà un examen ou une publication. Vérifie la Play Console.');
    }
  }

  private async receipt(versionCode: number): Promise<PlayPublication | undefined> {
    // Google may briefly report a draft after accepting the commit. Only repeat
    // the track GET, never the upload or commit, even if the commit timed out.
    let state: string | undefined;
    for (const waitMs of [0, 3000, 9000]) {
      if (waitMs) await this.wait(waitMs);
      const releases = await this.releases();
      state = releases.find(r => r.activeArtifacts?.some(a => a.versionCode === versionCode))?.releaseLifecycleState;
      if (state && state !== 'RELEASE_LIFECYCLE_STATE_NOT_SENT_FOR_REVIEW' && state !== 'RELEASE_LIFECYCLE_STATE_DRAFT') break;
    }
    switch (state) {
      case 'RELEASE_LIFECYCLE_STATE_PUBLISHED':
        return { status: 'published', message: 'Google Play confirme la publication en production.' };
      case 'RELEASE_LIFECYCLE_STATE_IN_REVIEW':
        return { status: 'review', message: 'Version soumise en production et en cours d’examen par Google.' };
      case 'RELEASE_LIFECYCLE_STATE_APPROVED_NOT_PUBLISHED':
        return { status: 'action', message: 'Version approuvée. La mise en ligne attend ta validation dans la Play Console.' };
      case 'RELEASE_LIFECYCLE_STATE_NOT_SENT_FOR_REVIEW':
      case 'RELEASE_LIFECYCLE_STATE_DRAFT':
        return { status: 'action', message: 'Version reçue. Google ne confirme pas encore l’examen. Vérifie son état dans la Play Console avant toute action.' };
      case 'RELEASE_LIFECYCLE_STATE_NOT_APPROVED':
        return { status: 'action', message: 'Version refusée par Google. Consulte le motif dans la Play Console.' };
    }
  }

  async publish(build: PlayStoreReleaseResult, expected: Version, emit: Progress): Promise<PlayPublication> {
    let edit: string | undefined;
    let committing = false;
    try {
      requireProduction(expected);
      if (!this.token || build.simulated || !build.signatureVerified ||
          build.packageName !== expected.packageName || build.versionCode !== expected.versionCode ||
          build.versionName !== expected.versionName || !/^[a-f0-9]{64}$/i.test(build.sha256)) {
        throw new PlayError('Le bundle signé ne correspond pas à la version demandée.');
      }
      emit({ phase: 'play-upload', message: 'Contrôle du fichier et envoi du .aab signé à Google Play…' });
      // Hash and upload the same bytes, even if a different process replaces the file.
      const bytes = await readFile(build.artifact);
      const digest = createHash('sha256').update(bytes).digest('hex');
      if (!bytes.length || bytes.length !== build.bytes || digest !== build.sha256.toLowerCase()) {
        throw new PlayError('Le fichier .aab a changé depuis sa vérification. Envoi interrompu.');
      }
      // Refresh OAuth2 access token if the local build took close to an hour.
      await this.ensureFreshToken();
      const created = await this.request<{ id: string }>('Création de la livraison', API + '/edits', 'POST', '{}', 'application/json');
      if (!created.id || !/^[a-zA-Z0-9_-]+$/.test(created.id)) throw new PlayError('Identifiant de livraison Google Play invalide.');
      edit = '/edits/' + created.id;
      const trackUrl = API + edit + '/tracks/production';
      const track = await this.request<{ releases?: { status: string; versionCodes?: string[] }[] }>(
        'Lecture du canal de production', trackUrl);
      if (track.releases?.some(r => r.status !== 'completed' || r.versionCodes?.some(code => Number(code) >= build.versionCode))) {
        throw new PlayError('Une version existe déjà ou un déploiement est en cours. Vérifie le canal de production.');
      }
      const uploaded = await this.request<{ versionCode: number; sha256: string }>(
        'Envoi du bundle', HOST + '/upload' + APP + edit + '/bundles?uploadType=media',
        'POST', bytes, 'application/octet-stream');
      if (uploaded.versionCode !== build.versionCode || uploaded.sha256?.toLowerCase() !== digest) {
        throw new PlayError('Le code de version ou l’empreinte du fichier reçu par Google ne correspond pas.');
      }
      emit({ phase: 'play-submit', message: 'Validation et soumission en production pour tous les joueurs…' });
      const release = {
        name: build.versionName + ' (' + build.versionCode + ')',
        versionCodes: [String(build.versionCode)], status: 'completed',
        releaseNotes: build.releaseNotes ? [{ language: 'fr-FR', text: build.releaseNotes }] : [],
      };
      await this.request('Préparation de la production', trackUrl, 'PUT',
        JSON.stringify({ track: 'production', releases: [release] }), 'application/json');
      await this.request('Validation de la livraison', API + edit + ':validate', 'POST');
      committing = true;
      await this.request('Envoi en production', API + edit + ':commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW', 'POST');
    } catch (error) {
      // A timeout during commit can mean success. Never submit twice or discard an uncertain edit.
      if (committing && (!(error instanceof PlayError) || !error.httpStatus || error.httpStatus >= 500 || error.httpStatus === 408)) {
        return await this.receipt(build.versionCode).catch(() => undefined) ??
          { status: 'unknown', message: 'Soumission non confirmée. Vérifie la Play Console avant tout nouvel envoi.' };
      }
      if (edit) await this.request('Abandon de la livraison', API + edit, 'DELETE').catch(() => {});
      return { status: 'failed', message: error instanceof PlayError ? error.message : 'Envoi interrompu. Vérifie le fichier et la Play Console.' };
    }
    emit({ phase: 'play-status', message: 'Vérification de l’état de la version sur Google Play…' });
    return await this.receipt(build.versionCode).catch(() => undefined) ??
      { status: 'submitted', message: 'Version soumise en production. La disponibilité publique reste à confirmer par Google.' };
  }
}
