# Vérification des exports et de l’Audit
21 décembre 2026 · Studio Windows · Profils et projets d’essai isolés.

## Point 3 · Comparaison et publication
- **Publier → Comparer au jeu local** lit le brouillon en mémoire. Aucun enregistrement ni export lors de la comparaison. L’action de publication ou de construction enregistre d’abord le fichier de travail.
- Essai de la comparaison puis de l’aperçu Android sur une copie de la campagne avec la bibliothèque et le jeu en lecture. Les commandes d’écriture dans le jeu ont été neutralisées dans ce profil de vérification. « 03 - Les adieux de Tilleul » passe de 13 à 14 plans avec l’ajout du plan 10. Un média est ajouté, 391 sont inchangés. Les 11 autres films et le catalogue sont inchangés. L’annulation conserve le jeu cible.
- Les essais sur dossiers Godot temporaires couvrent la modification externe du catalogue après l’aperçu, le refus avant écriture, l’annulation de l’export PC, la validation puis la génération Android sur un jeu à jour sans seconde confirmation ni réécriture du catalogue. Ils couvrent aussi le téléphone absent, non autorisé, choisi ou annulé et la récupération d’une ressource manquante.
- Le test d’un niveau reste isolé. Les écrans Google Play conservent les choix de diffusion et le statut d’un envoi antérieur.

## Point 4 · Résultats Godot
Le simulateur Godot 4.7.2 a exécuté les cinq stratégies communes sur le tirage 41 pour deux niveaux. Le tableau a retrouvé les valeurs après réouverture et le bouton Calibrage a ouvert le niveau sélectionné.

| Niveau | Victoires | Défaites |
| --- | --- | --- |
| 02 · La force des racines | 5 / 5 | Aucune malgré le pic de PV détecté |
| 07 · L’embuscade de Plaque | 0 / 5 | 3 à la vague 1, allées 1, 5 et 3. 2 à la vague 3, allées 1 et 3. |

Il s’agit d’un tirage exploratoire, sans estimation du taux de victoire des joueurs. Le changement de titre a conservé les deux mesures. La modification des PV d’un ennemi utilisé a périmé la mesure concernée. Les tests couvrent aussi les renforts indirects, les cycles, l’ordre des plantes, le moteur, les échantillons incomplets et les entrées de cache altérées.

Le cache est local au profil de l’application. Les mesures d’essai restent dans un profil temporaire. Une configuration sans échantillon valide du nouveau format apparaît « À mesurer ». Les catalogues communs de combat et de présentation restent inclus par prudence dans la comparaison.

## Commandes et résultats
- `npm run build` réussi avec contrôles TypeScript. Vite avertit de la taille du fichier JavaScript principal. Le dernier ajustement de largeur des cellules a été recompilé avec Vite et revu dans Electron.
- `npm test` a donné 1 420 réussites et 5 tests de liens symboliques ignorés sous Windows. Après ajout de la commande de comparaison, une nouvelle exécution ciblée avec `node --test --test-concurrency=1` sur les suites compilées project-delivery, campaign-authoring et level-calibration a donné 112 réussites et 2 tests ignorés. Ces nombres ne s’additionnent pas.
- `npm run test:e2e:built` sur les suites android-deployment, animation-sheet-replacement, balance-audit, campaign, level-calibration, levels et missing-asset-recovery. Premier passage de 37 scénarios avec 32 réussites. Trois scénarios attendaient encore l’ancien enchaînement des confirmations. Le calibrage a dépassé le délai de 470 secondes et une ouverture d’Electron a dépassé le délai pendant une recompilation.
- Après mise à jour des attentes, 12 scénarios ciblés sur une copie de la compilation ont réussi, dont les parcours Android, le jeu déjà à jour et l’ouverture de l’éditeur. Le scénario complet de calibrage automatique a aussi réussi sur cette copie avec un délai de test élargi, calcul de trois variantes et annulation de l’application d’une proposition. Chacun des 37 scénarios a donc réussi au moins une fois. Les délais de l’application sont inchangés.
- Les tests Electron ont simulé la génération des exécutables, l’installation et la distribution Google Play. Aucune diffusion, aucune installation sur un téléphone, aucune synchronisation du jeu de travail. Les simulations de combat ont utilisé le véritable moteur Godot.
- L’archivage de plantes a évolué en parallèle dans le projet d’auteur. Les changements externes ont été conservés. Un dernier essai sur une copie de cette version a retrouvé les deux écarts, affiché les deux mesures puis ouvert le calibrage du niveau 7. Le fichier d’auteur et le catalogue Godot sont restés identiques avant et après cet essai. Les commandes de modification du jeu étaient neutralisées dans ce profil.
