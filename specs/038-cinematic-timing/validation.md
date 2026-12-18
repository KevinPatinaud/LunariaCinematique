# Durées des cinématiques · Vérification du 18 décembre 2026

Sur une copie du projet auteur, les 12 films du parcours jouable totalisent 109 plans. Le Studio indique 4 min 58 s de minimum et 7 min 49 s en automatique. Les dialogues et leurs animations expliquent 84 % de l’écart. 81 plans dépassent leur minimum de plus de 0,1 s.

## Mesures par film

Durées en secondes. Les trois dernières colonnes indiquent uniquement le temps ajouté. La partie d’une sortie sonore qui se déroule pendant le fondu visuel est déjà comptée dans ce fondu. Le total est calculé avant tout arrondi.

| Film | Plans | Minimum | Automatique | Dialogues | Fondu visuel | Son |
|---|---:|---:|---:|---:|---:|---:|
| 01 - Les racines de Lunaria | 17 | 29,90 | 57,50 | 26,60 | 0,00 | 1,00 |
| 02 - La mémoire des humains | 9 | 13,00 | 37,54 | 22,54 | 0,20 | 1,80 |
| 03 - Les adieux de Tilleul | 13 | 40,50 | 64,60 | 18,40 | 4,20 | 1,50 |
| 04 - Quitter la serre | 10 | 31,00 | 44,10 | 9,50 | 2,40 | 1,20 |
| 05 - Un appel au secours | 4 | 20,00 | 23,90 | 3,10 | 0,00 | 0,80 |
| 06 - Une noisette pour tous | 14 | 47,20 | 61,85 | 12,25 | 1,20 | 1,20 |
| 07 - Sous nos pas | 4 | 14,70 | 15,50 | 0,00 | 0,00 | 0,80 |
| 08 - Une épine de plus | 6 | 12,00 | 32,16 | 19,36 | 0,00 | 0,80 |
| 09 - Un guide dans les ruines | 8 | 24,00 | 40,04 | 15,24 | 0,00 | 0,80 |
| 10 - À la gare, Radis a soif | 8 | 19,30 | 25,70 | 4,10 | 1,10 | 1,20 |
| 11 - Une visite amicale | 7 | 20,06 | 22,96 | 1,30 | 0,80 | 0,80 |
| 12 - De nouveaux amis | 9 | 26,50 | 43,00 | 11,70 | 2,20 | 2,60 |
| **Parcours** | **109** | **298,16** | **468,86** | **144,10** | **12,10** | **14,50** |

## Comparaison au lecteur du Studio

Avant modification, lancer chaque film en automatique avec beginPlayback et faire avancer tickPlayback à pas constant. Conserver les changements de plan, la fin de chaque film et l’horloge du lecteur. Après modification, les enregistrements à chaque fréquence sont identiques aux références. Pour chaque plan, l’écart entre le calcul et les changements observés est inférieur à un pas de lecture. La somme calculée vaut 468,857917 s.

| Pas | Somme des lectures en secondes | Écart absolu en secondes |
|---|---:|---:|
| 1/30 s | 468,9667 | 0,1088 |
| 1/60 s | 468,9000 | 0,0421 |
| 1 ms | 468,8600 | 0,0021 |

La somme respecte la tolérance de 1 s pour les trois fréquences. Le plan 3 du film 1 indique 1 s au minimum et 3,5 s en automatique. La bulle ajoute 2,5 s. Le film 2 indique 13 s et 37,5 s.

## Contrôles sous Windows

- Compilation TypeScript et Vite réussie. Vite signale la taille du fichier JavaScript principal.
- Suite npm test avec 1 408 réussites et aucun échec. Windows a empêché l’exécution des 5 contrôles de liens symboliques.
- 9 scénarios Electron réussis sur le montage, le catalogue, les sessions de lecture, la réorganisation et l’Audit. Le changement de minimum puis l’annulation actualisent les trois vues.
- Dans Electron sur la copie du projet, contrôle des 12 lignes du catalogue, des 109 vignettes et du total de l’Audit. Le compteur de l’aperçu dépasse bien le minimum. Affichage vérifié à 1 000, 1 366 et 1 540 pixels de large.

Les mesures portent sur le lecteur automatique du Studio, hors temps de chargement et interventions du joueur. Aucun changement de contenu ni de moteur de jeu. Aucun essai Android ni publication.

