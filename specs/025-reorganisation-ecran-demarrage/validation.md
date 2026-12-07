# Validation du 6 décembre 2026

- `npm run build` réussi, contrôle TypeScript inclus. Vite signale la taille du fichier JavaScript principal après minification.
- `npm test` terminé avec 1 358 tests réussis, 5 ignorés et aucun échec.
- `npm run test:e2e:built -- tests/e2e/startup-screen.spec.ts tests/e2e/presentation-usages.spec.ts` réussi. Le parcours vérifie l’aperçu 20:9, les dates inclusives, les erreurs locales, l’annulation, la conservation de la date après application et les références enregistrées.
- Electron a vérifié la sélection en bibliothèque, l’import WebP et la validation d’une variante dans Tâches IA avec un résultat de génération de test.
- La fenêtre de 800 px affiche les réglages sous l’aperçu. Le scénario vérifie le défilement jusqu’aux commandes de la période.
- La convergence retrouve les trois exigences et les deux critères de réception dans l’éditeur et les assertions Electron.
- Captures inspectées à 1 536 et 800 px dans Electron avec une copie du projet Lunaria et l’illustration de la bibliothèque réelle.
