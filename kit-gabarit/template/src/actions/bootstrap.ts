// Amorçage de l'équipe au premier lancement.
// Réel : la première personne qui crée le classeur devient « pilote ».
// Démo : une petite équipe fictive et quelques actions, pour pouvoir tout essayer.

import { newId, toDateString } from '../storage/sheetCodec';
import type { Row, StorageAdapter } from '../storage/types';
import { addDays, dayString } from './logic';
import { ACTIONS_TAB, PEOPLE_TAB } from './schema';

export const DEMO_PEOPLE: Array<{ name: string; email: string; role: string }> = [
  { name: 'Camille Martin', email: 'camille@demo.local', role: 'pilote' },
  { name: 'Marc Lefèvre', email: 'marc@demo.local', role: 'inspecteur' },
  { name: 'Sofia Benali', email: 'sofia@demo.local', role: 'responsable' },
  { name: 'Karim Haddad', email: 'karim@demo.local', role: 'responsable' },
  { name: 'Léa Fournier', email: 'lea@demo.local', role: 'verificateur' },
];
export const DEMO_DEFAULT_EMAIL = 'camille@demo.local';

const person = (p: { name: string; email: string; role: string }): Row => ({
  id: newId('PER'),
  name: p.name,
  email: p.email.toLowerCase(),
  role: p.role,
  active: true,
  addedAt: toDateString(),
});

/** Renvoie l'adresse sous laquelle l'utilisateur doit être considéré (démo : le pilote fictif). */
export async function bootstrapTeam(adapter: StorageAdapter, me: { email: string; name?: string }, demo: boolean): Promise<string> {
  const people = await adapter.readRows(PEOPLE_TAB);
  if (people.length > 0) return demo ? DEMO_DEFAULT_EMAIL : me.email;

  if (!demo) {
    await adapter.appendRow(PEOPLE_TAB, person({ name: me.name || me.email.split('@')[0], email: me.email, role: 'pilote' }));
    return me.email;
  }

  for (const p of DEMO_PEOPLE) await adapter.appendRow(PEOPLE_TAB, person(p));
  const now = toDateString();
  const day = (n: number) => dayString(addDays(new Date(), n));
  const mk = (title: string, source: string, owner: string, ownerName: string, due: string, status: string, extra: Record<string, string> = {}): Row => ({
    id: newId('ACT'),
    title,
    source,
    owner,
    ownerName,
    due,
    status,
    createdBy: 'marc@demo.local',
    createdAt: toDateString(addDays(new Date(), -8)),
    updatedBy: 'marc@demo.local',
    updatedAt: now,
    ...extra,
  });
  const seed: Row[] = [
    mk('Reboucher l’accès derrière le local poubelles', 'Hygiène · Stockage', 'sofia@demo.local', 'Sofia Benali', day(-3), 'En cours', {
      description: 'Traces de nuisibles constatées lors de l’inspection.',
    }),
    mk('Remplacer la sonde de température du camion', 'Réception · Fromagerie Dupont', 'karim@demo.local', 'Karim Haddad', day(5), 'À faire'),
    mk('Rappeler la procédure de lavage des mains à l’équipe du matin', 'Hygiène · Production', 'sofia@demo.local', 'Sofia Benali', day(10), 'À faire'),
    mk('Nettoyer et désinfecter les évacuations', 'Hygiène · Production', 'karim@demo.local', 'Karim Haddad', day(-1), 'Fait', {
      comment: 'Fait ce matin, contrôle visuel propre.',
      doneAt: toDateString(addDays(new Date(), -1)),
    }),
    mk('Étalonner le thermomètre de la chambre froide', 'Hygiène · Stockage', 'sofia@demo.local', 'Sofia Benali', day(-6), 'Vérifiée', {
      comment: 'Certificat reçu.',
      doneAt: toDateString(addDays(new Date(), -5)),
      verifiedBy: 'lea@demo.local',
      verifiedAt: toDateString(addDays(new Date(), -4)),
    }),
  ];
  for (const r of seed) await adapter.appendRow(ACTIONS_TAB, r);
  return DEMO_DEFAULT_EMAIL;
}
