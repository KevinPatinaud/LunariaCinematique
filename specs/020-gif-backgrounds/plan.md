# Déroulement de l’intégration des décors GIF

Le Studio accepte le GIF uniquement comme décor de plan. La bibliothèque et le JSON d’auteur conservent le fichier original. Le composant de scène lit les images selon l’horloge du plan et réutilise le cadrage de scène. Le rendu repose sur le décodeur d’images de Chromium et un canevas. Un relevé des délais GIF permet de choisir l’image courante sans prédécoder le plan entier.

Le processus Electron expose les octets via le protocole de bibliothèque existant. L’export JPG transmet la première image à la composition existante. La publication refuse un GIF pour un plan inclus dans la campagne. Aucune mise à jour des formats publiés, des médias Godot ou des sauvegardes joueur. Voir `docs/CONTRAT_STUDIO_GODOT.md`.

Ouvrir et vérifier le projet d’auteur après les tests isolés. N’éditer que la cinématique « 10 » et la séquence créée pour son ancien montage. Vérifier `npm test`, `npm run build` et les scénarios Electron GIF, lecture et JPG.
