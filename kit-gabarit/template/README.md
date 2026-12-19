# Gabarit « données chez l'utilisateur »

Starter Vite + React 19 + TypeScript + Tailwind 4. Les données vont dans le **Drive/Sheets** (ou OneDrive/Excel) de l'utilisateur connecté. Aucun serveur, aucun secret.

| Brique | Fichier | État |
|---|---|---|
| Liste des fiches de contrôle (**seul fichier à éditer**) | `app.schema.ts` + `schemas/*.ts` | fiches hygiène et réception, testées en mode démo |
| Moteur de contrôles (formulaire, historique, indicateurs, seuils) | `src/engine/` | testé en mode démo ; `npm test` couvre l'évaluation |
| Suivi d'actions : équipe, « Mes actions », « Suivi », invitation par lien | `src/actions/` | testé en démo (rôles, statuts, conflits) et testé en réel en local (déc. 2026, deux comptes Gmail) : partage du dossier, invitation, photo de l'écart en miniature, preuve de B visible par A |
| Stockage de démonstration (sans compte) | `src/storage/memoryAdapter.ts` | testé, ouvrir `/?demo` |
| Contrat de stockage | `src/storage/types.ts` | stable |
| Codec pur (colonnes, dates, nombres, migration) | `src/storage/sheetCodec.ts` | testé (`npm test`) |
| Adaptateur Google (Drive + Sheets) | `src/storage/googleAdapter.ts` | testé en réel en local (déc. 2026, deux comptes Gmail) : création du dossier et du classeur, lecture, écriture, dépôt de photos dans le dossier d'équipe |
| Adaptateur Microsoft (OneDrive + Excel) | `src/storage/microsoftAdapter.ts` | **squelette non testé** |
| Connexion Google (GIS, jeton en mémoire, renouvellement silencieux) | `src/auth/googleAuth.ts` | connexion testée en réel ; **renouvellement après expiration du jeton à valider** |
| Connexion Microsoft (MSAL) | `src/auth/msAuth.ts` | squelette non testé |
| Cache + file d'écritures hors-ligne | `src/data/sync.ts`, `src/data/useTable.ts` | **hors ligne à valider** (réseau coupé, tablette) |
| Filtre d'accès (code + e-mails hachés) | `src/app/accessControl.ts` | désactivé par défaut |
| PWA + déploiement | `public/sw.js`, `manifest.webmanifest`, `.github/workflows/deploy.yml` | repris de Carnet Km |

## Démarrage en 10 minutes
1. Copier ce dossier, puis `npm install`.
2. Créer l'ID client OAuth : voir `../references/checklist-oauth.md`. Copier `.env.example` en `.env` et renseigner `VITE_GOOGLE_CLIENT_ID`.
3. Éditer `app.schema.ts` (`APP.key`, noms, tables). Renommer l'app dans `index.html`, `manifest.webmanifest`, `package.json`, et changer `CACHE_VERSION` dans `public/sw.js`.
4. `npm run dev` → http://localhost:5173 (ajouter cette origine dans la console Google).
5. `npm run lint` et `npm test` avant chaque déploiement.
6. Pousser sur `main` : GitHub Actions publie sur Pages (activer *Settings → Pages → Source : GitHub Actions*). Ajouter l'URL de production aux origines OAuth.

## Pour Microsoft
`VITE_PROVIDER=microsoft`, `VITE_MS_CLIENT_ID`, `VITE_MS_TENANT_ID` ; URI de redirection = URL de l'app. Lire `../references/pieges-microsoft.md` : tester sur un tenant de test avant tout engagement. Limite connue du squelette : 26 colonnes maximum par table.

## À remplacer
- Les icônes de `public/icons/` sont celles de Carnet Km (placeholders) ; le workflow vérifie leur présence.
- Les fiches `schemas/hygiene.ts` et `schemas/reception.ts` sont des exemples : adaptez points, seuils et zones avec le client (voir `schemas/LISEZMOI.md`).
- Pour un écran sur mesure (calculs, métrologie), utilisez `useTable('NomTable')` à côté du moteur.

## Essayer sans configurer Google
`npm run dev`, puis ouvrir http://localhost:5173/?demo et cliquer « Essayer en mode démo ». Les données restent dans le navigateur.

## Règles à ne pas casser
Voir le `SKILL.md` §3 : id stables, migration additive (colonnes à la fin), lecture par position en valeurs brutes, écriture `RAW`, jeton en mémoire, jamais d'index de ligne mémorisé.

## Suivi d'actions et équipe (activé par `ENABLE_ACTIONS` dans `app.schema.ts`)
- Un **classeur d'équipe partagé** : le premier utilisateur à se connecter le crée et devient **pilote**. Il ajoute les personnes (nom, e-mail Google, rôle) dans l'onglet « Équipe », **partage lui-même le dossier de l'application depuis Google Drive** (il contient le classeur et les photos ; rôle Éditeur ; le bouton « Copier les adresses » aide), et envoie le **lien d'invitation**.
- La personne invitée ouvre le lien, se connecte avec son compte Google et arrive sur **Mes actions**. Son adresse doit figurer dans la liste.
- Rôles : pilote (administre), inspecteur (saisit et assigne), responsable (traite ses actions), vérificateur (valide la clôture).
- Une action naît d'un écart (bouton « Créer une action » dans l'historique) ou à la main (« Suivi → Nouvelle action »). Cycle : À faire, En cours, Fait, Vérifiée.
- **Aucune notification** : les responsables ouvrent l'application via le lien.
- Limite à connaître : le partage Google est **par fichier**. Les écrans filtrent l'affichage, mais un éditeur du classeur voit tout dans Google Sheets.
- Essai sans configuration : `/?demo` ; la liste « Voir en tant que » change de personne pour tester chaque rôle.
