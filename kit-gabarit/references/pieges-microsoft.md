# Pièges Microsoft (OneDrive + Excel via Graph) — à valider sur un tenant de test

> L'adaptateur Microsoft du gabarit est un **squelette non testé** : il suit la documentation Graph mais n'a pas été exécuté contre un vrai tenant M365. Le valider avant toute promesse au client.

| Point | Détail | Parade |
|---|---|---|
| Consentement administrateur | Beaucoup de DSI désactivent le consentement utilisateur | Demander `Files.ReadWrite.AppFolder` (portée minimale) ; fournir à la DSI la liste exacte des permissions et la justification |
| Création d'un classeur | Graph ne crée pas un `.xlsx` « de rien » | Téléverser un classeur vide modèle (`public/empty.xlsx`) dans `approot` puis créer les tables |
| Tables Excel | L'API `workbook` travaille sur des **tables** (`/workbook/tables`), pas sur des plages libres | Une table par entité, nom = nom du schéma, en-têtes en 1ʳᵉ ligne |
| Lignes de table | Pas d'identifiant natif | Colonne `id` du schéma ; retrouver l'index via `GET rows` puis `PATCH`/`DELETE …/rows/itemAt(index=n)` |
| Sessions de classeur | Écritures concurrentes lentes | `workbook-session-id` persistant pour les rafales d'écritures |
| Quotas / 429 | `Retry-After` | Respecter l'en-tête, regrouper (`$batch`) |
| Jeton | MSAL gère le cache et le renouvellement | `acquireTokenSilent`, repli `acquireTokenPopup` |
| Dossier d'app | `/me/drive/special/approot` est créé au premier accès | L'utilisateur le voit dans `Applications/<nom>` de son OneDrive |
| SharePoint | Les bibliothèques de sites demandent d'autres permissions (`Sites.*`) | Rester sur OneDrive de l'utilisateur sauf besoin explicite |
| Hébergement | GitHub Pages peut être refusé par la DSI | Alternative : SharePoint / serveur statique interne (URI de redirection à adapter) |
| Excel Online requis | Les fonctions `workbook` exigent Excel Online/OneDrive for Business | Vérifier la licence du compte |
