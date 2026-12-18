# Publication de Lunaria en production depuis la fenêtre AAB

17 décembre 2026 · Studio · Critères validés pour implémentation

## Scénarios

### US1 (P1) — Construire avec ou sans diffusion

1. À chaque ouverture, sans intervention de l’auteur, la construction produit uniquement le fichier signé. Elle reste possible hors ligne.
2. L’auteur coche « Publier sur Google Play », relit le numéro et les notes, puis lance la construction. Le Studio synchronise, construit, vérifie et soumet à tous les utilisateurs en production, sans canal intermédiaire ni deuxième confirmation.
3. Les notes saisies sont celles de la version envoyée. La réception par Google et la disponibilité publique sont distinguées.

### US2 (P1) — Configurer et récupérer une livraison

1. En l’absence d’accès, l’auteur peut le configurer depuis cette fenêtre. L’accès est conservé sur le poste, hors du jeu et du projet.
2. Un échec avant la construction est expliqué. Un refus après construction conserve le fichier vérifié et donne accès à la Console. Une réponse incertaine ne déclenche aucun deuxième envoi.

## Exigences et critères

- FR-001 / SC-001. Zéro appel à Google si l’option reste désactivée. Le choix revient à zéro à la réouverture.
- FR-002 / SC-002. Une action explicite suffit pour une seule soumission en production du fichier vérifié. Toute autre application ou version incohérente est refusée.
- FR-003 / SC-003. La fenêtre indique la progression, les éventuels blocages et le dernier état confirmé. Un examen existant est préservé.
- FR-004 / SC-004. Aucun secret dans le projet, l’interface, les journaux ou la sortie Android.

## Périmètre

Studio sur Windows, à partir de 681bdf1 avec modifications locales de livraison et calibrage conservées. Selon docs/CONTRAT_STUDIO_GODOT.md, la livraison intervient après le circuit existant. Aucun changement de campagne, média, lecteur Godot, sauvegarde ou URL du site. Code en anglais et interface en français. Aucune soumission réelle pendant le développement.
