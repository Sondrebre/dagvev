(() => {
  const L = Logic, $ = id => document.getElementById(id);
  const STORE = 'dagvev';
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];
  const WEEK = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];
  const NEW_COLORS = ['#63b37b', '#f0b429', '#d9694f', '#79aee0', '#9a86d3', '#2f7f79', '#d982ad', '#5b5f80'];
  const longDate = k => new Intl.DateTimeFormat('nb-NO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(L.toUTC(k));
  const days = n => n === 1 ? '1 dag' : `${n} dager`;
  const narrow = matchMedia('(max-width: 900px)'), darkMq = matchMedia('(prefers-color-scheme: dark)');

  let mine = load(), state = mine, demo = false;
  let today = L.localKey(), sel = today, year = +today.slice(0, 4);
  const table = () => state.tables.find(t => t.id === state.active);
  const codeOf = (t, e) => e && t.codes.find(c => c.id === e.c);

  function el(tag, props = {}, ...kids) {
    const { vars, attrs, ...p } = props, n = Object.assign(document.createElement(tag), p);
    for (const k in vars || {}) if (vars[k]) n.style.setProperty(k, vars[k]);
    for (const k in attrs || {}) n.setAttribute(k, attrs[k]);
    n.append(...kids);
    return n;
  }
  const swatch = color => el('i', { className: 'sw', vars: { '--c': color } });

  /* Lagring */
  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORE);
      if (!raw) return L.blank();
      const data = JSON.parse(raw), s = L.normalize(data);
      if (!data.tables && !localStorage.getItem(STORE + '-v1')) localStorage.setItem(STORE + '-v1', raw); // urørt kopi av gammelt format
      return s;
    } catch {
      try { if (raw) localStorage.setItem(`${STORE}-skadet-${Date.now()}`, raw); } catch {}
      setTimeout(() => toast('Kunne ikke lese lagrede data. Hent inn en sikkerhetskopi i innstillingene.'));
      return L.blank();
    }
  }
  function save() {
    if (demo) return;
    try { localStorage.setItem(STORE, JSON.stringify(state)); keepData(); }
    catch { toast('Endringen ble ikke lagret. Nettleseren mangler plass eller blokkerer lagring.'); }
  }
  // Ber nettleseren om ikke å rydde bort dataene når den mangler plass.
  let asked = false;
  function keepData() {
    if (asked) return;
    asked = true;
    navigator.storage?.persist?.().catch(() => {});
  }
  const BACKUP = STORE + '-kopi';
  function backup() {
    download(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), `dagvev-${today}.json`);
    if (!demo) try { localStorage.setItem(BACKUP, today); } catch {}
    backupInfo();
  }
  function lastBackup() { try { return localStorage.getItem(BACKUP); } catch { return null; } }
  function backupInfo() { const k = lastBackup(); $('backupInfo').textContent = k ? `Siste sikkerhetskopi: ${longDate(k)} ${k.slice(0, 4)}.` : 'Du har ikke tatt sikkerhetskopi ennå.'; }
  function remindBackup() {
    const k = lastBackup(), filled = state.tables.reduce((n, t) => n + Object.keys(t.days).length, 0);
    if (filled >= 14 && (!k || L.addDays(k, 30) <= today)) toast('Det er en stund siden siste sikkerhetskopi.', 'Last ned', backup);
  }
  let toastTimer;
  function toast(msg, action, fn) {
    const t = $('toast');
    (document.querySelector('dialog[open]') || document.body).append(t); // ellers skjules den bak dialogen
    t.replaceChildren(msg);
    if (action) t.append(el('button', { textContent: action, onclick: () => { t.classList.remove('show'); fn(); } }));
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 7000);
  }
  // Angre gjelder bare så lenge de samme dataene vises.
  function undoable(msg, fn) {
    const before = structuredClone(state), wasDemo = demo;
    fn(); save(); render();
    toast(msg, 'Angre', () => { if (demo !== wasDemo) return; state = before; if (!demo) mine = state; save(); render(); });
  }

  /* Tabeller */
  function groups() {
    const g = new Map([['', []]]);
    for (const t of state.tables) g.has(t.category) ? g.get(t.category).push(t) : g.set(t.category, [t]);
    return [...g].filter(([, ts]) => ts.length);
  }
  function openTable(id) { state.active = id; $('search').value = ''; save(); render(); }
  function renderTables() {
    $('tableList').replaceChildren(...groups().flatMap(([cat, ts]) => [
      ...(cat ? [el('h3', { textContent: cat })] : []),
      ...ts.map(t => el('button', { textContent: t.name, onclick: () => openTable(t.id), attrs: t.id === state.active ? { 'aria-current': 'true' } : {} })),
    ]));
    $('tableSelect').replaceChildren(...groups().flatMap(([cat, ts]) => {
      const o = ts.map(t => new Option(t.name, t.id));
      return cat ? [el('optgroup', { label: cat }, ...o)] : o;
    }));
    $('tableSelect').value = state.active;
    $('tableName').textContent = table().name;
  }

  /* Året */
  function describe(t, k) {
    const e = t.days[k];
    return `${longDate(k)} ${k.slice(0, 4)}: ${e ? [codeOf(t, e)?.name || 'uten farge', e.t.join(', '), e.n.slice(0, 120)].filter(Boolean).join(' · ') : 'ikke fylt ut'}`;
  }
  function renderGrid() {
    const hadFocus = document.activeElement?.classList.contains('px');
    const t = table(), text = $('search').value, filtering = !!text.trim(), [ty, tm, td] = today.split('-').map(Number);
    const out = [], focusKey = +sel.slice(0, 4) === year ? sel : L.key(year, 1, 1);
    let hits = 0;
    for (let d = 1; d <= 31; d++) out.push(el('span', { className: 'lab num' + (ty === year && d === td ? ' now' : ''), textContent: d, vars: { '--d': d } }));
    for (let m = 1; m <= 12; m++) {
      out.push(el('span', { className: 'lab mon' + (ty === year && m === tm ? ' now' : ''), textContent: MONTHS[m - 1], vars: { '--m': m } }));
      for (let d = 1; d <= L.daysIn(year, m); d++) {
        const k = L.key(year, m, d), e = t.days[k], c = codeOf(t, e), title = describe(t, k);
        const b = el('button', { className: 'px', title, tabIndex: k === focusKey ? 0 : -1, vars: { '--m': m, '--d': d, '--c': c?.color }, attrs: { 'aria-label': title, 'data-k': k } });
        if (e && !c) b.classList.add('plain');
        if (filtering) L.matches(t, e, text) ? hits++ : b.classList.add('dim');
        if (k === today) b.classList.add('today');
        if (k === sel) { b.classList.add('sel'); b.setAttribute('aria-current', 'date'); }
        out.push(b);
      }
    }
    $('grid').replaceChildren(...out);
    if (hadFocus) $('grid').querySelector('.sel')?.focus();
    $('hits').textContent = filtering ? days(hits) : '';
    $('yearLabel').textContent = year;
    $('prevYear').disabled = year <= +L.MIN.slice(0, 4);
    $('nextYear').disabled = year >= +L.MAX.slice(0, 4);
    $('empty').hidden = demo || state.tables.some(x => Object.keys(x.days).length);
  }
  function goYear(n) { year += n; renderGrid(); renderInsights(); }

  /* Dagen */
  function renderDay() {
    const t = table(), e = t.days[sel] || { c: '', t: [], n: '' }, title = longDate(sel);
    $('dayTitle').textContent = `${title[0].toUpperCase()}${title.slice(1)} ${sel.slice(0, 4)}`;
    $('prevDay').disabled = sel <= L.MIN; $('nextDay').disabled = sel >= L.MAX;
    const at = [...$('codes').children].indexOf(document.activeElement);
    $('codes').replaceChildren(...t.codes.map((c, i) => el('button', { title: i < 9 ? `Tast ${i + 1}` : '', onclick: () => pick(c.id), attrs: { 'aria-pressed': e.c === c.id } }, swatch(c.color), c.name)));
    if (at >= 0) $('codes').children[at]?.focus();
    $('tags').replaceChildren(...[...new Set([...t.tags, ...e.t])].map(name => el('button', {
      textContent: name, attrs: { 'aria-pressed': e.t.includes(name) },
      onclick: () => {
        change(x => { x.t = x.t.includes(name) ? x.t.filter(y => y !== name) : [...x.t, name]; });
        [...$('tags').children].find(b => b.textContent === name)?.focus();
      },
    })));
    if ($('note').value !== e.n) $('note').value = e.n;
    $('clearDay').disabled = !t.days[sel];
    const others = state.tables.filter(x => x !== t);
    $('others').replaceChildren(...(others.length ? [el('h3', { textContent: 'Samme dag i andre kart' }), ...others.map(o => {
      const c = codeOf(o, o.days[sel]);
      return el('button', { onclick: () => openTable(o.id) }, swatch(c?.color), `${o.name}: ${c?.name || (o.days[sel] ? 'uten farge' : 'ikke fylt ut')}`);
    })] : []));
    const lk = `${sel.slice(0, 4) - 1}${sel.slice(4)}`, last = t.days[lk];
    $('lastYear').hidden = !last;
    if (last) $('lastYear').textContent = `Samme dato i ${lk.slice(0, 4)}: ${[codeOf(t, last)?.name, last.t.join(', ')].filter(Boolean).join(', ')}${last.n ? '\n' + last.n : ''}`;
  }
  function change(fn) {
    const t = table(), old = t.days[sel], e = old ? { ...old, t: [...old.t] } : { c: '', t: [], n: '' };
    fn(e);
    if (L.isEmpty(e)) delete t.days[sel]; else t.days[sel] = e;
    save(); renderGrid(); renderInsights(); renderDay();
  }
  const pick = id => change(e => { e.c = e.c === id ? '' : id; });
  function sheet(open) {
    const was = $('day').classList.contains('open');
    $('day').classList.toggle('open', open); $('backdrop').classList.toggle('open', open);
    if (!narrow.matches || was === open) return;
    if (open) { $('day').scrollTop = 0; $('day').focus({ preventScroll: true }); }
    else $('grid').querySelector('.sel')?.focus({ preventScroll: true });
  }
  function select(k, open = true) {
    if (!L.validKey(k)) return;
    sel = k; year = +k.slice(0, 4);
    render();
    if (open) sheet(true);
  }

  /* Oversikt */
  function renderInsights() {
    const t = table(), r = L.insights(t, year), st = L.streaks(t.days, today);
    $('legend').replaceChildren(...t.codes.map((c, i) => el('li', {}, swatch(c.color), c.name, el('span', { textContent: r.counts[i] }))));
    const row = (label, counts) => {
      const n = counts.reduce((a, b) => a + b, 0);
      return el('div', { className: 'dist' }, el('b', { textContent: label, title: label }),
        el('div', {}, ...counts.flatMap((x, i) => x ? [el('i', { title: `${t.codes[i].name}: ${days(x)}`, vars: { '--c': t.codes[i].color, flex: String(x) } })] : [])), el('em', { textContent: n }));
    };
    const block = (h, rows) => el('div', {}, el('h3', { textContent: h }), ...rows);
    if (!r.colored) return $('insights').replaceChildren();
    $('insights').replaceChildren(
      el('p', { textContent: `${days(r.logged)} fylt ut i ${year}. ${days(st.current)} på rad nå, ${days(st.longest)} på det meste.` }),
      block('Måneder', r.months.map((c, i) => row(MONTHS[i], c))),
      block('Ukedager', r.weekdays.map((c, i) => row(WEEK[i], c))),
      ...(r.tags.length ? [block('Merker', r.tags.map(x => row(x.name, x.counts)))] : []));
  }

  /* Rediger tabell: alt skjer i et utkast til man trykker Lagre */
  let draft, editing, replacing;
  function openEditor(t, replace = null) {
    replacing = replace;
    $('edInfo').hidden = !replace;
    if (replace) $('edInfo').textContent = `Du trenger minst ett kart. Når du lagrer det nye, slettes «${replace.name}».`;
    editing = t;
    const tpl = Object.keys(L.TEMPLATES).find(n => !state.tables.some(x => x.name === n)) || ''; // første forslag som ikke er i bruk
    draft = t ? structuredClone({ name: t.name, category: t.category, codes: t.codes, tags: t.tags }) : L.newTable(tpl, tpl);
    $('edTitle').textContent = t ? 'Rediger kart' : 'Nytt kart';
    $('edName').value = draft.name; $('edCat').value = draft.category;
    $('cats').replaceChildren(...groups().filter(([c]) => c).map(([c]) => new Option(c, c)));
    $('tplRow').hidden = !!t; $('edTpl').value = tpl;
    $('delTable').hidden = !t;
    if (!draft.codes.length) addCode();
    renderDraft();
    $('editor').showModal();
    if (t) $('edName').focus(); else $('edTpl').focus();
  }
  function renderDraft() {
    $('edCodes').replaceChildren(...draft.codes.map((c, i) => {
      const used = editing ? Object.values(editing.days).filter(e => e.c === c.id).length : 0;
      return el('li', {},
        el('input', { type: 'color', value: c.color, oninput: ev => { c.color = ev.target.value; }, attrs: { 'aria-label': `Farge ${i + 1}` } }),
        el('input', { value: c.name, maxLength: 40, required: true, placeholder: 'Hva betyr fargen?', oninput: ev => { c.name = ev.target.value; }, attrs: { 'aria-label': `Betydning ${i + 1}` } }),
        el('button', { type: 'button', textContent: '↑', disabled: !i, onclick: () => { draft.codes.splice(i - 1, 0, ...draft.codes.splice(i, 1)); renderDraft(); }, attrs: { 'aria-label': `Flytt ${c.name} opp` } }),
        el('button', { type: 'button', textContent: '×', disabled: draft.codes.length < 2, attrs: { 'aria-label': `Fjern ${c.name}` }, onclick: () => {
          if (used && !confirm(`${days(used)} bruker «${c.name}» og mister fargen når du lagrer. Fjerne den?`)) return;
          draft.codes.splice(i, 1); renderDraft();
        } }));
    }));
    $('edTagBox').hidden = !draft.tags.length;
    $('edTags').replaceChildren(...draft.tags.map(name => el('button', { type: 'button', textContent: `${name} ×`, onclick: () => { draft.tags = draft.tags.filter(x => x !== name); renderDraft(); }, attrs: { 'aria-label': `Fjern merket ${name}` } })));
  }
  $('edTpl').append(...Object.keys(L.TEMPLATES).map(n => new Option(n, n)), new Option('Noe annet (lag selv)', ''));
  const addCode = () => draft.codes.push({ id: L.uid(), name: '', color: NEW_COLORS.find(c => !draft.codes.some(x => x.color === c)) || '#888888' });
  $('edTpl').onchange = ev => {
    const name = $('edName').value.trim();
    if (!name || name in L.TEMPLATES) $('edName').value = ev.target.value; // ikke skriv over et eget navn
    draft.codes = L.newTable('', ev.target.value).codes; if (!draft.codes.length) addCode(); renderDraft(); };
  $('addCode').onclick = () => { addCode(); renderDraft(); $('edCodes').lastChild.children[1].focus(); };
  $('edCancel').onclick = () => $('editor').close();
  $('edForm').onsubmit = ev => {
    ev.preventDefault();
    for (const i of $('edForm').querySelectorAll('input[required]')) if (!i.value.trim()) { i.value = ''; i.reportValidity(); return; }
    Object.assign(draft, { name: $('edName').value.trim(), category: $('edCat').value.trim() });
    draft.codes.forEach(c => { c.name = c.name.trim(); });
    if (editing) state.tables[state.tables.findIndex(t => t.id === editing.id)] = L.applyEdit(editing, draft);
    else {
      const add = () => { state.tables.push(draft); state.active = draft.id; $('search').value = ''; };
      if (replacing) {
        const old = replacing;
        $('editor').close();
        return undoable(`«${old.name}» er slettet.`, () => { add(); state.tables = state.tables.filter(t => t.id !== old.id); });
      }
      add();
    }
    save(); render(); $('editor').close();
  };
  $('delTable').onclick = () => {
    const t = editing, { id, name } = t, n = Object.keys(t.days).length;
    if (n && !confirm(`Slette «${name}»? ${days(n)} med farger og notater forsvinner.`)) return;
    $('editor').close();
    if (state.tables.length < 2) return openEditor(null, t);
    undoable(`«${name}» er slettet.`, () => { state.tables = state.tables.filter(t => t.id !== id); state.active = state.tables[0].id; });
  };

  function applyTheme() {
    const dark = state.theme === 'dark' || (state.theme === 'auto' && darkMq.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name=theme-color]').content = dark ? '#17181c' : '#ffffff';
  }
  function render() { applyTheme(); renderTables(); renderGrid(); renderDay(); renderInsights(); $('demoBanner').hidden = !demo; }

  /* Filer */
  function download(blob, name) {
    const a = el('a', { href: URL.createObjectURL(blob), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function drawYear() {
    const t = table(), S = 36, X = 100, Y = 110, W = X + 31 * S + 40, probe = document.createElement('canvas').getContext('2d');
    const css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim(), font = '20px "Segoe UI", system-ui, sans-serif';
    probe.font = font;
    let lx = X, ly = Y + 12 * S + 30;
    const spots = t.codes.map(c => {
      const w = probe.measureText(c.name).width + 62;
      if (lx > X && lx + w > W) { lx = X; ly += 36; }
      const s = { c, x: lx, y: ly }; lx += w; return s;
    });
    const cv = el('canvas', { width: W, height: ly + 60 }), g = cv.getContext('2d');
    const square = (x, y, w, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, w, 5); g.fill(); };
    g.fillStyle = v('--bg'); g.fillRect(0, 0, W, cv.height);
    g.fillStyle = v('--ink'); g.font = '600 34px "Segoe UI", system-ui, sans-serif'; g.fillText(`${t.name} ${year}`, 40, 66);
    g.font = font;
    for (let m = 1; m <= 12; m++) {
      g.fillStyle = v('--soft'); g.fillText(MONTHS[m - 1], 40, Y + (m - 1) * S + 25);
      for (let d = 1; d <= L.daysIn(year, m); d++) square(X + (d - 1) * S + 2, Y + (m - 1) * S + 2, S - 4, codeOf(t, t.days[L.key(year, m, d)])?.color || v('--empty'));
    }
    for (const { c, x, y } of spots) { square(x, y, 20, c.color); g.fillStyle = v('--ink'); g.fillText(c.name, x + 30, y + 17); }
    return cv;
  }
  async function importFile(f) {
    let inn;
    try { inn = L.normalize(JSON.parse(await f.text())); }
    catch { return toast('Filen er ikke en sikkerhetskopi fra Dagvev. Ingenting er endret.'); }
    if (demo) leaveDemo();
    $('settings').close();
    undoable(`Hentet inn ${inn.tables.length === 1 ? '1 kart' : inn.tables.length + ' kart'}.`, () => {
      const untouched = state.tables.length === 1 && !Object.keys(state.tables[0].days).length;
      state = mine = untouched ? inn : L.merge(state, inn);
    });
  }
  function leaveDemo() { demo = false; state = mine; $('search').value = ''; render(); }

  /* Hendelser */
  $('grid').onclick = ev => { const b = ev.target.closest('.px'); if (b) select(b.dataset.k); };
  $('grid').onkeydown = ev => {
    const k = ev.target.dataset?.k, dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (!k || !dir) return;
    ev.preventDefault();
    const [dd, dm] = narrow.matches ? [dir[1], dir[0]] : dir;
    if (!dm) return select(L.addDays(k, dd), false);
    const i = year * 12 + +k.slice(5, 7) - 1 + dm, y = Math.floor(i / 12), m = i % 12 + 1;
    select(L.key(y, m, Math.min(+k.slice(8), L.daysIn(y, m))), false);
  };
  document.addEventListener('keydown', ev => {
    if (document.querySelector('dialog[open]') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'Escape') return sheet(false);
    const c = /^[1-9]$/.test(ev.key) && !ev.target.closest('input, textarea, select') && table().codes[ev.key - 1];
    if (c) change(e => { e.c = c.id; });
  });
  $('prevDay').onclick = () => select(L.addDays(sel, -1));
  $('nextDay').onclick = () => select(L.addDays(sel, 1));
  $('todayBtn').onclick = () => select(today);
  $('mToday').onclick = () => select(today);
  $('mNew').onclick = () => openEditor(null);
  $('mSettings').onclick = () => $('settingsBtn').click();
  $('prevYear').onclick = () => goYear(-1);
  $('nextYear').onclick = () => goYear(1);
  $('note').oninput = ev => change(e => { e.n = ev.target.value; });
  $('tagForm').onsubmit = ev => {
    ev.preventDefault();
    const name = L.cleanTag($('newTag').value), t = table();
    if (!name) return;
    if (!t.tags.includes(name)) t.tags.push(name);
    $('newTag').value = '';
    change(e => { if (!e.t.includes(name)) e.t.push(name); });
  };
  $('clearDay').onclick = () => undoable('Dagen er tømt.', () => { delete table().days[sel]; });
  $('closeDay').onclick = $('backdrop').onclick = () => sheet(false);
  $('search').oninput = renderGrid;
  $('tableSelect').onchange = ev => openTable(ev.target.value);
  $('newTable').onclick = () => openEditor(null);
  $('editTable').onclick = () => openEditor(table());
  $('demoBtn').onclick = () => { mine = state; state = { ...L.demo(today), theme: mine.theme }; demo = true; render(); };
  $('demoExit').onclick = leaveDemo;

  $('settingsBtn').onclick = () => { $('theme').value = state.theme; backupInfo(); $('settings').showModal(); };
  $('closeSettings').onclick = () => $('settings').close();
  $('theme').onchange = ev => { state.theme = ev.target.value; save(); render(); };
  $('exportJson').onclick = backup;
  $('exportPng').onclick = () => drawYear().toBlob(b => download(b, `dagvev-${year}.png`));
  $('importBtn').onclick = () => $('importFile').click();
  $('importFile').onchange = ev => { const f = ev.target.files[0]; if (f) importFile(f); ev.target.value = ''; };
  $('wipe').onclick = () => {
    if (!confirm('Slette alle kart og dager? Ta gjerne en sikkerhetskopi først.')) return;
    $('settings').close();
    undoable('Alt er slettet.', () => { state = { ...L.blank(), theme: state.theme }; if (!demo) { mine = state; localStorage.removeItem(STORE + '-v1'); } });
  };

  darkMq.onchange = applyTheme;
  addEventListener('storage', ev => {
    if (ev.key !== STORE || demo) return;
    if ($('editor').open) $('editor').close(); // utkastet bygger på gamle data
    state = mine = load(); render();
  });
  // Appen kan stå åpen over midnatt.
  document.addEventListener('visibilitychange', () => {
    const now = L.localKey();
    if (document.hidden || now === today) return;
    if (sel === today) { sel = now; year = +now.slice(0, 4); }
    today = now; render();
  });

  /* Hjemskjerm */
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const HIDE = STORE + '-skjul-installer';
  let installEvent = null;
  function installUI(done = standalone) {
    let hidden = false;
    try { hidden = !!localStorage.getItem(HIDE); } catch {}
    $('installBanner').hidden = done || hidden;
    $('installSet').hidden = done;
  }
  async function install() {
    if (installEvent) {
      const ev = installEvent;
      installEvent = null; // kan bare brukes én gang
      try { await ev.prompt(); return; } catch {} // avvist: vis stegene i stedet
    }
    const steps = ios
      ? ['Åpne denne siden i Safari, hvis du ikke alt er der.', 'Trykk på Del-knappen, firkanten med pil opp. Den kan ligge under de tre prikkene.', 'Rull ned og velg «Legg til på Hjem-skjerm».', 'Trykk «Legg til».']
      : ['Åpne denne siden i Chrome, hvis du ikke alt er der.', 'Trykk på menyen med tre prikker.', 'Velg «Legg til på startskjermen» eller «Installer».'];
    $('insSteps').replaceChildren(...steps.map(t => el('li', { textContent: t })));
    const filled = !demo && state.tables.some(t => Object.keys(t.days).length);
    $('insNote').textContent = ios && filled ? 'Har du alt fylt ut dager her? Last ned en sikkerhetskopi i innstillingene først, og hent den inn når du har åpnet appen fra ikonet. iPhone lagrer dataene hver for seg.' : 'Åpne alltid appen fra ikonet etterpå.';
    $('settings').close();
    $('installHelp').showModal();
  }
  addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); installEvent = ev; });
  addEventListener('appinstalled', () => { installUI(true); toast('Dagvev ligger nå på hjemskjermen.'); });
  $('installBtn').onclick = $('installSet').onclick = install;
  $('installHide').onclick = () => { try { localStorage.setItem(HIDE, '1'); } catch {} $('installBanner').hidden = true; };
  $('insClose').onclick = () => $('installHelp').close();
  installUI();

  render();
  remindBackup();
  if (state.tables.some(t => Object.keys(t.days).length)) keepData();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
