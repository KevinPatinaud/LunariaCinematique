# Contrat de campagne Studio → Godot

## Projet d’auteur

Le document `kind: lunaria-game-project`, schéma courant **4**, contient `balance`, `combat`, `presentation`, `logic`, `levels`, `cinematics`, `campaign` et `homeScreen` selon leurs contrats et options. `cinematics[]` conserve les films complets. Un document neuf n’a pas de niveau ; le seed fournit les catalogues globaux. Les champs retirés ne font plus partie du format courant ; aucune migration des anciennes sauvegardes joueur n’est requise.

Pour Lunaria, éditer `C:/dev/Lunaria/HISTOIRE DE LUNARIA/Cinematiques studio/lunaria.game.json` avec la bibliothèque source `C:/dev/Lunaria/LunariaArtLibrary`. Le JSON sous `game/content/design/` est compilé, pas le fichier principal de montage.

## Parcours et niveaux

`campaign.steps[]` contient des étapes `level` avec `levelId`, `cinematic` avec `cinematicId` et `skippable`, `plant_card` avec `plantId`, les jalons facultatifs et uniques `unlock_herbarium` et `unlock_travel_book` sans autre réglage, ou une unique borne `end` sans autre réglage. Les identifiants d’étapes sont stables et uniques. Les jalons `unlock_herbarium` et `unlock_travel_book` masquent respectivement L’herbier et le Carnet de voyage jusqu’à l’accomplissement des étapes jouables qui les précèdent, sans interrompre l’enchaînement des cinématiques et des niveaux ; absents ou placés au tout début, l’écran correspondant est accessible dès le lancement. Placés après `end`, seuls ces marqueurs sont conservés après la borne lors de la compilation afin de maintenir le verrouillage dans la version publiée. La borne `end` indique la fin actuelle de la partie jouable : les niveaux et cinématiques suivants restent dans le document Studio et sont exclus de la publication. Godot conserve le curseur sur cette borne et affiche le message de fin ; un callback ne peut pas la franchir. Sans borne, la dernière étape termine la campagne. `campaign.cinematics[]` associe la référence du parcours au `documentId` du film, son titre et son fichier publié. L’ordre du navigateur de films et ses catégories n’affectent pas cet ordre de jeu.

### Scinder un film dans la campagne

Dans **Cinématiques**, sélectionner un plan avant le dernier d’un film déjà placé dans le parcours. Choisir **Scinder après ce plan**, puis la fiche à intercaler ou **Aucune étape**. Si le film est utilisé plusieurs fois, choisir l’étape à scinder. Le bouton en forme de ciseaux entre deux vignettes sert à déplacer la coupure ou à réunir les parties. Les étapes intercalées restent alors après le film. Annuler rétablit l’état précédent. **Tout lire** conserve le montage intégral.

Dans **Campagne**, utiliser le bouton **+** pour ajouter une fiche ou une autre étape. Le glisser-déposer et Alt + flèche déplacent la fiche. **Retirer** supprime sa présentation explicite du parcours. Les deux parties doivent rester dans l’ordre et du même côté de la borne de publication. Les aperçus ne montrent que les plans de la partie concernée.

La première étape conserve son identifiant et porte `splitAfterShotId`, identifiant de son dernier plan inclus. La seconde porte `continuationOf`, identifiant de cette première étape, et le même `cinematicId`. Chaque occurrence a au plus une coupure. La campagne et le carnet utilisent un seul fichier de film. Les pistes qui traversent la coupure continuent en sourdine pendant la fiche. Le carnet rejoue le film entier une fois les deux parties atteintes et terminées.

La fiche est une étape confirmée par **En route !**. Passer le film laisse la fiche en place. Les présentations animées disponibles sont Noisetier, Lierre et Lavande. La présence d’une fiche dans le parcours publié remplace la présentation automatique à l’arrivée au combat pour cette plante. Les plantes autorisées en combat restent définies par le niveau.

### Niveaux et archives

Un niveau référence les espèces du catalogue, toutes disponibles via `allowedPlants`, sans composition d’équipe. Statistiques, capacités et profils sont partagés. `terrainImage`, vagues, objectif, primes de graines et événements sont propres au niveau. Une copie n’est pas automatiquement ajoutée au parcours ; une nouvelle création l’est. Le jeu déduit sa carte et sa progression du parcours publié et traite explicitement un parcours vide.

L’archivage retire les étapes du niveau ou de la cinématique et conserve le contenu dans le projet d’auteur. Le désarchivage le rend disponible dans **À placer**. Une cinématique archivée peut encore être déclenchée par un événement ou un comportement qui la référence dans la version publiée.

Les niveaux peuvent utiliser défense, plateau occupé, case protégée, conquête des allées, escorte des jeunes pousses ou foyers invasifs. Les coordonnées JSON sont indexées depuis zéro ; les contrôles du Studio sont affichés depuis un. Les champs historiques de croissance, difficulté, équipe et bonus ne sont pas à réintroduire dans un document courant.

Pour `objective.type: "escort"`, `objective.target` reste 0 (cible calculée). Le champ `escort` contient `laneCounts` (cinq entiers 0–20), `speed` (0,03–0,23 case/s), `maxHp` (1–6000), `departureInterval` (1–60 secondes) et `image` (PNG/WebP `library://`). Le total doit être positif. Le champ est réservé à ce mode ; l’image appartient à la fermeture de publication. La cible calculée vaut cinq captures : les arrivées des pousses restent informatives et ne contribuent pas à la progression. La cinquième capture déclenche immédiatement la victoire, même si des pousses sont encore en route ou attendent leur départ. Les acteurs de mission sont distincts des plantes de combat : ils ne bloquent pas leurs mouvements. Le format de sauvegarde 29 conserve des enregistrements bornés `escort_sprouts`, vérifiés contre la mission avant restauration ; les paramètres et l’image sont reconstruits depuis la campagne.

## Publication et références

Le champ facultatif `homeScreen` contient des libellés de continuation ainsi que le fond et les éléments de l’ancienne composition. La publication transmet les libellés à la Serre vivante et utilise un fond de jardin sans image et une liste d’éléments vide pour respecter le schéma courant. Le document d’auteur conserve la composition complète. Voir le [contrat des données d’accueil](ACCUEIL.md).

Le préflight résout les films atteignables par le parcours, les événements et comportements, valide schémas et références, puis examine fichiers et régions d’atlas. Les films inutilisés restent dans le document d’auteur. Le catalogue global conserve ses entrées d’auteur, y compris les ennemis archivés encore référencés.

La publication écrit les films sous `content/cinematics/studio/<id>.cinematic.json` et synchronise leur fermeture de médias dans `LunariaArtLibrary/` à leurs chemins canoniques. `content/design/game_content.json` est remplacé atomiquement en dernier (avec copie `.bak`). Le profil joueur conserve le chemin stable `user://lunaria_profile.json`. Le jeu réassocie la progression aux identifiants des niveaux et étapes ; un combat suspendu incompatible doit être recommencé. Le format courant et ses validations sont définis dans le dépôt jeu par `game/domain/serialization/save_schema.gd` et `game/domain/serialization/profile_archive.gd`.

Si un média ou un film a changé dans le Studio, la publication le remplace atomiquement à son chemin canonique (avec sauvegarde temporaire et retour arrière complet en cas d’erreur avant validation de `game_content.json`). Après commit réussi, les anciens fichiers orphelins gérés par le Studio (`content/cinematics/studio/*.cinematic.json` et héritages `LunariaArtLibrary/studio_versions/`) ainsi que leurs `.import` associés peuvent être nettoyés automatiquement. Les noms, références et fichiers du projet de travail restent inchangés. Ce mécanisme s’applique aussi à « Jouer ce niveau » (dans une copie isolée) et aux exports. La synchronisation des schémas/modules est séparée de cette publication.

Voir le [guide](GUIDE_V1_10.md), le [format cinématique](FORMAT.md), la [présentation](ARCHITECTURE_V1_10.md) et l’[intégration Godot](INTEGRATION_GODOT.md). Les tests de campagne réelle sont distincts des fixtures historiques à 40 niveaux.
