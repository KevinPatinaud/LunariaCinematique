# Publier Lunaria depuis le Studio sous Windows

Dans **Niveaux → Publier → Préparer pour Google Play (.aab)**, vérifie la version et les notes destinées aux joueurs. La fenêtre s’ouvre toujours en mode manuel.

- **Déploiement manuel** — Laisse **Publier sur Google Play** décoché. Le Studio crée le fichier signé. À la fin, ouvre son dossier, copie les notes et importe le fichier dans la Play Console.
- **Déploiement automatique** — Coche **Publier sur Google Play**, puis clique sur **Construire et publier en production**. Ce clic autorise l’envoi immédiat de cette version en production pour tous les joueurs éligibles. Il n’y a ni canal intermédiaire ni autre confirmation. Laisse le Studio ouvert pendant l’opération.

Après un envoi automatique, le titre indique le dernier état connu. Si Google examine la version, tu peux fermer la fenêtre sans importer de fichier. Pour suivre l’examen ou effectuer une action demandée par Google, ouvre la Play Console. Déplie les détails pour consulter le fichier signé et les notes de version.

## Préparer l’accès une fois

1. Vérifie que la [fiche de Lunaria](https://play.google.com/console/developers/5405703234635826736/app/4972160617239245491/app-dashboard) correspond à `com.savelunaria.game`. L’application doit déjà exister dans la Console, avec un premier dépôt et les formalités de publication requises.
2. Dans un projet Google Cloud de l’organisation, [active Google Play Developer API](https://console.cloud.google.com/apis/library/androidpublisher.googleapis.com) et crée un [compte de service](https://console.cloud.google.com/iam-admin/serviceaccounts) dédié au Studio. Les rôles d’administration du projet sont inutiles pour publier sur Play.
3. Dans [Utilisateurs et autorisations](https://play.google.com/console/users-and-permissions), invite l’adresse du compte de service. Limite ses [droits](https://support.google.com/googleplay/android-developer/answer/9844686?hl=fr) à Lunaria, avec la lecture des informations de l’application et le déploiement des versions en production.
4. Si l’organisation autorise les [clés de compte de service](https://cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys), crée une clé au format JSON pour ce compte. Dans la fenêtre AAB, coche la publication puis utilise **Importer la clé JSON**. Vérifie l’adresse affichée. La clé de signature Android reste distincte.
5. Pour une diffusion automatique après approbation par Google, vérifie dans la Console que la [publication gérée](https://support.google.com/googleplay/android-developer/answer/9859654?hl=fr) est désactivée. Le Studio ne modifie pas ce réglage.

Le Studio chiffre sa copie dans le profil Windows de l’utilisateur, dans `play-publisher.encrypted.json`. Le fichier JSON téléchargé reste en clair à son emplacement d’origine. Conserve-le dans un coffre sécurisé ou retire-le du dossier de téléchargement après import. Ne le place jamais dans le dépôt, le projet du jeu ou la bibliothèque de médias. **Changer de compte** remplace la copie locale. Pour révoquer une clé, désactive-la dans Google Cloud.

## Suivre l’envoi

- Avant la construction, le Studio vérifie l’accès et consulte les versions de production. Si le code proposé localement est trop bas, choisis un numéro supérieur. Certaines autorisations et contraintes ne sont vérifiables que lors de l’envoi.
- Le Studio synchronise la campagne puis construit, signe et vérifie le bundle. Il compare le code et l’empreinte SHA-256 du fichier reçu par Google, transmet les notes en français et soumet la livraison. Évite de modifier la fiche dans la Console pendant cette opération.
- Le dernier état reçu s’affiche à la fin. Une version en examen peut prendre du temps. Si Google attend une action, ouvre la Console. Le Studio n’annule pas une revue existante.
- Si l’envoi échoue après compilation, le fichier signé reste dans `build/android/play-store/`. En cas de réponse incertaine, vérifie d’abord le code dans la Console pour éviter un doublon. Aucun renvoi automatique n’est effectué.

Références Google pour [configurer l’accès](https://developers.google.com/android-publisher/getting_started), [soumettre une transaction](https://developers.google.com/android-publisher/api-ref/rest/v3/edits/commit) et [lire l’état des versions](https://developers.google.com/android-publisher/api-ref/rest/v3/applications.tracks.releases).
