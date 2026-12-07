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
  | { kind: 'publish' }
  | { kind: 'playLevel'; levelId: string }
  | { kind: 'build'; target: GameBuildTarget }
  | { kind: 'deployAndroid' }
  | { kind: 'playStoreRelease' }
  | { kind: 'publishWeb' };

export interface AndroidDeploymentStatusState {
  phase: AndroidDeploymentProgress['phase'] | 'save';
  message: string;
  startedAt: number;
  status: 'running' | 'success' | 'error' | 'canceled';
}

export interface CampaignPublishDialogState {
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
  | 'publishWeb'
  | 'playLevel'
  | 'build'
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
    const wasReady = this.publishDialog.status === 'ready';
    this.setPublishDialog(null);
    if (wasReady) this.session.message('Publication annulée.');
  };

  setPlayStoreField = (
    patch: Partial<
      Pick<
        PlayStoreDialogState,
        'versionCode' | 'versionName' | 'releaseNotes' | 'updatePresetVersion' | 'pruneOrphans'
      >
    >,
  ): void => {
    if (
      !this.playStoreDialog ||
      (this.playStoreDialog.status !== 'ready' && this.playStoreDialog.status !== 'error')
    ) {
      return;
    }
    this.setPlayStoreDialog({ ...this.playStoreDialog, ...patch });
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
        const saved = await this.session.saveCurrent(false, project);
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
        if (state.dirty || state.conflict || this.session.project !== project) {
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
          case 'publish': {
            this.setPublishDialog({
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
                this.session.message('Publication annulée.');
                return;
              }
              const orphanCount =
                preview.diff.orphanFilms + preview.diff.orphanVersionedAssets;
              this.setPublishDialog({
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
              if (current()) this.setPublishDialog(null);
              throw error;
            }
            break;
          }
          case 'publishWeb': {
            this.session.message(
              'Préparation du premier niveau pour le Web… La compilation Godot peut prendre quelques minutes.',
            );
            const result = await this.api.publishWeb(project);
            if (current()) {
              this.session.message(
                result
                  ? `« ${result.title} » ${result.target === 'live' ? `est en ligne sur ${result.url}` : `est prêt sur le site local. ${result.path}`}\nJournal : ${result.logPath}`
                  : 'Publication Web annulée.',
              );
            }
            break;
          }
          case 'playLevel': {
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
          case 'build': {
            const label = action.target === 'windows' ? 'PC' : 'Android';
            this.session.message(
              `Export ${label} en cours… La campagne est synchronisée avant l’export.`,
            );
            const result = await this.api.build(project, action.target);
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
              const result = await this.api.deployAndroid(project, requestId);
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
    if (!dialogState || dialogState.status !== 'ready' || !dialogState.preview) return;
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
        phase: 'publish',
        message: 'Synchronisation de la campagne et préparation du build Google Play…',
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
          updatePresetVersion: dialogState.updatePresetVersion,
          pruneOrphans: dialogState.pruneOrphans,
        });
        if (!current()) return;
        this.setPlayStoreDialog({
          ...dialogState,
          project,
          status: 'success',
          phase: 'verify-bundle',
          message: `Bundle Google Play signé et vérifié (${result.versionName} · code ${result.versionCode}).`,
          result,
          error: undefined,
        });
        this.session.message(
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
