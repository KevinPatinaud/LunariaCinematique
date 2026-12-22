# Menu des plans
22 décembre 2026 · [Spécification](spec.md)

## Résumé
Réserver l’ouverture du menu ancré à la vignette au clic droit. Réutiliser les commandes de l’inspecteur, du bandeau et de la barre de lecture.

## Contexte technique
Studio c7b7e48 avec les coupures locales. Electron 44, React 19 et TypeScript. Le sélecteur de films emploie déjà les menus flottants natifs. La sélection du plan, les options de copie et les protections de suppression appartiennent à `src/renderer/App.tsx`.

## Constitution et structure
Le menu reste dans `src/renderer/cinematics/`. `CinematicWorkspace.tsx` fournit les commandes à `StoryboardStrip.tsx`. `storyboard.css` préserve le thème et le défilement. Les scénarios Electron emploient des profils isolés. Le code est en anglais et les libellés en français. Aucune nouvelle dépendance. Ce choix respecte les limites de `docs/ARCHITECTURE.md` et garde le travail local sur les coupures.

## Impact sur la publication et Godot
L’état d’ouverture est local à l’éditeur. Les opérations existantes gardent leur historique. Les schémas, les médias, les URL, la compilation du jeu et ses sauvegardes restent inchangés.

## Validation
Suivre [le parcours Electron](quickstart.md) pour contrôler les actions, le clavier et le défilement. Consigner les résultats dans `validation.md`.
