# Plan du recadrage manuel

- Calculer dans le module partagé le cadre exact en pixels, les dimensions après rotation et la contrainte aux limites de l’image.
- Ajouter un dialogue React dans le parcours de sélection d’une image. Les deux vues utilisent le même cadre et la même transformation. Le zoom de la vue reste indépendant de la sélection.
- Utiliser Sharp dans Electron pour orienter le fichier, le découper aux coordonnées validées et créer la variante dans le dossier déjà utilisé par les illustrations de démarrage. Rafraîchir la bibliothèque et affecter la nouvelle référence au brouillon.
- Vérifier les essais de géométrie et les pixels du PNG, puis le parcours Electron sur un profil de test. Le contrat de publication transporte une référence d’image ordinaire.
