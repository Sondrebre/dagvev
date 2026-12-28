const test = require('node:test'), a = require('node:assert/strict'), L = require('./logic.js');
const e = (c, t = [], n = '') => ({ c, t, n });
const table = (days, id = 'x') => ({ id, name: 'T', category: '', tags: [], days, codes: [{ id: 'a', name: 'Bra', color: '#00aa00' }, { id: 'b', name: 'Dårlig', color: '#aa0000' }] });

test('datoer: skuddår, årsskifte og fremtid', () => {
  a.equal(L.daysIn(2028, 2), 29); a.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  a.equal(L.weekday('2026-12-28'), 0); a.ok(L.validKey('2027-06-01')); a.ok(!L.validKey('2026-02-30'));
});
test('data fra første versjon blir med over', () => {
  const s = L.normalize({ version: 1, days: { '2026-12-28': { m: 4, t: ['ski'], n: 'Tur' }, '2026-12-27': { m: 0, t: [], n: 'Bare notat' } }, tags: ['ski'], colors: ['#111111', '#222222', '#333333', '#444444', '#555555'], theme: 'dark' });
  const t = s.tables[0], d = t.days['2026-12-28'];
  a.deepEqual(t.codes.find(c => c.id === d.c), { id: 'm4', name: 'God', color: '#444444' });
  a.equal(d.n, 'Tur'); a.equal(t.days['2026-12-27'].n, 'Bare notat'); a.equal(s.theme, 'dark');
  a.deepEqual(L.normalize(JSON.parse(JSON.stringify(s))), s);
});
test('fremmede filer avvises og ugyldig innhold renses', () => {
  for (const x of [null, {}, [], { days: [] }, { tables: [] }]) a.throws(() => L.normalize(x));
  const s = L.normalize({ tables: [{ id: 'x', codes: [{ id: 'a', color: 'red' }], days: { '2026-01-01': { c: 'a' }, '2026-01-02': { c: 'a', n: 'hei' } } }] });
  a.deepEqual(s.tables[0].days, { '2026-01-02': e('', [], 'hei') });
});
test('fremtidige dager teller ikke i rekken', () => {
  const d = { '2026-12-26': e('a'), '2026-12-27': e('a'), '2027-01-01': e('a'), '2027-01-02': e('a'), '2027-01-03': e('a') };
  a.deepEqual(L.streaks(d, '2026-12-28'), { current: 2, longest: 2 });
});
test('slettet farge beholder notatet', () => {
  const t = table({ '2026-01-01': e('a'), '2026-01-02': e('a', [], 'hei'), '2026-01-03': e('b') });
  const r = L.applyEdit(t, { ...t, codes: [t.codes[1]] });
  a.deepEqual(r.days, { '2026-01-02': e('', [], 'hei'), '2026-01-03': e('b') });
});
test('sammenslåing mister ingen dager eller farger', () => {
  const cur = { tables: [table({ '2026-01-01': e('a') })] };
  const inn = { tables: [{ ...table({ '2026-01-02': e('b') }), codes: [{ id: 'b', name: 'B', color: '#000000' }] }, table({}, 'y')] };
  const r = L.merge(cur, inn);
  a.equal(r.tables.length, 2); a.equal(Object.keys(r.tables[0].days).length, 2); a.deepEqual(r.tables[0].codes.map(c => c.id), ['b', 'a']);
});
test('fordeling og søk', () => {
  const t = table({ '2026-01-05': e('a', ['tur']), '2026-02-01': e('b', [], 'Regn'), '2025-01-01': e('a') }), r = L.insights(t, 2026);
  a.deepEqual(r.counts, [1, 1]); a.deepEqual(r.months[0], [1, 0]); a.deepEqual(r.tags, [{ name: 'tur', counts: [1, 0] }]);
  a.ok(L.matches(t, t.days['2026-02-01'], 'regn')); a.ok(L.matches(t, t.days['2026-01-05'], 'bra')); a.ok(!L.matches(t, undefined, 'x'));
});
test('lyst tema er standard, men eget valg beholdes', () => {
  const s = L.blank(); a.equal(s.theme, 'light');
  const theme = (version, theme) => L.normalize({ ...s, version, theme }).theme;
  a.equal(theme(2, 'auto'), 'light'); a.equal(theme(2, 'dark'), 'dark'); a.equal(theme(3, 'auto'), 'auto');
});
