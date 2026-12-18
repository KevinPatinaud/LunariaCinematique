# Recette

1. Studio, exécuter `npm test`, `npm run build` avec vérification des types puis `npm run test:e2e:built -- tests/e2e/web-publication.spec.ts`. Observer le menu et l’interface exposée dans un profil temporaire.
2. Site, préparer l’export avec `node tools/build-godot-demo.mjs <dossier-vide>` dans une copie isolée et vérifier le paquet. Contrôler le rejet de l'ancienne commande et d'un autre niveau.
3. Vérifier `npm run check`, `npm run build`, le démarrage du vrai jeu, la pause, la sortie et le rejeu dans le navigateur. Aucune commande de publication distante.
