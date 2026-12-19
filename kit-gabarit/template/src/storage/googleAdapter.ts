// Adaptateur Google : dossier Drive + classeur Sheets dans l'espace de l'utilisateur.
// Extrait et généralisé de Carnet Km (googleWorkspace.ts).

import { columnName, decodeRow, encodeRow, missingHeaders } from './sheetCodec';
import {
  AuthExpiredError,
  type Row,
  type StorageAdapter,
  type StoredFile,
  type TableSchema,
  type Workspace,
} from './types';

const DRIVE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';

export interface GoogleAdapterConfig {
  /** Renvoie un jeton valide (ou null si expiré) */
  getToken: () => Promise<string | null>;
  /** Identifiant technique de l'app : sert à retrouver SES dossier/classeur (appProperties) */
  appKey: string;
  folderName: string;
  workbookName: string;
  /** Rejoindre un classeur d'équipe existant (partagé avec ce compte) au lieu d'ouvrir le sien */
  joinWorkbookId?: string;
  /** Dossier d'équipe partagé (celui qui contient le classeur) : on y dépose les photos en priorité */
  joinFolderId?: string;
}

interface DriveItem {
  id: string;
  name: string;
  webViewLink?: string;
  modifiedTime?: string;
}

const DEFAULT_SHEET_TITLES = /^(Sheet1|Feuille 1|Feuil1|Hoja 1)$/i;

export function createGoogleAdapter(cfg: GoogleAdapterConfig): StorageAdapter {
  let workspace: Workspace | null = null;
  let schema: TableSchema[] = [];
  let initPromise: Promise<Workspace> | null = null;

  async function gfetch(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await cfg.getToken();
    if (!token) throw new AuthExpiredError();
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    const res = await fetch(url, { ...init, headers });
    if (res.status === 401) throw new AuthExpiredError();
    if (!res.ok) {
      let message = `Erreur Google API (${res.status})`;
      try {
        const payload = (await res.json()) as { error?: { message?: string } };
        if (payload?.error?.message) message = payload.error.message;
      } catch {
        // corps non JSON
      }
      throw new Error(message);
    }
    return res;
  }

  const jsonInit = (method: string, body: unknown): RequestInit => ({
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  /** 'Mon onglet'!A1:C1 encodé pour l'URL */
  const range = (table: string, a1: string) =>
    encodeURIComponent(`'${table.replace(/'/g, "''")}'!${a1}`);

  const tableOf = (name: string): TableSchema => {
    const t = schema.find((s) => s.name === name);
    if (!t) throw new Error(`Table inconnue : ${name}`);
    return t;
  };

  async function findByRole(mimeType: string, role: string): Promise<DriveItem[]> {
    const q = encodeURIComponent(
      `mimeType='${mimeType}' and appProperties has { key='appRole' and value='${cfg.appKey}-${role}' } and trashed=false`
    );
    const res = await gfetch(
      `${DRIVE}/files?q=${q}&orderBy=modifiedTime desc&fields=files(id,name,webViewLink,modifiedTime)&pageSize=10`
    );
    return ((await res.json()) as { files?: DriveItem[] }).files ?? [];
  }

  async function createItem(body: Record<string, unknown>): Promise<DriveItem> {
    const res = await gfetch(
      `${DRIVE}/files?fields=id,name,webViewLink`,
      jsonInit('POST', body)
    );
    return (await res.json()) as DriveItem;
  }

  async function countRows(workbookId: string, table: TableSchema): Promise<number> {
    try {
      const res = await gfetch(`${SHEETS}/${workbookId}/values/${range(table.name, 'A2:A')}`);
      return (((await res.json()) as { values?: unknown[][] }).values ?? []).length;
    } catch {
      return 0;
    }
  }

  /** Crée les onglets manquants, écrit/complète les en-têtes. Retourne sheetId par table. */
  async function ensureTables(workbookId: string): Promise<Record<string, number>> {
    const metaUrl = `${SHEETS}/${workbookId}?fields=sheets(properties(sheetId,title))`;
    type Meta = { sheets: Array<{ properties: { sheetId: number; title: string } }> };
    let meta = (await (await gfetch(metaUrl)).json()) as Meta;

    const missing = schema.filter((t) => !meta.sheets.some((s) => s.properties.title === t.name));
    if (missing.length > 0) {
      const requests: Array<Record<string, unknown>> = [];
      const usedTitles = new Set(schema.map((t) => t.name));
      const defaultSheet = meta.sheets.find(
        (s) => DEFAULT_SHEET_TITLES.test(s.properties.title) && !usedTitles.has(s.properties.title)
      );
      const toAdd = [...missing];
      if (defaultSheet) {
        // On récupère l'onglet vide par défaut plutôt que d'en laisser un inutile
        const first = toAdd.shift()!;
        requests.push({
          updateSheetProperties: {
            properties: {
              sheetId: defaultSheet.properties.sheetId,
              title: first.name,
              gridProperties: { frozenRowCount: 1 },
            },
            fields: 'title,gridProperties.frozenRowCount',
          },
        });
      }
      for (const t of toAdd) {
        requests.push({
          addSheet: { properties: { title: t.name, gridProperties: { frozenRowCount: 1 } } },
        });
      }
      await gfetch(`${SHEETS}/${workbookId}:batchUpdate`, jsonInit('POST', { requests }));
      meta = (await (await gfetch(metaUrl)).json()) as Meta;
    }

    const ids: Record<string, number> = {};
    for (const t of schema) {
      const sheet = meta.sheets.find((s) => s.properties.title === t.name);
      if (!sheet) throw new Error(`Impossible d'initialiser l'onglet ${t.name}.`);
      ids[t.name] = sheet.properties.sheetId;
    }

    // En-têtes : on compare avec la ligne 1 existante et on AJOUTE ce qui manque à droite
    const headerRes = await gfetch(
      `${SHEETS}/${workbookId}/values:batchGet?${schema
        .map((t) => `ranges=${range(t.name, `A1:${columnName(t.columns.length)}1`)}`)
        .join('&')}`
    );
    const headerData = (await headerRes.json()) as { valueRanges?: Array<{ values?: string[][] }> };

    const data: Array<{ range: string; values: string[][] }> = [];
    const formats: Array<Record<string, unknown>> = [];
    schema.forEach((t, i) => {
      const existing = headerData.valueRanges?.[i]?.values?.[0] ?? [];
      const toWrite = missingHeaders(existing, t);
      if (toWrite.length === 0) return;
      const first = columnName(existing.length + 1);
      const last = columnName(t.columns.length);
      data.push({ range: `'${t.name.replace(/'/g, "''")}'!${first}1:${last}1`, values: [toWrite] });
      formats.push({
        repeatCell: {
          range: { sheetId: ids[t.name], startRowIndex: 0, endRowIndex: 1 },
          cell: { userEnteredFormat: { textFormat: { bold: true } } },
          fields: 'userEnteredFormat.textFormat.bold',
        },
      });
    });
    if (data.length > 0) {
      await gfetch(
        `${SHEETS}/${workbookId}/values:batchUpdate`,
        jsonInit('POST', { valueInputOption: 'RAW', data })
      );
      await gfetch(`${SHEETS}/${workbookId}:batchUpdate`, jsonInit('POST', { requests: formats }));
    }
    return ids;
  }

  let ownFolderPromise: Promise<DriveItem> | null = null;
  /** Son propre dossier d'application (créé à la demande) */
  function ownFolder(): Promise<DriveItem> {
    ownFolderPromise ??= (async () => {
      const existing = (await findByRole('application/vnd.google-apps.folder', 'folder'))[0];
      if (existing) return existing;
      return createItem({
        name: cfg.folderName,
        mimeType: 'application/vnd.google-apps.folder',
        appProperties: { appRole: `${cfg.appKey}-folder` },
      });
    })().catch((err) => {
      ownFolderPromise = null;
      throw err;
    });
    return ownFolderPromise;
  }

  async function doInit(): Promise<Workspace> {
    // Classeur d'équipe : on le rejoint par son identifiant (étendue spreadsheets, pas de sélecteur de fichiers)
    if (cfg.joinWorkbookId) {
      let tableIds: Record<string, number>;
      try {
        tableIds = await ensureTables(cfg.joinWorkbookId);
      } catch (err) {
        if (err instanceof AuthExpiredError) throw err;
        throw new Error(
          "Ce classeur d'équipe n'est pas accessible avec votre compte. Demandez au responsable de l'application de le partager avec votre adresse."
        );
      }
      return {
        folderId: cfg.joinFolderId ?? '',
        folderUrl: cfg.joinFolderId ? `https://drive.google.com/drive/folders/${cfg.joinFolderId}` : '',
        workbookId: cfg.joinWorkbookId,
        workbookUrl: `https://docs.google.com/spreadsheets/d/${cfg.joinWorkbookId}`,
        tableIds,
      };
    }

    const folder = await ownFolder();

    // Classeur : s'il y en a plusieurs (course, doublon), on garde le plus rempli
    const books = await findByRole('application/vnd.google-apps.spreadsheet', 'workbook');
    let book: DriveItem | undefined = books[0];
    if (books.length > 1) {
      const scored = await Promise.all(
        books.slice(0, 5).map(async (b) => ({ b, n: await countRows(b.id, schema[0]) }))
      );
      scored.sort((x, y) => y.n - x.n);
      book = scored[0].b;
    }
    if (!book) {
      book = await createItem({
        name: cfg.workbookName,
        mimeType: 'application/vnd.google-apps.spreadsheet',
        parents: [folder.id],
        appProperties: { appRole: `${cfg.appKey}-workbook` },
      });
    }

    const tableIds = await ensureTables(book.id);
    return {
      folderId: folder.id,
      folderUrl: folder.webViewLink || `https://drive.google.com/drive/folders/${folder.id}`,
      workbookId: book.id,
      workbookUrl: book.webViewLink || `https://docs.google.com/spreadsheets/d/${book.id}`,
      tableIds,
    };
  }

  const ready = async (): Promise<Workspace> => {
    if (!workspace) throw new Error("Stockage non initialisé : appelez init(schema) d'abord.");
    return workspace;
  };

  /** Numéro de ligne d'un id, relu à l'instant de l'écriture (tri/suppressions manuelles tolérés). */
  async function resolveRowNumber(table: string, id: string): Promise<number> {
    const ws = await ready();
    const res = await gfetch(
      `${SHEETS}/${ws.workbookId}/values/${range(table, 'A2:A')}?valueRenderOption=UNFORMATTED_VALUE`
    );
    const col = ((await res.json()) as { values?: unknown[][] }).values ?? [];
    const idx = col.findIndex((r) => String(r[0] ?? '') === id);
    if (idx >= 0) return idx + 2;
    const fallback = /^row-(\d+)$/.exec(id); // ligne saisie à la main, sans id
    if (fallback && col[Number(fallback[1]) - 2] !== undefined) return Number(fallback[1]);
    throw new Error('Ligne introuvable. Actualisez puis réessayez.');
  }

  return {
    async init(s) {
      schema = s;
      // Une seule initialisation à la fois : évite de créer deux classeurs en cas de course
      if (!initPromise) {
        initPromise = doInit().finally(() => {
          initPromise = null;
        });
      }
      workspace = await initPromise;
      return workspace;
    },

    async readRows(table) {
      const ws = await ready();
      const t = tableOf(table);
      const res = await gfetch(
        `${SHEETS}/${ws.workbookId}/values/${range(table, `A2:${columnName(t.columns.length)}`)}?valueRenderOption=UNFORMATTED_VALUE`
      );
      const values = ((await res.json()) as { values?: unknown[][] }).values ?? [];
      return values
        .map((row, i) => ({ row, n: i + 2 }))
        .filter(({ row }) => row.some((v) => v !== undefined && v !== null && v !== ''))
        .map(({ row, n }) => decodeRow(t, row, n));
    },

    async appendRow(table, row) {
      const ws = await ready();
      const t = tableOf(table);
      await gfetch(
        `${SHEETS}/${ws.workbookId}/values/${range(table, `A:${columnName(t.columns.length)}`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
        jsonInit('POST', { values: [encodeRow(t, row)] })
      );
    },

    async updateRowById(table, row) {
      const ws = await ready();
      const t = tableOf(table);
      const n = await resolveRowNumber(table, row.id);
      await gfetch(
        `${SHEETS}/${ws.workbookId}/values/${range(table, `A${n}:${columnName(t.columns.length)}${n}`)}?valueInputOption=RAW`,
        jsonInit('PUT', { values: [encodeRow(t, row)] })
      );
    },

    async deleteRowById(table, id) {
      const ws = await ready();
      tableOf(table);
      const n = await resolveRowNumber(table, id);
      await gfetch(
        `${SHEETS}/${ws.workbookId}:batchUpdate`,
        jsonInit('POST', {
          requests: [
            {
              deleteDimension: {
                range: {
                  sheetId: ws.tableIds[table],
                  dimension: 'ROWS',
                  startIndex: n - 1,
                  endIndex: n,
                },
              },
            },
          ],
        })
      );
    },

    async uploadFile(name, blob, shareWith): Promise<StoredFile> {
      await ready();
      const mimeType = blob.type || 'application/octet-stream';
      const post = async (parent: string): Promise<{ id: string; webViewLink?: string }> => {
        const boundary = `b_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const meta = JSON.stringify({ name, parents: [parent], mimeType });
        const body = new Blob(
          [
            `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n`,
            `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
            blob,
            `\r\n--${boundary}--`,
          ],
          { type: `multipart/related; boundary=${boundary}` }
        );
        const res = await gfetch(`${DRIVE_UPLOAD}/files?uploadType=multipart&fields=id,webViewLink`, {
          method: 'POST',
          headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
          body,
        });
        return (await res.json()) as { id: string; webViewLink?: string };
      };

      let f: { id: string; webViewLink?: string } | null = null;
      let inSharedFolder = false;
      const shared = cfg.joinFolderId || (workspace?.folderId ?? '');
      if (cfg.joinFolderId && shared) {
        // 1. Dossier d'équipe partagé : tout le monde y a accès, aucun partage par fichier nécessaire.
        try {
          f = await post(shared);
          inSharedFolder = true;
        } catch (err) {
          if (err instanceof AuthExpiredError) throw err;
          // L'étendue étroite de Google peut refuser un dossier créé par quelqu'un d'autre : repli ci-dessous.
        }
      }
      if (!f) f = await post((await ownFolder()).id); // 2. Son propre Drive, puis partage fichier par fichier
      if (!inSharedFolder && shareWith?.length) {
        await Promise.allSettled(
          [...new Set(shareWith)].map((emailAddress) =>
            gfetch(
              `${DRIVE}/files/${f!.id}/permissions?sendNotificationEmail=false`,
              jsonInit('POST', { role: 'reader', type: 'user', emailAddress })
            )
          )
        );
      }
      return { id: f.id, url: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view` };
    },

    async share(emails) {
      const ws = await ready();
      const ok: string[] = [];
      const failed: string[] = [];
      for (const emailAddress of [...new Set(emails)]) {
        try {
          await gfetch(
            `${DRIVE}/files/${ws.workbookId}/permissions?sendNotificationEmail=false`,
            jsonInit('POST', { role: 'writer', type: 'user', emailAddress })
          );
          ok.push(emailAddress);
        } catch {
          failed.push(emailAddress);
        }
      }
      return { ok, failed };
    },
  };
}
