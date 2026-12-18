# Validation du 17 décembre 2026

- `npm run typecheck` et `npm run build` réussis. Avertissement de taille du fichier JavaScript généré par Vite.
- 31 tests ciblés réussis pour le client Google, la construction et le parcours de livraison.
- `npm test` a d’abord révélé une erreur de type dans la simulation, corrigée. Lors de la relance, des fichiers générés de dist-tests ont disparu en cours de suite (ENOENT). Recompilation isolée avec `tsc -p tsconfig.tests.json --outDir work/play-production-tests-034`, puis `node --test --test-concurrency=5` sur les 75 fichiers compilés. Bilan de 1 396 réussites, 5 ignorés et aucun échec. Journal local dans work/play-publisher-isolated.log.
- `npm run test:e2e:built -- tests/e2e/levels.spec.ts -g "Play Store release" --output work/play-production-playwright --reporter=list --timeout 150000` réussi. Contrôle visuel de la fenêtre Electron, choix local par défaut, import simulé, soumission simulée avec notes, remise à zéro. Projet de test et profil isolés.
- Chiffrement puis déchiffrement natifs via safeStorage dans Electron avec un profil temporaire Windows et une clé RSA factice. La copie stockée est relue par une seconde instance du service.
- Essai en lecture seule sur le bundle local 7.2.4 (21) de com.savelunaria.game. Les 108 598 838 octets correspondent au rapport et à l’empreinte SHA-256. Le transport substitué en mémoire a compté un transfert et une soumission. Aucun accès réseau lors de cet essai.

Aucun compte réel configuré pour ce contrôle, aucune livraison effective, aucune modification de la Play Console, aucun export réel du jeu et aucun test Android. Les droits du compte, les éventuels prérequis de première publication, la publication gérée et l’acceptation effective par Google restent à vérifier à la première utilisation autorisée.
