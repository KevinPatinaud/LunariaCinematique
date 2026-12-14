# Déplacement d’arrivée vers la position actuelle

Initiative commune `cinematic-arrival-movement`, reliée à `Lunaria/specs/022-deplacement-arrivee/`.

- Dans la section **MOUVEMENTS**, lorsque le déplacement `A → B` est activé, l’auteur peut choisir le sens du trajet :
  - **Depuis la position actuelle → B** (comportement existant, par défaut) : la pose placée dans le plan est le départ `A` et l’auteur place la destination `B`.
  - **Depuis A → vers la position actuelle** (nouveau mode `arrive`) : la pose placée dans le plan est l’arrivée `B` et l’auteur déplace la poignée `A` (et son fantôme) pour définir le point de départ, avec prise en charge de la courbure, de la vitesse, de l’aller-retour et de la marche synchronisée.
- En mode arrivée (`arrive`), lorsque **Apparition** est réglée sur **Fondu** (`entry.preset = "fade"`), le personnage reste invisible jusqu’au délai d’apparition (`entry.delay`), puis le déplacement démarre en parallèle du fondu (à `entry.delay + movement.delay`) au lieu d’attendre la fin du fondu. Les deux durées restent réglables séparément pour combiner fondu et trajectoire librement.
- Pour les déplacements existants (`depart` ou champ `mode` absent), le comportement, la géométrie, les délais et les documents existants restent strictement inchangés.
- L’aperçu Studio, la continuité « Continuer ce plan », les diagnostics, les bruitages liés au début du déplacement (`actor_movement`), l’annulation/enregistrement et le lecteur Godot suivent exactement la même sémantique.
