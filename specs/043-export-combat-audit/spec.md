# Jeu local et mesures de combat
21 décembre 2026 · Studio · Points 3 et 4 de l’analyse critique.
## User Scenarios & Testing
### US1 – Préparer un export (P1)
L’auteur distingue projet sauvegardé et jeu à synchroniser. Pour la campagne, le PC et Android, il examine le dossier, les films, médias et données qui changeront, puis peut annuler avant écriture. Si tout correspond, poursuivre sans confirmation de synchronisation.
### US2 – Choisir un combat à tester (P1)
Le tableau d’audit juxtapose paramètres et dernières simulations valides, avec tirages, victoires, vagues de défaite, accès au calibrage du bon niveau et états d’absence ou de péremption.
### Edge Cases
Médias manquants ou retirés, annulation et modification après aperçu, export déjà à jour, profils de simulation incomplets, variante non appliquée, titre modifié ou ennemi utilisé modifié.
## Requirements
- FR-001. Réutiliser la comparaison avant écriture dans le jeu, indiquer les différences et la destination. Ne pas court-circuiter les choix de Google Play ni modifier la copie de test.
- FR-002. Garder les alertes sur les paramètres séparées des observations Godot. Ne pas déclencher de simulation en consultant l’audit.
- FR-003. Réutiliser les mesures quand seul un titre change. Un changement de combat ou du simulateur doit rendre la mesure périmée.
## Success Criteria
Annuler un écart laisse la cible intacte. Une autre demande identique à la cible ne redemande pas la synchronisation. Les résultats d’un combat mesuré apparaissent dans le tableau et permettent de rejoindre son calibrage. Tests sur copies.
## Périmètre Lunaria
Studio local à partir de 2318980. Pas de modification du jeu, du contrat docs/CONTRAT_STUDIO_GODOT.md, de la campagne ou des médias réels. Interface française, code anglais.
