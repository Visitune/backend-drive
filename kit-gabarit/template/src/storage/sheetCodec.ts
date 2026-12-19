// Fonctions PURES (sans réseau) : conversion lignes <-> cellules, noms de colonnes, migration.
// Testées par scripts/smoke.ts. Communes aux adaptateurs Google et Microsoft.

import type { Cell, ColumnDef, Row, TableSchema } from './types';

/** 25569 jours séparent le 30/12/1899 (origine des sérials Sheets/Excel) du 01/01/1970. */
const SERIAL_EPOCH_OFFSET_DAYS = 25569;

const pad2 = (n: number) => String(n).padStart(2, '0');

/** A, B, …, Z, AA… (colonne n en base 1) */
export function columnName(columnNumber: number): string {
  let current = columnNumber;
  let result = '';
  while (current > 0) {
    const remainder = (current - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    current = Math.floor((current - 1) / 26);
  }
  return result;
}

/** Nombre sériel Sheets/Excel -> 'AAAA-MM-JJ' ou 'AAAA-MM-JJ HH:MM' (composants UTC : pas de décalage de fuseau). */
export function serialToDateString(serial: number): string {
  const ms = Math.round(((serial - SERIAL_EPOCH_OFFSET_DAYS) * 86400000) / 1000) * 1000;
  const d = new Date(ms);
  const date = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) return date;
  return `${date} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

/** Nombre tolérant : 12, '12', '1 234,5', '1234.5' ; undefined si vide/illisible. */
export function parseNumber(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : undefined;
  const cleaned = String(raw).replace(/[\s\u00a0]+/g, '').replace(',', '.');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

function decodeCell(col: ColumnDef, raw: unknown): Cell {
  if (raw === undefined || raw === null || raw === '') return undefined;
  switch (col.type) {
    case 'number':
      return parseNumber(raw);
    case 'boolean':
      return raw === true || String(raw).toLowerCase() === 'true';
    case 'date':
      // Saisie via l'app : texte ISO ; saisie/édition manuelle dans le classeur : nombre sériel
      return typeof raw === 'number' ? serialToDateString(raw) : String(raw);
    default:
      return String(raw);
  }
}

/** Ligne brute du classeur (valeurs non formatées) -> objet. Lecture PAR POSITION. */
export function decodeRow(table: TableSchema, values: unknown[], rowNumber: number): Row {
  const row: Row = { id: '' };
  table.columns.forEach((col, i) => {
    row[col.key] = decodeCell(col, values[i]);
  });
  // Ligne sans id (saisie à la main) : id de secours stable tant que la ligne ne bouge pas
  row.id = row.id ? String(row.id) : `row-${rowNumber}`;
  return row;
}

/** Objet -> cellules à écrire (RAW : aucune interprétation de formule, aucune dépendance à la locale). */
export function encodeRow(table: TableSchema, row: Row): Array<string | number | boolean> {
  return table.columns.map((col) => {
    const v = row[col.key];
    if (v === undefined || v === null) return '';
    return v;
  });
}

/** En-têtes à AJOUTER à droite (migration additive). Ne renomme ni ne supprime jamais rien. */
export function missingHeaders(existing: string[], table: TableSchema): string[] {
  const wanted = table.columns.map((c) => c.header);
  return wanted.slice(existing.length);
}

/** Identifiant stable, lisible, sans numéro de ligne. */
export function newId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/** Date locale -> 'AAAA-MM-JJ HH:MM' (valeur à stocker dans une colonne date). */
export function toDateString(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(
    d.getHours()
  )}:${pad2(d.getMinutes())}`;
}
