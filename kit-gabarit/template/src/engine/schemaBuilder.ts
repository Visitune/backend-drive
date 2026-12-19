// Fabrique les tables du classeur à partir des fiches de contrôle.
// Règle de migration : on n'ajoute des colonnes qu'à la FIN (voir references/schema-declaratif.md).

import type { ColumnDef, TableSchema } from '../storage/types';
import type { HeaderField, ModuleDef } from './types';

export const linesTab = (m: ModuleDef) => `${m.tab} lignes`;

const columnOf = (f: HeaderField): ColumnDef => ({
  key: f.key,
  header: f.label,
  type: f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'string',
});

/** Colonnes de la table « contrôles » d'une fiche. */
export function controlColumns(m: ModuleDef): ColumnDef[] {
  return [
    { key: 'id', header: 'ID', type: 'string' },
    { key: 'date', header: 'Date', type: 'date' },
    ...m.header.map(columnOf),
    ...(m.footer ?? []).map(columnOf),
    { key: 'result', header: 'Résultat', type: 'string' },
    { key: 'nbPoints', header: 'Points évalués', type: 'number' },
    { key: 'nbNc', header: 'Non conformes', type: 'number' },
    { key: 'nbCritical', header: 'Critiques', type: 'number' },
    { key: 'comment', header: 'Commentaire', type: 'string' },
    { key: 'author', header: 'Saisi par', type: 'string' },
    { key: 'updatedAt', header: 'Modifié le', type: 'date' },
  ];
}

export const lineColumns: ColumnDef[] = [
  { key: 'id', header: 'ID', type: 'string' },
  { key: 'controlId', header: 'Contrôle', type: 'string' },
  { key: 'pointId', header: 'Point (code)', type: 'string' },
  { key: 'group', header: 'Section', type: 'string' },
  { key: 'label', header: 'Point', type: 'string' },
  { key: 'value', header: 'Valeur', type: 'string' },
  { key: 'num', header: 'Valeur numérique', type: 'number' },
  { key: 'conforme', header: 'Conforme', type: 'boolean' },
  { key: 'critical', header: 'Critique', type: 'boolean' },
  { key: 'comment', header: 'Remarque', type: 'string' },
  { key: 'photoUrl', header: 'Photo', type: 'string' },
];

export function buildSchema(modules: ModuleDef[]): TableSchema[] {
  return modules.flatMap((m) => [
    { name: m.tab, columns: controlColumns(m) },
    { name: linesTab(m), columns: lineColumns },
  ]);
}
