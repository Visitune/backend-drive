// Envoi d'une photo : réduction, dépôt dans Drive, puis lecture accordée à l'équipe.
// Chaque personne dépose dans SON Drive ; les autres ne verraient pas la photo sans ce partage.

import { compressImage } from '../engine/image';
import type { Row } from '../storage/types';
import { getAdapter, readCache } from './sync';

export function teamEmails(): string[] {
  return (readCache('Personnes') as Row[])
    .filter((p) => p.active !== false)
    .map((p) => String(p.email ?? '').trim().toLowerCase())
    .filter(Boolean);
}

export async function uploadPhoto(file: File, name: string): Promise<string> {
  const blob = await compressImage(file);
  const stored = await getAdapter().uploadFile(name, blob, teamEmails());
  return stored.url;
}
