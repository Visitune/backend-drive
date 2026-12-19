// Formulaire générique : en-tête, checklist, conclusion. Entièrement piloté par la fiche (ModuleDef).
// Brouillon local automatique ; photos réduites puis envoyées à la validation.

import { useEffect, useMemo, useRef, useState } from 'react';
import { uploadPhoto } from '../data/files';
import { newId, parseNumber, toDateString } from '../storage/sheetCodec';
import type { Row } from '../storage/types';
import { displayValue, evaluatePoint, photoWanted, summarize } from './evaluate';
import type { Answer, Answers, HeaderField, ModuleDef, PointDef } from './types';

interface Props {
  mod: ModuleDef;
  author: string;
  onSubmit: (control: Row, lines: Row[]) => Promise<void> | void;
}

type HeaderValues = Record<string, string>;
const draftKey = (m: ModuleDef) => `ctl_draft_${m.id}`;

const inputCls = 'w-full min-h-[44px] px-3 border border-slate-300 rounded-xl text-sm bg-white';

function loadDraft(m: ModuleDef): { header: HeaderValues; answers: Answers } {
  try {
    const raw = localStorage.getItem(draftKey(m));
    if (raw) return JSON.parse(raw);
  } catch {
    // brouillon illisible : on repart de zéro
  }
  return { header: {}, answers: {} };
}

function FieldInput({ f, value, onChange }: { f: HeaderField; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-800">
        {f.label}
        {f.required && <span className="text-red-600"> *</span>}
      </span>
      {f.type === 'choice' ? (
        <div className="flex flex-wrap gap-2 mt-1">
          {f.options?.map((o) => (
            <button
              type="button"
              key={o}
              onClick={() => onChange(value === o ? '' : o)}
              aria-pressed={value === o}
              className={`min-h-[44px] px-3 rounded-xl border text-sm ${
                value === o ? 'bg-blue-700 border-blue-700 text-white font-semibold' : 'bg-white border-slate-300 text-slate-700'
              }`}
            >
              {o}
            </button>
          ))}
        </div>
      ) : (
        <input
          className={`${inputCls} mt-1`}
          value={value}
          placeholder={f.placeholder}
          inputMode={f.type === 'number' ? 'decimal' : undefined}
          type={f.type === 'date' ? 'date' : 'text'}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}

function PointCard({
  p,
  a,
  verdict,
  onChange,
  needsComment,
  showErrors,
}: {
  p: PointDef;
  a: Answer | undefined;
  verdict: boolean | undefined;
  onChange: (next: Answer) => void;
  needsComment: boolean;
  showErrors: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!a?.photo) return setPreview(null);
    const url = URL.createObjectURL(a.photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [a?.photo]);

  const set = (patch: Partial<Answer>) => onChange({ ...a, ...patch });
  const badge =
    verdict === true ? 'border-emerald-300 bg-emerald-50' : verdict === false ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white';
  const showComment = verdict === false || !!a?.comment || p.kind === 'text';
  const showPhoto = photoWanted(p, verdict) || !!a?.photo;
  const btn = (active: boolean, tone: string) =>
    `flex-1 min-h-[48px] rounded-xl border text-sm font-semibold ${active ? tone : 'bg-white border-slate-300 text-slate-700'}`;

  return (
    <div className={`border rounded-2xl p-3 space-y-2 ${badge}`}>
      <div>
        <p className="text-sm font-semibold text-slate-900">
          {p.label}
          {p.critical && <span className="ml-2 text-[10px] font-bold uppercase text-red-700">critique</span>}
        </p>
        {p.help && <p className="text-xs text-slate-500 mt-0.5">{p.help}</p>}
      </div>

      {p.kind === 'conforme' && (
        <div className="flex gap-2">
          <button type="button" aria-pressed={a?.value === 'oui'} onClick={() => set({ value: 'oui' })}
            className={btn(a?.value === 'oui', 'bg-emerald-600 border-emerald-600 text-white')}>Conforme</button>
          <button type="button" aria-pressed={a?.value === 'non'} onClick={() => set({ value: 'non' })}
            className={btn(a?.value === 'non', 'bg-red-600 border-red-600 text-white')}>Non conforme</button>
          {p.na !== false && (
            <button type="button" aria-pressed={a?.value === 'na'} onClick={() => set({ value: 'na' })}
              className={btn(a?.value === 'na', 'bg-slate-600 border-slate-600 text-white')}>Sans objet</button>
          )}
        </div>
      )}

      {p.kind === 'number' && (
        <div className="flex items-center gap-2">
          <input
            className={`${inputCls} max-w-[9rem]`}
            inputMode="decimal"
            placeholder="Valeur"
            value={a?.value ?? ''}
            onChange={(e) => set({ value: e.target.value })}
          />
          {p.unit && <span className="text-sm text-slate-600">{p.unit}</span>}
          <span className="text-xs text-slate-500">
            {p.min !== undefined && p.max !== undefined ? `entre ${p.min} et ${p.max}` : p.max !== undefined ? `max ${p.max}` : p.min !== undefined ? `min ${p.min}` : ''}
          </span>
          {verdict === true && <span className="ml-auto text-xs font-bold text-emerald-700">Conforme</span>}
          {verdict === false && <span className="ml-auto text-xs font-bold text-red-700">Hors seuil</span>}
        </div>
      )}

      {p.kind === 'choice' && (
        <div className="flex flex-wrap gap-2">
          {p.options?.map((o) => {
            const ok = !p.okOptions || p.okOptions.includes(o);
            return (
              <button type="button" key={o} aria-pressed={a?.value === o} onClick={() => set({ value: o })}
                className={`min-h-[44px] px-4 rounded-xl border text-sm font-semibold ${
                  a?.value === o ? (ok ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-red-600 border-red-600 text-white') : 'bg-white border-slate-300 text-slate-700'
                }`}>{o}</button>
            );
          })}
        </div>
      )}

      {p.kind === 'text' && (
        <textarea className={`${inputCls} py-2`} rows={2} placeholder="Texte libre" value={a?.value ?? ''}
          onChange={(e) => set({ value: e.target.value })} />
      )}

      {p.kind !== 'text' && showComment && (
        <textarea
          className={`${inputCls} py-2 ${showErrors && needsComment ? 'border-red-500' : ''}`}
          rows={2}
          placeholder={verdict === false ? 'Décrivez l’écart (obligatoire)' : 'Remarque'}
          value={a?.comment ?? ''}
          onChange={(e) => set({ comment: e.target.value })}
        />
      )}

      {showPhoto && (
        <div className="flex items-center gap-3">
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) set({ photo: f }); e.target.value = ''; }} />
          <button type="button" onClick={() => fileRef.current?.click()}
            className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-700">
            {a?.photo ? 'Changer la photo' : 'Prendre une photo'}
          </button>
          {preview && <img src={preview} alt="Photo du point" className="h-12 w-12 rounded-lg object-cover border border-slate-200" />}
          {a?.photo && (
            <button type="button" onClick={() => set({ photo: undefined })} className="text-xs underline text-slate-500">Retirer</button>
          )}
        </div>
      )}
    </div>
  );
}

export function ControlForm({ mod, author, onSubmit }: Props) {
  const initial = useMemo(() => loadDraft(mod), [mod]);
  const [header, setHeader] = useState<HeaderValues>(initial.header);
  const [answers, setAnswers] = useState<Answers>(initial.answers);
  const [comment, setComment] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const summary = useMemo(() => summarize(mod, answers), [mod, answers]);

  // Brouillon : tout sauf les photos (non sérialisables) survit à un rechargement.
  useEffect(() => {
    const light: Answers = {};
    for (const [k, v] of Object.entries(answers)) light[k] = { value: v.value, comment: v.comment };
    try {
      localStorage.setItem(draftKey(mod), JSON.stringify({ header, answers: light }));
    } catch {
      // quota : pas de brouillon, sans conséquence sur la saisie
    }
  }, [mod, header, answers]);

  const allFields = [...mod.header, ...(mod.footer ?? [])];
  const missingFields = allFields.filter((f) => f.required && !(header[f.key] ?? '').trim());
  const blocking = missingFields.length + summary.missing.length + summary.needComment.length;

  const submit = async (skipPhotos = false) => {
    setShowErrors(true);
    setError(null);
    if (blocking > 0) {
      setError('Complétez les éléments signalés en rouge avant de valider.');
      return;
    }
    setBusy(true);
    try {
      const controlId = newId(mod.idPrefix);
      const now = toDateString();
      const lines: Row[] = [];
      for (const p of mod.points) {
        const a = answers[p.id];
        if (!a || (a.value ?? '') === '') continue;
        let photoUrl: string | undefined;
        if (a.photo && !skipPhotos) {
          photoUrl = await uploadPhoto(a.photo, `${controlId}-${p.id}.jpg`);
        }
        lines.push({
          id: newId('LIG'),
          controlId,
          pointId: p.id,
          group: p.group,
          label: p.label,
          value: displayValue(p, a),
          num: p.kind === 'number' ? parseNumber(a.value) : undefined,
          conforme: evaluatePoint(p, a),
          critical: p.critical ? true : undefined,
          comment: a.comment?.trim() || undefined,
          photoUrl,
        });
      }
      const control: Row = { id: controlId, date: now, result: summary.result, nbPoints: summary.evaluated, nbNc: summary.nbNc, nbCritical: summary.nbCritical, comment: comment.trim() || undefined, author, updatedAt: now };
      for (const f of allFields) {
        const v = (header[f.key] ?? '').trim();
        control[f.key] = f.type === 'number' ? parseNumber(v) : v || undefined;
      }
      await onSubmit(control, lines);
      localStorage.removeItem(draftKey(mod));
      setHeader({});
      setAnswers({});
      setComment('');
      setShowErrors(false);
      setPhotoFailed(false);
      setDone(`${mod.title} enregistré : ${summary.result}${summary.nbNc ? ` (${summary.nbNc} écart${summary.nbNc > 1 ? 's' : ''})` : ''}.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setPhotoFailed(true);
      setError(
        err instanceof Error
          ? `${err.message} Vous pouvez réessayer, ou enregistrer sans les photos.`
          : 'Envoi impossible. Vous pouvez réessayer, ou enregistrer sans les photos.'
      );
    } finally {
      setBusy(false);
    }
  };

  const groups: Array<{ name?: string; points: PointDef[] }> = [];
  for (const p of mod.points) {
    const last = groups[groups.length - 1];
    if (last && last.name === p.group) last.points.push(p);
    else groups.push({ name: p.group, points: [p] });
  }

  const progressTotal = mod.points.filter((p) => p.kind !== 'text' && !p.optional).length;
  const progressDone = progressTotal - summary.missing.length;

  return (
    <div className="space-y-5 pb-28">
      {done && (
        <div role="status" className="rounded-2xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-sm p-3 flex justify-between gap-3">
          <span>{done}</span>
          <button type="button" className="underline text-xs" onClick={() => setDone(null)}>Fermer</button>
        </div>
      )}

      <section className="space-y-3 bg-white border border-slate-200 rounded-2xl p-3">
        {mod.header.map((f) => (
          <div key={f.key} className={showErrors && f.required && !(header[f.key] ?? '').trim() ? 'rounded-xl ring-2 ring-red-400 p-1' : ''}>
            <FieldInput f={f} value={header[f.key] ?? ''} onChange={(v) => setHeader((h) => ({ ...h, [f.key]: v }))} />
          </div>
        ))}
      </section>

      {groups.map((g, gi) => (
        <section key={`${g.name}-${gi}`} className="space-y-2">
          {g.name && <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{g.name}</h3>}
          {g.points.map((p) => {
            const miss = showErrors && summary.missing.includes(p);
            const needC = summary.needComment.includes(p);
            return (
              <div key={p.id} className={miss ? 'rounded-2xl ring-2 ring-red-400' : ''}>
                <PointCard p={p} a={answers[p.id]} verdict={summary.verdicts[p.id]} needsComment={showErrors && needC} showErrors={showErrors}
                  onChange={(next) => setAnswers((cur) => ({ ...cur, [p.id]: next }))} />
              </div>
            );
          })}
        </section>
      ))}

      {(mod.footer?.length ?? 0) > 0 && (
        <section className="space-y-3 bg-white border border-slate-200 rounded-2xl p-3">
          {mod.footer!.map((f) => (
            <div key={f.key} className={showErrors && f.required && !(header[f.key] ?? '').trim() ? 'rounded-xl ring-2 ring-red-400 p-1' : ''}>
              <FieldInput f={f} value={header[f.key] ?? ''} onChange={(v) => setHeader((h) => ({ ...h, [f.key]: v }))} />
            </div>
          ))}
        </section>
      )}

      <label className="block">
        <span className="text-sm font-semibold text-slate-800">Commentaire général</span>
        <textarea className={`${inputCls} mt-1 py-2`} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>

      <div className="fixed inset-x-0 bottom-0 z-10 bg-white/95 backdrop-blur border-t border-slate-200 p-3">
        <div className="max-w-2xl mx-auto space-y-2">
          {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
          <div className="flex items-center gap-3">
            <div className="text-xs text-slate-600 flex-1">
              <p className="font-semibold">{progressDone} / {progressTotal} points renseignés</p>
              <p className={summary.nbNc ? 'text-red-700 font-semibold' : ''}>
                {summary.nbNc ? `${summary.nbNc} écart${summary.nbNc > 1 ? 's' : ''}${summary.nbCritical ? ` dont ${summary.nbCritical} critique${summary.nbCritical > 1 ? 's' : ''}` : ''}` : 'Aucun écart'}
              </p>
            </div>
            {photoFailed && (
              <button type="button" disabled={busy} onClick={() => void submit(true)}
                className="min-h-[48px] px-3 rounded-xl border border-slate-300 text-xs text-slate-700">Enregistrer sans photos</button>
            )}
            <button type="button" disabled={busy} onClick={() => void submit(false)}
              className="min-h-[48px] px-5 rounded-xl bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold">
              {busy ? 'Enregistrement…' : 'Valider le contrôle'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
