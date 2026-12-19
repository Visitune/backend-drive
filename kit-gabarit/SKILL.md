---
name: app-donnees-chez-utilisateur
description: "Méthode pour créer une application web SANS serveur ni base de données : site statique (GitHub Pages/PWA) + connexion OAuth de l'utilisateur + données stockées dans SON propre espace (Google Drive/Sheets ou Microsoft OneDrive/Excel). Fournit l'architecture de référence, l'arbre de décisions (scopes, Google vs Microsoft, hors-ligne), un contrat de stockage agnostique (schéma déclaratif, ID stables, migration de colonnes), les pièges connus (jeton d'1 h, scopes sensibles, suppression par n° de ligne, dates) et un gabarit de code prêt à cloner (dossier template/). Utiliser quand l'utilisateur dit : 'app sans backend', 'sans serveur', 'données chez l'utilisateur', 'Google Sheets comme base de données', 'Drive comme stockage', 'OneDrive/Excel comme base', 'PWA sans serveur', 'connexion Google pour n'importe qui', 'comme Carnet Km', 'nouvelle app du même type'. Ne PAS utiliser pour des apps avec serveur/base classique, du temps réel multi-utilisateurs, ou des données partagées entre comptes. Pour les contraintes DSI d'un client, charger en plus contraintes-client-agro (uniquement si la DSI est mentionnée)."
license: MIT
metadata:
  author: VISIPILOT
  version: 1.0.0
  created: 2026-12-18
  source: projet Carnet Km (MILEAGE)
---

# App « vitrine » : les données restent chez l'utilisateur

## Principe en une phrase
Le site n'est qu'une **vitrine statique**. L'utilisateur se connecte avec **son** compte (Google ou Microsoft) ; l'app crée et lit **dans son espace** un dossier + un classeur (le « tableur-base ») et y range ses fichiers (photos, PDF). Rien n'est stocké chez vous.

```
Navigateur (PWA, GitHub Pages / SharePoint)
   │  OAuth (jeton court, en mémoire)
   ▼
Adaptateur de stockage  ──►  Dossier de l'utilisateur
(Google ou Microsoft)         ├─ Classeur (1 onglet = 1 table)
                              └─ Fichiers (photos, pièces jointes)
```

**Avantages** : zéro hébergement de données, zéro RGPD à porter, zéro coût par utilisateur, l'utilisateur garde la main (il ouvre son Sheet, l'exporte, le partage). **Prix à payer** : le tableur n'est pas une base (voir « Limites »).

## 1. Quand l'utiliser — et quand NE PAS
| Utiliser | Éviter |
|---|---|
| Outil personnel ou d'équipe réduite, chacun avec ses données | Données **partagées** entre plusieurs comptes avec droits fins |
| Saisie terrain (photos, formulaires), peu de lignes par jour | Temps réel / collaboration simultanée |
| Besoin d'export Excel/Sheets natif | > ~5 000 lignes actives, jointures complexes, transactions |
| Pas d'infra à maintenir | Secrets serveur, traitements lourds, webhooks entrants |

Règle : si une seule de ces phrases est vraie à gauche **et** aucune à droite, c'est bon.

## 2. Arbre de décisions (à parcourir avec l'utilisateur, une question à la fois)
1. **Quel écosystème ?** Comptes Google (particuliers, TPE) → adaptateur Google. Comptes Microsoft 365 (clients industriels) → adaptateur Microsoft. Les deux → c'est le même contrat, deux adaptateurs.
2. **Quels scopes ?** Le plus petit possible :
   - Google : `drive.file` seul + **Google Picker** pour désigner un classeur existant = pas d'écran « non vérifiée ». Le gabarit utilise `drive.file` + `spreadsheets` (plus simple, mais scope *sensible* → vérification Google au-delà de 100 testeurs).
   - Microsoft : `Files.ReadWrite.AppFolder` (dossier d'app isolé) plutôt que `Files.ReadWrite.All`.
3. **Hors-ligne ?** Atelier, voiture, cave : oui → cache local + file d'écritures (`useTable` du gabarit). Bureau : cache simple suffit.
4. **Fichiers / photos ?** Oui → dossier dédié + liens stockés dans la ligne. Pas de binaire dans le tableur.
5. **IA / OCR ?** Si appel d'une API IA : jamais de clé dans le site. Soit jeton OAuth de l'utilisateur (quota chez lui), soit petit proxy. Décider avant d'écrire du code.
6. **Hébergement ?** GitHub Pages (public, sans secret) ou SharePoint/serveur interne si le client l'exige.
7. **Contrainte client (DSI) ?** Si l'utilisateur la mentionne : charger `contraintes-client-agro`.

## 3. Contrat de stockage (la pièce maîtresse)
L'app n'appelle jamais Google/Microsoft directement : elle parle à un `StorageAdapter`.

```ts
interface StorageAdapter {
  init(schema: TableSchema[]): Promise<Workspace>;   // trouver-ou-créer dossier+classeur, migrer les colonnes
  readRows(table: string): Promise<Row[]>;
  appendRow(table: string, row: Row): Promise<void>;
  updateRowById(table: string, row: Row): Promise<void>;
  deleteRowById(table: string, id: string): Promise<void>;
  uploadFile(name: string, blob: Blob): Promise<{ id: string; url: string }>;
}
```

Règles non négociables :
1. **Schéma déclaratif** (`app.schema.ts`) : 1 table = nom + colonnes `{ key, header, type }`. La **première colonne est toujours `id`**.
2. **ID stables** (`PREFIX-timestamp-aléa`). Ne **jamais** adresser une ligne par son numéro : l'utilisateur peut trier/supprimer à la main dans son Sheet. Retrouver le n° de ligne **au moment** de l'écriture en relisant la colonne `id`.
3. **Migration additive** : au démarrage, si le classeur a moins de colonnes que le schéma, **ajouter** les en-têtes manquants à droite. Jamais de renommage ni de suppression automatique → les anciens classeurs continuent de s'ouvrir.
4. **Lecture en valeurs brutes** (`UNFORMATTED_VALUE`) : les dates arrivent en nombre sériel, les décimales en nombres — indépendant de la locale du classeur (sinon jour/mois inversés, virgules françaises).
5. **Retrouver, pas dupliquer** : le classeur et le dossier sont identifiés par une **propriété d'application** (`appProperties`) en plus du nom ; si plusieurs existent, proposer celui qui contient le plus de lignes et permettre de basculer.
6. **Erreur d'auth typée** : un 401 lève `AuthExpiredError` ; l'UI propose de se reconnecter sans perdre la saisie.

Détails : [references/schema-declaratif.md](references/schema-declaratif.md).

## 4. Cycle de vie de la session
- Les jetons web durent **~1 h** et le navigateur n'a **pas de refresh token** sûr. Garder le jeton **en mémoire uniquement** (jamais localStorage).
- Google : Google Identity Services, renouvellement silencieux `requestAccessToken({prompt: ''})` avant expiration ; sinon bouton « Se reconnecter ».
- Microsoft : MSAL `acquireTokenSilent`, repli popup.
- Tout travail en cours (brouillon de trajet, formulaire) est **sauvegardé localement** pour survivre à une expiration, un rechargement ou un passage hors-ligne.

## 5. Fiabilité
- **Affichage instantané** : cache local de chaque table (stale-while-revalidate), puis rafraîchissement silencieux au retour sur l'app (> 8 s depuis la dernière synchro).
- **File d'écritures** : si une écriture échoue (réseau, 401), elle est mise en file locale et rejouée à la reconnexion, dans l'ordre.
- **Conflits** : « dernier qui écrit gagne » ; relire avant d'écrire, et ne modifier que la ligne ciblée par `id`.
- **Volume** : au-delà de quelques milliers de lignes, **archiver par année** (nouvel onglet ou nouveau classeur). Regrouper les appels (`batchGet`, `batchUpdate`) : quotas Sheets ~60 requêtes/min/utilisateur.
- **Suppression** : préférer l'**archivage** (colonne `archived`) à la suppression de ligne.

## 6. Sécurité et conformité (sans se raconter d'histoires)
- Un **code d'accès + liste d'e-mails hachés** côté client est un **filtre** (robots, curieux), pas une sécurité. La vraie protection est le **compte de chaque utilisateur** : il ne peut accéder qu'à ses propres fichiers.
- Aucun secret dans le dépôt ni dans le build : l'ID client OAuth est public par nature ; les restrictions se font côté console (origines autorisées).
- Données sensibles de clients (audits, rapports) : appliquer la méthode local-first du `CLAUDE.md` global avant tout traitement par un modèle cloud.
- Écran de consentement : décrire honnêtement ce que l'app lit/écrit. Compter plusieurs semaines pour la vérification Google si scope sensible.

## 7. Packaging et déploiement
- **PWA** : `manifest.webmanifest` + `sw.js` (n'interceptent **jamais** les domaines d'API ; navigation toujours revalidée pour voir les déploiements).
- **Vite `base: './'`** : marche à la racine comme en sous-dossier GitHub Pages.
- **GitHub Actions → Pages** sans secret (`.github/workflows/deploy.yml` du gabarit).
- **OAuth** : ajouter l'URL de production **et** `http://localhost:5173` aux origines autorisées ; voir [references/checklist-oauth.md](references/checklist-oauth.md).

## 8. Créer une nouvelle app — procédure en 8 étapes
1. **Cadrer** : parcourir l'arbre §2 (écosystème, scopes, hors-ligne, fichiers, IA, hébergement).
2. **Copier** `template/` dans un nouveau dossier ; renommer (`package.json`, `manifest`, `sw.js` : `CACHE_VERSION`).
3. **Décrire le schéma** dans `app.schema.ts` (seul fichier à éditer côté données).
4. **Créer le client OAuth** (Google : [checklist](references/checklist-oauth.md) ; Microsoft : enregistrement d'application SPA) et renseigner `.env` (`VITE_GOOGLE_CLIENT_ID` / `VITE_MS_CLIENT_ID`).
5. **Écrire les écrans** avec `useTable('NomTable')` (liste, ajout, modification, suppression, recherche).
6. **Vérifier** : `npm run lint` et `npm test` (migration de schéma, dates, nombres) ; essai sur un compte neuf (premier lancement) et sur un compte avec anciennes données.
7. **Déployer** (push `main` → Pages) et tester sur téléphone en HTTPS : installation PWA, reconnexion après 1 h, mode avion.
8. **Recette** : liste « Checklist de lancement » ci-dessous.

## 9. Checklist de lancement
- [ ] Premier lancement sur compte vierge : dossier + classeur + en-têtes créés, aucun doublon au 2ᵉ lancement.
- [ ] Ancien classeur (moins de colonnes) s'ouvre ; colonnes ajoutées à droite.
- [ ] Tri/suppression manuelle de lignes dans le Sheet ne casse ni modification ni suppression dans l'app.
- [ ] Date/nombre corrects avec un classeur en locale anglaise **et** française.
- [ ] Expiration du jeton : reconnexion sans perte de saisie.
- [ ] Mode avion : saisie possible, rejouée au retour du réseau.
- [ ] Écran de consentement : scopes minimaux, texte clair, utilisateurs de test ajoutés.
- [ ] Aucun secret dans le dépôt (`git grep -i "secret\|apikey"`).
- [ ] Icônes PWA présentes (le workflow échoue sinon).

## 10. Équipe et consultation (deux applications, un seul coffre)

Cas courant en entreprise : **peu de rédacteurs, beaucoup de lecteurs**. Ne pas tout mettre dans une seule appli.

- **Collecte (CRUD)** : une personne à la fois, ou 3 à 4 en partageant le classeur et le dossier photos en édition.
  - Ajouter des colonnes `Saisi par` et `Modifié le` dans chaque table.
  - Les photos doivent aller dans un **dossier partagé** : sinon elles restent dans le Drive de leur auteur et les collègues ne voient pas le lien.
  - Piège `drive.file` : un classeur créé par un autre n'est pas visible de l'appli, sauf s'il est ouvert via Google Picker. Avec le scope `spreadsheets`, un lien ou un ID collé suffit (mais scope sensible : écran « non vérifiée »).
  - Concurrence : l'ajout de ligne est sûr en parallèle ; la modification de la même ligne est « dernier enregistrement gagne ». Parades : relire la ligne avant d'écrire, afficher « modifié par / le », éviter l'édition simultanée.
- **Consultation (lecture seule)** : seconde application, sans formulaire, qui lit le même classeur et propose tri, recherche, filtres, statistiques.
  - Accès nominatif (connexion Google + partage en lecture seule) : traçable, révocable ; à préférer.
  - Lien publié sur le web (sans connexion) : seulement pour des données non sensibles.
  - Beaucoup de lecteurs : les lectures partagent un quota par projet Google (à vérifier dans la console). Mettre en cache, lire par plage, ou publier un instantané.
- Microsoft : même schéma avec Excel Online + OneDrive/SharePoint (co-édition native) ; la lecture peut aussi passer par Graph, une page SharePoint ou Power BI. L'adaptateur du gabarit est un squelette non testé.

## 11. Limites à annoncer au demandeur
Pas de transactions ni de contraintes d'intégrité ; modifications manuelles du Sheet possibles (c'est aussi un avantage) ; quotas d'API ; jeton d'1 h ; fonctionnalités serveur impossibles ; vérification Google si scope sensible ; adaptateur Microsoft livré en **squelette à valider** sur un tenant de test.

## Fichiers du skill
- [template/](template/README.md) — gabarit Vite + React + TS (Google opérationnel, Microsoft squelette).
- [references/schema-declaratif.md](references/schema-declaratif.md) · [references/checklist-oauth.md](references/checklist-oauth.md) · [references/pieges-google.md](references/pieges-google.md) · [references/pieges-microsoft.md](references/pieges-microsoft.md)

## 12. Accès des utilisateurs d'un client (retour du test réel, décembre 2026)
Le projet Google Cloud se configure **une fois par le prestataire** ; les utilisateurs du client n'ont rien à créer. Deux voies :
- **Voie 1, comptes Gmail dédiés** (petite équipe, pas de DSI contraignante) : écran de consentement « Externe » en mode test, adresses déclarées comme utilisateurs de test (100 au plus), avertissement « non vérifiée » à expliquer. À cadrer avant : compte de rôle propriétaire du dossier (double authentification, deux personnes informées), transfert de propriété en fin de mission, aucun mot de passe du client conservé, RGPD (comptes grand public, peu de données personnelles). **Testée en réel en local.**
- **Voie 2, comptes de l'entreprise** : Google Workspace en mode « Interne » (ni avertissement ni liste), ou Microsoft 365 (squelette à valider). Pour client structuré ou plus de 100 utilisateurs.
Question de cadrage : « Avez-vous Google Workspace ou Microsoft 365, et une DSI qui doit valider ? » Détail dans le PRD, section 11.1.
