// Moteur de contrôles : une « fiche » (ModuleDef) décrit un type de contrôle.
// Hygiène, réception, rondes, nettoyage… : même moteur, seule la fiche change.
// Les fiches vivent dans schemas/ et sont listées dans app.schema.ts.

/** Champ saisi une fois par contrôle (en-tête ou conclusion). */
export interface HeaderField {
  /** Clé stable = nom de colonne dans le classeur. Ne jamais renommer une fois en production. */
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'choice';
  options?: string[];
  required?: boolean;
  placeholder?: string;
}

/** Type de réponse attendue pour un point de contrôle. */
export type PointKind =
  /** Conforme / Non conforme / Sans objet */
  | 'conforme'
  /** Valeur mesurée, comparée à min / max */
  | 'number'
  /** Choix dans une liste ; okOptions = réponses conformes */
  | 'choice'
  /** Texte libre, non évalué */
  | 'text';

export interface PointDef {
  /** Identifiant stable du point (stocké dans le classeur). Ne jamais le réutiliser pour un autre point. */
  id: string;
  label: string;
  /** Titre de section (les points consécutifs de même groupe sont regroupés) */
  group?: string;
  kind: PointKind;
  /** number : unité affichée et bornes de conformité (inclusives) */
  unit?: string;
  min?: number;
  max?: number;
  /** choice : réponses possibles et réponses conformes (par défaut : toutes conformes) */
  options?: string[];
  okOptions?: string[];
  /** Photo : 'onNc' (proposée en cas d'écart, défaut), 'always', 'off' */
  photo?: 'off' | 'onNc' | 'always';
  /** Un écart sur ce point rend le contrôle « non conforme critique » */
  critical?: boolean;
  /** Point facultatif (n'empêche pas la validation s'il est laissé vide) */
  optional?: boolean;
  /** conforme : interdit « Sans objet » si false (défaut : autorisé) */
  na?: boolean;
  /** Aide affichée sous le libellé */
  help?: string;
}

export interface ModuleDef {
  /** Identifiant technique (brouillon local, navigation) */
  id: string;
  /** Nom de l'onglet des contrôles ; l'onglet des lignes s'appelle « <tab> lignes » */
  tab: string;
  title: string;
  subtitle?: string;
  /** Préfixe des identifiants : HYG, REC… */
  idPrefix: string;
  /** Champs saisis avant la checklist */
  header: HeaderField[];
  /** Champs saisis après la checklist (conclusion, décision) */
  footer?: HeaderField[];
  points: PointDef[];
  /** Clés de l'en-tête affichées comme titre dans l'historique (défaut : première clé) */
  titleKeys?: string[];
  /** Commentaire obligatoire dès qu'un point est non conforme (défaut : true) */
  ncNeedsComment?: boolean;
}

/** Réponse en cours de saisie pour un point. */
export interface Answer {
  /** conforme : 'oui' | 'non' | 'na' ; number : texte saisi ; choice : option ; text : texte */
  value?: string;
  comment?: string;
  photo?: File;
}

export type Answers = Record<string, Answer>;
