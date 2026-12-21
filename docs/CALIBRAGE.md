# Calibrer un combat dans Lunaria Studio

Ouvre **Niveaux**, choisis le niveau puis **Calibrage**. Pour lancer la première analyse, sélectionne le dossier `game` du projet Lunaria et Godot 4.7.2 si le Studio les demande. Le jeu doit contenir l’outil `tools/level_calibration.gd`.

## Choisir un niveau à essayer

Dans **Audit**, la rubrique **Simulations Godot** classe les niveaux présentant des défaites selon la proportion de victoires simulées. Les alertes sur les paramètres restent séparées. Dans le tableau des niveaux, **Dernière simulation Godot** présente la date, le nombre de tirages et les résultats des cinq stratégies communes. Les essais spécifiques à une plante et les sondes tactiques ne gonflent pas ce total. Chaque vague de défaite indique les allées des brèches enregistrées, lorsqu’elles existent. Un seul tirage donne une piste de test, sans garantir la difficulté ressentie par un joueur.

**Calibrage** ouvre le niveau concerné. **À mesurer** signale l’absence de lot complet exploitable dans l’historique local. **Mesure périmée** signale que les résultats enregistrés ne correspondent plus au combat ou au moteur. **Mesure à vérifier** signale que le Studio ne peut pas vérifier l’outil Godot. Consulter l’Audit ne lance aucune simulation. Ouvre le calibrage et utilise **Analyser** pour approfondir.

Un changement de titre conserve les résultats. Modifier les PV d’un ennemi présent dans les vagues ou appelé en renfort oblige à réévaluer le combat. La consultation retient la dernière mesure valide pour la configuration actuelle. Les essais interrompus ou incomplets ne sont pas utilisés.

## Vérifier la répartition des allées

Dans **Niveaux → Vagues & ennemis**, les groupes mobiles réglés sur **Aléatoire équilibré** partagent un tirage par vague, dans l’ordre des arrivées. Chaque série complète de cinq utilise chaque allée une fois. Deux séries consécutives ne se rejoignent jamais sur la même allée. Les allées imposées et les placements par case ou zone restent indépendants. En conquête, les arrivées prévues sur les allées conquises sont annulées sans redistribution.

**Autre tirage** change uniquement l’exemple affiché. Déplacer le curseur conserve cet exemple. Enregistrer le projet laisse le choix des allées au jeu. Les renforts déclenchés par un événement ont leur propre tirage par action. Pour évaluer les effets en combat, utilise **Analyser** avec plusieurs tirages. Les anciens résultats du moteur apparaissent comme périmés.

## Concevoir un combat

1. Vérifie le type de mission dans **Paramètres**. Les sept types ont des diagnostics spécifiques. Le premier niveau de défense du parcours est protégé par défaut car son tutoriel modifie la prise en main.
2. Choisis la difficulté cible. Le marqueur apparaît après une simulation exploitable. Une modification du combat retire le marqueur périmé et conserve ta cible.
3. Choisis une intention. **Libre** compare les rythmes. **Découverte** teste la plante choisie et son absence. **Anticipation** privilégie les ouvertures préparées. **Réaction** favorise les renforts décidés en cours de jeu. **Répit** recherche une issue favorable malgré une réaction tardive. La durée reste facultative.
4. Choisis les plantes et les ennemis. Les plantes autorisées modifient directement le brouillon, comme dans l’onglet des plantes. La sélection des ennemis prépare les propositions. Les espèces produites par des foyers, des boss ou des renforts sont signalées séparément.
5. Lance **Analyser** pour évaluer la configuration actuelle ou **Calibrer automatiquement** pour la comparer à trois variantes au maximum. Commence par un tirage, puis confirme les résultats sur plusieurs tirages. **Arrêter** interrompt la recherche.
6. Ouvre les détails de chaque proposition. **Jouer** utilise une copie temporaire de la proposition, avec les médias nécessaires. **Appliquer** modifie le brouillon en une opération annulable avec Ctrl+Z. **Écarter les propositions** laisse les vagues intactes. L’enregistrement et la publication restent séparés.

## Comprendre l’estimation

La **pression initiale** compte les arrivées programmées dans les 20 premières secondes de la première vague. Le pic par allée porte sur le début de chaque vague et exclut les allées aléatoires. Une arrivée peut être annulée en conquête. Avant simulation, la difficulté reste **À mesurer**. Les avertissements sur les concentrations d’ennemis aident à lire les vagues.

Après ouverture du calibrage, une modification du combat déclenche une simulation différée sur un tirage. Elle utilise les mêmes cinq stratégies principales que **Analyser**, sans les relectures tactiques coûteuses. L’ouverture simple cherche d’abord des combattants au contact. L’anticipation connaît les allées programmées. Les profils débutant et réactif surveillent les menaces à des rythmes différents. Le profil expérimenté peut utiliser la Pluie. En intention Découverte, une analyse explicite compare aussi les résultats avec et sans la plante choisie.

**Un tirage** donne une tendance provisoire. Choisis **3** ou **12** essais par stratégie et lance **Analyser** pour confirmer. Les tirages commencent à 41 et sont communs aux variantes. Le Studio recalcule le palier de chaque tirage et les compare au palier global. Un palier variable ou un tirage sans victoire invite à regarder le détail des stratégies. Un même palier sur trois tirages ne garantit ni trois combats différents ni un résultat identique avec des joueurs.

Le palier dépend des réussites des cinq stratégies et des indicateurs de mission. À partir du palier 1, le taux pondéré de défaites ajoute jusqu’à 4 points. Les poids sont respectivement 0,6 pour l’ouverture, 0,6 pour l’anticipation, 0,9 pour le débutant, 1,3 pour la réaction et 1,6 pour le profil expérimenté. Les indicateurs de mission ajustent ensuite ce total avant arrondi sur cinq paliers. Un profil expérimenté peut échouer là où un autre réussit. Compare alors les choix et le moment des actions. Pour l’escorte, surveille notamment la santé des pousses, le temps avec au moins une pousse sans allié devant elle et les captures. Une capture annule les prochaines arrivées de cette allée. Les aides du tutoriel et la durée des films sont exclues. Le simulateur n’utilise pas le Compost. Les tirs, déplacements, capacités, dégâts et gains sont calculés dans Godot.

Une victoire scriptée ne prédit pas la réussite d’un joueur humain. Si un essai principal atteint dix minutes, si une stratégie principale manque ou se répète dans un tirage, ou si aucune ne gagne sur l’ensemble des tirages, le palier reste **À vérifier**. Un échec général des stratégies testées ne démontre pas qu’un niveau est impossible. Les résultats des stratégies supplémentaires éclairent l’intention et ne changent pas à eux seuls le palier. Une cible non atteinte est signalée. Si les deux premières propositions ont des paliers mesurés tous deux trop faciles ou trop durs, la dernière recherche ajuste la pression dans l’autre sens.

## Calibrer les décisions tactiques

Dans **Niveaux → Calibrage**, règle la **Richesse tactique cible** entre 1 et 5 et le **Retard toléré** sur 3, 6 ou 9 secondes. Chaque réglage peut rester sur **Libre** pour observer les résultats sans imposer de cible. Pour une première comparaison, essaie **Réaction**, une richesse de 4 et un retard de 6 secondes sur un tirage. Confirme ensuite les résultats sur 3 ou 12 tirages.

**Analyser** évalue le niveau actuel. **Calibrer automatiquement** utilise aussi ces mesures pour modifier les propositions. Sur les vagues libres, le Studio peut concentrer les arrivées lorsque l’ouverture tient seule ou espacer les assauts si le renfort arrive trop tard. Selon la mission, il essaie également des attaques alternées au centre et sur les flancs et ajuste la réserve initiale si elle est libre. L’option **Ajuster aussi les graines entre les vagues libres** autorise une variation des primes de graines, désactivée par défaut. La dernière récompense et les Lunas restent intactes.

La difficulté est prioritaire. Le Studio retient jusqu’à deux variantes avec un palier mesuré pour les essais tactiques supplémentaires. À distance égale du palier, le Studio préfère une estimation stable à un palier variable. Les écarts aux objectifs tactiques, à la durée et à l’intention départagent ensuite les propositions. Une variante marquée **Tactique non évaluée** a uniquement passé les essais classiques. Aucun niveau n’est appliqué automatiquement.

### Lire le bilan

- **Choix décisifs** compte les situations où attendre mène à une défaite et où au moins un renfort sauve la vague. **Plusieurs solutions** indique combien de ces situations offrent au moins deux plans gagnants.
- **Retard toléré** donne le plus petit délai confirmé pour le renfort gagnant le moins cher, parmi les situations mesurées. Les comparaisons se font à 3, 6 et 9 secondes après la décision, jusqu’au premier échec. « ≥ 3 s » suivi d’un échec à 6 s situe la limite entre ces essais. Ouvre la vague pour consulter le détail.
- **Stratégie dominante observée** signale un même plan gagnant face à au moins deux répartitions visibles différentes dans les situations décisives, ou une ouverture qui suffit partout. Une combinaison non testée peut aussi fonctionner. Le rôle d’une plante dans une association ne prouve pas son utilité individuelle.
- **Richesse** est une estimation sur 5. À partir de 1, jusqu’à quatre points viennent des proportions de décisions décisives, de choix entre un renfort gagnant et un perdant, de solutions multiples et de décisions où changer de plan apporte un avantage vérifié. Le total est arrondi. Une stratégie dominante plafonne la note à 2. Sans situation gagnable mesurée, le Studio affiche **À vérifier**. Les comparaisons supplémentaires ne changent jamais le palier de difficulté.

### Ce que Godot rejoue

Le pilote d’ouverture simple pose jusqu’à cinq plantes. Godot mémorise le premier état avec une menace visible à partir de 8 secondes de vague, ou 4 en conquête, sur quatre vagues au maximum par tirage. Une vague qui passe seule ne demande aucun autre calcul. En cas d’échec, chaque plan repart de cet instantané, avec les mêmes graines, positions et tirage. Le moteur teste jusqu’à six plantes individuelles par tirage, en alternant les plantes des équipes plus grandes, puis des renforts au centre, sur les flancs ou sur l’allée la plus chargée. Les associations utilisent un combattant au contact et un tireur lorsqu’ils sont disponibles.

Un renfort inaccessible est indiqué comme indisponible. Une branche s’arrête à la fin de la vague ou après 120 secondes. Les limites de temps sont signalées et ne comptent pas comme des défaites. Le chemin tactique peut continuer après un sauvetage, avec le renfort viable le moins cher. Le résultat initial du profil reste inchangé. Les vagues très courtes, les assauts non atteints et les missions qui demandent d’autres réponses peuvent rester sans mesure. Les calculs supplémentaires peuvent prendre plusieurs minutes.

## Préserver le travail manuel

Une vague retouchée est protégée dans son ensemble. Le budget initial possède son propre verrou. Sous **Portée et verrous**, libère une vague pour autoriser de nouvelles propositions ou sélectionne une seule vague. Une vague dont le début ou la fin déclenche un événement reste protégée. Les réglages de mission spéciaux restent en place, sauf l’intervalle des renforts des foyers qui peut être ajusté pour un calibrage global.

La cible, l’intention, la plante à découvrir, la durée et les verrous restent dans le profil local du Studio par projet et niveau. Le catalogue publié ne reçoit que les paramètres de combat habituels. Les résultats complets des essais sont conservés dans le profil local du Studio, dans la limite de 64 séries. Au retour dans Calibrage, la simulation automatique recherche d’abord l’analyse compatible la plus approfondie. Les essais sont vérifiés avant réutilisation et le palier est recalculé. Une modification du brouillon compilé, même sur un autre niveau, ou un changement détecté de Godot ou des scripts invalide la correspondance. Les essais interrompus ne remplacent pas une série complète. Si le stockage local est indisponible, la simulation reste possible tant que le dossier de travail est accessible.

Les simulations approfondies peuvent prendre plusieurs minutes. **Arrêter** permet d’interrompre le calcul sans modifier le niveau.

## Contrôler tout le parcours

Après `npm run build`, la commande suivante lance les cinq stratégies principales sur chaque niveau jouable, dans l’ordre du parcours. Elle utilise un profil temporaire distinct et vérifie que la source reste identique. Elle ne modifie ni les données publiées ni les résultats du profil habituel.

```powershell
node scripts/check-campaign-calibration.mjs --project "C:\dev\Lunaria\HISTOIRE DE LUNARIA\Cinematiques studio\lunaria.game.json" --game "C:\dev\Lunaria\game" --godot "C:\Program Files\Godot\Godot_v4.7.2-stable_win64.exe" --trials 3
```

Le contrôle recalcule chaque tirage isolément, puis vérifie que changer la cible et inverser l’ordre des essais ne change pas le palier global. La colonne **Limites** compte les essais arrêtés après dix minutes de combat simulé. Le tiret indique un tirage sans palier exploitable. Les valeurs 1 à 5 vont de Découverte à Expert.

Pour une vérification ciblée, ajouter `--level 8` et remplacer `--trials 3` par `--trials 12`. Le numéro désigne la place dans le parcours. La variable d’environnement `GODOT_BIN` peut remplacer le paramètre `--godot`. Une campagne complète peut demander plusieurs dizaines de minutes.
