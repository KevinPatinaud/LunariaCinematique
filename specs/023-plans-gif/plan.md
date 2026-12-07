# Plan d’implémentation

L’éditeur affiche une carte Plan GIF dans ses modèles. Le Studio réutilise l’import de bibliothèque, l’analyse des délais et l’insertion de plan. Le sélecteur propose les GIF de décor et le sélecteur natif filtre les fichiers GIF.

Le processus principal réutilise la file des tâches IA et le fournisseur Codex du Studio. Le canevas envoyé au générateur contient la première image et les marges à compléter. Le codec GIF compose les images source sur les mêmes marges et vérifie le rapport, les délais et la boucle. Le fichier candidat est temporaire jusqu’à la validation et la copie se fait sous un nom distinct. Le lecteur Godot consomme le même contrat avec une référence bibliothèque vers un GIF brut. Aucun changement de schéma partagé.

Tester l’import direct, les fichiers de la bibliothèque, l’adaptation via un résultat IA de test, la durée, la réouverture et le parcours de lecture Electron. Vérifier la lisibilité par le pipeline Godot en campagne.
