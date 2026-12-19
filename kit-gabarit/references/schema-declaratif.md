# Schéma déclaratif

Un seul fichier décrit les données : `app.schema.ts`.

```ts
import type { TableSchema } from './src/storage/types';

export const SCHEMA: TableSchema[] = [
  {
    name: 'Missions',
    columns: [
      { key: 'id', header: 'ID', type: 'string' },
      { key: 'name', header: 'Nom', type: 'string' },
      { key: 'createdAt', header: 'Date création', type: 'date' },
    ],
  },
];
```

## Types de colonnes
| type | Écrit dans le Sheet | Lu (valeur brute) |
|---|---|---|
| `string` | texte | texte |
| `number` | nombre | nombre (accepte aussi « 1 234,5 » saisi à la main) |
| `boolean` | `TRUE`/`FALSE` | booléen |
| `date` | **texte ISO local `AAAA-MM-JJ HH:MM`**, écrit en `RAW` (triable, identique quelle que soit la locale, aucune interprétation de formule) | texte tel quel ; si l'utilisateur a retapé la cellule à la main, Sheets renvoie un nombre sériel → reconverti en `AAAA-MM-JJ HH:MM` |

## Règles d'évolution
- **Ajouter** une colonne : la mettre **à la fin** de `columns`. Les anciens classeurs reçoivent l'en-tête au prochain lancement ; les anciennes lignes ont une cellule vide (le décodeur renvoie `undefined`).
- **Renommer** un en-tête : changer `header` uniquement si l'ancien en-tête n'existe nulle part ; sinon créer une nouvelle colonne et migrer à la main. Le code lit **par position**, pas par libellé.
- **Supprimer** : ne pas supprimer, ne plus utiliser (ou colonne `archived`).
- **Changer l'ordre** : interdit (casse les anciens classeurs).

## Identifiants
`newId('MIS')` → `MIS-m5k3x9-7f2a`. Jamais le numéro de ligne. Les lignes sans id (saisies à la main) reçoivent un id de secours `row-<n>` à la lecture ; l'adaptateur refuse de les modifier si la ligne a bougé.

## Volume
Prévoir un champ de période (année) pour pouvoir archiver : nouvel onglet `Trajets_2026`, ou nouveau classeur, sans changer le schéma.
