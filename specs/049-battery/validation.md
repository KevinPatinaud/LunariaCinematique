# Validation de la Pile dans le Studio

## Pluie

La fiche des règles distingue le doublement des dégâts des tirs du doublement de la zone à la destruction. La compilation du Studio et le test Electron de la fiche de la Pile passent. Le réglage du rayon reste celui du temps sec.

Le 22 décembre 2026, sous Windows.

- `npm run schema` puis `npm run build` passent, y compris la vérification des types.
- `npm test` réussit avec 1 436 tests validés, cinq ignorés et aucun échec. La couverture inclut une vague de test, la conservation des valeurs par sauvegarde et compilation, le dessin publié et les configurations invalides.
- `npm run test:e2e:built -- tests/e2e/battery.spec.ts` passe dans Electron sur un projet isolé. Dans **Ennemis → La Pile → Règles du plateau**, la saisie de 1,25 case et 37 dégâts est conservée à l'enregistrement. Le projet de campagne garde les valeurs initiales de 1,5 case et 45 dégâts.
- `node scripts/sync-game-contract.mjs --game C:/dev/Lunaria/game --check` confirme la correspondance des 73 modules, des 48 alias et des 14 fichiers de l'extension. `git diff --check` passe sur les fichiers concernés.
- Le document d'auteur et le catalogue Godot contiennent une seule Pile, un profil et six animations pour cette espèce. Comparaison avec les documents d'origine après exclusion de ces ajouts. Les vagues et toutes les autres données sont préservées.

## Arc électrique

L’attaque ordinaire de la Pile utilise la portée de l’espèce, réglée à 1,1 case, et un tir par seconde. Le test de compilation vérifie la capacité monocible, sa piste sonore et son effet visuel. Le catalogue publié et le projet d’auteur ont été comparés avant et après ajout de l’arc. Aucune vague ni cinématique ne change.

`npm test` réussit avec 1 436 tests validés, cinq ignorés et aucun échec. La compilation du Studio, la sauvegarde dans Electron et la synchronisation du contrat passent. Le format publié reste inchangé.

[Validation dans Godot](../../../Lunaria/specs/049-battery/validation.md)
