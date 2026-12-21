import type { ProjectSession } from '../../shared/projectSession.js';
import type {
  AndroidDeploymentProgress,
  CampaignPublishPhase,
  CampaignPublishPreview,
  CampaignPublishResult,
  GameAPI,
  GameBuildResult,
  GameBuildTarget,
  GameProject,
  PlayStoreReleasePhase,
  PlayStoreReleasePreparation,
  PlayStoreReleaseResult,
} from '../../shared/game/types.js';
import { cleanIpcErrorMessage } from '../../shared/errorMessage.js';

export type DeliveryAction =
  | { kind: 'compare' }
  | { kind: 'publish' }
  | { kind: 'playLevel'; levelId: string }
  | { kind: 'build'; target: GameBuildTarget }
  | { kind: 'deployAndroid' }
  | { kind: 'playStoreRelease' };

export interface AndroidDeploymentStatusState {
  phase: AndroidDeploymentProgress['phase'] | 'save';
  message: string;
  startedAt: number;
  status: 'running' | 'success' | 'error' | 'canceled';
}

type LocalExport = Extract<DeliveryAction, { kind: 'build' | 'deployAndroid' }>;
export interface CampaignPublishDialogState {
  comparing?: boolean;
  localExport?: LocalExport;
  status: 'preparing' | 'ready' | 'running' | 'error';
  phase: CampaignPublishPhase;
  message: string;
  completed?: number;
  total?: number;
  startedAt: number;
  preview: CampaignPublishPreview | null;
  project: GameProject;
  epoch: number;
  pruneOrphans: boolean;
  importGodot: boolean;
  error?: string;
}

export interface PlayStoreDialogState {
  status: 'preparing' | 'ready' | 'running' | 'success' | 'error';
  phase: PlayStoreReleasePhase;
  message: string;
  startedAt: number;
  preparation: PlayStoreReleasePreparation | null;
  project: GameProject;
  epoch: number;
  versionCode: number;
  versionName: string;
  releaseNotes: string;
  publishToProduction: boolean;
  importingAccount?: boolean;
  accountError?: string;
  updatePresetVersion: boolean;
  pruneOrphans: boolean;
  result: PlayStoreReleaseResult | null;
  error?: string;
}

type DeliveryAPI = Pick<
  GameAPI,
  | 'publish'
  | 'preparePublish'
  | 'executePublish'
  | 'choosePublishGameRoot'
  | 'onPublishProgress'
  | 'playLevel'
  | 'build'
  | 'importPlayAccount'
  | 'preparePlayStoreRelease'
  | 'buildPlayStoreRelease'
  | 'onPlayStoreReleaseProgress'
  | 'revealPlayStoreArtifact'
  | 'openPlayConsole'
  | 'deployAndroid'
  | 'onAndroidDeploymentProgress'
>;

const artifactInfo = (result: GameBuildResult) =>
  `${result.artifact}\n${(result.bytes / 1048576).toFixed(1)} Mo · SHA-256 ${result.sha256}`;

function formatPublishSuccess(result: CampaignPublishResult): string {
  const summary: string[] = [];
  const mediaTotal = result.diff.assetsAdded + result.diff.assetsUpdated;
  const filmTotal = result.diff.filmsAdded + result.diff.filmsUpdated;
  if (mediaTotal > 0) summary.push(`${mediaTotal} média${mediaTotal > 1 ? 's' : ''} synchronisé${mediaTotal > 1 ? 's' : ''}`);
  if (filmTotal > 0) summary.push(`${filmTotal} cinématique${filmTotal > 1 ? 's' : ''} mise${filmTotal > 1 ? 's' : ''} à jour`);
  if (result.cleanedOrphans > 0) summary.push(`${result.cleanedOrphans} orphelin${result.cleanedOrphans > 1 ? 's' : ''} nettoyé${result.cleanedOrphans > 1 ? 's' : ''}`);
  if (result.importedGodot) summary.push('import Godot terminé');
  const details = summary.length ? ` (${summary.join(', ')})` : '';
  const tail = result.importedGodot
    ? 'Les médias ont été importés dans Godot.'
    : 'Relance le jeu pour utiliser ces données.';
  return `Publié : ${result.path}${details}\n${tail}`;
}

/** One save-before-delivery protocol; ProjectSession remains the sole document and operation lock. */
export class ProjectDelivery {
  private deployment: AndroidDeploymentStatusState | null = null;
  private publishDialog: CampaignPublishDialogState | null = null;
  private playStoreDialog: PlayStoreDialogState | null = null;
  private listeners = new Set<() => void>();
  private generation = 0;
  private unsubscribeProgress?: () => void;
  private unsubscribePublishProgress?: () => void;
  private unsubscribePlayStoreProgress?: () => void;

  constructor(
    private readonly session: ProjectSession,
    private readonly api: DeliveryAPI,
    private readonly beforeDeliver?: () => void,
  ) {}

  getSnapshot = () => this.deployment;
  getPublishSnapshot = () => this.publishDialog;
  getPlayStoreSnapshot = () => this.playStoreDialog;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  private setDeployment(state: AndroidDeploymentStatusState | null): void {
    this.deployment = state;
    this.emit();
  }

  private setPublishDialog(state: CampaignPublishDialogState | null): void {
    this.publishDialog = state;
    this.emit();
  }

  private setPlayStoreDialog(state: PlayStoreDialogState | null): void {
    this.playStoreDialog = state;
    this.emit();
  }

  private status(status: AndroidDeploymentStatusState['status'], message: string): void {
    if (this.deployment) this.setDeployment({ ...this.deployment, status, message });
  }

  dismiss = (): void => {
    if (this.deployment?.status !== 'running') this.setDeployment(null);
  };

  setPublishOption = (patch: { pruneOrphans?: boolean; importGodot?: boolean }): void => {
    if (!this.publishDialog || this.publishDialog.status !== 'ready') return;
    this.setPublishDialog({ ...this.publishDialog, ...patch });
  };

  closePublishDialog = (): void => {
    if (!this.publishDialog) return;
    if (this.publishDialog.status === 'running' || this.publishDialog.status === 'preparing') return;
    const wasReady = this.publishDialog.status === 'ready' && !this.publishDialog.comparing;
    this.setPublishDialog(null);
    if (wasReady) this.session.message('Opération annulée. Jeu local inchangé.');
  };

  setPlayStoreField = (
    patch: Partial<
      Pick<
        PlayStoreDialogState,
        'versionCode' | 'versionName' | 'releaseNotes' | 'publishToProduction' | 'updatePresetVersion' | 'pruneOrphans'
      >
    >,
  ): void => {
    if (
      !this.playStoreDialog ||
      (this.playStoreDialog.status !== 'ready' && this.playStoreDialog.status !== 'error')
    ) {
      return;
    }
    if (this.playStoreDialog.importingAccount) return;
    this.setPlayStoreDialog({ ...this.playStoreDialog, ...patch, status: 'ready', error: undefined });
  };

  importPlayAccount = async (): Promise<void> => {
    const state = this.playStoreDialog;
    if (!state?.preparation || state.importingAccount || !state.publishToProduction ||
        (state.status !== 'ready' && state.status !== 'error')) return;
    const pending = { ...state, importingAccount: true, accountError: undefined };
    this.setPlayStoreDialog(pending);
    try {
      const publisherEmail = await this.api.importPlayAccount();
      if (this.playStoreDialog !== pending) return;
      this.setPlayStoreDialog(publisherEmail ? {
        ...state, status: 'ready', error: undefined, accountError: undefined,
        preparation: { ...state.preparation, publisherEmail },
      } : state);
    } catch (error) {
      if (this.playStoreDialog === pending) {
        this.setPlayStoreDialog({ ...state, accountError: cleanIpcErrorMessage(error) });
      }
    }
  };

  closePlayStoreDialog = (): void => {
    if (!this.playStoreDialog) return;
    if (this.playStoreDialog.status === 'running' || this.playStoreDialog.status === 'preparing') {
      return;
    }
    const wasReady = this.playStoreDialog.status === 'ready';
    this.setPlayStoreDialog(null);
    if (wasReady) this.session.message('Préparation Google Play annulée.');
  };

  revealPlayStoreArtifact = async (): Promise<void> => {
    const filePath = this.playStoreDialog?.result?.artifact;
    if (!filePath) return;
    try {
      await this.api.revealPlayStoreArtifact(filePath);
    } catch (error) {
      this.session.report(error);
    }
  };

  openPlayConsole = async (): Promise<void> => {
    try {
      await this.api.openPlayConsole();
    } catch (error) {
      this.session.report(error);
    }
  };

  private reset(): void {
    this.generation++;
    this.unsubscribeProgress?.();
    this.unsubscribeProgress = undefined;
    this.unsubscribePublishProgress?.();
    this.unsubscribePublishProgress = undefined;
    this.unsubscribePlayStoreProgress?.();
    this.unsubscribePlayStoreProgress = undefined;
    this.deployment = null;
    this.publishDialog = null;
    this.playStoreDialog = null;
    this.emit();
  }

  connect = (): (() => void) => {
    let epoch = this.session.getSnapshot().epoch;
    const unsubscribe = this.session.subscribe(() => {
      const next = this.session.getSnapshot().epoch;
      if (next !== epoch) {
        epoch = next;
        this.reset();
      }
    });
    return () => {
      unsubscribe();
      this.reset();
    };
  };

  private flushDrafts(): boolean {
    if (!this.beforeDeliver) return true;
    try {
      this.beforeDeliver();
      return true;
    } catch (error) {
      this.session.report(error);
      return false;
    }
  }

  private async runLocalExport(action: LocalExport, project: GameProject, planId: string,
    pruneOrphans: boolean, current: () => boolean) {
    this.setPublishDialog(null);
    if (action.kind === 'deployAndroid') {
      this.setDeployment({ phase: 'publish', status: 'running', startedAt: Date.now(),
        message: 'Préparation du déploiement Android…' });
    }
    try {
      switch (action.kind) {
      case 'build': {
        const label = action.target === 'windows' ? 'PC' : 'Android';
        this.session.message(
          `Export ${label} en cours… Préparation du jeu local.`,
        );
        const result = await this.api.build(project, action.target, planId, pruneOrphans);
        if (current()) {
          this.session.message(
            result
              ? `Export ${label} terminé : ${artifactInfo(result)}`
              : `Export ${label} annulé.`,
          );
        }
        break;
      }
      case 'deployAndroid': {
        const requestId = globalThis.crypto.randomUUID();
        this.session.message('Préparation du déploiement Android…');
        const unsubscribe = this.api.onAndroidDeploymentProgress((progress) => {
          if (
            !current() ||
            progress.requestId !== requestId ||
            this.deployment?.status !== 'running'
          ) {
            return;
          }
          this.setDeployment({
            ...this.deployment,
            phase: progress.phase,
            message: progress.message,
          });
          this.session.message(progress.message);
        });
        this.unsubscribeProgress = unsubscribe;
        try {
          const result = await this.api.deployAndroid(project, requestId, planId, pruneOrphans);
          if (!current()) return;
          const message = result
            ? `Lunaria installé et lancé sur ${result.device.name} (${result.device.serial}).\nAPK : ${artifactInfo(result)}`
            : 'Déploiement Android annulé.';
          this.status(result ? 'success' : 'canceled', message);
          this.session.message(message);
        } finally {
          unsubscribe();
          if (this.unsubscribeProgress === unsubscribe) {
            this.unsubscribeProgress = undefined;
          }
        }
        break;
      }
      }
    } catch (error) {
      if (current() && action.kind === 'deployAndroid') this.status('error', cleanIpcErrorMessage(error));
      throw error;
    }
  }

  execute = async (action: DeliveryAction): Promise<void> => {
    if (!this.flushDrafts()) return;
    await this.session.run(async () => {
      // run() has synchronously committed the active field before this callback.
      const project = this.session.project;
      const epoch = this.session.getSnapshot().epoch;
      const generation = ++this.generation;
      const current = () =>
        generation === this.generation && epoch === this.session.getSnapshot().epoch;
      const android = action.kind === 'deployAndroid';
      if (android) {
        this.setDeployment({
          phase: 'save',
          message: 'Enregistrement du projet…',
          startedAt: Date.now(),
          status: 'running',
        });
      }
      try {
        if (
          action.kind === 'playLevel' &&
          !project.levels.some((level) => level.id === action.levelId)
        ) {
          throw Error('Ce niveau n’existe plus dans le projet.');
        }
        const comparing = action.kind === 'compare';
        const saved = comparing || await this.session.saveCurrent(false, project);
        if (!current()) return;
        if (!saved) {
          if (android) {
            const message = this.session.getSnapshot().conflict
              ? 'Le fichier a changé sur le disque. Compare les versions avant de relancer le déploiement.'
              : 'Déploiement annulé : le projet doit être enregistré avant son envoi au téléphone.';
            this.status('canceled', message);
            this.session.message(message);
          }
          return;
        }
        const state = this.session.getSnapshot();
        if (!comparing && (state.dirty || state.conflict || this.session.project !== project)) {
          throw Error(
            'Le projet a changé pendant l’enregistrement. Enregistre à nouveau avant de lancer cette action.',
          );
        }
        if (
          action.kind === 'playLevel' &&
          !this.session.project.levels.some((level) => level.id === action.levelId)
        ) {
          throw Error('Ce niveau n’existe plus dans le projet.');
        }

        switch (action.kind) {
          case 'compare':
          case 'build':
          case 'deployAndroid':
          case 'publish': {
            const localExport = action.kind === 'publish' || action.kind === 'compare' ? undefined : action;
            if (android) this.setDeployment(null);
            this.setPublishDialog({
              comparing,
              localExport,
              status: 'preparing',
              phase: 'plan',
              message: 'Analyse de la campagne et des fichiers du jeu…',
              startedAt: Date.now(),
              preview: null,
              project,
              epoch,
              pruneOrphans: true,
              importGodot: false,
            });
            try {
              const preview = await this.api.preparePublish(project);
              if (!current()) return;
              if (!preview) {
                this.setPublishDialog(null);
                this.session.message(comparing ? 'Comparaison annulée.' : 'Publication annulée.');
                return;
              }
              if (preview.upToDate && !comparing) {
                if (localExport) {
                  await this.runLocalExport(localExport, project, preview.planId, false, current);
                } else {
                  this.setPublishDialog(null);
                  this.session.message('Jeu local déjà à jour · ' + preview.gameRoot);
                }
                return;
              }
              const orphanCount =
                preview.diff.orphanFilms + preview.diff.orphanVersionedAssets;
              this.setPublishDialog({
                comparing,
                localExport,
                status: 'ready',
                phase: 'plan',
                message: preview.upToDate
                  ? 'Le jeu cible est déjà à jour avec ce projet.'
                  : 'Vérifie les changements puis confirme la publication.',
                startedAt: Date.now(),
                preview,
                project,
                epoch,
                pruneOrphans: orphanCount > 0,
                importGodot: false,
              });
            } catch (error) {
              if (current()) {
                this.setPublishDialog(null);
                if (android && !this.deployment) this.setDeployment({ phase: 'publish', status: 'error',
                  startedAt: Date.now(), message: cleanIpcErrorMessage(error) });
              }
              throw error;
            }
            break;
          }
          case 'playLevel': {
            this.session.message('Préparation du niveau dans une copie temporaire du jeu…');
            const result = await this.api.playLevel(project, action.levelId);
            if (current()) {
              this.session.message(
                result
                  ? `Lunaria lancé sur « ${result.title} » dans une copie temporaire du jeu. La campagne publiée et la progression du joueur sont conservées.`
                  : 'Test du niveau annulé.',
              );
            }
            break;
          }
          case 'playStoreRelease': {
            this.setPlayStoreDialog({
              status: 'preparing',
              phase: 'publish',
              message: 'Vérification de la campagne, des versions existantes et des outils Google Play…',
              startedAt: Date.now(),
              preparation: null,
              project,
              epoch,
              versionCode: 1,
              versionName: '1.0.0',
              releaseNotes: '',
              publishToProduction: false,
              updatePresetVersion: true,
              pruneOrphans: true,
              result: null,
            });
            try {
              const preparation = await this.api.preparePlayStoreRelease(project);
              if (!current()) return;
              if (!preparation) {
                this.setPlayStoreDialog(null);
                this.session.message('Préparation Google Play annulée.');
                return;
              }
              const orphanCount =
                preparation.campaignDiff.orphanFilms +
                preparation.campaignDiff.orphanVersionedAssets;
              this.setPlayStoreDialog({
                status: 'ready',
                phase: 'version',
                message: preparation.preflightPassed
                  ? 'Choisis le numéro de version puis lance la construction du .aab signé.'
                  : 'Corrige les prérequis manquants avant de construire le bundle Google Play.',
                startedAt: Date.now(),
                preparation,
                project,
                epoch,
                versionCode: preparation.suggestedVersionCode,
                versionName: preparation.suggestedVersionName,
                releaseNotes: preparation.defaultReleaseNotes,
                publishToProduction: false,
                updatePresetVersion: true,
                pruneOrphans: orphanCount > 0,
                result: null,
              });
            } catch (error) {
              if (current()) this.setPlayStoreDialog(null);
              throw error;
            }
            break;
          }

        }
      } catch (error) {
        if (!current()) return;
        if (android) this.status('error', cleanIpcErrorMessage(error));
        throw error; // ProjectSession reports once and releases its existing lock.
      }
    });
  };

  changePublishGameRoot = async (): Promise<void> => {
    const dialogState = this.publishDialog;
    if (!dialogState || dialogState.status === 'running' || dialogState.status === 'preparing') {
      return;
    }
    await this.session.run(async () => {
      const epoch = this.session.getSnapshot().epoch;
      const generation = ++this.generation;
      const current = () =>
        generation === this.generation && epoch === this.session.getSnapshot().epoch;
      const selected = await this.api.choosePublishGameRoot();
      if (!current() || !selected) return;
      this.setPublishDialog({
        ...dialogState,
        status: 'preparing',
        phase: 'plan',
        message: 'Analyse du dossier Godot sélectionné…',
        error: undefined,
      });
      try {
        const preview = await this.api.preparePublish(dialogState.project, selected);
        if (!current() || !preview) return;
        const orphanCount =
          preview.diff.orphanFilms + preview.diff.orphanVersionedAssets;
        this.setPublishDialog({
          ...dialogState,
          status: 'ready',
          phase: 'plan',
          message: preview.upToDate
            ? 'Le jeu cible est déjà à jour avec ce projet.'
            : 'Vérifie les changements puis confirme la publication.',
          preview,
          pruneOrphans: orphanCount > 0,
          importGodot: preview.godotAvailable ? dialogState.importGodot : false,
          error: undefined,
        });
      } catch (error) {
        if (!current()) return;
        const message = cleanIpcErrorMessage(error);
        this.setPublishDialog({
          ...dialogState,
          status: 'error',
          error: message,
          message,
        });
        throw error;
      }
    });
  };

  confirmPublish = async (): Promise<void> => {
    const dialogState = this.publishDialog;
    if (!dialogState || dialogState.comparing || dialogState.status !== 'ready' || !dialogState.preview) return;
    await this.session.run(async () => {
      const epoch = this.session.getSnapshot().epoch;
      const generation = ++this.generation;
      const current = () =>
        generation === this.generation && epoch === this.session.getSnapshot().epoch;
      const project = this.session.project;
      if (project !== dialogState.project || this.session.getSnapshot().dirty) {
        this.setPublishDialog(null);
        throw Error('Le projet a changé. Relance la vérification.');
      }
      if (dialogState.localExport) {
        await this.runLocalExport(dialogState.localExport, project, dialogState.preview!.planId,
          dialogState.pruneOrphans, current);
        return;
      }
      const requestId = globalThis.crypto.randomUUID();
      this.setPublishDialog({
        ...dialogState,
        project,
        status: 'running',
        phase: 'assets',
        message: 'Publication de la campagne en cours…',
        completed: 0,
        total: undefined,
        startedAt: Date.now(),
        error: undefined,
      });
      const unsubscribe = this.api.onPublishProgress((progress) => {
        if (
          !current() ||
          progress.requestId !== requestId ||
          this.publishDialog?.status !== 'running'
        ) {
          return;
        }
        this.setPublishDialog({
          ...this.publishDialog,
          phase: progress.phase,
          message: progress.message,
          completed: progress.completed,
          total: progress.total,
        });
      });
      this.unsubscribePublishProgress = unsubscribe;
      try {
        const result = await this.api.executePublish(project, {
          planId: dialogState.preview!.planId,
          requestId,
          pruneOrphans: dialogState.pruneOrphans,
          importGodot: dialogState.importGodot,
        });
        if (!current()) return;
        this.setPublishDialog(null);
        this.session.message(formatPublishSuccess(result));
      } catch (error) {
        if (!current()) return;
        const message = cleanIpcErrorMessage(error);
        this.setPublishDialog({
          ...dialogState,
          status: 'error',
          error: message,
          message,
        });
        throw error;
      } finally {
        unsubscribe();
        if (this.unsubscribePublishProgress === unsubscribe) {
          this.unsubscribePublishProgress = undefined;
        }
      }
    });
  };

  confirmPlayStoreRelease = async (): Promise<void> => {
    const dialogState = this.playStoreDialog;
    if (
      !dialogState ||
      (dialogState.status !== 'ready' && dialogState.status !== 'error') ||
      dialogState.importingAccount ||
      (dialogState.publishToProduction && !dialogState.preparation?.publisherEmail) ||
      !dialogState.preparation
    ) {
      return;
    }
    await this.session.run(async () => {
      const epoch = this.session.getSnapshot().epoch;
      const generation = ++this.generation;
      const current = () =>
        generation === this.generation && epoch === this.session.getSnapshot().epoch;
      const project = this.session.project;
      if (this.session.getSnapshot().dirty || project !== dialogState.project) {
        const saved = await this.session.saveCurrent(false, project);
        if (!current() || !saved) return;
      }
      const requestId = globalThis.crypto.randomUUID();
      this.setPlayStoreDialog({
        ...dialogState,
        project,
        status: 'running',
        phase: dialogState.publishToProduction ? 'play-access' : 'publish',
        message: dialogState.publishToProduction ? 'Vérification de l’accès Google Play…' : 'Synchronisation de la campagne et préparation du build Google Play…',
        startedAt: Date.now(),
        result: null,
        error: undefined,
      });
      const unsubscribe = this.api.onPlayStoreReleaseProgress((progress) => {
        if (
          !current() ||
          progress.requestId !== requestId ||
          this.playStoreDialog?.status !== 'running'
        ) {
          return;
        }
        this.setPlayStoreDialog({
          ...this.playStoreDialog,
          phase: progress.phase,
          message: progress.message,
        });
      });
      this.unsubscribePlayStoreProgress = unsubscribe;
      try {
        const result = await this.api.buildPlayStoreRelease(project, {
          planId: dialogState.preparation!.planId,
          requestId,
          versionCode: dialogState.versionCode,
          versionName: dialogState.versionName,
          releaseNotes: dialogState.releaseNotes,
          publishToProduction: dialogState.publishToProduction,
          updatePresetVersion: dialogState.updatePresetVersion,
          pruneOrphans: dialogState.pruneOrphans,
        });
        if (!current()) return;
        this.setPlayStoreDialog({
          ...dialogState,
          project,
          status: 'success',
          phase: result.publication ? 'play-status' : 'verify-bundle',
          message: result.publication?.message ?? `Bundle Google Play signé et vérifié (${result.versionName} · code ${result.versionCode}).`,
          result,
          error: undefined,
        });
        this.session.message(
          result.publication?.message ??
          `Bundle Google Play prêt : ${result.artifact}\n${(result.bytes / 1048576).toFixed(1)} Mo · version ${result.versionName} (code ${result.versionCode}) · SHA-256 ${result.sha256}`,
        );
      } catch (error) {
        if (!current()) return;
        const message = cleanIpcErrorMessage(error);
        this.setPlayStoreDialog({
          ...dialogState,
          status: 'error',
          error: message,
          message,
          result: null,
        });
        throw error;
      } finally {
        unsubscribe();
        if (this.unsubscribePlayStoreProgress === unsubscribe) {
          this.unsubscribePlayStoreProgress = undefined;
        }
      }
    });
  };
}
