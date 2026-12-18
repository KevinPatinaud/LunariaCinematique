# Retrait des deux plantes
## Summary
Initiative retire-plants-20261217 · [Spécification](spec.md). Les contrats sont définis dans le Studio. Voir docs/CONTRAT_STUDIO_GODOT.md.
## Technical Context
Godot 4.7.2 et Studio Electron TypeScript. Départs aef30bb et 681bdf1 avec modifications locales.
## Constitution Check
Les données viennent de l’auteur, le Studio définit les schémas et le moteur lit le catalogue compilé. Aucun déplacement de média. Code en anglais et affichage en français. Aucune modification du site ni migration de sauvegarde.
## Project Structure
src/shared/game/ et src/shared/presentation/ pour les modèles et les règles.
## Impact Studio → publication → Godot
Générer le schéma et les modules depuis les sources du Studio. Transférer uniquement les différences de cette initiative. Recompiler localement et tester le lecteur du jeu.
## Validation
[Guide](quickstart.md) et [résultats](validation.md).