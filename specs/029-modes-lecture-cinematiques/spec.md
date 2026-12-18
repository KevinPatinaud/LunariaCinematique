# Spécification — Modes de lecture des cinématiques (Autoplay & Manuel) — Studio

**Initiative commune** : `cinematic-playback-modes`  
**Spécification sœur (jeu Godot)** : `C:/dev/Lunaria/specs/021-modes-lecture-cinematiques/spec.md`  
**Contrat de référence** : `docs/CONTRAT_STUDIO_GODOT.md`, `docs/FORMAT.md`

## Objectif utilisateur

Simplifier et unifier la lecture des cinématiques autour de **deux seuls modes** (dans Lunaria comme dans l'aperçu du Studio) :

1. **Mode Autoplay (`auto`, défaut)** :
   - Chaque bulle (dialogue, pensée, narration) possède une durée de vie limitée (temps d'introduction/animation + durée d'affichage `advance.seconds`), puis se ferme automatiquement.
   - Dans le lecteur Godot, un clic ou un toucher sur la scène ferme la bulle active comme à la fin de son minuteur. Dans l'aperçu du Studio, les clics laissent le minuteur suivre son cours. Les touches `Espace` et `Entrée` ne ferment aucune bulle en lecture automatique.
   - Les plans s'enchaînent automatiquement après leur durée minimale, la fin des bulles et la transition/fondu de sortie.
2. **Mode Manuel (`manual`)** :
   - Les bulles ne se ferment jamais automatiquement.
   - Tant que l'animation du texte d'une bulle est en cours, les clics/taps et `Espace`/`Entrée` n'ont aucun effet.
   - Une fois l'animation du texte terminée, seul un clic/tap **à l'intérieur de la bulle affichée** (ou `Espace`/`Entrée` sur desktop) ferme la bulle. Un clic hors de la bulle ne la ferme pas.
   - Une fois toutes les bulles d'un plan fermées (ou sur un plan sans bulle) et sa durée minimale atteinte, le plan s'enchaîne automatiquement vers le suivant.

## Évolutions côté Lunaria Studio

- **Inspecteur de plan** : retrait du choix « Passage au plan suivant » (`endAdvance: 'auto' | 'click'`). Les plans s'enchaînent toujours automatiquement.
- **Inspecteur de bulle** :
  - Retrait de la case « Attendre le clic du joueur ».
  - Affichage permanent du champ de durée d'affichage en autoplay (`seconds`).
  - Formule déterministe `recommendedBubbleSeconds(text)` (`1,5 s + 0,25 s/mot`, arrondi à `0,5 s`, borné entre `2,0 s` et `30,0 s`).
  - Recalcul automatique de la durée lors de la saisie du texte tant que l'auteur n'a pas saisi une durée manuellement ; bouton d'action rapide pour revenir à la durée conseillée si modifiée manuellement.
- **Aperçu dans le Studio** :
  - Sélecteur **Autoplay / Manuel** (`auto` par défaut) dans la barre d'aperçu.
  - En mode Autoplay : clics sur la scène, bouton d'avance et `Espace`/`Entrée` ne ferment pas les bulles.
  - En mode Manuel : clic strictement sur la bulle active (ou `Espace`/`Entrée`) ferme la bulle dès que son animation de texte est terminée.
- **Lecteur GDScript source (`godot/addons/lunaria_cinematics/CinematicPlayer.gd`)** :
  - Suppression du mode hybride `"authored"` ; seuls `"auto"` (défaut) et `"manual"` existent.
  - Ajout du hit-test géométrique exact sur la bulle active (`is_point_in_active_bubble`, `advance_at_point`, `active_bubble_screen_rect`).
  - Synchronisation technique vers `C:/dev/Lunaria/game` via `scripts/sync-game-contract.mjs`.

## Compatibilité de format

- Le schéma JSON (`src/shared/schema.ts` → `cinematic.schema.json`) conserve la validité des champs existants (`bubble.advance`, `shot.endAdvance`) pour éviter toute rupture avec les documents et fixtures v1–v4 existants.
- À la création/édition dans le Studio, `bubble.advance.mode` est écrit à `'auto'` et `shot.endAdvance` à `'auto'`. À la lecture (Studio et Godot), ces anciens indicateurs par bulle/plan n'altèrent plus le comportement : seul le mode de lecture actif (`auto` ou `manual`) fait foi.
