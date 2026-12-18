# Validation LUNARIA-TACTICS
Compiler et exécuter les tests du Studio. Dans une copie, comparer une analyse rapide et un calibrage tactique puis appliquer et annuler.

## Vérification du 17 décembre 2026

- `npm run build` réussi, contrôles TypeScript inclus. Avertissement de taille du paquet Vite.
- `npm test` sur Node 22.18.0, 1 385 réussites, 5 ignorés, aucun échec. Sept types de mission, réglages et verrous, classement, réponses universelles, échecs et délais. Un premier test de changement de cible a conduit à conserver les trois mesures de délai indépendamment de la préférence.
- `npm run test:e2e:built -- tests/e2e/level-calibration.spec.ts` réussi dans Electron avec Godot 4.7.2. Copie d’« Un passage pour tous », découverte du Radis, cible 4/5, retard de 6 s. Trois propositions, deux comparaisons tactiques, cibles non atteintes signalées. Application, annulation, retouche, arrêt, protection des réglages et fichier isolé inchangé.
- Comparaison supplémentaire via CalibrationRunner sur deux copies réduites de « Rose tient bon ». Tirage 41, mêmes observations qu’en appel direct du moteur. Contre l’attaque centrale, deux réponses gagnantes, richesse 3/5 et retard de 3 s confirmé. Sur les flancs, une réponse gagnante, richesse 2/5 et 9 s confirmées. Ces valeurs concernent ces essais isolés.

Les paramètres sont locaux. Aucun changement de format, de publication ou d’installation. Le joueur humain, le téléphone et les campagnes complètes à 12 tirages restent hors de ce contrôle.
