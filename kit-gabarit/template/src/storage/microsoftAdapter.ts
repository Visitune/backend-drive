// Adaptateur Microsoft (OneDrive + Excel via Microsoft Graph).
//
// ⚠ SQUELETTE NON TESTÉ : écrit d'après la documentation Graph, jamais exécuté contre un vrai
// tenant M365. À valider sur un tenant de test avant toute promesse à un client
// (voir references/pieges-microsoft.md).
//
// Principe : le classeur « data.xlsx » vit dans le dossier d'application OneDrive (approot) ;
// chaque table du schéma est une TABLE Excel (même nom). Les lignes se retrouvent par la
// colonne id, jamais par un index mémorisé.

import { decodeRow, encodeRow, missingHeaders } from './sheetCodec';
import {
  AuthExpiredError,
  type Row,
  type StorageAdapter,
  type StoredFile,
  type TableSchema,
  type Workspace,
} from './types';

const GRAPH = 'https://graph.microsoft.com/v1.0';

export interface MicrosoftAdapterConfig {
  getToken: () => Promise<string | null>;
  /** Nom du classeur dans le dossier d'application, ex. 'data.xlsx' */
  workbookFile: string;
  /** URL d'un .xlsx VIDE à téléverser au premier lancement (Graph ne crée pas de classeur « de rien ») */
  emptyWorkbookUrl: string;
}

export function createMicrosoftAdapter(cfg: MicrosoftAdapterConfig): StorageAdapter {
  let workspace: Workspace | null = null;
  let schema: TableSchema[] = [];

  async function gfetch(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await cfg.getToken();
    if (!token) throw new AuthExpiredError();
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    const res = await fetch(url.startsWith('http') ? url : `${GRAPH}${url}`, { ...init, headers });
    if (res.status === 401) throw new AuthExpiredError();
    if (res.status === 429) {
      const wait = Number(res.headers.get('Retry-After') ?? '2');
      await new Promise((r) => setTimeout(r, wait * 1000));
      return gfetch(url, init);
    }
    return res;
  }

  async function ok(res: Response): Promise<Response> {
    if (res.ok) return res;
    let message = `Erreur Microsoft Graph (${res.status})`;
    try {
      const p = (await res.json()) as { error?: { message?: string } };
      if (p?.error?.message) message = p.error.message;
    } catch {
      // corps non JSON
    }
    throw new Error(message);
  }

  const json = (method: string, body: unknown): RequestInit => ({
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const tableOf = (name: string): TableSchema => {
    const t = schema.find((s) => s.name === name);
    if (!t) throw new Error(`Table inconnue : ${name}`);
    return t;
  };

  const base = () => {
    if (!workspace) throw new Error("Stockage non initialisé : appelez init(schema) d'abord.");
    return `/me/drive/items/${workspace.workbookId}/workbook`;
  };

  async function ensureWorkbook(): Promise<{ id: string; webUrl: string; folderId: string }> {
    const path = `/me/drive/special/approot:/${encodeURIComponent(cfg.workbookFile)}`;
    let res = await gfetch(path);
    if (res.status === 404) {
      const empty = await (await fetch(cfg.emptyWorkbookUrl)).blob();
      res = await ok(
        await gfetch(`${path}:/content`, {
          method: 'PUT',
          headers: {
            'Content-Type':
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
          body: empty,
        })
      );
    } else {
      await ok(res);
    }
    const item = (await res.json()) as {
      id: string;
      webUrl: string;
      parentReference?: { id: string };
    };
    return { id: item.id, webUrl: item.webUrl, folderId: item.parentReference?.id ?? '' };
  }

  async function ensureTable(t: TableSchema) {
    const wb = base();
    const headers = t.columns.map((c) => c.header);
    const existing = await gfetch(`${wb}/tables/${encodeURIComponent(t.name)}/columns?$select=name`);
    if (existing.status === 404) {
      // Feuille + en-têtes + table
      await ok(await gfetch(`${wb}/worksheets/add`, json('POST', { name: t.name })));
      const lastCol = String.fromCharCode(64 + headers.length); // ≤ 26 colonnes dans ce squelette
      await ok(
        await gfetch(
          `${wb}/worksheets/${encodeURIComponent(t.name)}/range(address='A1:${lastCol}1')`,
          json('PATCH', { values: [headers] })
        )
      );
      const created = await ok(
        await gfetch(
          `${wb}/tables/add`,
          json('POST', { address: `${t.name}!A1:${lastCol}1`, hasHeaders: true })
        )
      );
      const { id } = (await created.json()) as { id: string };
      await ok(await gfetch(`${wb}/tables/${id}`, json('PATCH', { name: t.name })));
      return;
    }
    await ok(existing);
    const cols = ((await existing.json()) as { value: Array<{ name: string }> }).value.map(
      (c) => c.name
    );
    for (const h of missingHeaders(cols, t)) {
      // Migration additive : nouvelle colonne à droite
      await ok(
        await gfetch(
          `${wb}/tables/${encodeURIComponent(t.name)}/columns/add`,
          json('POST', { name: h, values: [[h]] })
        )
      );
    }
  }

  async function readValues(table: string): Promise<unknown[][]> {
    const res = await ok(
      await gfetch(`${base()}/tables/${encodeURIComponent(table)}/range?$select=values`)
    );
    const { values } = (await res.json()) as { values: unknown[][] };
    return values.slice(1); // 1ʳᵉ ligne = en-têtes
  }

  async function indexOfId(table: string, id: string): Promise<number> {
    const rows = await readValues(table);
    const idx = rows.findIndex((r) => String(r[0] ?? '') === id);
    if (idx < 0) throw new Error('Ligne introuvable. Actualisez puis réessayez.');
    return idx;
  }

  return {
    async init(s) {
      schema = s;
      const wb = await ensureWorkbook();
      workspace = {
        folderId: wb.folderId,
        folderUrl: wb.webUrl,
        workbookId: wb.id,
        workbookUrl: wb.webUrl,
        tableIds: {},
      };
      for (const t of schema) await ensureTable(t);
      return workspace;
    },

    async readRows(table) {
      const t = tableOf(table);
      return (await readValues(table))
        .map((row, i) => ({ row, n: i + 2 }))
        .filter(({ row }) => row.some((v) => v !== null && v !== ''))
        .map(({ row, n }) => decodeRow(t, row, n));
    },

    async appendRow(table, row: Row) {
      const t = tableOf(table);
      await ok(
        await gfetch(
          `${base()}/tables/${encodeURIComponent(table)}/rows/add`,
          json('POST', { values: [encodeRow(t, row)] })
        )
      );
    },

    async updateRowById(table, row: Row) {
      const t = tableOf(table);
      const idx = await indexOfId(table, row.id);
      await ok(
        await gfetch(
          `${base()}/tables/${encodeURIComponent(table)}/rows/itemAt(index=${idx})`,
          json('PATCH', { values: [encodeRow(t, row)] })
        )
      );
    },

    async deleteRowById(table, id) {
      tableOf(table);
      const idx = await indexOfId(table, id);
      await ok(
        await gfetch(`${base()}/tables/${encodeURIComponent(table)}/rows/itemAt(index=${idx})`, {
          method: 'DELETE',
        })
      );
    },

    async uploadFile(name, blob): Promise<StoredFile> {
      const res = await ok(
        await gfetch(`/me/drive/special/approot:/files/${encodeURIComponent(name)}:/content`, {
          method: 'PUT',
          headers: { 'Content-Type': blob.type || 'application/octet-stream' },
          body: blob,
        })
      );
      const f = (await res.json()) as { id: string; webUrl: string };
      return { id: f.id, url: f.webUrl };
    },
  };
}
