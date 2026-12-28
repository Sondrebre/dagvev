// Ren logikk uten DOM, slik at den kan testes med: node --test
(function (root) {
  const DAY = 86400000, MIN = '1970-01-01', MAX = '2199-12-31';
  const TEMPLATES = {
    'Humør': [['Strålende', '#f0b429'], ['God', '#63b37b'], ['Grei', '#79aee0'], ['Grå', '#9a86d3'], ['Tung', '#5b5f80']],
    'Søvn': [['Over 8 timer', '#2f7f79'], ['7–8 timer', '#6dbcae'], ['5–6 timer', '#eec06a'], ['Under 5 timer', '#d9694f']],
    'Trening': [['Hard økt', '#d6523c'], ['Rolig økt', '#f0a24e'], ['Hviledag', '#a9b8c9']],
    'Kosthold': [['Sunt og variert', '#5fa863'], ['Helt greit', '#b9cf6a'], ['Mye småspising', '#f0b04a'], ['Lite eller dårlig mat', '#d9694f']],
    'Skole': [['Veldig produktiv', '#3f6fc4'], ['Jobbet jevnt', '#7fb0e6'], ['Fikk gjort litt', '#f0c75e'], ['Fikk ikke gjort noe', '#d9694f'], ['Fri', '#a9b8c9']],
    'Ja / nei': [['Ja', '#4fa66a'], ['Nei', '#d9694f']],
  };

  const pad = n => String(n).padStart(2, '0');
  const key = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const localKey = (d = new Date()) => key(d.getFullYear(), d.getMonth() + 1, d.getDate());
  const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const toUTC = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const addDays = (k, n) => new Date(toUTC(k) + n * DAY).toISOString().slice(0, 10);
  const weekday = k => (new Date(toUTC(k)).getUTCDay() + 6) % 7; // 0 = mandag
  const validKey = k => /^\d{4}-\d\d-\d\d$/.test(k) && k >= MIN && k <= MAX && !isNaN(toUTC(k)) && addDays(k, 0) === k;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const str = (s, n) => (typeof s === 'string' ? s : '').trim().slice(0, n);
  const cleanTag = s => str(s, 30).toLowerCase();
  const cleanTags = a => [...new Set((Array.isArray(a) ? a : []).map(cleanTag).filter(Boolean))];
  const isColor = c => /^#[0-9a-f]{6}$/i.test(c);
  const isEmpty = e => !e || (!e.c && !e.t.length && !e.n.trim());

  const newTable = (name, template, category = '') => ({
    id: uid(), name, category, tags: [], days: {},
    codes: (TEMPLATES[template] || []).map(([n, color]) => ({ id: uid(), name: n, color })),
  });
  function blank() {
    const t = newTable('Humør', 'Humør');
    return { version: 3, theme: 'light', active: t.id, tables: [t] };
  }

  // Første versjon hadde én tabell med humør 1–5.
  function fromV1(raw) {
    const colors = Array.isArray(raw.colors) && raw.colors.length === 5 && raw.colors.every(isColor) ? raw.colors : ['#474d99', '#5f93bd', '#a3b5a0', '#edb63e', '#e8603c'];
    const days = {};
    for (const [k, v] of Object.entries(raw.days)) if (v && typeof v === 'object') days[k] = { c: v.m ? 'm' + v.m : '', t: v.t, n: v.n };
    return {
      version: 2, theme: raw.theme, active: 'humor-v1',
      tables: [{ id: 'humor-v1', name: 'Humør', category: '', tags: raw.tags, days, codes: ['Tung', 'Grå', 'Grei', 'God', 'Strålende'].map((name, i) => ({ id: 'm' + (i + 1), name, color: colors[i] })).reverse() }],
    };
  }

  // Godtar ukjent JSON, og returnerer alltid en gyldig tilstand eller kaster feil.
  function normalize(raw) {
    const obj = x => x && typeof x === 'object' && !Array.isArray(x);
    if (!obj(raw)) throw new Error('Ikke en Dagvev-fil');
    if (!raw.tables && obj(raw.days)) raw = fromV1(raw);
    if (!Array.isArray(raw.tables)) throw new Error('Ikke en Dagvev-fil');
    const seen = new Set(), tables = [];
    for (const t of raw.tables) {
      if (!obj(t)) continue;
      const id = str(t.id, 60) || uid();
      if (seen.has(id)) continue;
      seen.add(id);
      const ids = new Set(), codes = [];
      for (const c of Array.isArray(t.codes) ? t.codes : []) {
        if (!obj(c) || !str(c.id, 60) || ids.has(str(c.id, 60)) || !isColor(c.color)) continue;
        ids.add(str(c.id, 60));
        codes.push({ id: str(c.id, 60), name: str(c.name, 40) || 'Uten navn', color: c.color });
      }
      const days = {};
      for (const [k, v] of Object.entries(obj(t.days) ? t.days : {})) {
        if (!validKey(k) || !obj(v)) continue;
        const e = { c: ids.has(v.c) ? v.c : '', t: cleanTags(v.t), n: typeof v.n === 'string' ? v.n : '' };
        if (!isEmpty(e)) days[k] = e;
      }
      tables.push({ id, name: str(t.name, 40) || 'Uten navn', category: str(t.category, 40), tags: cleanTags(t.tags), codes, days });
    }
    if (!tables.length) throw new Error('Filen har ingen tabeller');
    // Før versjon 3 var «følg systemet» standard. Nå er det lyst, med mindre man velger noe annet.
    const theme = ['light', 'dark'].includes(raw.theme) || (raw.theme === 'auto' && raw.version >= 3) ? raw.theme : 'light';
    return { version: 3, theme, active: seen.has(raw.active) ? raw.active : tables[0].id, tables };
  }

  // Samme tabell slås sammen dag for dag. Filen vinner ved konflikt, men ingen farger i bruk forsvinner.
  function merge(cur, inn) {
    const out = structuredClone(cur);
    for (const t of inn.tables) {
      const old = out.tables.find(x => x.id === t.id);
      if (!old) { out.tables.push(structuredClone(t)); continue; }
      Object.assign(old, {
        name: t.name, category: t.category, days: { ...old.days, ...structuredClone(t.days) }, tags: [...new Set([...old.tags, ...t.tags])],
        codes: [...structuredClone(t.codes), ...old.codes.filter(c => !t.codes.some(x => x.id === c.id))],
      });
    }
    return out;
  }

  // Lagrer redigert tabell. Dager med en slettet farge beholder merker og notat.
  function applyEdit(table, draft) {
    const ids = new Set(draft.codes.map(c => c.id)), days = {};
    for (const [k, e] of Object.entries(table.days)) {
      const x = { ...e, c: ids.has(e.c) ? e.c : '' };
      if (!isEmpty(x)) days[k] = x;
    }
    return { ...table, name: draft.name, category: draft.category, codes: draft.codes, tags: draft.tags, days };
  }

  // Rekken brytes ikke før dagen i dag er over. Dager frem i tid teller ikke.
  function streaks(days, today) {
    const has = k => !isEmpty(days[k]);
    let current = 0, k = has(today) ? today : addDays(today, -1);
    while (has(k)) { current++; k = addDays(k, -1); }
    let longest = 0, run = 0, prev = null;
    for (const d of Object.keys(days).filter(d => d <= today && has(d)).sort()) {
      run = prev && addDays(prev, 1) === d ? run + 1 : 1;
      longest = Math.max(longest, run); prev = d;
    }
    return { current, longest };
  }

  function insights(table, year) {
    const all = Object.entries(table.days).filter(([k]) => k.startsWith(year + '-')), colored = all.filter(([, e]) => e.c);
    const count = f => { const a = colored.filter(f); return table.codes.map(c => a.filter(([, e]) => e.c === c.id).length); };
    const tags = [...new Set(colored.flatMap(([, e]) => e.t))].map(name => ({ name, counts: count(([, e]) => e.t.includes(name)) }));
    const sum = a => a.reduce((x, y) => x + y, 0);
    return {
      logged: all.length, colored: colored.length, counts: count(() => true),
      months: Array.from({ length: 12 }, (_, i) => count(([k]) => +k.slice(5, 7) === i + 1)),
      weekdays: Array.from({ length: 7 }, (_, i) => count(([k]) => weekday(k) === i)),
      tags: tags.sort((a, b) => sum(b.counts) - sum(a.counts)).slice(0, 12),
    };
  }

  function matches(table, e, text) {
    const q = text.trim().toLowerCase();
    if (!e || !q) return false;
    const code = table.codes.find(c => c.id === e.c);
    return e.n.toLowerCase().includes(q) || e.t.some(t => t.includes(q)) || !!code && code.name.toLowerCase().includes(q);
  }

  function demo(today) {
    let seed = 41;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, y = +today.slice(0, 4);
    const mk = (name, cat, weights, tags) => {
      const t = newTable(name, name, cat); t.tags = tags;
      for (let k = key(y - 1, 1, 1); k < today; k = addDays(k, 1)) {
        if (r() < .05) continue;
        let x = r(), i = 0;
        while (i < weights.length - 1 && (x -= weights[i]) > 0) i++;
        t.days[k] = { c: t.codes[i].id, t: tags.filter(() => r() < .2), n: '' };
      }
      return t;
    };
    const tables = [mk('Humør', 'Meg', [.13, .32, .3, .17, .08], ['venner', 'familie', 'jobb', 'natur']), mk('Søvn', 'Helse', [.25, .45, .22, .08], []), mk('Trening', 'Helse', [.18, .27, .55], ['styrke', 'løping'])];
    return { version: 3, theme: 'light', active: tables[0].id, tables };
  }

  const api = { TEMPLATES, MIN, MAX, key, localKey, daysIn, toUTC, addDays, weekday, validKey, uid, blank, newTable, cleanTag, normalize, merge, applyEdit, isEmpty, streaks, insights, matches, demo };
  if (typeof module !== 'undefined') module.exports = api; else root.Logic = api;
})(globalThis);
