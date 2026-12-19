// Filtre d'accès côté client : code de déverrouillage + liste blanche d'e-mails (empreintes SHA-256).
// ⚠ C'est un FILTRE (robots, curieux), pas une sécurité : le code tourne dans le navigateur.
// La vraie protection des données est le compte Google/Microsoft de chaque utilisateur.
//
// Calculer une empreinte :
//   node -e "console.log(require('crypto').createHash('sha256').update('MON_CODE').digest('hex'))"
// Désactivé par défaut (chaînes vides) : l'app s'ouvre sans code.

export const ACCESS_CODE_SHA256 = '';
export const ALLOWED_EMAIL_SHA256: string[] = [];

const UNLOCK_KEY = 'app_unlocked_v1';

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function gateEnabled(): boolean {
  return ACCESS_CODE_SHA256 !== '';
}

export function isUnlocked(): boolean {
  if (!gateEnabled()) return true;
  try {
    // Le drapeau stocke l'empreinte : changer le code reverrouille les appareils déjà déverrouillés
    return localStorage.getItem(UNLOCK_KEY) === ACCESS_CODE_SHA256;
  } catch {
    return false;
  }
}

export async function unlockWithCode(code: string): Promise<boolean> {
  if ((await sha256Hex(code.trim())) !== ACCESS_CODE_SHA256) return false;
  try {
    localStorage.setItem(UNLOCK_KEY, ACCESS_CODE_SHA256);
  } catch {
    // stockage indisponible : valable tant que l'onglet reste ouvert
  }
  return true;
}

export async function isEmailAllowed(email: string | null | undefined): Promise<boolean> {
  if (ALLOWED_EMAIL_SHA256.length === 0) return true;
  if (!email) return false;
  return ALLOWED_EMAIL_SHA256.includes(await sha256Hex(email.trim().toLowerCase()));
}
