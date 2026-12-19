import { useCallback, useEffect, useMemo, useState } from 'react';
import { APP, ENABLE_ACTIONS, MODULES, SCHEMA } from '../app.schema';
import { AllActions, MyActions } from './actions/ActionScreens';
import { bootstrapTeam, DEMO_DEFAULT_EMAIL } from './actions/bootstrap';
import { canAdmin, canRunControls, canSeeAll, isMine, isOpen, isOverdue } from './actions/logic';
import { TeamProvider, useTeam } from './actions/TeamContext';
import { TeamScreen } from './actions/TeamScreen';
import { AccessGate } from './app/AccessGate';
import { isEmailAllowed, isUnlocked } from './app/accessControl';
import * as google from './auth/googleAuth';
import * as microsoft from './auth/msAuth';
import { clearLocalData, setAdapter } from './data/sync';
import { ModuleScreen } from './engine/ModuleScreen';
import { createGoogleAdapter } from './storage/googleAdapter';
import { createMemoryAdapter, resetDemoData } from './storage/memoryAdapter';
import { createMicrosoftAdapter } from './storage/microsoftAdapter';
import type { Workspace } from './storage/types';


// Fournisseur choisi à la compilation : VITE_PROVIDER=google (défaut) | microsoft
const PROVIDER = (import.meta.env.VITE_PROVIDER as string | undefined) === 'microsoft' ? 'microsoft' : 'google';
const auth = PROVIDER === 'microsoft' ? microsoft : google;
// Mode démo : données locales au navigateur, sans compte (VITE_DEMO=1 ou adresse ?demo)
const DEMO_ONLY = import.meta.env.VITE_DEMO === '1';
const wantsDemo = () => DEMO_ONLY || new URLSearchParams(location.search).has('demo');
// Classeur d'équipe rejoint par lien (?w=<id>) puis mémorisé sur cet appareil
const JOIN_KEY = `team_workbook_${APP.key}`;
const JOIN_FOLDER_KEY = `team_folder_${APP.key}`;

const navBtn = (active: boolean) =>
  `shrink-0 min-h-[44px] px-4 rounded-xl border text-sm font-semibold ${active ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-700'}`;

/** Écran principal avec suivi d'actions : onglets selon le rôle. */
function Home({ onViewAs }: { onViewAs: (email: string) => void }) {
  const team = useTeam();
  const [tab, setTab] = useState<string | null>(null);

  const defaultTab = team.role === 'responsable' ? 'actions' : team.role === 'verificateur' ? 'suivi' : MODULES[0].id;
  const current = tab ?? defaultTab;
  const mine = useMemo(() => team.actions.filter((a) => isMine(a, team.email) && isOpen(a) && a.status !== 'Fait'), [team.actions, team.email]);
  const late = team.actions.filter((a) => isOverdue(a)).length;

  if (!team.loaded) return <p className="text-sm text-slate-500 text-center py-10">Chargement de l’équipe…</p>;

  if (team.people.length > 0 && !team.role) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2 text-sm text-slate-700">
        <p className="font-semibold text-slate-900">Votre adresse n’est pas dans la liste de l’équipe</p>
        <p>Vous êtes connecté(e) en tant que <strong>{team.email}</strong>. Demandez au pilote de l’application de vous ajouter (même adresse Google), puis rechargez la page.</p>
      </div>
    );
  }

  const switchTab = (t: string) => setTab(t);
  return (
    <>
      {team.demo && (
        <label className="flex items-center gap-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-xl p-2">
          Voir en tant que
          <select className="flex-1 min-h-[36px] border border-slate-300 rounded-lg px-2 bg-white" value={team.email}
            onChange={(e) => { onViewAs(e.target.value); setTab(null); }}>
            {team.people.map((p) => <option key={p.id} value={String(p.email)}>{p.name} ({p.role})</option>)}
          </select>
        </label>
      )}
      <nav className="flex gap-2 overflow-x-auto" aria-label="Sections">
        <button type="button" aria-pressed={current === 'actions'} onClick={() => switchTab('actions')} className={navBtn(current === 'actions')}>
          Mes actions{mine.length ? ` (${mine.length})` : ''}
        </button>
        {canSeeAll(team.role) && (
          <button type="button" aria-pressed={current === 'suivi'} onClick={() => switchTab('suivi')} className={navBtn(current === 'suivi')}>
            Suivi{late ? ` · ${late} en retard` : ''}
          </button>
        )}
        {canRunControls(team.role) &&
          MODULES.map((m) => (
            <button key={m.id} type="button" aria-pressed={current === m.id} onClick={() => switchTab(m.id)} className={navBtn(current === m.id)}>{m.title}</button>
          ))}
        {canAdmin(team.role) && (
          <button type="button" aria-pressed={current === 'equipe'} onClick={() => switchTab('equipe')} className={navBtn(current === 'equipe')}>Équipe</button>
        )}
      </nav>
      {team.error && <p className="text-xs text-red-700">{team.error}</p>}
      {current === 'actions' && <MyActions />}
      {current === 'suivi' && canSeeAll(team.role) && <AllActions />}
      {current === 'equipe' && canAdmin(team.role) && <TeamScreen />}
      {MODULES.map((m) => current === m.id && canRunControls(team.role) && <ModuleScreen key={m.id} mod={m} ready author={team.email} withActions />)}
    </>
  );
}

/** Sans suivi d'actions : simple choix de fiche. */
function ModulesOnly({ email }: { email: string }) {
  const [id, setId] = useState(MODULES[0].id);
  const mod = MODULES.find((m) => m.id === id) ?? MODULES[0];
  return (
    <>
      {MODULES.length > 1 && (
        <nav className="flex gap-2 overflow-x-auto" aria-label="Type de contrôle">
          {MODULES.map((m) => <button key={m.id} type="button" aria-pressed={m.id === mod.id} onClick={() => setId(m.id)} className={navBtn(m.id === mod.id)}>{m.title}</button>)}
        </nav>
      )}
      <ModuleScreen key={mod.id} mod={mod} ready author={email} />
    </>
  );
}

export default function App() {
  const [unlocked, setUnlocked] = useState(isUnlocked());
  const [email, setEmail] = useState<string | null>(null);
  const [viewAs, setViewAs] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [joined, setJoined] = useState(false);

  const start = useCallback(async (isDemo: boolean) => {
    setMessage(null);
    try {
      if (isDemo) {
        clearLocalData();
        const adapter = createMemoryAdapter();
        setAdapter(adapter);
        const ws = await adapter.init(SCHEMA);
        const who = ENABLE_ACTIONS ? await bootstrapTeam(adapter, { email: DEMO_DEFAULT_EMAIL }, true) : 'demo@local';
        setWorkspace(ws);
        setEmail(who);
        setViewAs(null);
        setDemo(true);
        return;
      }
      const me = await auth.signIn();
      if (!me) return setMessage('Connexion annulée ou bloquée (autorisez les pop-ups).');
      if (!(await isEmailAllowed(me.email))) {
        auth.signOut();
        return setMessage("Ce compte n'est pas autorisé.");
      }
      // Rejoindre un classeur d'équipe : lien d'invitation (?w=) ou espace déjà rejoint sur cet appareil
      const params = new URLSearchParams(location.search);
      const fromLink = PROVIDER === 'google' && ENABLE_ACTIONS ? params.get('w') : null;
      const stored = PROVIDER === 'google' && ENABLE_ACTIONS ? localStorage.getItem(JOIN_KEY) : null;
      const joinId = fromLink || stored || undefined;
      const joinFolder = (fromLink ? params.get('f') : localStorage.getItem(JOIN_FOLDER_KEY)) || undefined;
      if (fromLink && fromLink !== stored) clearLocalData(); // autre espace : on ne mélange pas les caches
      const adapter =
        PROVIDER === 'microsoft'
          ? createMicrosoftAdapter({ getToken: auth.getToken, workbookFile: 'data.xlsx', emptyWorkbookUrl: './empty.xlsx' })
          : createGoogleAdapter({ getToken: auth.getToken, appKey: APP.key, folderName: APP.folderName, workbookName: APP.workbookName, joinWorkbookId: joinId, joinFolderId: joinFolder });
      setAdapter(adapter);
      const ws = await adapter.init(SCHEMA);
      if (joinId) {
        localStorage.setItem(JOIN_KEY, joinId);
        if (joinFolder) localStorage.setItem(JOIN_FOLDER_KEY, joinFolder);
        else localStorage.removeItem(JOIN_FOLDER_KEY);
        if (fromLink) history.replaceState(null, '', location.pathname); // l'adresse nue suffit ensuite
      } else if (ENABLE_ACTIONS) {
        await bootstrapTeam(adapter, { email: me.email }, false); // 1ʳᵉ personne = pilote
      }
      setJoined(!!joinId);
      setWorkspace(ws);
      setEmail(me.email);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Connexion impossible.');
    }
  }, []);

  useEffect(() => {
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js');
  }, []);

  const signOut = (leaveTeam = false) => {
    if (!demo) auth.signOut();
    if (leaveTeam) {
      localStorage.removeItem(JOIN_KEY);
      localStorage.removeItem(JOIN_FOLDER_KEY);
    }
    clearLocalData(); // poste partagé : rien de l'équipe ne reste en mémoire locale
    setEmail(null);
    setViewAs(null);
    setWorkspace(null);
    setAdapter(null);
    setDemo(false);
    setJoined(false);
  };

  if (!unlocked) return <AccessGate onUnlock={() => setUnlocked(true)} />;

  const effective = demo && viewAs ? viewAs : email;

  return (
    <div className="min-h-screen bg-slate-50">
      {demo && (
        <div className="bg-amber-100 text-amber-900 text-xs text-center py-1.5 px-3">
          Mode démo : équipe fictive, données dans ce navigateur, rien n’est envoyé.{' '}
          <button className="underline" onClick={() => { if (confirm('Effacer les données de démonstration ?')) { resetDemoData(); signOut(); } }}>Effacer</button>
        </div>
      )}
      <header className="h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between">
        <h1 className="font-bold text-slate-900">{APP.folderName}</h1>
        {email && (
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="hidden sm:inline">{effective}</span>
            {workspace && !demo && <a href={workspace.workbookUrl} target="_blank" rel="noopener noreferrer" className="underline">Classeur</a>}
            {joined && <button onClick={() => { if (confirm('Quitter cet espace d’équipe sur cet appareil ?')) signOut(true); }} className="underline">Quitter l’équipe</button>}
            <button onClick={() => signOut()} className="underline">Déconnexion</button>
          </div>
        )}
      </header>
      <main className="max-w-2xl mx-auto p-4 space-y-4">
        {!workspace || !effective ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm text-slate-700">
              {PROVIDER === 'google' && ENABLE_ACTIONS && new URLSearchParams(location.search).has('w')
                ? 'Vous êtes invité(e) à rejoindre une équipe. Connectez-vous avec votre compte Google pour voir vos actions.'
                : `Vos données sont enregistrées dans ${ENABLE_ACTIONS ? 'le classeur de votre équipe, sur' : 'votre propre'} ${PROVIDER === 'microsoft' ? 'OneDrive' : 'Google Drive'}.`}
            </p>
            {!DEMO_ONLY && (
              <button onClick={() => void start(false)} className="min-h-[44px] px-5 rounded-xl bg-blue-700 text-white text-sm font-semibold">
                Se connecter avec {PROVIDER === 'microsoft' ? 'Microsoft' : 'Google'}
              </button>
            )}
            {wantsDemo() && (
              <div>
                <button onClick={() => void start(true)} className="min-h-[44px] px-5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold">
                  Essayer en mode démo (sans compte)
                </button>
              </div>
            )}
            {message && <p role="alert" className="text-xs text-red-700">{message}</p>}
          </div>
        ) : ENABLE_ACTIONS ? (
          <TeamProvider email={effective} demo={demo} workspace={workspace}>
            <Home onViewAs={setViewAs} />
          </TeamProvider>
        ) : (
          <ModulesOnly email={effective} />
        )}
      </main>
    </div>
  );
}
