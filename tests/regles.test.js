process.env.TZ = 'Europe/Paris';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../regles.js');

const LV = [1, 2, 3, 4, 5], TOUS = [1, 2, 3, 4, 5, 6, 7];
const eng = (id, type, v, ordre) => ({ id, type, ordre, versions: [{ depuis: '2026-12-21', ...v }] });
const base = () => [
  eng('lire', 'habitude', { nom: 'Lire', minutes: 5, montant: 10, jours: LV }, 1),
  eng('ranger', 'habitude', { nom: 'Ranger', minutes: 10, montant: 10, jours: LV }, 2),
  eng('appeler', 'habitude', { nom: 'Appeler', minutes: 10, montant: 10, jours: LV }, 3),
  eng('dessiner', 'habitude', { nom: 'Dessiner', minutes: 5, montant: 10, jours: LV }, 4),
  eng('eau', 'compteur', { nom: "Verres d'eau", objectif: 2, montant: 10, jours: TOUS }, 5),
  eng('sport', 'hebdo', { nom: 'Sport', objectif: 2, montant: 10 }, 6)
];
const ctx = (quand, o = {}) => ({
  engagements: base(), jours: {}, semaines: {}, maintenant: new Date(quand), ...o,
  config: { debut: '2026-12-28', plafonds: [{ depuis: '2026-12', montant: 100 }], ...(o.config || {}) }
});
const sansPlafond = { config: { plafonds: [] } };
const parfait = { rep: { lire: 'oui', ranger: 'oui', appeler: 'oui', dessiner: 'oui' }, comptes: { eau: 2 }, valideLe: 'x' };
const total = (c) => R.somme(R.rates(c));

test('la journée va de 5 h à 4 h 59', () => {
  assert.equal(R.jourLogique(new Date('2026-12-29T00:40')), '2026-12-28');
  assert.equal(R.jourLogique(new Date('2026-12-29T04:59')), '2026-12-28');
  assert.equal(R.jourLogique(new Date('2026-12-29T05:00')), '2026-12-29');
  assert.equal(R.jourLogique(new Date('2027-01-01T03:00')), '2026-12-31');
});

test("le changement d'heure ne décale pas la journée", () => {
  assert.equal(R.jourLogique(new Date('2027-03-28T05:00')), '2027-03-28');
  assert.equal(R.jourLogique(new Date('2027-03-28T04:59')), '2027-03-27');
  assert.equal(R.jourLogique(new Date('2026-10-25T05:00')), '2026-10-25');
  assert.equal(R.plus('2027-03-27', 1), '2027-03-28');
});

test('la semaine commence le lundi', () => {
  assert.equal(R.lundi('2027-01-03'), '2026-12-28');
  assert.equal(R.lundi('2026-12-28'), '2026-12-28');
});

test("le week-end, seules les verres d'eau sont prévues", () => {
  const c = ctx('2027-01-02T12:00');
  assert.deepEqual(R.prevus(c, '2027-01-01').map((i) => i.id), ['lire', 'ranger', 'appeler', 'dessiner', 'eau']);
  assert.deepEqual(R.prevus(c, '2027-01-02').map((i) => i.id), ['eau']);
});

test('rien ne compte avant le 28 décembre', () => {
  assert.equal(total(ctx('2026-12-28T06:00')), 0);
  assert.equal(R.hebdos(ctx('2026-12-28T06:00'), '2026-12-21')[0].manque, 0);
});

test('une journée validée compte 10 € par raté', () => {
  const j = { rep: { lire: 'oui', ranger: 'non', appeler: 'non', dessiner: 'oui' }, comptes: { eau: 2 }, valideLe: 'x' };
  assert.equal(total(ctx('2026-12-28T23:00', { jours: { '2026-12-28': j } })), 20);
});

test("tant que la journée n'est pas validée, un raté ne compte pas", () => {
  const j = { rep: { lire: 'non' } };
  assert.equal(total(ctx('2026-12-28T23:00', { jours: { '2026-12-28': j } })), 0);
});

test("les verres d'eau : 10 € par jour sous 2, une seule fois, et dépasser est permis", () => {
  const avec = (n) => total(ctx('2026-12-28T23:00', { jours: { '2026-12-28': { ...parfait, comptes: { eau: n } } } }));
  assert.deepEqual([0, 1, 2, 5].map(avec), [10, 10, 0, 0]);
});

test("la validation attend les habitudes payantes, pas les verres d'eau", () => {
  const c = ctx('2026-12-28T20:00', { jours: { '2026-12-28': { rep: { lire: 'oui', ranger: 'non' } } } });
  assert.equal(R.manquantes(c, '2026-12-28'), 2);
  c.jours['2026-12-28'].rep = { lire: 'oui', ranger: 'non', appeler: 'oui', dessiner: 'oui' };
  assert.equal(R.manquantes(c, '2026-12-28'), 0);
});

test("une journée oubliée se valide seule 48 h après sa fin, cases vides ratées", () => {
  assert.equal(total(ctx('2026-12-31T04:59')), 0);
  assert.equal(total(ctx('2026-12-31T05:00')), 50);
  assert.equal(total(ctx('2026-12-31T05:00', { jours: { '2026-12-28': { rep: { lire: 'oui' }, comptes: { eau: 2 } } } })), 30);
});

test('un jour off ne coûte rien', () => {
  const c = ctx('2026-12-31T05:00', { jours: { '2026-12-28': { off: { motif: 'Malade' } } } });
  assert.equal(total(c), 0);
});

test('après 20 h, seule la maladie reste possible', () => {
  assert.equal(R.motifs(ctx('2026-12-28T19:59'), '2026-12-28').length, 3);
  assert.deepEqual(R.motifs(ctx('2026-12-28T20:00'), '2026-12-28'), ['Malade']);
  assert.deepEqual(R.motifs(ctx('2026-12-29T01:00'), '2026-12-28'), ['Malade']);
  assert.deepEqual(R.motifs(ctx('2026-12-29T09:00'), '2026-12-28'), ['Malade']);
});

const semaineParfaite = () => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((n) => [R.plus('2026-12-28', n), parfait]));
const sport = (dates) => ({ '2026-12-28': { seances: { sport: dates } } });

test('sport : chaque séance manquée est comptée le lundi à 5 h', () => {
  const t = (quand, dates) => total(ctx(quand, { jours: semaineParfaite(), semaines: sport(dates) }));
  assert.equal(t('2027-01-04T04:59', []), 0);
  assert.equal(t('2027-01-04T05:00', []), 20);
  assert.equal(t('2027-01-04T05:00', ['2026-12-29']), 10);
  assert.equal(t('2027-01-04T05:00', ['2026-12-29', '2027-01-02']), 0);
  assert.equal(t('2027-01-04T05:00', ['2026-12-29', '2027-01-02', '2027-01-03']), 0);
});

test('sport : deux fois le même jour ne compte que pour une séance', () => {
  assert.equal(total(ctx('2027-01-04T05:00', { jours: semaineParfaite(), semaines: sport(['2026-12-29', '2026-12-29']) })), 10);
});

test('sport : annulé à partir de 4 jours off dans la semaine', () => {
  const avec = (n) => { const j = semaineParfaite(); for (let k = 0; k < n; k++) j[R.plus('2026-12-28', k)] = { off: { motif: 'Voyage' } }; return total(ctx('2027-01-04T05:00', { jours: j })); };
  assert.equal(avec(3), 20);
  assert.equal(avec(4), 0);
});

test('un objectif hebdomadaire créé en cours de semaine compte à partir du lundi suivant', () => {
  const e = [{ id: 'velo', type: 'hebdo', ordre: 1, versions: [{ depuis: '2026-12-30', nom: 'Vélo', objectif: 1, montant: 10 }] }];
  assert.equal(total(ctx('2027-01-04T05:00', { engagements: e })), 0);
  assert.equal(total(ctx('2027-01-11T05:00', { engagements: e })), 10);
});

test('une semaine entièrement ratée coûte 290 € sans plafond', () => {
  const c = ctx('2027-01-20T05:00', sansPlafond);
  assert.equal(R.somme(R.rates(c).filter((r) => R.lundi(r.date) === '2027-01-04')), 4 * 10 * 5 + 10 * 7 + 20);
});

test('le plafond arrête le compte à 100 € et repart le mois suivant', () => {
  const c = ctx('2027-02-05T05:00');
  const mois = (m) => R.somme(R.rates(c).filter((r) => r.date.startsWith(m)));
  assert.equal(mois('2026-12'), 100);
  assert.equal(mois('2027-01'), 100);
  assert.equal(mois('2027-02'), 100);
  assert.ok(R.rates(c).every((r) => r.compte >= 0 && r.compte <= r.montant));
});

test('un montant qui dépasse le plafond est compté en partie', () => {
  const c = ctx('2026-12-28T23:00', { config: { plafonds: [{ depuis: '2026-12', montant: 25 }] }, jours: { '2026-12-28': { valideLe: 'x' } } });
  assert.deepEqual(R.rates(c).map((r) => r.compte), [10, 10, 5, 0, 0]);
});

test('changer le plafond ne touche pas les mois passés', () => {
  const c = ctx('2027-02-20T05:00', { config: { plafonds: [{ depuis: '2026-12', montant: 100 }, { depuis: '2027-02', montant: 50 }] } });
  assert.equal(R.plafond(c, '2027-01'), 100);
  assert.equal(R.plafond(c, '2027-02'), 50);
});

test('corriger une journée validée recalcule le compte', () => {
  const j = { rep: { lire: 'non', ranger: 'oui', appeler: 'oui', dessiner: 'oui' }, comptes: { eau: 2 }, valideLe: 'x' };
  const c = ctx('2026-12-30T12:00', { jours: { '2026-12-28': j } });
  assert.equal(total(c), 10);
  c.jours['2026-12-28'] = { ...j, rep: { ...j.rep, lire: 'oui' } };
  assert.equal(total(c), 0);
});

test("modifier un engagement ne change pas les jours passés", () => {
  const e = base();
  e[0].versions.push({ depuis: '2026-12-29', nom: 'Lire', montant: 50, jours: LV });
  const raté = { rep: { lire: 'non', ranger: 'oui', appeler: 'oui', dessiner: 'oui' }, comptes: { eau: 2 }, valideLe: 'x' };
  const c = ctx('2026-12-29T23:00', { engagements: e, jours: { '2026-12-28': raté, '2026-12-29': raté }, ...sansPlafond });
  assert.deepEqual(R.rates(c).map((r) => r.montant), [10, 50]);
});

test('supprimer un engagement garde son passé', () => {
  const e = base();
  e[0].versions.push({ depuis: '2026-12-29', supprime: true });
  const c = ctx('2026-12-29T12:00', { engagements: e });
  assert.ok(R.prevus(c, '2026-12-28').some((i) => i.id === 'lire'));
  assert.ok(!R.prevus(c, '2026-12-29').some((i) => i.id === 'lire'));
});

test('une journée validée garde sa liste exacte', () => {
  const liste = [{ id: 'lire', type: 'habitude', nom: 'Lire', montant: 10 }];
  const e = base(); e[0].versions = [{ depuis: '2026-12-21', nom: 'Autre nom', montant: 99, jours: LV }];
  const c = ctx('2026-12-28T23:00', { engagements: e, jours: { '2026-12-28': { rep: { lire: 'non' }, valideLe: 'x', liste } } });
  assert.deepEqual(R.rates(c).map((r) => [r.nom, r.montant]), [['Lire', 10]]);
});

test('un engagement à 0 € ne bloque pas la validation et ne coûte rien', () => {
  const e = [eng('x', 'habitude', { nom: 'Suivi', montant: 0, jours: TOUS }, 1)];
  const c = ctx('2026-12-28T20:00', { engagements: e, jours: { '2026-12-28': { valideLe: 'x' } } });
  assert.equal(R.manquantes(c, '2026-12-28'), 0);
  assert.equal(total(c), 0);
});
