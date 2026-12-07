# Validation de la lecture GIF en campagne

## Publication et lecture

- Le projet d’auteur a fourni un parcours de 22 étapes. La cinématique « 10 » occupe l’étape 20 du catalogue publié. Le préflight a précédé la publication locale effectuée par le service du Studio. Un dossier de médias temporaire a repris la copie du Scindapsus déjà présente dans le jeu pour la référence manquante. Les fichiers d’auteur ont été vérifiés identiques avant et après publication.
- Le plan 04 utilise un GIF de 1760 × 792 et de 3,56 s. Le fichier du jeu et la source ont la même empreinte SHA-256 `1169c0eda44f9907c4904b79d0261ece8f879fbbde9603b712fba503d6df046a`. Les 50 images décodées par Godot 4.7.2 correspondent pixel pour pixel au décodage de contrôle.
- Le jeu Godot a suivi le vrai parcours jusqu’au plan 04. Les captures et les tests à 0,8 s, 1,605 s et 2,9 s montrent la fenêtre vide, la pousse visible et son retour sous le rebord. La pause, les bords du cadrage 20:9 et la poursuite de la campagne ont été vérifiés.
- Le parcours a aussi réussi dans Godot sur l’hôte avec les ressources extraites de l’APK Android optimisé et les deux dialogues validés au clic. L’APK ARM64 de test est signé. L’archive contient l’étape 20 et le GIF source avec la même empreinte SHA-256. Aucun téléphone physique n’a été utilisé.
- Sur l’émulateur Android 15, l’APK ARM64 s’installe, mais le jeu s’interrompt avant la campagne dans la traduction ARM64. Un APK de test x86_64 a conservé les ressources du build et le GIF original. Son rendu 2D reste bloqué par la limite d’uniformes de SwiftShader et la sonde de lecture lancée sur l’émulateur n’a pas donné de verdict.

## Essais et limites

- Studio. Compilation et tests Node réussis. 1 346 tests passés et cinq essais Windows de liens symboliques ignorés.
- Jeu. Les 11 scénarios de la suite `cinematics` et les six de la suite `package` sont passés. Le paquet Windows inclut et sait décoder le décor brut. Le test d’optimisation conserve également les octets du GIF.
- Suite générale Node du jeu. Deux assertions restent liées à un ancien ordre de campagne. La copie du catalogue antérieure à cette publication plaçait déjà le carnet avant la fin. Le projet d’auteur utilisé pour les essais avait déjà retiré le Compactor de ce parcours. L’essai des polices a rencontré un fichier de journal verrouillé sous Windows.
- Les quatre scripts Godot GIF ont été comparés entre le Studio et le jeu. Le contrôle global de synchronisation signale d’autres fichiers d’édition en attente et la vérification d’architecture signale le dossier existant `Vidéo` à la racine.
