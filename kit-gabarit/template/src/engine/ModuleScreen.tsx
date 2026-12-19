// Un module = onglets « Saisir » / « Historique » branchés sur les deux tables de la fiche.

import { useState } from 'react';
import { ActionDialog } from '../actions/ActionScreens';
import { canCreate } from '../actions/logic';
import { useTeam } from '../actions/TeamContext';
import { useTable } from '../data/useTable';
import type { Row } from '../storage/types';
import { ControlForm } from './ControlForm';
import { History } from './History';
import { linesTab } from './schemaBuilder';
import type { ModuleDef } from './types';

export function ModuleScreen({ mod, ready, author, withActions = false }: { mod: ModuleDef; ready: boolean; author: string; withActions?: boolean }) {
  const controls = useTable<Row>(mod.tab, ready);
  const lines = useTable<Row>(linesTab(mod), ready);
  const [view, setView] = useState<'saisir' | 'historique'>('saisir');
  const [focusId, setFocusId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ line: Row; control: Row } | null>(null);
  const team = withActions ? useTeam() : null; // eslint-disable-line react-hooks/rules-of-hooks -- withActions est constant pendant la vie du composant

  const pending = Math.max(controls.pending, lines.pending);
  const error = controls.error || lines.error;

  const tab = (k: 'saisir' | 'historique', label: string) => (
    <button type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)}
      className={`flex-1 min-h-[44px] rounded-xl text-sm font-semibold ${view === k ? 'bg-blue-700 text-white' : 'text-slate-700'}`}>{label}</button>
  );

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{mod.title}</h2>
        {mod.subtitle && <p className="text-xs text-slate-500">{mod.subtitle}</p>}
      </div>
      <div role="tablist" className="flex gap-1 bg-slate-100 rounded-2xl p-1">
        {tab('saisir', 'Saisir')}
        {tab('historique', `Historique (${controls.rows.length})`)}
      </div>
      {(pending > 0 || error) && (
        <p className={`text-xs ${error ? 'text-red-700' : 'text-slate-500'}`} role="status">
          {error ?? `${pending} écriture(s) en attente de synchronisation.`}
        </p>
      )}
      {view === 'saisir' ? (
        <ControlForm
          mod={mod}
          author={author}
          onSubmit={async (control, newLines) => {
            await controls.add(control);
            await lines.addMany(newLines);
            if (team) {
              // Après un contrôle avec écarts, on ouvre le détail pour assigner les actions
              setFocusId(control.id);
              setNotice(
                Number(control.nbNc) > 0 && canCreate(team.role)
                  ? `Contrôle enregistré : ${control.nbNc} écart(s). Créez maintenant les actions correspondantes.`
                  : 'Contrôle enregistré.'
              );
              setView('historique');
            }
          }}
        />
      ) : (
        <>
          <div className="flex justify-end text-xs text-slate-500">
            <button type="button" className="underline" onClick={() => { void controls.refresh(); void lines.refresh(); }}>
              {controls.loading || lines.loading ? 'Synchro…' : 'Actualiser'}
            </button>
          </div>
          {notice && (
            <p role="status" className="text-sm text-emerald-900 bg-emerald-50 border border-emerald-300 rounded-2xl p-3">{notice}</p>
          )}
          <History
            key={focusId ?? 'h'}
            initialOpenId={focusId}
            actions={team ? team.actions : undefined}
            onCreateAction={
              team && canCreate(team.role)
                ? (line, control) => setDraft({ line, control })
                : undefined
            }
            mod={mod}
            controls={controls.rows}
            lines={lines.rows}
            onDelete={(c) => {
              void lines.removeMany(lines.rows.filter((l) => l.controlId === c.id).map((l) => l.id));
              void controls.remove(c.id);
            }}
          />
          {draft && (
            <ActionDialog
              onClose={() => setDraft(null)}
              prefill={{
                title: `Corriger : ${String(draft.line.label)}`,
                description: String(draft.line.comment ?? ''),
                source: `${mod.title} · ${[...mod.header, ...(mod.footer ?? [])].slice(0, 2).map((f) => draft.control[f.key]).filter(Boolean).join(' · ')}`,
                sourceTab: mod.tab,
                sourceControlId: draft.control.id,
                sourceLineId: draft.line.id,
                originPhotoUrl: draft.line.photoUrl ? String(draft.line.photoUrl) : undefined,
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
