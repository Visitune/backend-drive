// Adaptateur actif + cache local + file d'écritures (hors-ligne / jeton expiré).
// Les écritures passent TOUJOURS par la file : elles survivent à un rechargement et sont rejouées
// dans l'ordre dès que le réseau et le jeton sont de retour.

import { AuthExpiredError, type Row, type StorageAdapter } from '../storage/types';

const PREFIX = 'app_v1';
const QUEUE_KEY = `${PREFIX}_queue`;
const cacheKey = (table: string) => `${PREFIX}_cache_${table}`;

export type Op =
  | { op: 'append'; table: string; row: Row }
  | { op: 'update'; table: string; row: Row }
  | { op: 'delete'; table: string; id: string };

let adapter: StorageAdapter | null = null;
let flushing = false;
const listeners = new Set<() => void>();

export function setAdapter(a: StorageAdapter | null) {
  adapter = a;
}

export function getAdapter(): StorageAdapter {
  if (!adapter) throw new Error('Stockage non initialisé.');
  return adapter;
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const notify = () => listeners.forEach((fn) => fn());

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota plein : on continue sans cache
  }
}

export const readCache = (table: string): Row[] => load<Row[]>(cacheKey(table), []);
export const writeCache = (table: string, rows: Row[]) => save(cacheKey(table), rows);

export const queueLength = (): number => load<Op[]>(QUEUE_KEY, []).length;

export function enqueue(op: Op) {
  save(QUEUE_KEY, [...load<Op[]>(QUEUE_KEY, []), op]);
  notify();
}

/** Rejoue la file dans l'ordre. S'arrête (en gardant le reste) si réseau/jeton indisponible. */
export async function flushQueue(): Promise<{ error?: string }> {
  if (flushing || !adapter) return {};
  flushing = true;
  try {
    for (;;) {
      const queue = load<Op[]>(QUEUE_KEY, []);
      const op = queue[0];
      if (!op) return {};
      try {
        if (op.op === 'append') await adapter.appendRow(op.table, op.row);
        else if (op.op === 'update') await adapter.updateRowById(op.table, op.row);
        else await adapter.deleteRowById(op.table, op.id);
      } catch (err) {
        if (err instanceof AuthExpiredError || err instanceof TypeError) return {}; // on réessaiera
        // Erreur définitive (ligne disparue, refus…) : on retire l'opération et on la signale
        save(QUEUE_KEY, queue.slice(1));
        notify();
        return { error: err instanceof Error ? err.message : 'Écriture refusée.' };
      }
      save(QUEUE_KEY, queue.slice(1));
      notify();
    }
  } finally {
    flushing = false;
  }
}

/** Efface cache et file locaux (changement d'espace, déconnexion sur un poste partagé). */
export function clearLocalData() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(`${PREFIX}_`) || k.startsWith('ctl_draft_'))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // stockage indisponible : rien à effacer
  }
  notify();
}
