# Fiches de contrôle

Une fiche = un type de contrôle. Le moteur (`src/engine/`) en tire tout seul :
les deux onglets du classeur (« Nom » et « Nom lignes »), le formulaire de saisie, l'historique, les indicateurs.

Fiches fournies : `hygiene.ts` (inspection d'une zone) et `reception.ts` (contrôle d'une livraison).

## Créer une nouvelle fiche (rondes, nettoyage, étalonnage, notes de frais…)
1. Copier `hygiene.ts` ou `reception.ts` sous un nouveau nom.
2. Changer `id`, `tab` (nom de l'onglet), `title`, `idPrefix`.
3. Décrire `header` (champs saisis avant la checklist) et, si utile, `footer` (conclusion, décision).
4. Lister les `points`. Types : `conforme` (conforme / non conforme / sans objet), `number` (avec `min`, `max`, `unit`), `choice` (avec `okOptions`), `text`.
   Options utiles : `critical`, `optional`, `photo` (`'onNc'` par défaut, `'always'`, `'off'`), `group`, `help`.
5. L'ajouter à `MODULES` dans `app.schema.ts`.
6. `npm run lint`, `npm test`, puis essayer sur http://localhost:5173/?demo

## Règles à ne pas casser une fois en production
- Ne jamais réutiliser ni renommer l'`id` d'un point ni la `key` d'un champ : ils servent de repère dans les classeurs existants.
- Pour ajouter un champ d'en-tête : le mettre à la fin de `header` ou `footer`. Ne jamais supprimer.
- Modifier un seuil (`min`, `max`) ne change pas les anciens contrôles : le résultat est enregistré à la saisie.
- 26 colonnes maximum par onglet si vous visez Microsoft (le test le vérifie).

## Ce que le moteur ne fait pas (cas à écrire à part)
- Calculs : moyennes, écarts, capabilité, cartes de contrôle (métrologie, contrôle pondéral).
- Listes de points qui dépendent d'une réponse précédente.
- Photos hors ligne : la photo est envoyée à la validation ; sans réseau, le contrôle peut être enregistré sans photo.
