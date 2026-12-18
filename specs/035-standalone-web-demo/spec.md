# Démo Web autonome

17 décembre 2026 · Initiative `standalone-web-demo` · Décision de Kévin

## Scénarios de réception

### US1 · P1 · Gérer la campagne sans toucher au site

L’auteur ouvre les niveaux et leurs options de livraison. Il peut toujours tester un niveau, publier la campagne, exporter sur PC et Android ou préparer une livraison Google Play. Aucune commande ne peut remplacer la démo Web. Les anciens réglages de publication restent sans effet.

### US2 · P1 · Jouer à La serre assiégée indépendamment du tutoriel

Le visiteur ouvre `/demo/` puis choisit de jouer. Il retrouve Radis et Rose, 800 graines et les trois vagues de 5, 10 et 15 ennemis. Un changement, une permutation ou une suppression du niveau 1 Android laisse cette mission intacte. Une tentative de réutiliser l’ancienne commande de publication échoue avant installation.

## Exigences et critères

- FR-001 et SC-001. Aucune publication vers le site depuis le Studio, même par son interface interne. Les six autres actions de livraison restent utilisables.
- FR-002 et SC-002. Reconstruire la démo avec les seules sources du site et les outils de compilation, puis vérifier sa jouabilité et les effectifs ci-dessus. Refuser un paquet de campagne.
- FR-003 et SC-003. Présenter cette mission comme une démo sans numéro de campagne. Conserver l’adresse, la lecture à la demande, le son facultatif, la pause, la sortie et le rejeu.

## Périmètre

Le Studio possède l’édition de la campagne et LunariaWebsite la démo. Le contrat décrit dans `docs/CONTRAT_STUDIO_GODOT.md`, le jeu Android, ses sauvegardes, les médias originaux et le projet d’auteur restent inchangés. Aucun lien ajouté, aucun changement des modales ni mise en ligne. Code et URL en anglais, interface en français.
