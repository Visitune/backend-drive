// Fonctions pures du moteur : évaluation d'un point, résumé d'un contrôle. Testées par `npm test`.

import { parseNumber } from '../storage/sheetCodec';
import type { Answer, Answers, ModuleDef, PointDef } from './types';

/** true = conforme, false = non conforme, undefined = non évalué (vide, sans objet, texte libre). */
export function evaluatePoint(p: PointDef, a: Answer | undefined): boolean | undefined {
  const v = a?.value;
  if (v === undefined || v === '') return undefined;
  switch (p.kind) {
    case 'conforme':
      return v === 'oui' ? true : v === 'non' ? false : undefined;
    case 'number': {
      const n = parseNumber(v);
      if (n === undefined) return undefined;
      if (p.min !== undefined && n < p.min) return false;
      if (p.max !== undefined && n > p.max) return false;
      return true;
    }
    case 'choice':
      return p.okOptions ? p.okOptions.includes(v) : true;
    default:
      return undefined;
  }
}

/** Une réponse « répond » au point : valeur saisie, ou « sans objet » explicite. */
export function isAnswered(p: PointDef, a: Answer | undefined): boolean {
  const v = a?.value;
  if (v === undefined || v.trim() === '') return false;
  if (p.kind === 'number') return parseNumber(v) !== undefined;
  return true;
}

/** Texte à stocker dans la colonne « valeur » d'une ligne. */
export function displayValue(p: PointDef, a: Answer | undefined): string {
  const v = a?.value;
  if (v === undefined || v === '') return '';
  if (p.kind === 'conforme') return v === 'oui' ? 'Conforme' : v === 'non' ? 'Non conforme' : 'Sans objet';
  if (p.kind === 'number') {
    const n = parseNumber(v);
    return n === undefined ? v : `${String(n).replace('.', ',')}${p.unit ? ` ${p.unit}` : ''}`;
  }
  return v;
}

export interface Summary {
  verdicts: Record<string, boolean | undefined>;
  /** Points évalués (conformes + non conformes) */
  evaluated: number;
  nbNc: number;
  nbCritical: number;
  result: 'Conforme' | 'Non conforme';
  /** Points obligatoires sans réponse */
  missing: PointDef[];
  /** Points non conformes sans commentaire alors qu'il est obligatoire */
  needComment: PointDef[];
}

export function summarize(mod: ModuleDef, answers: Answers): Summary {
  const verdicts: Record<string, boolean | undefined> = {};
  let evaluated = 0;
  let nbNc = 0;
  let nbCritical = 0;
  const missing: PointDef[] = [];
  const needComment: PointDef[] = [];
  const needsComment = mod.ncNeedsComment !== false;

  for (const p of mod.points) {
    const a = answers[p.id];
    const verdict = evaluatePoint(p, a);
    verdicts[p.id] = verdict;
    if (p.kind !== 'text' && !p.optional && !isAnswered(p, a)) missing.push(p);
    if (verdict !== undefined) evaluated += 1;
    if (verdict === false) {
      nbNc += 1;
      if (p.critical) nbCritical += 1;
      if (needsComment && !a?.comment?.trim()) needComment.push(p);
    }
  }
  return { verdicts, evaluated, nbNc, nbCritical, result: nbNc === 0 ? 'Conforme' : 'Non conforme', missing, needComment };
}

/** Faut-il proposer la photo pour ce point, vu la réponse actuelle ? */
export function photoWanted(p: PointDef, verdict: boolean | undefined): boolean {
  const mode = p.photo ?? 'onNc';
  if (mode === 'off') return false;
  if (mode === 'always') return true;
  return verdict === false;
}
