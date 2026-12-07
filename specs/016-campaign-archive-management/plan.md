# Plan d’implémentation

[Spécification](spec.md)

| Étape | Source | Vérification |
| --- | --- | --- |
| Utilitaires d’archives partagés | `src/shared/game/contentArchives.ts`, `src/shared/projectSession.ts` | Tests Node (`tests/campaign-authoring.test.ts`) |
| Actions directes dans Campagne | `src/renderer/game/CampaignEditor.tsx`, `CampaignReserve.tsx`, `campaignEditor.css` | Scénarios Electron (`tests/e2e/levels-campaign.spec.ts`, `campaign.spec.ts`) |
| Gestionnaire centralisé des archives | `src/renderer/game/CampaignArchivesDialog.tsx`, `campaignArchivesDialog.css`, `GameEditor.tsx`, `App.tsx` | Scénarios Electron + captures 1 462 × 900 et 1 000 × 680 |
| Retrait des étapes à l’archivage et à la lecture du document | `src/shared/game/campaign.ts`, `contentArchives.ts`, `validation.ts` | Vérifier la sauvegarde d’un parcours vide, les références de combat et la prochaine publication sur données isolées |
| Volet repliable dans À placer | `src/renderer/game/CampaignReserve.tsx`, `CampaignEditor.tsx`, `LevelPlacement.tsx` | Vérifier l’archivage, la réouverture, le désarchivage et le placement manuel dans Electron |
| Volets repliables dans les listes de sélection | `src/renderer/cinematics/FilmSwitcher.tsx`, `src/renderer/game/LevelsWorkspace.tsx`, `src/renderer/components/ContentArchive.tsx` | Vérifier l’ouverture et la sélection à la souris et au clavier, le changement de film et les filtres de niveaux dans Electron |
