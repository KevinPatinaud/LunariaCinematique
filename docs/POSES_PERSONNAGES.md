# Générer une pose de personnage

Dans une cinématique, sélectionne un seul personnage puis clique sur **Générer une pose avec Codex** dans ses propriétés.

1. Vérifie l’**Image de référence**. Elle guide la posture et reprend par défaut l’image actuellement sélectionnée dans le plan. Tu peux aussi choisir une autre image ou en importer une. Le Studio joint automatiquement le **Master du personnage** pour guider son apparence. S’il ne trouve pas un Master unique, choisis l’image officielle dans **Choisir le Master** pour activer la génération.
2. Dans **Décris la pose souhaitée**, décris posture, expression et regard, par exemple « Radis tend la main vers le personnage à sa droite ». Pour guider le regard, les appuis ou les interactions avec les éléments du plan, coche **Tenir compte du plan actuel** et vérifie la miniature. L’option est décochée à l’ouverture.
3. Choisis le **Modèle Codex** ou le choix automatique, puis **Générer la pose**. Cette préférence est mémorisée séparément des décors et terrains. Codex utilise la connexion locale existante et son outil natif de génération d’images ; le modèle de session choisi est distinct du moteur d’image natif.
4. Compare l’image de référence et la proposition sur le damier de transparence. Vérifie l’identité, le stade, les membres et la silhouette complète. Pour affiner le résultat, saisis la correction sous la proposition, par exemple « Remonte un peu le regard de Radis, en gardant son expression surprise », puis clique sur **Relancer avec cette correction**. Le Studio envoie l’image proposée et le Master enregistré pour cette tâche, avec le même fournisseur et le même modèle. La nouvelle consigne prime sur la demande initiale. **Générer une autre proposition** reprend l’image et la description choisies en haut du formulaire.
5. **Utiliser cette pose dans le plan** importe l’image et l’affecte au personnage d’origine. **Ajouter à la bibliothèque** importe seulement l’image.

**Réduire** ou fermer le formulaire laisse la génération continuer. **Tâches et résultats → Poses de personnages** permet de retrouver chaque version et de corriger, annuler, relancer ou utiliser les propositions selon leur état. Une génération à la fois partage la file des décors et terrains. Les propositions prêtes survivent au redémarrage. Une génération interrompue attend une relance manuelle.

Lorsqu’une tâche utilise le plan, son aperçu exact apparaît dans **Tâches et résultats**. Les corrections et les relances de cette tâche réutilisent l’aperçu enregistré. Pour utiliser le plan après une retouche de la scène, rouvre le formulaire, active le contexte et génère une autre proposition.

L’affectation garde l’identifiant du personnage et les liens de ses dialogues, ses effets d’entrée, de mouvement et de sortie, sa rotation et son miroir. Les dimensions respectent les proportions de la nouvelle image en conservant le point des pieds. La liaison éventuelle à une animation de sprites est retirée : le résultat est une pose fixe. Les sons spécifiques à cette animation ne se déclenchent plus ; leurs réglages restent dans le plan et reviennent avec l’annulation.

L’affectation est annulable/rétablissable avec **Ctrl+Z / Ctrl+Y**. Enregistre le projet pour conserver le choix. Les fichiers importés restent réutilisables dans la bibliothèque même après une annulation.

Si le projet, le plan ou l’image du personnage a changé, la destination doit être choisie explicitement. Le panneau indique **À affecter** pour une pose importée qui n’est utilisée par aucun personnage du projet ouvert, et **Affectée** lorsqu’elle y est utilisée.

Le Master reste inchangé. Une nouvelle image PNG et sa provenance sont ajoutées sous `02_characters/<personnage>/<stade>/poses/generated/` lorsque la référence suit ce classement, sinon sous `studio_generated/characters/poses/generated/`. Chaque tâche utilise un nom unique. La provenance conserve la consigne, les références, le modèle demandé et les empreintes des images.

La publication habituelle de la campagne embarque cette image comme toute ressource de cinématique. La génération nécessite Codex connecté et disponible sur l’ordinateur ; le jeu Android lit ensuite le média hors ligne.

## Vérification du lecteur

Après `npm run build`, `node scripts/check-pose-runtime.mjs --image <PNG> --out <dossier>` ouvre une pose statique dans un projet Godot isolé, contrôle le chargement et le lien de dialogue, puis produit une capture. Les tests de la fonctionnalité sont `tests/pose-generation.test.ts`, `tests/pose-publication.test.ts` et `tests/e2e/pose-generation.spec.ts`. L’essai réel du dernier scénario Electron est activé par `LUNARIA_POSE_LIVE=1` ; il appelle réellement Codex et conserve le profil isolé.
