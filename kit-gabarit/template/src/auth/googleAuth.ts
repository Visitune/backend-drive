// Connexion Google via Google Identity Services (aucune dépendance, aucun secret).
// Le jeton reste EN MÉMOIRE (jamais localStorage) et dure ~1 h : getToken() le renouvelle
// silencieusement quand c'est possible, sinon renvoie null (l'UI propose « Se reconnecter »).

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

// Scopes minimaux. Pour éviter l'écran « non vérifiée », garder drive.file seul + Google Picker.
export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
  'openid',
  'email',
  'profile',
].join(' ');

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface TokenClient {
  requestAccessToken: (overrides?: { prompt?: string }) => void;
}

interface GoogleGlobal {
  accounts: {
    oauth2: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (r: TokenResponse) => void;
        error_callback?: (e: { type?: string }) => void;
      }) => TokenClient;
      revoke: (token: string, done?: () => void) => void;
    };
  };
}

let token: string | null = null;
let expiresAt = 0;
let client: TokenClient | null = null;
let pending: { resolve: (t: string | null) => void } | null = null;

function loadGis(): Promise<GoogleGlobal> {
  const w = window as unknown as { google?: GoogleGlobal };
  if (w.google?.accounts?.oauth2) return Promise.resolve(w.google);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve((window as unknown as { google: GoogleGlobal }).google);
    s.onerror = () => reject(new Error('Impossible de charger Google Identity Services.'));
    document.head.appendChild(s);
  });
}

async function ensureClient(): Promise<TokenClient> {
  if (!CLIENT_ID) throw new Error('VITE_GOOGLE_CLIENT_ID manquant (voir .env.example).');
  if (client) return client;
  const g = await loadGis();
  client = g.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: GOOGLE_SCOPES,
    callback: (r) => {
      if (r.access_token) {
        token = r.access_token;
        expiresAt = Date.now() + (r.expires_in ?? 3600) * 1000;
      }
      pending?.resolve(r.access_token ?? null);
      pending = null;
    },
    error_callback: () => {
      pending?.resolve(null);
      pending = null;
    },
  });
  return client;
}

async function request(prompt: '' | 'consent'): Promise<string | null> {
  const c = await ensureClient();
  return new Promise((resolve) => {
    pending = { resolve };
    c.requestAccessToken({ prompt });
  });
}

/** À appeler depuis un CLIC (sinon la popup est bloquée). */
export async function signIn(): Promise<{ email: string } | null> {
  const t = await request('');
  if (!t) return null;
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${t}` },
  });
  const info = (await res.json()) as { email?: string };
  return { email: info.email ?? '' };
}

/** Jeton valide, renouvelé en silence si possible ; null = reconnexion nécessaire. */
export async function getToken(): Promise<string | null> {
  if (token && Date.now() < expiresAt - 60_000) return token;
  return request('');
}

export function signOut(): void {
  const t = token;
  token = null;
  expiresAt = 0;
  if (t) void loadGis().then((g) => g.accounts.oauth2.revoke(t));
}
