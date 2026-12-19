// Tables du suivi d'actions. Même règle que partout : colonnes ajoutées à la FIN uniquement.

import type { TableSchema } from '../storage/types';

export const PEOPLE_TAB = 'Personnes';
export const ACTIONS_TAB = 'Actions';

export const actionTables: TableSchema[] = [
  {
    name: PEOPLE_TAB,
    columns: [
      { key: 'id', header: 'ID', type: 'string' },
      { key: 'name', header: 'Nom', type: 'string' },
      { key: 'email', header: 'E-mail', type: 'string' },
      { key: 'role', header: 'Rôle', type: 'string' },
      { key: 'active', header: 'Actif', type: 'boolean' },
      { key: 'addedAt', header: 'Ajouté le', type: 'date' },
    ],
  },
  {
    name: ACTIONS_TAB,
    columns: [
      { key: 'id', header: 'ID', type: 'string' },
      { key: 'title', header: 'Action', type: 'string' },
      { key: 'description', header: 'Description', type: 'string' },
      { key: 'source', header: 'Origine', type: 'string' },
      { key: 'sourceTab', header: 'Fiche d’origine', type: 'string' },
      { key: 'sourceControlId', header: 'Contrôle d’origine', type: 'string' },
      { key: 'sourceLineId', header: 'Ligne d’origine', type: 'string' },
      { key: 'owner', header: 'Responsable (e-mail)', type: 'string' },
      { key: 'ownerName', header: 'Responsable', type: 'string' },
      { key: 'due', header: 'Échéance', type: 'date' },
      { key: 'status', header: 'Statut', type: 'string' },
      { key: 'comment', header: 'Commentaire', type: 'string' },
      { key: 'proofUrl', header: 'Preuve', type: 'string' },
      { key: 'createdBy', header: 'Créée par', type: 'string' },
      { key: 'createdAt', header: 'Créée le', type: 'date' },
      { key: 'doneAt', header: 'Réalisée le', type: 'date' },
      { key: 'verifiedBy', header: 'Vérifiée par', type: 'string' },
      { key: 'verifiedAt', header: 'Vérifiée le', type: 'date' },
      { key: 'updatedBy', header: 'Modifiée par', type: 'string' },
      { key: 'updatedAt', header: 'Modifiée le', type: 'date' },
      // Ajoutée en dernier : les classeurs existants reçoivent la colonne à droite sans rien décaler
      { key: 'originPhotoUrl', header: 'Photo de l’écart', type: 'string' },
    ],
  },
];
