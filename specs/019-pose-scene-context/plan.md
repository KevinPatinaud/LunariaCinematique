# Plan d’implémentation

## Rendu et interface

Dans `src/renderer/App.tsx`, capturer les données du plan associé au personnage à l’ouverture. Réutiliser `src/renderer/exportJpg.tsx` avec la composition visuelle du plan. `src/renderer/images/PoseGenerationDialog.tsx` déclenche le rendu depuis la case, présente le fichier exact qui sera transmis et suspend l’envoi le temps du rendu.

## Tâche et fournisseurs

Passer le JPG facultatif par le canal de démarrage de pose existant. Valider le JPG côté Electron. Le stocker à part dans le dossier de la tâche avec son empreinte et l’exposer à l’interface via le protocole d’aperçu existant. Au moment d’une correction ou d’une relance, reprendre ce fichier. Décrire dans la consigne le rôle de chaque image selon l’ordre réel des références, via le routage existant des fournisseurs. Garder la validation de la transparence et la chaîne de publication existantes.

## Vérification

Couvrir la sélection, la désactivation, le transport de l’aperçu, la correction, la relance et le redémarrage avec les tests Node et Electron existants. Employer des profils et des fichiers de test isolés.
