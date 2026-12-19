// Écrans du suivi : « Mes actions » (personnel), « Suivi » (vue d'ensemble), création d'une action.

import { useMemo, useState, type FormEvent } from 'react';
import { toDateString } from '../storage/sheetCodec';
import { ActionCard } from './ActionCard';
import { addDays, canCreate, computeStats, dayString, isMine, isOpen, isOverdue, newAction, sortActions } from './logic';
import { useTeam } from './TeamContext';
import type { ActionRow } from './types';

const chip = (active: boolean) =>
  `min-h-[40px] px-3 rounded-full border text-xs font-semibold ${active ? 'bg-blue-700 border-blue-700 text-white' : 'bg-white border-slate-300 text-slate-700'}`;

function Kpi({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-3">
      <p className="text-[11px] uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`text-xl font-bold ${tone ?? 'text-slate-900'}`}>{value}</p>
    </div>
  );
}

/** Tableau de bord personnel : seulement les actions dont je suis responsable. */
export function MyActions() {
  const team = useTeam();
  const [filter, setFilter] = useState<'open' | 'all' | 'done'>('open');
  const mine = useMemo(() => team.actions.filter((a) => isMine(a, team.email)), [team.actions, team.email]);
  const shown = sortActions(mine.filter((a) => (filter === 'open' ? isOpen(a) && a.status !== 'Fait' : filter === 'done' ? a.status === 'Fait' || a.status === 'Vérifiée' : true)));
  const todo = mine.filter((a) => a.status === 'À faire' || a.status === 'En cours').length;
  const late = mine.filter((a) => isOverdue(a)).length;
  const waiting = mine.filter((a) => a.status === 'Fait').length;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Bonjour {team.me?.name?.split(' ')[0] ?? ''}</h2>
        <p className="text-xs text-slate-500">Cette liste ne montre que les actions dont vous êtes responsable.</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Kpi label="À traiter" value={todo} />
        <Kpi label="En retard" value={late} tone={late ? 'text-red-700' : undefined} />
        <Kpi label="À vérifier" value={waiting} />
      </div>
      <div className="flex gap-2">
        {([['open', 'À traiter'], ['done', 'Terminées'], ['all', 'Toutes']] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={chip(filter === k)}>{l}</button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-slate-500 text-center py-8">
          {mine.length === 0 ? 'Aucune action ne vous est assignée pour le moment.' : 'Rien dans cette catégorie.'}
        </p>
      ) : (
        <ul className="space-y-2">{shown.map((a) => <ActionCard key={a.id} a={a} />)}</ul>
      )}
    </div>
  );
}

/** Vue d'ensemble : toutes les actions, indicateurs, filtres, création manuelle. */
export function AllActions() {
  const team = useTeam();
  const [status, setStatus] = useState<'open' | 'late' | 'verify' | 'closed' | 'all'>('open');
  const [owner, setOwner] = useState('');
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const stats = useMemo(() => computeStats(team.actions), [team.actions]);
  const q = query.trim().toLowerCase();
  const shown = sortActions(
    team.actions
      .filter((a) => (status === 'open' ? isOpen(a) : status === 'late' ? isOverdue(a) : status === 'verify' ? a.status === 'Fait' : status === 'closed' ? a.status === 'Vérifiée' : true))
      .filter((a) => !owner || (a.owner ?? '') === owner)
      .filter((a) => !q || [a.title, a.source, a.ownerName, a.description].some((v) => String(v ?? '').toLowerCase().includes(q)))
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Suivi des actions</h2>
          <p className="text-xs text-slate-500">Vue d’ensemble de l’équipe.</p>
        </div>
        {canCreate(team.role) && (
          <button type="button" onClick={() => setCreating(true)} className="min-h-[44px] px-4 rounded-xl bg-blue-700 text-white text-sm font-semibold">Nouvelle action</button>
        )}
      </div>
      {creating && <ActionDialog onClose={() => setCreating(false)} />}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Kpi label="Ouvertes" value={stats.open} />
        <Kpi label="En retard" value={stats.overdue} tone={stats.overdue ? 'text-red-700' : undefined} />
        <Kpi label="À vérifier" value={stats.toVerify} />
        <Kpi label="Clôturées" value={stats.closeRate === undefined ? '–' : `${stats.closeRate} %`} />
      </div>
      {stats.avgDays !== undefined && (
        <p className="text-xs text-slate-500">Délai moyen de réalisation : {String(stats.avgDays).replace('.', ',')} jour(s).</p>
      )}

      {stats.byOwner.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr><th className="text-left p-2">Responsable</th><th className="p-2">Ouvertes</th><th className="p-2">Retard</th><th className="p-2">À vérifier</th></tr>
            </thead>
            <tbody>
              {stats.byOwner.map((o) => (
                <tr key={o.owner} className={`border-t border-slate-100 cursor-pointer ${owner === o.owner ? 'bg-blue-50' : ''}`} onClick={() => setOwner(owner === o.owner ? '' : o.owner)}>
                  <td className="p-2 font-semibold text-slate-800">{o.name}</td>
                  <td className="p-2 text-center">{o.open}</td>
                  <td className={`p-2 text-center ${o.overdue ? 'font-bold text-red-700' : ''}`}>{o.overdue}</td>
                  <td className="p-2 text-center">{o.toVerify}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <input className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl text-sm bg-white" placeholder="Rechercher une action, un responsable…"
        value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {([['open', 'Ouvertes'], ['late', 'En retard'], ['verify', 'À vérifier'], ['closed', 'Clôturées'], ['all', 'Toutes']] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)} className={chip(status === k)}>{l}</button>
        ))}
        {owner && <button type="button" onClick={() => setOwner('')} className={chip(true)}>Responsable : {team.people.find((p) => (p.email ?? '') === owner)?.name ?? owner} ×</button>}
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-slate-500 text-center py-8">Aucune action pour ces filtres.</p>
      ) : (
        <ul className="space-y-2">{shown.map((a) => <ActionCard key={a.id} a={a} showOwner />)}</ul>
      )}
    </div>
  );
}

/** Création d'une action (depuis un écart ou à la main). */
export function ActionDialog({
  onClose,
  prefill,
}: {
  onClose: () => void;
  prefill?: { title?: string; description?: string; source?: string; sourceTab?: string; sourceControlId?: string; sourceLineId?: string; originPhotoUrl?: string };
}) {
  const team = useTeam();
  const owners = team.people.filter((p) => p.active !== false);
  const [title, setTitle] = useState(prefill?.title ?? '');
  const [description, setDescription] = useState(prefill?.description ?? '');
  const [ownerEmail, setOwnerEmail] = useState(owners.find((p) => p.role === 'responsable')?.email ?? owners[0]?.email ?? '');
  const [due, setDue] = useState(dayString(addDays(new Date(), 14)));
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const owner = owners.find((p) => p.email === ownerEmail);
    if (!title.trim() || !owner || !due) return setError('Renseignez l’action, le responsable et l’échéance.');
    await team.createAction(
      newAction({ title, description, ...prefill, owner, due, by: team.email, now: toDateString() } as Parameters<typeof newAction>[0])
    );
    onClose();
  };

  const field = 'w-full min-h-[44px] px-3 border border-slate-300 rounded-xl text-sm bg-white';
  return (
    <div className="fixed inset-0 z-20 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Nouvelle action">
      <form onSubmit={(e) => void submit(e)} className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-4 space-y-3 max-h-[92vh] overflow-y-auto">
        <h3 className="text-base font-bold text-slate-900">Nouvelle action</h3>
        {prefill?.source && <p className="text-xs text-slate-500">Origine : {prefill.source}</p>}
        <label className="block text-sm font-semibold">Action à mener
          <input className={`${field} mt-1 font-normal`} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block text-sm font-semibold">Détail
          <textarea className={`${field} mt-1 py-2 font-normal`} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="block text-sm font-semibold">Responsable
          <select className={`${field} mt-1 font-normal`} value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)}>
            {owners.map((p) => <option key={p.id} value={p.email}>{p.name} ({p.role})</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold">Échéance
          <input type="date" className={`${field} mt-1 font-normal`} value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onClose} className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm">Annuler</button>
          <button className="min-h-[44px] px-5 rounded-xl bg-blue-700 text-white text-sm font-semibold">Créer l’action</button>
        </div>
      </form>
    </div>
  );
}

export type { ActionRow };
