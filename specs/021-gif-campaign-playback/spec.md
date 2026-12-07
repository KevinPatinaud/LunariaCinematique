# Décors GIF dans la campagne

**Initiative commune** Lunaria GIF campagne, 5 décembre 2026.

Dans le jeu, la cinématique « 10 » arrive à l’étape 20 de la campagne actuelle. Le plan 04 doit remplir le cadre 20:9 et montrer la fenêtre vide, l’apparition de la pousse, puis la fenêtre vide. Le jeu suit les 3,56 s du plan et conserve les commandes de lecture. L’auteur publie le GIF directement et la campagne embarque ce fichier.

- FR-001. Le Studio publie un GIF en tant que décor de plan et signale un média invalide ou un lecteur cible antérieur.
- FR-002. Godot lit les palettes, la transparence et les changements par rectangle encodés dans le fichier, avec les délais et répétitions du GIF. Le cadrage, la pause, le redémarrage et le fondu suivent le plan.
- FR-003. Les exports embarquent les octets du GIF. L’optimisation conserve ce média dans la fermeture des ressources de la campagne.
- FR-004. La vérification inclut un GIF de test et le plan publié de la campagne. Toute disponibilité d’un appareil Android est vérifiée séparément.

Critères de réussite. Publication de l’étape 20, ouverture du vrai film avec le lecteur du jeu, pixels différents pendant l’apparition et identiques entre l’ouverture et le retour à la fenêtre vide, champ 20:9 rempli, pause et reprise fiables. Le GIF conserve son empreinte dans l’export.
