# Validation du 6 décembre 2026

- `npm run build` réussi sur les dernières sources. Vite signale la taille du fichier JavaScript principal.
- `npm test` réussi avec 1 358 tests passés et 5 ignorés. Le test de publication des images de démarrage a réussi sur des données isolées.
- La campagne Electron `startup-screen.spec.ts`, `background-correction.spec.ts` et `image-tasks.spec.ts` a réussi ses 8 scénarios. Le scénario de démarrage a ensuite été rejoué sur la compilation finale avec un projet jamais enregistré.
- L’essai Electron couvre la conservation de l’original, le choix d’une autre image, la sélection directe d’un 20:9, l’import d’un WebP 1774 × 887, la vérification du canevas et le PNG final de 2000 × 900. Le résultat est affecté à la bonne période après un changement de section et le projet enregistre la nouvelle référence.
- Le fournisseur IA est simulé dans les essais Electron. La vérification porte sur le parcours Studio et le format du fichier utilisé.
