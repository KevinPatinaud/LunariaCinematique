import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ProjectSession } from '../../shared/projectSession.js';
import { gameAPI } from './bridge.js';
import { ProjectDelivery } from './ProjectDelivery.js';

export function useProjectDelivery(session: ProjectSession, beforeDeliver?: () => void) {
  const beforeDeliverRef = useRef(beforeDeliver);
  beforeDeliverRef.current = beforeDeliver;
  const [delivery] = useState(
    () => new ProjectDelivery(session, gameAPI, () => beforeDeliverRef.current?.()),
  );
  useEffect(() => delivery.connect(), [delivery]);
  const androidDeployment = useSyncExternalStore(delivery.subscribe, delivery.getSnapshot);
  const publishDialog = useSyncExternalStore(delivery.subscribe, delivery.getPublishSnapshot);
  const playStoreDialog = useSyncExternalStore(delivery.subscribe, delivery.getPlayStoreSnapshot);
  return {
    execute: delivery.execute,
    dismiss: delivery.dismiss,
    androidDeployment,
    publishDialog,
    confirmPublish: delivery.confirmPublish,
    changePublishGameRoot: delivery.changePublishGameRoot,
    setPublishOption: delivery.setPublishOption,
    closePublishDialog: delivery.closePublishDialog,
    playStoreDialog,
    setPlayStoreField: delivery.setPlayStoreField,
    importPlayAccount: delivery.importPlayAccount,
    confirmPlayStoreRelease: delivery.confirmPlayStoreRelease,
    closePlayStoreDialog: delivery.closePlayStoreDialog,
    revealPlayStoreArtifact: delivery.revealPlayStoreArtifact,
    openPlayConsole: delivery.openPlayConsole,
  };
}
