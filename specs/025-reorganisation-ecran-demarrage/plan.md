# Plan de réorganisation

- Réorganiser `StartupScreenEditor.tsx` et ses styles autour d’un aperçu daté et de réglages groupés. Conserver la date pendant le rechargement du brouillon géré avec `GameEditor.tsx`.
- Donner à `ImagePicker.tsx` une présentation facultative pour les champs compacts. Réutiliser la bibliothèque, l’import et les tâches existantes.
- Utiliser le validateur et la résolution de date existants pour afficher le calendrier appliqué si le brouillon est invalide. Les références enregistrées continuent de suivre `src/shared/game/startupScreen.ts`.
- Contrôler le build et le parcours Electron avec un profil isolé. Vérifier la lisibilité et le défilement dans deux largeurs de fenêtre.
