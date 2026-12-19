# Kit : application de collecte, données chez l'utilisateur (Google Drive + Sheets)

Contenu :
- `template/` : le gabarit de code (dossier de départ à copier pour chaque nouvelle application). Commencer par `template/README.md`.
- `references/` : pas à pas Google Cloud (`checklist-oauth.md`), pièges Google et Microsoft, règles du schéma de données.
- `TEST-REEL.md` : test réel en 30 à 40 minutes avec deux comptes Google (à faire avant tout engagement client).
- `SKILL.md` : la méthode complète (quand l'utiliser, architecture, règles à ne pas casser).

Pour un nouveau projet : copier `template/` dans un nouveau dossier, puis suivre `template/README.md`.
Le seul fichier propre au projet est `template/app.schema.ts`.

Validé en réel en local avec deux comptes Gmail (décembre 2026) : voir le résultat à la fin de `TEST-REEL.md`. Reste à valider sur un site publié et sur tablette.

Ne contient aucun secret. L'identifiant client Google est public ; il se renseigne dans un fichier `.env` local, jamais envoyé sur GitHub.
Les icônes de `template/public/icons/` sont des exemples à remplacer. Le fournisseur Microsoft est un squelette non testé.
