// État d'équipe partagé par tous les écrans : personnes, actions, rôle de l'utilisateur courant.

import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { getAdapter } from '../data/sync';
import { useTable } from '../data/useTable';
import { newId, toDateString } from '../storage/sheetCodec';
import type { Workspace } from '../storage/types';
import { findPerson, roleOf } from './logic';
import { ACTIONS_TAB, PEOPLE_TAB } from './schema';
import type { ActionRow, Person, Role } from './types';

interface Team {
  email: string;
  demo: boolean;
  workspace: Workspace;
  people: Person[];
  actions: ActionRow[];
  me?: Person;
  role?: Role;
  /** Première lecture terminée (sinon « vous n'êtes pas dans la liste » pourrait s'afficher à tort) */
  loaded: boolean;
  pending: number;
  error: string | null;
  refresh: () => void;
  createAction: (a: ActionRow) => Promise<void>;
  /** Enregistre une action ; refuse si quelqu'un d'autre l'a modifiée entre-temps. */
  saveAction: (next: ActionRow, previous: ActionRow) => Promise<void>;
  addPerson: (p: { name: string; email: string; role: string }) => Promise<void>;
  updatePerson: (p: Person) => Promise<void>;
  share: (emails: string[]) => Promise<{ ok: string[]; failed: string[] }>;
}

const Ctx = createContext<Team | null>(null);

export function useTeam(): Team {
  const t = useContext(Ctx);
  if (!t) throw new Error('useTeam : hors TeamProvider');
  return t;
}

export function TeamProvider({ email, demo, workspace, children }: { email: string; demo: boolean; workspace: Workspace; children: ReactNode }) {
  const people = useTable<Person>(PEOPLE_TAB);
  const actions = useTable<ActionRow>(ACTIONS_TAB);

  const createAction = useCallback((a: ActionRow) => actions.add(a), [actions]);

  const saveAction = useCallback(
    async (next: ActionRow, previous: ActionRow) => {
      // Contrôle de conflit : si la ligne a changé depuis que l'écran l'a lue, on ne l'écrase pas.
      let fresh: ActionRow | undefined;
      try {
        fresh = (await getAdapter().readRows(ACTIONS_TAB)).find((r) => r.id === previous.id) as ActionRow | undefined;
      } catch {
        fresh = undefined; // hors ligne : on écrit quand même (dernier écrit gagne)
      }
      if (fresh && String(fresh.updatedAt ?? '') !== String(previous.updatedAt ?? '')) {
        void actions.refresh();
        throw new Error(
          `Cette action vient d’être modifiée${fresh.updatedBy ? ` par ${fresh.updatedBy}` : ''}. L’écran a été actualisé : relisez, puis recommencez.`
        );
      }
      await actions.update(next);
    },
    [actions]
  );

  const addPerson = useCallback(
    (p: { name: string; email: string; role: string }) =>
      people.add({
        id: newId('PER'),
        name: p.name.trim(),
        email: p.email.trim().toLowerCase(),
        role: p.role,
        active: true,
        addedAt: toDateString(),
      }),
    [people]
  );

  const share = useCallback(async (emails: string[]) => {
    const adapter = getAdapter();
    return adapter.share ? adapter.share(emails) : { ok: [], failed: emails };
  }, []);

  const value = useMemo<Team>(
    () => ({
      email,
      demo,
      workspace,
      people: people.rows,
      actions: actions.rows,
      me: findPerson(people.rows, email),
      role: roleOf(people.rows, email),
      loaded: people.loaded && actions.loaded,
      pending: Math.max(people.pending, actions.pending),
      error: people.error || actions.error,
      refresh: () => {
        void people.refresh();
        void actions.refresh();
      },
      createAction,
      saveAction,
      addPerson,
      updatePerson: (p) => people.update(p),
      share,
    }),
    [email, demo, workspace, people, actions, createAction, saveAction, addPerson, share]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
