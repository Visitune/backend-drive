// Suivi d'actions : types partagés. Les tables « Personnes » et « Actions » sont ajoutées au classeur d'équipe.

import type { Row } from '../storage/types';

export const STATUSES = ['À faire', 'En cours', 'Fait', 'Vérifiée'] as const;
export type Status = (typeof STATUSES)[number];

export type Role = 'pilote' | 'inspecteur' | 'responsable' | 'verificateur';

export const ROLE_LABELS: Record<Role, string> = {
  pilote: 'Pilote (administre l’équipe)',
  inspecteur: 'Inspecteur (saisit et assigne)',
  responsable: 'Responsable d’actions',
  verificateur: 'Vérificateur (valide la clôture)',
};

export interface Person extends Row {
  name?: string;
  email?: string;
  role?: string;
  active?: boolean;
  addedAt?: string;
}

export interface ActionRow extends Row {
  title?: string;
  description?: string;
  /** Texte lisible de l'origine : « Hygiène · Production » */
  source?: string;
  sourceTab?: string;
  sourceControlId?: string;
  sourceLineId?: string;
  /** E-mail du responsable (minuscules) */
  owner?: string;
  ownerName?: string;
  /** AAAA-MM-JJ */
  due?: string;
  status?: string;
  comment?: string;
  proofUrl?: string;
  /** Photo prise lors du contrôle, à l'origine de l'écart */
  originPhotoUrl?: string;
  createdBy?: string;
  createdAt?: string;
  doneAt?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  updatedBy?: string;
  updatedAt?: string;
}
