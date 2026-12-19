// Connexion Microsoft (Entra ID) via MSAL — squelette NON TESTÉ (voir references/pieges-microsoft.md).
// Le cache MSAL reste en mémoire (cacheLocation: 'memoryStorage' → pas de jeton dans localStorage).

import { PublicClientApplication, type AccountInfo } from '@azure/msal-browser';

const CLIENT_ID = import.meta.env.VITE_MS_CLIENT_ID as string | undefined;
const TENANT = (import.meta.env.VITE_MS_TENANT_ID as string | undefined) || 'common';

// Portée minimale : dossier d'application OneDrive uniquement.
export const MS_SCOPES = ['User.Read', 'Files.ReadWrite.AppFolder'];

let msal: PublicClientApplication | null = null;
let account: AccountInfo | null = null;

async function ensureMsal(): Promise<PublicClientApplication> {
  if (!CLIENT_ID) throw new Error('VITE_MS_CLIENT_ID manquant (voir .env.example).');
  if (msal) return msal;
  msal = new PublicClientApplication({
    auth: {
      clientId: CLIENT_ID,
      authority: `https://login.microsoftonline.com/${TENANT}`,
      redirectUri: window.location.origin + window.location.pathname,
    },
    cache: { cacheLocation: 'memoryStorage' },
  });
  await msal.initialize();
  return msal;
}

/** À appeler depuis un CLIC. */
export async function signIn(): Promise<{ email: string } | null> {
  const app = await ensureMsal();
  const result = await app.loginPopup({ scopes: MS_SCOPES });
  account = result.account;
  return { email: account?.username ?? '' };
}

export async function getToken(): Promise<string | null> {
  const app = await ensureMsal();
  if (!account) return null;
  try {
    return (await app.acquireTokenSilent({ scopes: MS_SCOPES, account })).accessToken;
  } catch {
    return null; // l'UI proposera « Se reconnecter »
  }
}

export function signOut(): void {
  account = null;
  void msal?.logoutPopup();
}
