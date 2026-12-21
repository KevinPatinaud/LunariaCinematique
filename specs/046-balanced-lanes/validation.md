# Validation de l’aperçu des allées

21 décembre 2026 · LUNARIA-BALANCED-LANES

## Contrôles sur PC

- `npm run build` réussi, y compris les deux vérifications TypeScript. Vite signale la taille du fichier JavaScript principal.
- `npm test` a validé 1 429 tests, sans échec. Les cinq tests ignorés sur cette machine Windows concernent les liens symboliques.
- `tests/balanced-lanes.test.ts` couvre les groupes intercalés, l’ordre à temps égal, les placements, les séries incomplètes, la stabilité de l’aperçu, le changement d’une arrivée isolée et la rafale de vingt.
- Trois scénarios Electron réussis sur la version compilée. Vérification du bouton **Autre tirage**, de la stabilité au déplacement du curseur, de l’enregistrement de la valeur -1 et de l’absence de champ d’aperçu dans le projet. Contrôle du mode Avancée et des zones de Plaque. Le test filtre les seuls marqueurs d’exemple, car le niveau de test contient également des arrivées imposées.

## Contrat et limites

Le Studio illustre la règle de répartition et Godot choisit le tirage du combat. Le générateur d’exemple est local à l’aperçu. Le format publié, le schéma et le projet auteur sont inchangés. La signature des simulations tient déjà compte des scripts Godot du domaine. Les mesures de la comparaison ont été produites sur des copies isolées, hors de l’historique de travail du Studio.

Sur les 11 niveaux testés, le pilote réactif gagne 35 combats sur 48 contre 29 précédemment. Pour les autres profils et les limites, consulter `specs/042-balanced-lanes/validation.md` dans le dépôt du jeu. Aucun envoi ni publication.
