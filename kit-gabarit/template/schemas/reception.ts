// Fiche : contrôle à réception d'une livraison. Exemple à adapter (seuils selon le produit).
// Règle : ne jamais renommer un `id` de point ni une `key` déjà utilisés en production.

import type { ModuleDef } from '../src/engine/types';

export const reception: ModuleDef = {
  id: 'reception',
  tab: 'Reception',
  title: 'Contrôle à réception',
  subtitle: 'Livraison, produit, documents',
  idPrefix: 'REC',
  titleKeys: ['supplier', 'product'],
  header: [
    { key: 'supplier', label: 'Fournisseur', type: 'text', required: true, placeholder: 'Nom du fournisseur' },
    { key: 'product', label: 'Produit', type: 'text', required: true, placeholder: 'Désignation du produit' },
    { key: 'lot', label: 'N° de lot', type: 'text', placeholder: 'Lot indiqué sur l\u2019étiquette' },
    { key: 'delivery', label: 'N° de bon de livraison', type: 'text' },
  ],
  footer: [
    {
      key: 'decision',
      label: 'Décision',
      type: 'choice',
      required: true,
      options: ['Accepté', 'Accepté sous réserve', 'Refusé'],
    },
  ],
  points: [
    { id: 'veh-propre', group: 'Transport', label: 'Véhicule propre, sans odeur, sans produit incompatible', kind: 'conforme' },
    {
      id: 'veh-temp',
      group: 'Transport',
      label: 'Température affichée du véhicule',
      kind: 'number',
      unit: '°C',
      max: 4,
      optional: true,
      help: 'Seuil à adapter au produit (frais, surgelé, sec).',
    },
    {
      id: 'prod-temp',
      group: 'Produit',
      label: 'Température à cœur du produit',
      kind: 'number',
      unit: '°C',
      max: 4,
      critical: true,
      photo: 'always',
      help: 'Photo de l’afficheur de la sonde. Seuil à adapter au produit.',
    },
    {
      id: 'prod-aspect',
      group: 'Produit',
      label: 'Aspect, odeur, couleur',
      kind: 'choice',
      options: ['Normal', 'Douteux', 'Anormal'],
      okOptions: ['Normal'],
      critical: true,
    },
    { id: 'emb-integrite', group: 'Emballage et étiquetage', label: 'Emballages intacts, propres, non souillés', kind: 'conforme' },
    { id: 'emb-etiquette', group: 'Emballage et étiquetage', label: 'Étiquette lisible : lot, DLC/DDM, origine', kind: 'conforme' },
    { id: 'emb-dlc', group: 'Emballage et étiquetage', label: 'Durée de vie restante suffisante', kind: 'conforme' },
    { id: 'doc-bl', group: 'Documents', label: 'Bon de livraison conforme à la commande', kind: 'conforme' },
    { id: 'doc-cert', group: 'Documents', label: 'Certificats ou analyses reçus si exigés', kind: 'conforme', optional: true },
  ],
};
