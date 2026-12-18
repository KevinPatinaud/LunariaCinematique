# Interfaces

Voir src/shared/game/types.ts. Le preload transmet le choix explicite. L’import du compte ne prend aucun chemin fourni par la page. Seul le processus principal contacte Google, pour com.savelunaria.game. L’envoi utilise une transaction avec comparaison du code et du SHA-256, validation puis un unique engagement. Le canal et le serveur ne sont jamais fournis par la page.
