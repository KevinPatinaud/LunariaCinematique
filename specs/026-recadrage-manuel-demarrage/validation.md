# Validation du 6 décembre 2026

- `npm run build` réussi, contrôle TypeScript inclus. Vite signale la taille du fichier JavaScript principal après minification.
- La suite `npm test` a terminé avec 1 360 réussites, 5 tests ignorés et aucun échec. Les deux tests ciblés de géométrie et d’export ont également réussi après le dernier ajustement.
- Pour l’image de 1 774 × 887 px, le cadre central mesure 1 760 × 792 px. Les essais de géométrie couvrent les images portrait et paysage, les rotations de 90° et le redressement jusqu’à 15°.
- Le contrôle de pixels compare le PNG à la zone exacte indiquée dans l’éditeur. Un essai JPEG vérifie aussi l’orientation EXIF et le redressement. Les octets de l’original sont comparés avant et après. Les coordonnées invalides et la sélection périmée sont rejetées.
- Le scénario Electron utilise un profil et une bibliothèque isolés. Il vérifie l’annulation sans export, le déplacement au clavier, le redimensionnement à la souris, l’historique des réglages, les champs en pixels, la création du PNG, le rafraîchissement de la bibliothèque et l’enregistrement des deux emplacements. Le parcours d’adaptation IA utilise un résultat de test.
- `npm run test:e2e:built -- tests/e2e/startup-screen.spec.ts tests/e2e/presentation-usages.spec.ts` réussi sur le build final.
- L’inspection visuelle dans Electron à 1 536 × 900 px a utilisé une copie de l’illustration d’origine de la capture. L’éditeur présente le cadre, les poignées, la grille et le résultat côte à côte.
- La convergence retrouve les quatre exigences et les deux critères de réception dans les sources et les vérifications.
