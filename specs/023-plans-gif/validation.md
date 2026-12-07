# Validation des plans GIF

- Compilation complète du Studio et contrôle des types réussis. La compilation Vite signale la taille du module principal comme auparavant.
- Tests Node du Studio. 1 358 réussites, 5 essais ignorés, 0 échec.
- Electron. Les trois scénarios d’adaptation des décors fixes passent. Les deux scénarios GIF couvrent l’import existant, le contrôle du 20:9 d’un GIF de bibliothèque, l’import local, l’extension via un résultat de génération de test, la comparaison, la validation séparée et l’original intact. Le nouveau plan est enregistré, rouvert et lu jusqu’au plan suivant.
- Godot 4.7.2. Les 11 scénarios de la suite cinématiques passent. Une sonde isolée charge aussi le GIF 20:9 produit par le nouveau codec et vérifie l’animation, la boucle et les pixels d’une marge.
- Une copie centrée du wagon a été recomposée à partir de marges de référence. Le résultat mesure 1 760 × 792 px, avec 50 images, un cycle de 3,56 s et une boucle infinie.
- La génération a été simulée dans l’essai du Studio. La qualité des raccords d’une proposition réelle se contrôle dans l’aperçu animé, en particulier quand des éléments bougent aux bords.
