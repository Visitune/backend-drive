// Carte d'action : résumé, détail, changement de statut, commentaire, preuve photo.

import { useRef, useState } from 'react';
import { uploadPhoto } from '../data/files';
import { toDateString } from '../storage/sheetCodec';
import { applyTransition, daysLate, isOverdue, parseDay, transitionsFor } from './logic';
import { useTeam } from './TeamContext';
import type { ActionRow, Status } from './types';

const STATUS_TONE: Record<string, string> = {
  'À faire': 'bg-slate-100 text-slate-800',
  'En cours': 'bg-blue-100 text-blue-800',
  Fait: 'bg-amber-100 text-amber-900',
  Vérifiée: 'bg-emerald-100 text-emerald-800',
};
const fmtDay = (s: unknown) => {
  const d = parseDay(s);
  return d ? d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : '–';
};

export function ActionCard({ a, showOwner }: { a: ActionRow; showOwner?: boolean }) {
  const team = useTeam();
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const late = isOverdue(a);
  const moves = transitionsFor(a, team.role, team.email);
  const canEditProof = moves.some((m) => m.to === 'Fait') || a.status === 'En cours';

  const save = async (next: ActionRow) => {
    setBusy(true);
    setError(null);
    try {
      await team.saveAction(next, a);
      setComment('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  const move = (to: Status, needsComment: boolean) => {
    if (needsComment && !comment.trim() && !(to === 'Fait' && a.proofUrl)) {
      setError(to === 'Fait' ? 'Décrivez ce qui a été fait (ou joignez une preuve).' : 'Indiquez le motif.');
      return;
    }
    void save(applyTransition(a, to, team.email, toDateString(), comment));
  };

  const addProof = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const url = await uploadPhoto(file, `${a.id}-preuve.jpg`);
      await team.saveAction({ ...a, proofUrl: url, updatedBy: team.email, updatedAt: toDateString() }, a);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Envoi de la photo impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className={`bg-white border rounded-2xl overflow-hidden ${late ? 'border-red-300' : 'border-slate-200'}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full text-left p-3 min-h-[56px] flex gap-3 items-start">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">{a.title}</span>
          <span className="block text-xs text-slate-500 mt-0.5">
            {a.source}
            {showOwner && a.ownerName ? ` · ${a.ownerName}` : ''}
          </span>
        </span>
        <span className="shrink-0 flex flex-col items-end gap-1">
          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${STATUS_TONE[a.status ?? ''] ?? STATUS_TONE['À faire']}`}>{a.status}</span>
          <span className={`text-[11px] ${late ? 'font-bold text-red-700' : 'text-slate-500'}`}>
            {late ? `${daysLate(a)} j de retard` : `Échéance ${fmtDay(a.due)}`}
          </span>
        </span>
      </button>

      {open && (
        <div className="border-t border-slate-100 p-3 space-y-3">
          {a.description && <p className="text-sm text-slate-700">{a.description}</p>}
          {a.comment && (
            <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-2">
              <span className="font-semibold">Dernier commentaire : </span>
              {a.comment}
            </p>
          )}
          <p className="text-[11px] text-slate-500">
            Créée par {a.createdBy} le {fmtDay(a.createdAt)} · échéance {fmtDay(a.due)}
            {a.doneAt ? ` · faite le ${fmtDay(a.doneAt)}` : ''}
            {a.verifiedAt ? ` · vérifiée par ${a.verifiedBy} le ${fmtDay(a.verifiedAt)}` : ''}
          </p>
          {a.originPhotoUrl && <PhotoLink url={a.originPhotoUrl} label="Voir la photo de l’écart" />}
          {a.proofUrl && <PhotoLink url={a.proofUrl} label="Voir la preuve" />}

          {moves.length > 0 && (
            <>
              <textarea
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                rows={2}
                placeholder="Commentaire (ce qui a été fait, ou le motif d’un refus)"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              <div className="flex flex-wrap gap-2 items-center">
                {canEditProof && (
                  <>
                    <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) void addProof(f); e.target.value = ''; }} />
                    <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}
                      className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-700">
                      {a.proofUrl ? 'Changer la preuve' : 'Ajouter une preuve (photo)'}
                    </button>
                  </>
                )}
                {moves.map((m) => (
                  <button key={m.label} type="button" disabled={busy} onClick={() => move(m.to, m.needsComment)}
                    className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold disabled:opacity-60 ${
                      m.to === 'Vérifiée' || m.to === 'Fait' ? 'bg-emerald-600 text-white' : 'bg-white border border-slate-300 text-slate-800'
                    }`}>
                    {m.label}
                  </button>
                ))}
              </div>
            </>
          )}
          {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
        </div>
      )}
    </li>
  );
}

/** Id d'un fichier Drive d'après son lien (…/file/d/<id>/view ou ?id=<id>). */
function driveId(url: string): string | null {
  return /\/d\/([\w-]+)/.exec(url)?.[1] ?? /[?&]id=([\w-]+)/.exec(url)?.[1] ?? null;
}

/** Miniature cliquable ; si Drive ne la sert pas (session Google absente), on garde le lien texte. */
function PhotoLink({ url, label }: { url: string; label: string }) {
  const [failed, setFailed] = useState(false);
  const id = driveId(url);
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="block text-xs underline text-blue-700">
      {id && !failed && (
        <img
          src={`https://drive.google.com/thumbnail?id=${id}&sz=w600`}
          alt={label}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="mb-1 max-h-56 rounded-xl border border-slate-200 object-cover"
        />
      )}
      {label}
    </a>
  );
}
