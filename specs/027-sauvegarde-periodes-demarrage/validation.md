# Validation du 6 décembre 2026

- L’enregistrement global et la fermeture native ignoraient le brouillon local de l’écran de démarrage. La session applique désormais le brouillon valide avant de verrouiller les opérations de fichier et indique sa présence dans le statut du projet.
- `npm run build` réussi, contrôle TypeScript inclus. Vite signale la taille du fichier JavaScript principal après minification.
- Les 42 tests ciblés de session de projet et de livraison ont réussi.
- Les 6 scénarios Electron de session et d’écran de démarrage ont réussi. Le scénario de régression utilise le bouton, Ctrl+S et la fermeture réelle après navigation vers Cinématiques. Il vérifie qu’un calendrier incomplet bloque la fermeture, puis relance le Studio et retrouve les dates et images enregistrées.
- Le calendrier principal et les sauvegardes consultées ne contenaient pas de périodes enregistrées. Les deux périodes du 1er au 14 janvier et du 15 au 31 janvier ont été rétablies à partir de la capture fournie par l’auteur et des références vérifiées dans la bibliothèque. La copie de sauvegarde conserve exactement le fichier précédent. Une comparaison confirme que seules les périodes ont changé.
- Le projet d’auteur a été rouvert dans le Studio. Les deux périodes et leurs références sont visibles avec le statut « Projet enregistré ».
- La convergence retrouve les trois exigences et les deux critères de réception dans les sources et les vérifications.
