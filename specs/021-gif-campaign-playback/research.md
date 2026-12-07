# Décisions

Le GIF de production comporte un premier cadre complet suivi de petits rectangles. Un décodeur GDScript borné et indépendant des compilations natives lit ces données et expose une texture réutilisable. La lecture, le fondu et la pause s’appuient sur les temps déjà calculés par le lecteur. Les dimensions, les rôles et les durées restent cohérents avec l’éditeur.

Godot exporte le GIF comme ressource brute explicitement incluse. L’optimiseur le conserve comme média sans recompression. La campagne compilée est contrôlée avec son JSON et ses médias réels. Les vérifications remontent séparément les résultats de l’export et de l’appareil.
