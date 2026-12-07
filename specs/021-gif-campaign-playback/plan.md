# Plan — Lecture des GIF de la campagne

Le Studio possède la source de l’addon sous `godot/addons/lunaria_cinematics/`. Ajouter le décodage GIF au rendu Godot et synchroniser le lecteur. Le décodeur compose les images au fur et à mesure. Le plan courant et le suivant conservent une surface d’affichage et une copie de la première image pour les répétitions. Les autres images restent compressées. Le plan suivant prépare son premier rendu en arrière-plan. Le temps vient du lecteur existant. Les formats d’acteur et de bulle restent ceux du contrat courant.

Valider le GIF et la présence du lecteur cible au préflight. Publier le média original et l’inclure dans les filtres et les contrôles d’export. Vérifier le format et les commandes avec des fixtures isolées, puis vérifier le vrai plan 04 et son inclusion dans le paquet. Les références et le contrôle de synchronisation figurent dans `docs/CONTRAT_STUDIO_GODOT.md`.
