// Fiche : inspection d'hygiène d'une zone. Exemple à adapter (points, seuils, zones) avec le client.
// Règle : ne jamais renommer un `id` de point ni une `key` déjà utilisés en production.

import type { ModuleDef } from '../src/engine/types';

export const hygiene: ModuleDef = {
  id: 'hygiene',
  tab: 'Hygiene',
  title: 'Inspection hygiène',
  subtitle: 'Locaux, équipements, personnel',
  idPrefix: 'HYG',
  titleKeys: ['zone'],
  header: [
    {
      key: 'zone',
      label: 'Zone',
      type: 'choice',
      required: true,
      options: ['Réception', 'Production', 'Conditionnement', 'Stockage', 'Expédition', 'Vestiaires et sanitaires'],
    },
  ],
  footer: [],
  points: [
    { id: 'loc-sols', group: 'Locaux', label: 'Sols propres et sans eau stagnante', kind: 'conforme' },
    { id: 'loc-murs', group: 'Locaux', label: 'Murs et plafonds propres et en bon état', kind: 'conforme' },
    { id: 'loc-evac', group: 'Locaux', label: 'Évacuations propres et non obstruées', kind: 'conforme' },
    {
      id: 'loc-nuis',
      group: 'Locaux',
      label: 'Absence de traces de nuisibles',
      kind: 'conforme',
      critical: true,
      photo: 'onNc',
      help: 'Excréments, rongements, insectes, pièges déplacés.',
    },
    { id: 'eq-contact', group: 'Équipements', label: 'Surfaces en contact avec le produit propres', kind: 'conforme', critical: true },
    {
      id: 'eq-nettoyage',
      group: 'Équipements',
      label: 'Résultat du contrôle visuel après nettoyage',
      kind: 'choice',
      options: ['Propre', 'Traces', 'Sale'],
      okOptions: ['Propre'],
    },
    { id: 'eq-produits', group: 'Équipements', label: 'Produits de nettoyage rangés et identifiés', kind: 'conforme' },
    {
      id: 'eq-froid',
      group: 'Équipements',
      label: 'Température de la chambre froide',
      kind: 'number',
      unit: '°C',
      max: 4,
      critical: true,
      optional: true,
      help: "Laisser vide si la zone n'a pas de chambre froide.",
    },
    { id: 'per-tenue', group: 'Personnel', label: 'Tenue complète et propre (coiffe, blouse, chaussures)', kind: 'conforme' },
    { id: 'per-mains', group: 'Personnel', label: 'Lavage des mains respecté', kind: 'conforme', critical: true },
    { id: 'per-bijoux', group: 'Personnel', label: 'Aucun bijou ni objet personnel en zone', kind: 'conforme' },
    {
      id: 'per-savon',
      group: 'Personnel',
      label: 'Savon, papier et gel disponibles',
      kind: 'conforme',
    },
    { id: 'obs', group: 'Observations', label: 'Observation générale', kind: 'text', optional: true },
  ],
};
