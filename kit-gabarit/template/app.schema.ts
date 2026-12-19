// SEUL fichier à éditer pour décrire une application : son nom et la liste de ses fiches de contrôle.
//
// Chaque fiche (dossier schemas/) décrit un type de contrôle : champs d'en-tête, points à contrôler,
// seuils, photos. Le moteur (src/engine/) génère les tables du classeur, le formulaire de saisie,
// l'historique et les indicateurs. Pour un nouveau client : copier une fiche, l'adapter, l'ajouter ici.
//
// Règles de migration : 1ʳᵉ colonne = id ; nouvelles colonnes À LA FIN ; jamais renommer/supprimer
// (les classeurs déjà créés chez les utilisateurs doivent continuer de s'ouvrir).
// Détails : references/schema-declaratif.md

import { actionTables } from './src/actions/schema';
import { buildSchema } from './src/engine/schemaBuilder';
import type { ModuleDef } from './src/engine/types';
import type { TableSchema } from './src/storage/types';
import { hygiene } from './schemas/hygiene';
import { reception } from './schemas/reception';

export const APP = {
  /** Identifiant technique (retrouve SES dossier/classeur chez l'utilisateur) : minuscules, sans espace */
  key: 'controles-qualite',
  folderName: 'Contrôles qualité',
  workbookName: 'Contrôles qualité - Données',
};

/** Fiches proposées dans l'application, dans l'ordre d'affichage. */
export const MODULES: ModuleDef[] = [hygiene, reception];

/**
 * Suivi d'actions (classeur d'équipe partagé) : true = ajoute les tables Personnes et Actions,
 * les écrans « Mes actions » et « Suivi », et l'invitation des responsables par lien.
 */
export const ENABLE_ACTIONS = true;

export const SCHEMA: TableSchema[] = [...buildSchema(MODULES), ...(ENABLE_ACTIONS ? actionTables : [])];
