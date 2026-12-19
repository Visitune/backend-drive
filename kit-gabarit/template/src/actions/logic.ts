// Règles du suivi d'actions : fonctions pures, testées par `npm test`.
// Attention : ces règles guident l'interface ; elles ne sont PAS une sécurité (tout éditeur du classeur
// peut modifier une ligne dans Google Sheets). Voir PRD §7.5.

import { newId } from '../storage/sheetCodec';
import type { ActionRow, Person, Role, Status } from './types';

const same = (a?: string, b?: string) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();

export const pad2 = (n: number) => String(n).padStart(2, '0');
export const dayString = (d: Date = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
/** 'AAAA-MM-JJ…' -> minuit local ; undefined si illisible */
export function parseDay(s: unknown): Date | undefined {
  const m = typeof s === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(s) : null;
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
}

export function findPerson(people: Person[], email: string | null | undefined): Person | undefined {
  if (!email) return undefined;
  return people.find((p) => p.active !== false && same(p.email, email));
}
export const roleOf = (people: Person[], email: string | null | undefined): Role | undefined =>
  findPerson(people, email)?.role as Role | undefined;

export const canCreate = (r?: Role) => r === 'pilote' || r === 'inspecteur' || r === 'verificateur';
export const canVerify = (r?: Role) => r === 'pilote' || r === 'verificateur';
export const canSeeAll = (r?: Role) => !!r && r !== 'responsable';
export const canRunControls = (r?: Role) => !!r && r !== 'responsable';
export const canAdmin = (r?: Role) => r === 'pilote';

export const isMine = (a: ActionRow, email: string | null | undefined) => same(a.owner, email ?? '');
/** Ouverte = pas encore vérifiée */
export const isOpen = (a: ActionRow) => a.status !== 'Vérifiée';
/** En retard : échéance passée et travail pas encore déclaré fait */
export function isOverdue(a: ActionRow, now: Date = new Date()): boolean {
  if (a.status !== 'À faire' && a.status !== 'En cours') return false;
  const due = parseDay(a.due);
  if (!due) return false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return due.getTime() < today.getTime();
}
export function daysLate(a: ActionRow, now: Date = new Date()): number {
  const due = parseDay(a.due);
  if (!due) return 0;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((today.getTime() - due.getTime()) / 86400000));
}

export interface Transition {
  to: Status;
  label: string;
  /** Un commentaire est exigé (réalisation, refus de vérification) */
  needsComment: boolean;
}

/** Transitions proposées à cet utilisateur pour cette action. */
export function transitionsFor(a: ActionRow, role: Role | undefined, email: string | null | undefined): Transition[] {
  const owner = isMine(a, email);
  const admin = role === 'pilote';
  const out: Transition[] = [];
  const doer = owner || admin;
  if (doer && a.status === 'À faire') out.push({ to: 'En cours', label: 'Commencer', needsComment: false });
  if (doer && (a.status === 'À faire' || a.status === 'En cours'))
    out.push({ to: 'Fait', label: 'Marquer comme faite', needsComment: true });
  if (doer && a.status === 'Fait') out.push({ to: 'En cours', label: 'Reprendre', needsComment: false });
  if (canVerify(role) && a.status === 'Fait') {
    out.push({ to: 'Vérifiée', label: 'Valider la clôture', needsComment: false });
    out.push({ to: 'En cours', label: 'Refuser, à reprendre', needsComment: true });
  }
  if (canVerify(role) && a.status === 'Vérifiée') out.push({ to: 'En cours', label: 'Rouvrir', needsComment: true });
  return out;
}

/** Applique une transition : horodatages et auteur cohérents. */
export function applyTransition(a: ActionRow, to: Status, by: string, now: string, comment?: string): ActionRow {
  const next: ActionRow = { ...a, status: to, updatedBy: by, updatedAt: now };
  if (comment !== undefined && comment.trim()) next.comment = comment.trim();
  if (to === 'Fait') {
    next.doneAt = now;
    next.verifiedBy = undefined;
    next.verifiedAt = undefined;
  } else if (to === 'Vérifiée') {
    next.verifiedBy = by;
    next.verifiedAt = now;
  } else {
    next.doneAt = undefined;
    next.verifiedBy = undefined;
    next.verifiedAt = undefined;
  }
  return next;
}

export function newAction(input: {
  title: string;
  description?: string;
  source?: string;
  sourceTab?: string;
  sourceControlId?: string;
  sourceLineId?: string;
  originPhotoUrl?: string;
  owner: Person;
  due: string;
  by: string;
  now: string;
}): ActionRow {
  return {
    id: newId('ACT'),
    title: input.title.trim(),
    description: input.description?.trim() || undefined,
    source: input.source,
    sourceTab: input.sourceTab,
    sourceControlId: input.sourceControlId,
    sourceLineId: input.sourceLineId,
    originPhotoUrl: input.originPhotoUrl,
    owner: (input.owner.email ?? '').trim().toLowerCase(),
    ownerName: input.owner.name,
    due: input.due,
    status: 'À faire',
    createdBy: input.by,
    createdAt: input.now,
    updatedBy: input.by,
    updatedAt: input.now,
  };
}

export interface OwnerStat {
  owner: string;
  name: string;
  open: number;
  overdue: number;
  toVerify: number;
  verified: number;
}
export interface Stats {
  total: number;
  open: number;
  overdue: number;
  toVerify: number;
  verified: number;
  /** % d'actions vérifiées sur le total ; undefined si aucune action */
  closeRate?: number;
  /** Délai moyen en jours entre création et réalisation ; undefined si aucune réalisée */
  avgDays?: number;
  byOwner: OwnerStat[];
}

export function computeStats(actions: ActionRow[], now: Date = new Date()): Stats {
  const open = actions.filter(isOpen);
  const verified = actions.filter((a) => a.status === 'Vérifiée');
  const done = actions.filter((a) => a.doneAt && a.createdAt);
  const days = done
    .map((a) => {
      const c = parseDay(a.createdAt)!;
      const d = parseDay(a.doneAt)!;
      return c && d ? Math.max(0, Math.round((d.getTime() - c.getTime()) / 86400000)) : undefined;
    })
    .filter((n): n is number => n !== undefined);
  const owners = new Map<string, OwnerStat>();
  for (const a of actions) {
    const key = (a.owner ?? '').toLowerCase();
    const o = owners.get(key) ?? { owner: key, name: a.ownerName || key, open: 0, overdue: 0, toVerify: 0, verified: 0 };
    if (isOpen(a)) o.open += 1;
    if (isOverdue(a, now)) o.overdue += 1;
    if (a.status === 'Fait') o.toVerify += 1;
    if (a.status === 'Vérifiée') o.verified += 1;
    owners.set(key, o);
  }
  return {
    total: actions.length,
    open: open.length,
    overdue: actions.filter((a) => isOverdue(a, now)).length,
    toVerify: actions.filter((a) => a.status === 'Fait').length,
    verified: verified.length,
    closeRate: actions.length ? Math.round((verified.length / actions.length) * 100) : undefined,
    avgDays: days.length ? Math.round((days.reduce((s, n) => s + n, 0) / days.length) * 10) / 10 : undefined,
    byOwner: [...owners.values()].sort((a, b) => b.overdue - a.overdue || b.open - a.open),
  };
}

/** Tri d'affichage : retards d'abord, puis échéance la plus proche ; les vérifiées à la fin. */
export function sortActions(list: ActionRow[], now: Date = new Date()): ActionRow[] {
  const rank = (a: ActionRow) => (a.status === 'Vérifiée' ? 3 : isOverdue(a, now) ? 0 : a.status === 'Fait' ? 2 : 1);
  return [...list].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r) return r;
    return (parseDay(a.due)?.getTime() ?? Infinity) - (parseDay(b.due)?.getTime() ?? Infinity);
  });
}

/** Lien d'invitation : ouvre l'application et rejoint le classeur d'équipe. */
export function inviteLink(base: string, workbookId: string, folderId?: string): string {
  const url = new URL(base);
  url.search = '';
  url.hash = '';
  url.searchParams.set('w', workbookId);
  if (folderId) url.searchParams.set('f', folderId);
  return url.toString();
}
