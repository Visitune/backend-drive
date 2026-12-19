// Historique et indicateurs d'une fiche : filtres, KPI, écarts les plus fréquents, détail avec photos.
// Lecture seule : sert aussi de base à l'application de consultation.

import { useMemo, useState } from 'react';
import type { Row } from '../storage/types';
import type { ModuleDef } from './types';

interface Props {
  mod: ModuleDef;
  controls: Row[];
  lines: Row[];
  onDelete?: (control: Row) => void;
  /** Contrôle à ouvrir d'emblée (après une saisie) */
  initialOpenId?: string | null;
  /** Suivi d'actions : actions existantes et création depuis un écart (absent = fonction désactivée) */
  actions?: Row[];
  onCreateAction?: (line: Row, control: Row) => void;
}

const toTime = (s: unknown): number => {
  if (typeof s !== 'string') return 0;
  const t = new Date(s.replace(' ', 'T')).getTime();
  return Number.isNaN(t) ? 0 : t;
};
const fmtDate = (s: unknown) => {
  const t = toTime(s);
  return t ? new Date(t).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '';
};

type Period = '7' | '30' | 'all';
type ResultFilter = 'all' | 'Conforme' | 'Non conforme';

export function History({ mod, controls, lines, onDelete, initialOpenId = null, actions, onCreateAction }: Props) {
  const [query, setQuery] = useState('');
  const [period, setPeriod] = useState<Period>('30');
  const [result, setResult] = useState<ResultFilter>('all');
  const [openId, setOpenId] = useState<string | null>(initialOpenId);

  const titleKeys = mod.titleKeys ?? [mod.header[0]?.key].filter(Boolean);
  const titleOf = (c: Row) => titleKeys.map((k) => c[k]).filter(Boolean).join(' · ') || 'Sans titre';

  const filtered = useMemo(() => {
    const limit = period === 'all' ? 0 : Date.now() - Number(period) * 86400000;
    const q = query.trim().toLowerCase();
    return controls
      .filter((c) => toTime(c.date) >= limit)
      .filter((c) => result === 'all' || c.result === result)
      .filter((c) => !q || Object.values(c).some((v) => String(v ?? '').toLowerCase().includes(q)))
      .sort((a, b) => toTime(b.date) - toTime(a.date));
  }, [controls, period, result, query]);

  const kpi = useMemo(() => {
    const total = filtered.length;
    const ok = filtered.filter((c) => c.result === 'Conforme').length;
    const critical = filtered.reduce((n, c) => n + (Number(c.nbCritical) || 0), 0);
    return { total, rate: total ? Math.round((ok / total) * 100) : undefined, nc: total - ok, critical };
  }, [filtered]);

  const topNc = useMemo(() => {
    const ids = new Set(filtered.map((c) => c.id));
    const count = new Map<string, number>();
    for (const l of lines) {
      if (l.conforme === false && ids.has(String(l.controlId))) {
        const k = String(l.label);
        count.set(k, (count.get(k) ?? 0) + 1);
      }
    }
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [filtered, lines]);

  const chip = (active: boolean) =>
    `min-h-[40px] px-3 rounded-full border text-xs font-semibold ${active ? 'bg-blue-700 border-blue-700 text-white' : 'bg-white border-slate-300 text-slate-700'}`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {[
          ['Contrôles', String(kpi.total)],
          ['Conformité', kpi.rate === undefined ? '–' : `${kpi.rate} %`],
          ['Avec écart', String(kpi.nc)],
        ].map(([l, v]) => (
          <div key={l} className="bg-white border border-slate-200 rounded-2xl p-3">
            <p className="text-[11px] uppercase tracking-wide text-slate-500">{l}</p>
            <p className="text-xl font-bold text-slate-900">{v}</p>
          </div>
        ))}
      </div>
      {kpi.critical > 0 && (
        <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl p-2">
          {kpi.critical} point{kpi.critical > 1 ? 's' : ''} critique{kpi.critical > 1 ? 's' : ''} non conforme{kpi.critical > 1 ? 's' : ''} sur la période.
        </p>
      )}

      <div className="space-y-2">
        <input className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl text-sm bg-white" placeholder="Rechercher (zone, fournisseur, lot, auteur…)"
          value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          {([['7', '7 jours'], ['30', '30 jours'], ['all', 'Tout']] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={period === k} onClick={() => setPeriod(k)} className={chip(period === k)}>{l}</button>
          ))}
          <span className="w-px bg-slate-200" />
          {([['all', 'Tous'], ['Conforme', 'Conformes'], ['Non conforme', 'Avec écart']] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={result === k} onClick={() => setResult(k)} className={chip(result === k)}>{l}</button>
          ))}
        </div>
      </div>

      {topNc.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Écarts les plus fréquents</p>
          {topNc.map(([label, n]) => (
            <div key={label} className="text-xs">
              <div className="flex justify-between gap-2"><span className="truncate">{label}</span><span className="font-semibold">{n}</span></div>
              <div className="h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded bg-red-500" style={{ width: `${(n / topNc[0][1]) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="text-sm text-slate-500 text-center py-8">Aucun contrôle pour ces filtres.</p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((c) => {
            const open = openId === c.id;
            const own = lines.filter((l) => l.controlId === c.id);
            const bad = c.result !== 'Conforme';
            return (
              <li key={c.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <button type="button" onClick={() => setOpenId(open ? null : c.id)} aria-expanded={open}
                  className="w-full text-left p-3 flex items-center gap-3 min-h-[56px]">
                  <span className={`shrink-0 text-[11px] font-bold px-2 py-1 rounded-full ${bad ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}`}>
                    {bad ? `${c.nbNc ?? ''} écart${Number(c.nbNc) > 1 ? 's' : ''}` : 'Conforme'}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 truncate">{titleOf(c)}</span>
                    <span className="block text-xs text-slate-500 truncate">{fmtDate(c.date)} · {String(c.author ?? '')}{c.decision ? ` · ${c.decision}` : ''}</span>
                  </span>
                </button>
                {open && (
                  <div className="border-t border-slate-100 p-3 space-y-2">
                    {[...mod.header, ...(mod.footer ?? [])].map((f) => c[f.key] !== undefined && c[f.key] !== '' && (
                      <p key={f.key} className="text-xs text-slate-600"><span className="font-semibold">{f.label} : </span>{String(c[f.key])}</p>
                    ))}
                    {c.comment && <p className="text-xs text-slate-600"><span className="font-semibold">Commentaire : </span>{String(c.comment)}</p>}
                    <ul className="divide-y divide-slate-100">
                      {own.map((l) => (
                        <li key={l.id} className="py-1.5 text-xs flex gap-2 justify-between">
                          <span className="min-w-0">
                            <span className="block text-slate-800">{String(l.label)}</span>
                            {l.comment && <span className="block text-slate-500">{String(l.comment)}</span>}
                            {l.photoUrl && <a href={String(l.photoUrl)} target="_blank" rel="noopener noreferrer" className="underline text-blue-700">Voir la photo</a>}
                            {l.conforme === false && actions && (() => {
                              const act = actions.find((x) => x.sourceLineId === l.id);
                              if (act) return <span className="block mt-1 text-[11px] font-semibold text-slate-700">Action : {String(act.status)} · {String(act.ownerName ?? act.owner ?? '')}</span>;
                              return onCreateAction ? (
                                <button type="button" onClick={() => onCreateAction(l, c)} className="mt-1 min-h-[36px] px-3 rounded-lg bg-blue-700 text-white text-xs font-semibold">Créer une action</button>
                              ) : null;
                            })()}
                          </span>
                          <span className={`shrink-0 font-semibold ${l.conforme === false ? 'text-red-700' : l.conforme === true ? 'text-emerald-700' : 'text-slate-500'}`}>{String(l.value ?? '')}</span>
                        </li>
                      ))}
                    </ul>
                    {onDelete && (
                      <button type="button" onClick={() => { if (confirm('Supprimer ce contrôle et toutes ses lignes ?')) onDelete(c); }}
                        className="text-xs px-3 min-h-[40px] rounded-lg border border-red-200 text-red-700">Supprimer ce contrôle</button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
