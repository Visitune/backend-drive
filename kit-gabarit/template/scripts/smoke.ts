// Test de fumée : fonctions pures (codec, migration de colonnes). Sans réseau, sans secret.
// Lancer : npm test

import assert from 'node:assert/strict';
import { ENABLE_ACTIONS, MODULES, SCHEMA } from '../app.schema';
import { applyTransition, computeStats, inviteLink, isOverdue, newAction, roleOf, sortActions, transitionsFor } from '../src/actions/logic';
import type { ActionRow, Person } from '../src/actions/types';
import { displayValue, evaluatePoint, photoWanted, summarize } from '../src/engine/evaluate';
import type { Answers, ModuleDef } from '../src/engine/types';
import type { TableSchema } from '../src/storage/types';
import {
  columnName,
  decodeRow,
  encodeRow,
  missingHeaders,
  newId,
  parseNumber,
  serialToDateString,
  toDateString,
} from '../src/storage/sheetCodec';

// Schéma d'exemple propre au test (indépendant des fiches de l'application)
const notes: TableSchema = {
  name: 'Notes',
  columns: [
    { key: 'id', header: 'ID', type: 'string' },
    { key: 'date', header: 'Date', type: 'date' },
    { key: 'label', header: 'Libellé', type: 'string' },
    { key: 'amount', header: 'Montant (€)', type: 'number' },
    { key: 'paid', header: 'Remboursé', type: 'boolean' },
    { key: 'receiptUrl', header: 'Justificatif', type: 'string' },
  ],
};
let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
};

test('columnName', () => {
  assert.equal(columnName(1), 'A');
  assert.equal(columnName(26), 'Z');
  assert.equal(columnName(27), 'AA');
  assert.equal(columnName(52), 'AZ');
});

test('serialToDateString : nombre sériel Sheets -> ISO (sans décalage de fuseau)', () => {
  assert.equal(serialToDateString(46143), '2026-05-01');
  assert.equal(serialToDateString(46143.5), '2026-05-01 12:00');
  assert.equal(serialToDateString(46143.604166666664), '2026-05-01 14:30'); // arrondi à la seconde
});

test('parseNumber : formats français et anglais', () => {
  assert.equal(parseNumber(12), 12);
  assert.equal(parseNumber('1 234,5'), 1234.5);
  assert.equal(parseNumber('1234.5'), 1234.5);
  assert.equal(parseNumber('1\u00a0234'), 1234);
  assert.equal(parseNumber(''), undefined);
  assert.equal(parseNumber('abc'), undefined);
});

test('encodeRow / decodeRow : aller-retour', () => {
  const row = { id: 'NDF-1', date: '2026-05-01 14:30', label: 'Péage', amount: 12.5, paid: true, receiptUrl: '' };
  const cells = encodeRow(notes, row);
  assert.deepEqual(cells, ['NDF-1', '2026-05-01 14:30', 'Péage', 12.5, true, '']);
  const back = decodeRow(notes, cells, 2);
  assert.equal(back.id, 'NDF-1');
  assert.equal(back.amount, 12.5);
  assert.equal(back.paid, true);
  assert.equal(back.date, '2026-05-01 14:30');
  assert.equal(back.receiptUrl, undefined); // cellule vide -> undefined
});

test('decodeRow : date éditée à la main (sériel) et ligne sans id', () => {
  const back = decodeRow(notes, ['', 46143.5, 'Taxi', '18,90', 'TRUE'], 7);
  assert.equal(back.id, 'row-7'); // id de secours
  assert.equal(back.date, '2026-05-01 12:00');
  assert.equal(back.amount, 18.9);
  assert.equal(back.paid, true);
});

test('decodeRow : ancien classeur avec moins de colonnes', () => {
  const back = decodeRow(notes, ['NDF-9', '2026-01-02', 'Repas'], 3);
  assert.equal(back.label, 'Repas');
  assert.equal(back.amount, undefined);
  assert.equal(back.paid, undefined);
});

test('missingHeaders : migration additive à droite, jamais de suppression', () => {
  assert.deepEqual(missingHeaders([], notes), notes.columns.map((c) => c.header));
  assert.deepEqual(missingHeaders(['ID', 'Date', 'Libellé'], notes), ['Montant (€)', 'Remboursé', 'Justificatif']);
  assert.deepEqual(missingHeaders(notes.columns.map((c) => c.header), notes), []);
  // classeur plus large que le schéma (colonnes ajoutées à la main) : rien à écrire
  assert.deepEqual(missingHeaders([...notes.columns.map((c) => c.header), 'Extra'], notes), []);
});

test('newId : préfixe et unicité', () => {
  const a = newId('NDF');
  const b = newId('NDF');
  assert.match(a, /^NDF-[0-9a-z]+-[0-9a-z]{1,4}$/);
  assert.notEqual(a, b);
});

test('toDateString : AAAA-MM-JJ HH:MM', () => {
  assert.equal(toDateString(new Date(2026, 4, 1, 9, 5)), '2026-05-01 09:05');
});

test('schéma : 1ʳᵉ colonne = id pour chaque table', () => {
  for (const t of SCHEMA) assert.equal(t.columns[0].key, 'id', `table ${t.name}`);
});

// ---- Moteur de contrôles ----
const mod = (id: string) => MODULES.find((m) => m.id === id) as ModuleDef;
const point = (m: ModuleDef, id: string) => m.points.find((p) => p.id === id)!;

test('moteur : tables uniques, 2 par fiche, au plus 26 colonnes (limite Microsoft)', () => {
  const names = SCHEMA.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  assert.equal(SCHEMA.length, MODULES.length * 2 + (ENABLE_ACTIONS ? 2 : 0));
  for (const t of SCHEMA) assert.ok(t.columns.length <= 26, `${t.name} : ${t.columns.length} colonnes`);
  for (const t of SCHEMA) assert.equal(new Set(t.columns.map((c) => c.key)).size, t.columns.length, `clés uniques ${t.name}`);
});

test('moteur : identifiants de points uniques et en-têtes sans collision', () => {
  for (const m of MODULES) {
    assert.equal(new Set(m.points.map((p) => p.id)).size, m.points.length, m.id);
    const keys = [...m.header, ...(m.footer ?? [])].map((f) => f.key);
    assert.equal(new Set(keys).size, keys.length, m.id);
    for (const reserved of ['id', 'date', 'result', 'nbNc', 'author', 'updatedAt']) assert.ok(!keys.includes(reserved), `${m.id} : clé réservée ${reserved}`);
  }
});

test('evaluatePoint : conforme / nombre avec seuil max / choix', () => {
  const h = mod('hygiene');
  const r = mod('reception');
  assert.equal(evaluatePoint(point(h, 'loc-sols'), { value: 'oui' }), true);
  assert.equal(evaluatePoint(point(h, 'loc-sols'), { value: 'non' }), false);
  assert.equal(evaluatePoint(point(h, 'loc-sols'), { value: 'na' }), undefined);
  assert.equal(evaluatePoint(point(h, 'loc-sols'), undefined), undefined);
  const temp = point(r, 'prod-temp'); // max 4
  assert.equal(evaluatePoint(temp, { value: '3,5' }), true);
  assert.equal(evaluatePoint(temp, { value: '4' }), true);
  assert.equal(evaluatePoint(temp, { value: '4,1' }), false);
  assert.equal(evaluatePoint(temp, { value: 'abc' }), undefined);
  assert.equal(evaluatePoint(point(r, 'prod-aspect'), { value: 'Normal' }), true);
  assert.equal(evaluatePoint(point(r, 'prod-aspect'), { value: 'Douteux' }), false);
});

test('displayValue : unités et libellés', () => {
  const r = mod('reception');
  assert.equal(displayValue(point(r, 'prod-temp'), { value: '3.5' }), '3,5 °C');
  assert.equal(displayValue(point(mod('hygiene'), 'loc-sols'), { value: 'na' }), 'Sans objet');
});

test('summarize : tout conforme', () => {
  const h = mod('hygiene');
  const answers: Answers = {};
  for (const p of h.points) if (p.kind === 'conforme') answers[p.id] = { value: 'oui' };
  answers['eq-nettoyage'] = { value: 'Propre' };
  const s = summarize(h, answers);
  assert.equal(s.result, 'Conforme');
  assert.equal(s.nbNc, 0);
  assert.equal(s.missing.length, 0);
});

test('summarize : écart critique, commentaire obligatoire, points manquants', () => {
  const h = mod('hygiene');
  let s = summarize(h, {});
  assert.ok(s.missing.length > 0);
  assert.ok(!s.missing.some((p) => p.optional || p.kind === 'text'));
  const answers: Answers = { 'loc-nuis': { value: 'non' } };
  s = summarize(h, answers);
  assert.equal(s.nbNc, 1);
  assert.equal(s.nbCritical, 1);
  assert.equal(s.result, 'Non conforme');
  assert.deepEqual(s.needComment.map((p) => p.id), ['loc-nuis']);
  answers['loc-nuis'] = { value: 'non', comment: 'Traces derrière le local' };
  assert.equal(summarize(h, answers).needComment.length, 0);
});

test('photoWanted : proposée sur écart, toujours, jamais', () => {
  const h = mod('hygiene');
  const r = mod('reception');
  assert.equal(photoWanted(point(h, 'loc-nuis'), true), false);
  assert.equal(photoWanted(point(h, 'loc-nuis'), false), true);
  assert.equal(photoWanted(point(r, 'prod-temp'), undefined), true); // photo: 'always'
});

// ---- Suivi d'actions ----
const people: Person[] = [
  { id: 'p1', name: 'Camille', email: 'Camille@Demo.local', role: 'pilote', active: true },
  { id: 'p2', name: 'Sofia', email: 'sofia@demo.local', role: 'responsable', active: true },
  { id: 'p3', name: 'Léa', email: 'lea@demo.local', role: 'verificateur', active: true },
  { id: 'p4', name: 'Ancien', email: 'ancien@demo.local', role: 'responsable', active: false },
];
const act = (patch: Partial<ActionRow> = {}): ActionRow => ({
  id: 'A1', title: 'Corriger', owner: 'sofia@demo.local', ownerName: 'Sofia', due: '2026-05-10', status: 'À faire', createdAt: '2026-05-01', ...patch,
});
const labels = (a: ActionRow, role: Person['role'], email: string) => transitionsFor(a, role as never, email).map((t) => t.to);

test('actions : rôle retrouvé sans tenir compte de la casse, personnes inactives ignorées', () => {
  assert.equal(roleOf(people, 'camille@demo.local'), 'pilote');
  assert.equal(roleOf(people, 'ancien@demo.local'), undefined);
  assert.equal(roleOf(people, 'inconnu@demo.local'), undefined);
});

test('actions : en retard seulement si à faire / en cours et échéance passée', () => {
  const now = new Date(2026, 4, 12);
  assert.equal(isOverdue(act(), now), true);
  assert.equal(isOverdue(act({ status: 'En cours' }), now), true);
  assert.equal(isOverdue(act({ status: 'Fait' }), now), false);
  assert.equal(isOverdue(act({ status: 'Vérifiée' }), now), false);
  assert.equal(isOverdue(act({ due: '2026-05-12' }), now), false); // échéance aujourd'hui : pas encore en retard
});

test('actions : le responsable agit sur la sienne, jamais sur celle d’un autre, ne vérifie pas', () => {
  assert.deepEqual(labels(act(), 'responsable', 'sofia@demo.local'), ['En cours', 'Fait']);
  assert.deepEqual(labels(act(), 'responsable', 'autre@demo.local'), []);
  assert.deepEqual(labels(act({ status: 'Fait' }), 'responsable', 'sofia@demo.local'), ['En cours']);
  assert.ok(!labels(act({ status: 'Fait' }), 'responsable', 'sofia@demo.local').includes('Vérifiée'));
});

test('actions : le vérificateur valide ou refuse (motif exigé), pas d’action sur une action non faite', () => {
  const t = transitionsFor(act({ status: 'Fait' }), 'verificateur', 'lea@demo.local');
  assert.deepEqual(t.map((x) => x.to), ['Vérifiée', 'En cours']);
  assert.equal(t.find((x) => x.to === 'En cours')?.needsComment, true);
  assert.deepEqual(labels(act(), 'verificateur', 'lea@demo.local'), []);
  assert.equal(transitionsFor(act(), 'responsable', 'sofia@demo.local').find((x) => x.to === 'Fait')?.needsComment, true);
});

test('actions : horodatages cohérents à chaque transition', () => {
  let a = act();
  a = applyTransition(a, 'Fait', 'sofia@demo.local', '2026-05-11 09:00', ' Fait ce matin ');
  assert.equal(a.doneAt, '2026-05-11 09:00');
  assert.equal(a.comment, 'Fait ce matin');
  a = applyTransition(a, 'Vérifiée', 'lea@demo.local', '2026-05-12 10:00');
  assert.equal(a.verifiedBy, 'lea@demo.local');
  a = applyTransition(a, 'En cours', 'lea@demo.local', '2026-05-12 11:00', 'Rouvrir');
  assert.equal(a.doneAt, undefined);
  assert.equal(a.verifiedAt, undefined);
});

test('actions : statistiques et tri', () => {
  const now = new Date(2026, 4, 12);
  const list = [
    act({ id: 'a', status: 'En cours' }), // en retard
    act({ id: 'b', due: '2026-05-20' }),
    act({ id: 'c', status: 'Fait', doneAt: '2026-05-03', createdAt: '2026-05-01' }),
    act({ id: 'd', status: 'Vérifiée', doneAt: '2026-05-05', createdAt: '2026-05-01', owner: 'karim@demo.local', ownerName: 'Karim' }),
  ];
  const st = computeStats(list, now);
  assert.equal(st.total, 4);
  assert.equal(st.open, 3);
  assert.equal(st.overdue, 1);
  assert.equal(st.toVerify, 1);
  assert.equal(st.closeRate, 25);
  assert.equal(st.avgDays, 3); // (2 + 4) / 2
  assert.equal(st.byOwner[0].owner, 'sofia@demo.local');
  assert.deepEqual(sortActions(list, now).map((a) => a.id), ['a', 'b', 'c', 'd']);
});

test('actions : création et lien d’invitation', () => {
  const a = newAction({ title: ' Réparer ', owner: people[1], due: '2026-06-01', by: 'marc@demo.local', now: '2026-05-01 08:00' });
  assert.equal(a.status, 'À faire');
  assert.equal(a.title, 'Réparer');
  assert.equal(a.owner, 'sofia@demo.local');
  assert.match(a.id, /^ACT-/);
  assert.equal(inviteLink('https://exemple.github.io/app/?demo#/x', 'WB123'), 'https://exemple.github.io/app/?w=WB123');
  assert.equal(inviteLink('https://exemple.github.io/app/', 'WB123', 'FOLD9'), 'https://exemple.github.io/app/?w=WB123&f=FOLD9');
});

console.log(`\n${passed} tests passés.`);
