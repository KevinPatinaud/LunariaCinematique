# Vérifications du 22 décembre 2026

## Correction du déclenchement

- Le clic droit est désormais la seule commande d’ouverture. Le clic gauche, Entrée et Espace sélectionnent le plan sans ouvrir le menu. Le test vérifie aussi la fermeture au clic gauche et le passage direct d’une vignette à l’autre au clic droit.
- La compilation de l’interface par Vite et le scénario Electron `tests/e2e/shot-actions.spec.ts` ont réussi dans le dépôt. Le contrôle TypeScript et un essai du clic droit sur une copie de « 07 - Sous nos pas » ont réussi dans la copie de travail.
- Les scénarios de déplacement, de navigation et de lecture depuis un plan ont réussi. Deux essais de copie entre plans ont dépassé le délai de fermeture après l’écriture du fichier de test. Le scénario `character-copy.spec.ts` vérifie maintenant que le menu reste fermé au clic gauche et attend le retour de l’éditeur à l’état enregistré et disponible. Son nouvel essai a réussi.

## Vérifications initiales du menu

- `npm run build` a réussi dans le dépôt Studio, contrôle TypeScript inclus. Vite signale la taille du fichier JavaScript principal.
- `npm test` a réussi dans une copie de travail isolée. 1 436 tests réussis, aucun échec et cinq contrôles de liens symboliques ignorés sous Windows.
- `npm run test:e2e:built` a réussi sur les 11 scénarios retenus dans shot-actions, shot-order, storyboard-navigation, character-copy, cinematic-timing, inspector-selection, campaign et studio. Les choix du dialogue natif de confirmation sont simulés. Le scénario vérifie le plan unique, le changement de cible, la copie des dialogues, la suppression refusée puis confirmée, l’annulation, la lecture, le clavier et le glisser-déposer.
- Les premières captures ont montré un recouvrement des commandes de déplacement. Après correction de l’ancrage, les captures Electron à 1 000 × 800 et 1 462 × 900 montrent le menu au-dessus des commandes du bandeau. Le scénario vérifie sa position.
- Essai complémentaire à 1 640 × 1 010 sur une copie du projet d’auteur et des médias référencés par « 07 - Sous nos pas ». Le film seul ne suffisait pas à reconstituer les animations de marche. Avec le catalogue du projet complet, ouverture sur le plan 03, fermeture, réouverture, copie en 04 puis annulation réussies. Les contenus du fichier temporaire et du fichier d’auteur après l’essai sont identiques à leur état initial.
- Le périmètre se limite au Studio. Aucune publication, modification de média ou migration. Aucun essai Android.
