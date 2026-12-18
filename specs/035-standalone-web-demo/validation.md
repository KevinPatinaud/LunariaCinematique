# Validation du 17 décembre 2026

Initiative `standalone-web-demo` · [Critères](spec.md)

## US1 · Studio

- La commande Web a été retirée de la livraison, du pont Electron et du processus principal. La recherche dans les sources et les répertoires compilés du processus principal et du preload ne retrouve aucun point d’entrée de publication de la démo.
- `npm test` a exécuté 1 401 cas, dont 1 396 réussis et 5 ignorés. Aucun échec.
- `npm run build` a réussi, y compris les deux vérifications TypeScript. Vite signale la taille du fichier JavaScript principal du Studio.
- `npm run test:e2e:built -- tests/e2e/web-publication.spec.ts` a réussi sur un profil isolé contenant un ancien réglage Web. Le premier essai a dépassé 60 secondes. Le second s’est terminé sans changer le scénario ni son délai. Les boutons de campagne, PC et Android restent visibles. Aucune commande Web dans le menu ou l’interface de la fenêtre.
- Aucune synchronisation du contrat, publication de campagne, construction d’un installateur ou installation Android.

## US2 · LunariaWebsite

- Reconstruction par `node tools/build-godot-demo.mjs ../bundle` dans une copie isolée sans Studio ni dépôt Android à proximité. Godot 4.7.2 a exécuté les imports, le démarrage, le contrôle du simulateur sur 450 pas, la pause, la reprise, les deux résultats simulés, le rejeu et l’export.
- Les données de combat préparées sont identiques à celles du paquet du 16 novembre. Seuls changent les identifiants et titres du projet et de la mission, ainsi que l’enveloppe du parcours sans film. L’index du paquet confirme le catalogue autonome, l’absence de l’ancien identifiant, les 800 graines et les vagues de 5, 10 et 15 adversaires.
- Le constructeur rejette `LUNARIA_GAME_SOURCE` et le vérificateur a refusé le véritable ancien paquet. Installation locale avec conservation de la version précédente. Vérification des neuf fichiers du manifeste, dont `index.pck` de 17 396 112 octets, empreinte SHA-256 `31538812c9f06f6c8522d68c5b15516cd6af547efe3af91fe5d3993d3035c43a`.
- `npm run check` a réussi avec 89 tests du site. Le code de la démo et ses ressources sont hors du répertoire public. L’adresse `/demo/` reste inchangée. Aucun lien ajouté, aucun changement des modales, du jeu Android ou des médias originaux.
- `npm run build` a pré-rendu 60 pages et validé les 64 fichiers attendus. Le titre et la description de la démo générée ne font plus référence au premier niveau. L’empreinte du paquet servi sur le port 5189 correspond au nouvel export après reconstruction.
- `node tools/godot-gameplay-smoke.mjs http://127.0.0.1:5189 work/standalone-web-validation` a gagné une partie du début à la fin par commandes réelles dans le navigateur, puis rejoué et quitté. Le rapport ne signale aucune erreur. Pause, son, pluie, agrandissement et retour dans la serre vérifiés.
- `node tools/demo-page-smoke.mjs http://127.0.0.1:5189` a validé le chargement à la demande, le repli vidéo, le délai de blocage, les erreurs, le rejeu et les résultats simulés.
- `node tools/godot-mobile-smoke.mjs http://127.0.0.1:5189 work/standalone-web-mobile` a vérifié la rotation, le placement tactile, la pause, la sortie et le plein écran en émulation Chrome 375 × 667 et 667 × 375. Aucun essai sur téléphone physique.

## Portée

Les critères 5, 7, 8, 9 et 10 de la référence immersive ont été contrôlés pour la démo. Les autres scènes gardent leur fonctionnement. Le scénario de novembre est maintenu indépendamment des évolutions du jeu. Aucun déploiement distant.
