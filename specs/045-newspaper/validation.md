# Le Journal dans Studio

21 décembre 2026 · [Spécification](spec.md) · [Validation dans Godot](../../../Lunaria/specs/040-newspaper/validation.md)

## Utilisation

Dans le Studio, ouvrir Niveaux → Ennemis → Le Journal → Règles du plateau. Les valeurs initiales sont 30 % de vitesse sous la pluie, trois secondes de séchage et quatre à sept secondes entre les rafales pendant le vol libre. Pour jouer le Journal, le sélectionner dans un groupe de vague. Aucun groupe de la campagne en cours n’a été modifié.

Les catalogues auteur et jeu contiennent 19 ennemis. Le profil du Journal utilise onze animations et huit fichiers d’illustrations. Les images du catalogue sont sous 03_enemies/newspaper dans la bibliothèque et dans sa copie publiée. La publication locale a été limitée aux ajouts du Journal pour préserver les autres travaux.

## Contrôles sur PC

- La simulation Godot 4.7.2 réussit newspaper_smoke. Le Journal change d’allée au milieu de la rafale, respecte les allées conquises et annule une arrivée bloquée par une plantation. La pluie interrompt le changement. Le roulement couvre 30 % de la distance à sec, sans deuxième pénalité. L’enracinement bloque le déplacement.
- Le test couvre aussi une arrivée sous la pluie et une seconde averse pendant le séchage. Le coup de tête inflige 11,52 points sur la cible de test, contre 16 pour le piqué. La reprise en plein virage et sous la pluie reproduit la simulation. Une sauvegarde de rafale incohérente est rejetée.
- newspaper_visual vérifie le rendu de neuf poses, dont le mouvement réduit. Une capture de quatorze secondes dans une bataille isolée montre deux Journaux face à deux Noisetiers, le passage de la pluie au soleil et le décollage.
- Les contrôles content_contracts (153 vérifications), plastic_bag_smoke (159 vérifications) et tools/check_architecture.mjs réussissent.
- Le Studio a produit ses schémas et sa compilation. Sur 1 431 tests Node, 1 426 réussissent et cinq sont ignorés. Le test Electron newspaper.spec.ts vérifie dans un projet temporaire la présence du Journal dans une vague et la sauvegarde du séchage modifié de trois à quatre secondes.

## Limites

- Les tests Node du jeu réussissent dans 158 cas sur 159. Le test campaign_sequence.test.mjs attend « premier assaut » dans le dialogue de Tilleul. Le dialogue et le test sont restés intacts.
- La comparaison globale entre Studio et jeu conserve les mêmes dix fichiers manquants et six fichiers différents qu’avant la modification. Les contrôles ciblés du Journal réussissent. Une synchronisation globale aurait repris des changements sans rapport avec le Journal.
- Aucun essai sur téléphone Android, aucun déploiement.
