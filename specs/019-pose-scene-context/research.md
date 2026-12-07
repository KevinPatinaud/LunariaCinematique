# Décisions de conception

- Le rendu JPG utilise la composition SVG du Studio et fournit le fichier affiché dans la miniature. Une capture de la fenêtre Electron inclurait l’interface et dépendrait du défilement et du zoom.
- Le rendu reçoit le plan en mode édition, avec la composition destinée au cadre de référence. Les dialogues sont retirés des données de rendu de cet aperçu.
- Une copie locale de l’aperçu et son empreinte permettent de retrouver les données effectivement envoyées. La recomposition après modification du plan ne conviendrait pas aux corrections de la tâche d’origine.
