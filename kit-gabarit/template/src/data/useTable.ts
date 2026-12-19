// Hook générique : une table = rows + add/update/remove.
// Affichage instantané depuis le cache, écriture optimiste, rejeu automatique de la file.

import { useCallback, useEffect, useState } from 'react';
import type { Row } from '../storage/types';
import {
  enqueue,
  flushQueue,
  getAdapter,
  queueLength,
  readCache,
  subscribe,
  writeCache,
} from './sync';

export function useTable<T extends Row = Row>(table: string, enabled = true) {
  const [rows, setRows] = useState<T[]>(() => readCache(table) as T[]);
  const [loading, setLoading] = useState(false);
  /** true après la première lecture (réussie ou non) : évite d'afficher « introuvable » depuis un cache périmé */
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(queueLength());

  useEffect(() => subscribe(() => setPending(queueLength())), []);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const flushed = await flushQueue();
      if (flushed.error) setError(flushed.error);
      // Tant que des écritures attendent, on garde l'affichage optimiste (sinon on les « perdrait » visuellement)
      if (queueLength() === 0) {
        const fresh = (await getAdapter().readRows(table)) as T[];
        setRows(fresh);
        writeCache(table, fresh);
        if (!flushed.error) setError(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lecture impossible.');
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [enabled, table]);

  // Chargement initial + rafraîchissement au retour sur l'app / au retour du réseau
  useEffect(() => {
    void refresh();
    let last = Date.now();
    const onFocus = () => {
      if (document.visibilityState === 'hidden' || Date.now() - last < 8000) return;
      last = Date.now();
      void refresh();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refresh]);

  const apply = useCallback(
    (next: T[]) => {
      setRows(next);
      writeCache(table, next);
    },
    [table]
  );

  const add = useCallback(
    async (row: T) => {
      apply([...rows, row]);
      enqueue({ op: 'append', table, row });
      void flushQueue().then((r) => r.error && setError(r.error));
    },
    [rows, apply, table]
  );

  /** Ajoute plusieurs lignes d'un coup (une seule mise à jour d'affichage, ordre conservé dans la file). */
  const addMany = useCallback(
    async (batch: T[]) => {
      if (batch.length === 0) return;
      apply([...rows, ...batch]);
      batch.forEach((row) => enqueue({ op: 'append', table, row }));
      void flushQueue().then((r) => r.error && setError(r.error));
    },
    [rows, apply, table]
  );

  const update = useCallback(
    async (row: T) => {
      apply(rows.map((r) => (r.id === row.id ? row : r)));
      enqueue({ op: 'update', table, row });
      void flushQueue().then((r) => r.error && setError(r.error));
    },
    [rows, apply, table]
  );

  const remove = useCallback(
    async (id: string) => {
      apply(rows.filter((r) => r.id !== id));
      enqueue({ op: 'delete', table, id });
      void flushQueue().then((r) => r.error && setError(r.error));
    },
    [rows, apply, table]
  );

  const removeMany = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const set = new Set(ids);
      apply(rows.filter((r) => !set.has(r.id)));
      ids.forEach((id) => enqueue({ op: 'delete', table, id }));
      void flushQueue().then((r) => r.error && setError(r.error));
    },
    [rows, apply, table]
  );

  return { rows, loading, loaded, error, pending, refresh, add, addMany, update, remove, removeMany };
}
