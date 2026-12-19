// Contrat de stockage commun à tous les adaptateurs (Google, Microsoft…).
// L'application n'appelle JAMAIS une API cloud directement : elle passe par un StorageAdapter.

export type ColumnType = 'string' | 'number' | 'boolean' | 'date';

export interface ColumnDef {
  /** Nom du champ dans l'objet Row */
  key: string;
  /** Libellé de l'en-tête dans le classeur (jamais utilisé pour lire : la lecture est par position) */
  header: string;
  type: ColumnType;
}

export interface TableSchema {
  /** Nom de l'onglet (Google) ou de la table (Excel) */
  name: string;
  /** La première colonne DOIT être { key: 'id' }. Ajouter les nouvelles colonnes à la FIN. */
  columns: ColumnDef[];
}

export type Cell = string | number | boolean | undefined;

export interface Row {
  id: string;
  [key: string]: Cell;
}

export interface Workspace {
  folderId: string;
  folderUrl: string;
  workbookId: string;
  workbookUrl: string;
  /** Identifiant numérique de chaque onglet (Google) — sert à supprimer une ligne */
  tableIds: Record<string, number>;
}

export interface StoredFile {
  id: string;
  url: string;
}

export interface StorageAdapter {
  /** Trouve ou crée dossier + classeur, crée les tables, ajoute les colonnes manquantes. Idempotent. */
  init(schema: TableSchema[]): Promise<Workspace>;
  readRows(table: string): Promise<Row[]>;
  appendRow(table: string, row: Row): Promise<void>;
  /** Retrouve la ligne par id au moment de l'écriture (jamais par numéro mémorisé). */
  updateRowById(table: string, row: Row): Promise<void>;
  deleteRowById(table: string, id: string): Promise<void>;
  /** `shareWith` : adresses à qui rendre le fichier lisible (équipe). Au mieux : un échec n'annule pas l'envoi. */
  uploadFile(name: string, blob: Blob, shareWith?: string[]): Promise<StoredFile>;
  /** Partage le classeur d'équipe (droit d'écriture) avec ces adresses. Réservé au propriétaire. */
  share?(emails: string[]): Promise<{ ok: string[]; failed: string[] }>;
}

/** Levée quand le jeton est absent/expiré : l'UI propose de se reconnecter sans perdre la saisie. */
export class AuthExpiredError extends Error {
  constructor(message = 'Votre session a expiré. Reconnectez-vous pour continuer.') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}
