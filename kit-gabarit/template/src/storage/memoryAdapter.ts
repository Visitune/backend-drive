// Adaptateur « démo » : les données restent dans le navigateur (localStorage). Aucun compte, aucun réseau.
// Sert à essayer l'application sans configurer Google, et à la montrer en démonstration.
// Limites : une seule machine, une quinzaine de photos au plus (quota du navigateur).

import { newId } from './sheetCodec';
import type { Row, StorageAdapter, StoredFile, TableSchema, Workspace } from './types';

const KEY = 'demo_store_v1';
type Store = Record<string, Row[]>;

function load(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as Store;
  } catch {
    return {};
  }
}

function save(store: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // quota plein : la démo continue en mémoire seulement pour cette session
  }
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

export function resetDemoData() {
  localStorage.removeItem(KEY);
}

export function createMemoryAdapter(): StorageAdapter {
  const store = load();
  const table = (name: string) => (store[name] ??= []);

  return {
    async init(schema: TableSchema[]): Promise<Workspace> {
      schema.forEach((t) => table(t.name));
      save(store);
      return { folderId: 'demo', folderUrl: '#', workbookId: 'demo', workbookUrl: '#', tableIds: {} };
    },
    async readRows(name) {
      return structuredClone(table(name));
    },
    async appendRow(name, row) {
      table(name).push(structuredClone(row));
      save(store);
    },
    async updateRowById(name, row) {
      const rows = table(name);
      const i = rows.findIndex((r) => r.id === row.id);
      if (i < 0) throw new Error('Ligne introuvable (supprimée ailleurs ?).');
      rows[i] = structuredClone(row);
      save(store);
    },
    async deleteRowById(name, id) {
      store[name] = table(name).filter((r) => r.id !== id);
      save(store);
    },
    async share(emails) {
      return { ok: emails, failed: [] };
    },
    async uploadFile(_name, blob): Promise<StoredFile> {
      return { id: newId('FILE'), url: await toDataUrl(blob) };
    },
  };
}
