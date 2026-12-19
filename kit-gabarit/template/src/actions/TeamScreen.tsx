// Équipe : qui participe, avec quel rôle, et comment l'inviter (lien + partage du classeur).
// Réservé au pilote. L'invitation = un lien ; la personne se connecte avec son compte Google et arrive sur « Mes actions ».

import { useState, type FormEvent } from 'react';
import { inviteLink } from './logic';
import { useTeam } from './TeamContext';
import { ROLE_LABELS, type Person, type Role } from './types';

const field = 'w-full min-h-[44px] px-3 border border-slate-300 rounded-xl text-sm bg-white';

export function TeamScreen() {
  const team = useTeam();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('responsable');
  const [msg, setMsg] = useState<string | null>(null);

  const link = inviteLink(location.href, team.workspace.workbookId, team.workspace.folderId);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) return setMsg('Renseignez un nom et une adresse e-mail valide.');
    if (team.people.some((p) => (p.email ?? '') === email.trim().toLowerCase())) return setMsg('Cette adresse est déjà dans la liste.');
    await team.addPerson({ name, email, role });
    setName('');
    setEmail('');
    setMsg('Personne ajoutée. Partagez le dossier avec elle dans Google Drive (étape 1), puis envoyez-lui le lien.');
  };

  const shareWith = async (emails: string[]) => {
    setMsg('Partage en cours…');
    const r = await team.share(emails);
    setMsg(
      r.failed.length
        ? `Partage impossible pour : ${r.failed.join(', ')}. Partagez le classeur depuis Google Drive (bouton « Classeur »).`
        : `Classeur partagé avec ${r.ok.length} personne(s).`
    );
  };

  const copyEmails = async () => {
    const list = team.people.filter((p) => p.active !== false).map((p) => String(p.email)).filter((m) => m !== team.email).join(', ');
    try {
      await navigator.clipboard.writeText(list);
      setMsg('Adresses copiées : collez-les dans la fenêtre « Partager » de Google Drive.');
    } catch {
      setMsg(`Adresses à coller dans « Partager » : ${list}`);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setMsg('Lien copié.');
    } catch {
      setMsg('Copiez le lien affiché ci-dessous.');
    }
  };

  const mail = (p: Person) =>
    `mailto:${p.email}?subject=${encodeURIComponent('Vos actions à suivre')}&body=${encodeURIComponent(
      `Bonjour ${p.name?.split(' ')[0] ?? ''},\n\nVos actions sont dans l’application : ${link}\nConnectez-vous avec votre compte Google (${p.email}).\n`
    )}`;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Équipe</h2>
        <p className="text-xs text-slate-500">Les personnes listées ici peuvent se voir assigner des actions et utiliser l’application.</p>
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
        <p className="text-sm font-semibold text-slate-900">1. Partager le dossier dans Google Drive</p>
        <p className="text-xs text-slate-500">
          Le plus simple : partagez vous-même, une fois, le <strong>dossier</strong> de l’application dans Google Drive. Il contient le classeur
          et les photos : un seul partage donne l’accès aux deux. Ouvrez-le, cliquez sur « Partager », collez les adresses ci-dessous et choisissez
          « Éditeur » (les responsables doivent pouvoir écrire). C’est ce partage Google, pas l’application, qui donne l’accès.
        </p>
        <div className="flex gap-2 flex-wrap">
          {!team.demo && (
            <a href={team.workspace.folderUrl || team.workspace.workbookUrl} target="_blank" rel="noopener noreferrer" className="min-h-[44px] px-4 rounded-xl bg-blue-700 text-white text-sm font-semibold inline-flex items-center">Ouvrir le dossier dans Drive</a>
          )}
          <button type="button" onClick={() => void copyEmails()} className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm">Copier les adresses de l’équipe</button>
          <button type="button" onClick={() => void shareWith(team.people.filter((p) => p.active !== false).map((p) => String(p.email)).filter((m) => m !== team.email))}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-xs text-slate-600">Essayer le partage automatique</button>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
        <p className="text-sm font-semibold text-slate-900">2. Envoyer le lien d’invitation</p>
        <p className="text-xs text-slate-500">
          La personne ouvre ce lien, se connecte avec son compte Google et arrive sur son tableau de bord. Son adresse doit figurer dans la liste
          ci-dessous.
        </p>
        <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className={`${field} text-xs font-mono`} />
        <button type="button" onClick={() => void copy()} className="min-h-[44px] px-4 rounded-xl bg-blue-700 text-white text-sm font-semibold">Copier le lien</button>
        {team.demo && <p className="text-xs text-amber-800">Mode démo : le partage est simulé, le lien ne fonctionne que dans ce navigateur.</p>}
      </section>

      {msg && <p role="status" className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-2">{msg}</p>}

      <ul className="space-y-2">
        {team.people.map((p) => (
          <li key={p.id} className={`bg-white border border-slate-200 rounded-2xl p-3 space-y-2 ${p.active === false ? 'opacity-60' : ''}`}>
            <div className="flex justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{p.name}</p>
                <p className="text-xs text-slate-500 truncate">{p.email}</p>
              </div>
              <select aria-label={`Rôle de ${p.name}`} className="min-h-[40px] text-xs border border-slate-300 rounded-lg px-2 bg-white" value={p.role}
                onChange={(e) => void team.updatePerson({ ...p, role: e.target.value })}>
                {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>
            <div className="flex gap-2 flex-wrap">
              <button type="button" onClick={() => void shareWith([String(p.email)])} className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs">Partage automatique</button>
              <a href={mail(p)} className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs inline-flex items-center">Écrire avec le lien</a>
              <button type="button" onClick={() => void team.updatePerson({ ...p, active: p.active === false })} className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs">
                {p.active === false ? 'Réactiver' : 'Désactiver'}
              </button>
            </div>
          </li>
        ))}
      </ul>

      <form onSubmit={(e) => void add(e)} className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
        <p className="text-sm font-semibold text-slate-900">Ajouter une personne</p>
        <input className={field} placeholder="Nom et prénom" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={field} placeholder="Adresse e-mail Google" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <select className={field} value={role} onChange={(e) => setRole(e.target.value as Role)}>
          {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </select>
        <button className="min-h-[44px] px-5 rounded-xl bg-blue-700 text-white text-sm font-semibold">Ajouter</button>
      </form>

      <p className="text-[11px] text-slate-500">
        Rappel : tout éditeur du classeur peut voir et modifier toutes les lignes depuis Google Sheets. Les écrans filtrent l’affichage ; ils ne
        constituent pas une barrière de confidentialité.
      </p>
    </div>
  );
}
