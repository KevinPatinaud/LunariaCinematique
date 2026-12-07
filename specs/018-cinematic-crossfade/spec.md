# Fondu enchaîné entre deux plans

**Création** 28 novembre 2026  
**Initiative commune** `cinematic-crossfade`

## Scénario P1

Dans une cinématique de deux plans, l’auteur choisit « Fondu enchaîné » dans la transition de sortie du premier plan et règle sa durée. En lecture, les deux compositions sont visibles ensemble au milieu du fondu et la seconde occupe tout le cadre à la fin.

## Exigences

- La durée proposée est de 0,6 s, réglable de 0,1 à 3 s. La transition débute après les dialogues et la durée minimale, au clic lorsque le plan attend une confirmation.
- Le passage révèle la première image du plan suivant. Ses dialogues, animations et sons suivent leur horloge habituelle une fois le passage terminé.
- Le fondu remplace le fondu depuis le noir du plan suivant pour ce passage. Une lecture directe depuis ce plan applique son réglage d’entrée.
- Le dernier plan permet la coupe ou le fondu au noir. Si un déplacement rend un plan en fondu enchaîné dernier, le fondu attend qu’un nouveau plan lui succède.
- La pause fige le fondu. L’arrêt et l’accès direct à un plan nettoient l’image de transition.
- Le contrat du Studio alimente le lecteur Godot à la publication. Les textes affichés sont en français.

## Critères

- Une lecture de deux plans montre une image composée intermédiaire, puis l’image suivante sans éclair noir. Les mêmes réglages donnent le même passage dans le Studio et Godot.
- Le mode manuel, le lancement direct et le dernier plan gardent des commandes cohérentes.
