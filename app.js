'use strict';
const KEY = 'lektieapp.v1';
const TYPES = ['Lektie', 'Aflevering', 'Prøve'];
const DAYS = ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn'];
const COLORS = [['Rød', '#c4453c'], ['Blå', '#3565d8'], ['Grøn', '#2c8550'], ['Orange', '#b56a00'], ['Lilla', '#8450c4'], ['Turkis', '#14808a'], ['Pink', '#c03f84'], ['Grå', '#66727e']];
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const nf = (n, d = 0) => (Number(n) || 0).toLocaleString('da-DK', { maximumFractionDigits: d });
const count = (n, one, many) => `${nf(n)} ${n === 1 ? one : many}`;
const time = m => m < 60 ? `${nf(m)} min.` : `${nf(m / 60, 1)} ${m === 60 ? 'time' : 'timer'}`;

/* ---------- Datoer (altid lokal tid) ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date());
const weekday = s => (toDate(s).getDay() + 6) % 7;
const monday = s => addDays(s, -weekday(s));
const between = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(toDate(s)) === s;
const nice = (s, o = { weekday: 'long', day: 'numeric', month: 'short' }) => {
  const t = toDate(s).toLocaleDateString('da-DK', o);
  return t[0].toUpperCase() + t.slice(1);
};
const weekNo = s => { const th = toDate(addDays(monday(s), 3)); return Math.floor(Math.round((th - new Date(th.getFullYear(), 0, 1)) / 864e5) / 7) + 1; };
/** Dato, som man ville sige den: i dag, i morgen, ellers ugedag og dato. */
function when(s) {
  const n = between(today(), s);
  return { '-1': 'i går', 0: 'i dag', 1: 'i morgen' }[n] || nice(s, { weekday: 'short', day: 'numeric', month: 'short' }).toLowerCase();
}

/* ---------- Data ---------- */
const fresh = () => ({ v: 1, subjects: structuredClone(START_SUBJECTS), tasks: [], lastBackup: null, snooze: null });
const valid = s => !!s && s.v === 1 && Array.isArray(s.subjects) && Array.isArray(s.tasks)
  && s.subjects.every(f => f && f.id && typeof f.name === 'string') && s.tasks.every(t => t && t.id && typeof t.title === 'string' && isDate(t.due));
/** Tilføjer felter, som ældre data og kopier mangler. */
function upgrade(s) {
  for (const f of s.subjects) { f.color = COLORS[f.color] ? Number(f.color) : 7; f.days = Array.isArray(f.days) ? f.days.filter(d => DAYS[d]) : []; }
  for (const t of s.tasks) {
    if (!s.subjects.some(f => f.id === t.subject)) t.subject = null;
    if (!TYPES.includes(t.type)) t.type = TYPES[0];
    if (!isDate(t.work)) t.work = null;
    if (!isDate(t.done)) t.done = null;
    if (!isDate(t.made)) t.made = t.done || today();
    t.min = Number(t.min) > 0 ? Number(t.min) : null; t.note = String(t.note ?? '');
  }
  // Historie og Samfundsfag var med fra start i første version. De fjernes, hvis de ikke bruges.
  s.subjects = s.subjects.filter(f => !['historie', 'samfundsfag'].includes(f.id) || s.tasks.some(t => t.subject === f.id));
  if (!isDate(s.lastBackup)) s.lastBackup = null;
  s.snooze ??= null;
  return s;
}
let S = fresh();
let blocked = false; // sat, hvis gemte data ikke kan læses, så de ikke bliver overskrevet
try {
  const raw = localStorage.getItem(KEY);
  if (raw) { const p = JSON.parse(raw); if (valid(p)) S = upgrade(p); else blocked = true; }
} catch { blocked = true; }

/** Gemmer og tegner siden igen. Beskeden vises kun, hvis det lykkedes at gemme. */
function commit(message, undoFn) {
  let ok = false;
  if (blocked) toast('Dine gemte data kan ikke læses, så ændringen er ikke gemt.');
  else try { localStorage.setItem(KEY, JSON.stringify(S)); ok = true; } catch { toast('Ændringen kunne ikke gemmes på telefonen.'); }
  render();
  if (ok && message) toast(message, undoFn);
}

const task = id => S.tasks.find(t => t.id === id);
const subject = id => S.subjects.find(f => f.id === id);
const byName = () => [...S.subjects].sort((a, b) => a.name.localeCompare(b.name, 'da'));
const byDue = (a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : a.title.localeCompare(b.title, 'da');
const pending = () => S.tasks.filter(t => !t.done).sort(byDue);
const minutes = list => list.reduce((a, t) => a + (t.min || 0), 0);
const dot = f => `<i class="dot" style="--c:${COLORS[f ? f.color : 7][1]}"></i>`;
/** Næste dag efter i dag, hvor faget er på skemaet. Null, hvis faget ikke har dage. */
function nextLesson(f) {
  if (!f?.days.length) return null;
  for (let i = 1; i <= 7; i++) { const d = addDays(today(), i); if (f.days.includes(weekday(d))) return d; }
}
function backupDue() {
  if (S.snooze === today()) return false;
  const from = S.lastBackup || S.tasks.map(t => t.made).sort()[0];
  return !!from && between(from, today()) >= 7;
}

/* ---------- Visning ---------- */
let tab = 'today', lastToday = today(), week = monday(today()), seg = 'open', filter = '';

function render() {
  $('#view').innerHTML = { today: viewToday, week: viewWeek, tasks: viewTasks, subjects: viewSubjects, me: viewMe }[tab]();
  for (const b of document.querySelectorAll('#tabs button')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
}

function line(t, showWork = true) {
  const f = subject(t.subject), late = !t.done && t.due < today();
  const info = [t.type === TYPES[0] ? '' : `<span class="tag">${esc(t.type)}</span>`, t.done ? `klaret ${when(t.done)}` : `<span class="${late ? 'late' : ''}">${late ? 'skulle være klar' : 'til'} ${when(t.due)}</span>`,
    !t.done && showWork && t.work && t.work > today() ? `laves ${when(t.work)}` : '', t.min ? time(t.min) : ''].filter(Boolean).join(' · ');
  return `<div class="line ${t.done ? 'done' : ''}"><button class="tickbtn" role="checkbox" aria-checked="${!!t.done}" aria-label="Klaret: ${esc(t.title)}" data-act="tick" data-id="${esc(t.id)}"><span class="tick">${t.done ? '✓' : ''}</span></button>
    <button class="row" data-act="task" data-id="${esc(t.id)}"><span><span class="label">${esc(t.title)}</span><small>${dot(f)}${esc(f ? f.name : 'Uden fag')} · ${info}</small></span></button></div>`;
}
const block = (title, list, empty) => list.length || empty ? `<h2>${title}</h2><div class="list">${list.length ? list.map(t => line(t)).join('') : `<p class="empty">${empty}</p>`}</div>` : '';

function viewToday() {
  const now = today(), left = pending(), late = left.filter(t => t.due < now);
  // Uden en valgt dag kommer opgaven frem dagen før, den skal være klar.
  const todo = left.filter(t => t.due >= now && (t.work ? t.work <= now || t.due === now : t.due <= addDays(now, 1)));
  const soon = left.filter(t => t.due >= now && !todo.includes(t) && t.due <= addDays(now, 7));
  const done = S.tasks.filter(t => t.done === now).sort(byDue);
  const rest = late.length + todo.length, all = rest + done.length, min = minutes([...late, ...todo]);
  return `<div class="head"><h1>I dag</h1><span class="muted">${nice(now)}</span></div>
    ${backupDue() ? `<section class="card"><h3>Tid til en kopi</h3><p class="muted" style="margin-top:4px">${S.lastBackup ? `Det er ${between(S.lastBackup, now)} dage siden, du sidst gemte en.` : 'Du har ikke gemt en kopi endnu.'} Vælg Arkivér i Filer og derefter iCloud Drive.</p>
      <div class="two"><button class="btn" data-act="export">Gem en kopi</button><button class="btn alt" style="margin:0" data-act="snooze">I morgen</button></div></section>` : ''}
    ${all ? `<section class="card"><div class="meter" style="--c:var(--accent)"><div><span><strong>${done.length}</strong> / ${all} klaret</span><small>${rest ? min ? `ca. ${time(min)} tilbage` : '' : 'Du er færdig for i dag'}</small></div>
      <div class="track"><i style="width:${done.length / all * 100}%"></i></div></div></section>` : ''}
    <button class="btn" data-act="new">Ny opgave</button>
    ${block('Over tiden', late)}
    ${block('Lav i dag', todo, S.tasks.length ? 'Du har ikke noget, der skal laves i dag.' : 'Intet endnu. Tryk på Ny opgave for at skrive din første lektie ind.')}
    ${block('De næste 7 dage', soon)}
    ${block('Klaret i dag', done)}`;
}

function viewWeek() {
  const end = addDays(week, 6), o = { day: 'numeric', month: 'short' };
  return `<div class="head"><h1>Uge ${weekNo(week)}<small style="display:block;font-weight:400;letter-spacing:0;margin-top:2px">${nice(week, o)} – ${nice(end, o)}</small></h1><div>
      ${week === monday(today()) ? '' : '<button class="quiet" data-act="this-week">Denne uge</button>'}
      <button class="arrow" data-act="week" data-n="-7" aria-label="Forrige uge">‹</button>
      <button class="arrow" data-act="week" data-n="7" aria-label="Næste uge">›</button></div></div>
    ${DAYS.map((_, i) => {
      const d = addDays(week, i), due = S.tasks.filter(t => t.due === d).sort((a, b) => !!a.done - !!b.done || byDue(a, b));
      const work = S.tasks.filter(t => t.work === d && t.due !== d && !t.done).sort(byDue), lessons = byName().filter(f => f.days.includes(i));
      return `<h2>${nice(d)}${d === today() ? ' (i dag)' : ''}</h2>${lessons.length ? `<p class="muted lessons">${lessons.map(f => esc(f.name)).join(', ')}</p>` : ''}
        <div class="list">${due.map(t => line(t)).join('')}${work.map(t => `<div class="line"><button class="row" data-act="task" data-id="${esc(t.id)}"><span>Arbejd på: ${esc(t.title)}<small>${dot(subject(t.subject))}${esc(subject(t.subject)?.name ?? 'Uden fag')} · til ${when(t.due)}${t.min ? ` · ${time(t.min)}` : ''}</small></span></button></div>`).join('')}
        <div class="line"><button class="row" data-act="new" data-day="${d}" aria-label="Tilføj opgave til ${nice(d)}"><span class="muted">Tilføj</span></button></div></div>`;
    }).join('')}`;
}

const opt = (v, t, cur) => `<option value="${esc(v)}" ${String(cur ?? '') === String(v) ? 'selected' : ''}>${esc(t)}</option>`;
const field = (name, label, value = '', extra = '') => `<label>${label}<input name="${name}" value="${esc(value)}" autocomplete="off" ${extra}></label>`;

function viewTasks() {
  if (filter && filter !== 'none' && !subject(filter)) filter = '';
  const list = (seg === 'open' ? pending() : S.tasks.filter(t => t.done).sort((a, b) => a.done > b.done ? -1 : a.done < b.done ? 1 : byDue(a, b)))
    .filter(t => !filter || (filter === 'none' ? !t.subject : t.subject === filter));
  return `<div class="head"><h1>Opgaver</h1><button class="quiet" data-act="new">Ny opgave</button></div>
    <div class="seg"><button data-act="seg" data-v="open" aria-pressed="${seg === 'open'}">Mangler</button><button data-act="seg" data-v="done" aria-pressed="${seg === 'done'}">Klaret</button></div>
    <label>Fag<select id="filter">${opt('', 'Alle fag', filter)}${byName().map(f => opt(f.id, f.name, filter)).join('')}${opt('none', 'Uden fag', filter)}</select></label>
    <div class="list">${list.length ? list.map(t => line(t)).join('') : `<p class="empty">${seg === 'open' ? 'Her er ingen opgaver, du mangler.' : 'Her er ingen klarede opgaver endnu.'}</p>`}</div>`;
}

function viewSubjects() {
  return `<div class="head"><h1>Fag</h1><button class="quiet" data-act="new-subject">Nyt fag</button></div>
    <p class="muted">Vælg, hvilke dage du har hvert fag. Så foreslår appen selv næste time, når du skriver en lektie ind.</p>
    <div class="list">${S.subjects.length ? byName().map(f => {
      const n = S.tasks.filter(t => t.subject === f.id && !t.done).length;
      return `<div class="line"><button class="row" data-act="subject" data-id="${esc(f.id)}"><span>${dot(f)}${esc(f.name)}<small>${f.days.length ? [...f.days].sort().map(d => DAYS[d]).join(', ') : 'Ingen dage valgt'}</small></span><span class="num">${n || ''}<small>${n ? 'mangler' : ''}</small></span></button></div>`;
    }).join('') : '<p class="empty">Du har ingen fag endnu.</p>'}</div>`;
}

function viewMe() {
  const now = monday(today()), done = S.tasks.filter(t => t.done), from = addDays(today(), -29), recent = done.filter(t => t.done >= from), onTime = recent.filter(t => t.done <= t.due).length;
  const thisWeek = done.filter(t => t.done >= now).length;
  return `<div class="head"><h1>Overblik</h1></div>
    <h2 style="margin-top:0">De næste uger</h2><div class="list">${[0, 1, 2, 3, 4, 5].map(i => {
      const w = addDays(now, i * 7), list = pending().filter(t => monday(t.due) === w), min = minutes(list);
      const big = TYPES.slice(1).map((k, j) => { const n = list.filter(t => t.type === k).length; return n ? count(n, ['aflevering', 'prøve'][j], ['afleveringer', 'prøver'][j]) : ''; }).filter(Boolean).join(', ');
      return `<div class="line"><button class="row" data-act="show-week" data-day="${w}"><span>Uge ${weekNo(w)}${i ? '' : ' (denne uge)'}<small>${big || (list.length ? 'Kun lektier' : 'Intet endnu')}</small></span><span class="num">${list.length ? count(list.length, 'opgave', 'opgaver') : '–'}<small>${min ? `ca. ${time(min)}` : ''}</small></span></button></div>`;
    }).join('')}</div>
    <h2>Klaret</h2><div class="list"><div class="line"><div class="row"><span>Denne uge</span><span class="num">${count(thisWeek, 'opgave', 'opgaver')}</span></div></div>
      <div class="line"><div class="row"><span>De seneste 30 dage${recent.length ? `<small>${onTime} af ${recent.length} til tiden</small>` : ''}</span><span class="num">${count(recent.length, 'opgave', 'opgaver')}</span></div></div></div>
    <h2>Sikkerhedskopi</h2><p class="muted">Dine data ligger kun på denne telefon. ${S.lastBackup ? `Sidste kopi: ${nice(S.lastBackup, { day: 'numeric', month: 'long' }).toLowerCase()}.` : 'Du har ikke gemt en kopi endnu.'} Appen minder dig om det hver uge.</p>
    <button class="btn alt" data-act="export">Gem en kopi</button><button class="btn alt" data-act="import">Hent en kopi ind</button><input type="file" id="file" accept=".json,application/json" hidden>`;
}

/* ---------- Ark og beskeder ---------- */
const sheet = $('#sheet');
let onSubmit = null, toastTimer, undo = null;
function open(title, html, submit) {
  $('#sheet-title').textContent = title; $('#sheet-body').innerHTML = html; $('#sheet-error').textContent = '';
  onSubmit = submit || null;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
const close = () => sheet.close();
function toast(text, undoFn) {
  undo = undoFn || null;
  $('#toast').innerHTML = `<span>${esc(text)}</span>${undoFn ? '<button data-act="undo">Fortryd</button>' : ''}`;
  $('#toast').classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 4500);
}
class Bad extends Error {}
function text(fd, name, label) { const s = String(fd.get(name) || '').trim(); if (!s) throw new Bad(`${label} mangler.`); return s; }

/* ---------- Handlinger ---------- */
let dueTouched = false; // når brugeren selv har valgt en dato, må faget ikke ændre den
function taskForm(t, day) {
  const n = t || { due: day || addDays(today(), 1), type: TYPES[0] };
  dueTouched = !!(t || day);
  open(t ? 'Ret opgave' : 'Ny opgave', `${field('title', 'Hvad skal du lave?', n.title, 'enterkeyhint="done"')}
    <label>Fag<select name="subject" id="task-subject">${opt('', 'Uden fag', n.subject)}${byName().map(f => opt(f.id, f.name, n.subject)).join('')}</select></label>
    <div class="field" role="radiogroup" aria-label="Type">Type<div class="chips">${TYPES.map(k => `<label><input type="radio" name="type" value="${k}" ${n.type === k ? 'checked' : ''}><span>${k}</span></label>`).join('')}</div></div>
    <label>Skal være klar<input type="date" name="due" id="task-due" value="${n.due}"><small id="due-hint" style="font-weight:400"></small></label>
    <label>Hvornår vil du lave den? (valgfrit)<input type="date" name="work" value="${n.work || ''}"></label>
    ${field('min', 'Tid i minutter (valgfrit)', n.min ?? '', 'inputmode="numeric"')}
    <label>Noter (valgfrit)<textarea name="note" placeholder="Sider, links eller andet">${esc(n.note)}</textarea></label>
    <button class="btn">Gem</button>${t ? `<button type="button" class="quiet danger" data-act="del-task" data-id="${esc(t.id)}">Slet opgave</button>` : ''}`, fd => {
    const v = { title: text(fd, 'title', 'Opgavens navn'), subject: fd.get('subject') || null, type: fd.get('type'), due: fd.get('due'), work: fd.get('work') || null, min: null, note: String(fd.get('note')).trim() };
    if (!isDate(v.due)) throw new Bad('Vælg, hvornår opgaven skal være klar.');
    if (v.work && v.work > v.due) throw new Bad('Den dag, du vil lave opgaven, ligger efter den dag, den skal være klar.');
    const m = String(fd.get('min')).trim();
    if (m) { v.min = Number(m); if (!(Number.isInteger(v.min) && v.min >= 1 && v.min <= 6000)) throw new Bad('Tid skal være et helt antal minutter mellem 1 og 6.000.'); }
    if (t) Object.assign(t, v); else S.tasks.push({ id: uid(), made: today(), done: null, ...v });
    return t ? 'Opgaven er rettet' : `Tilføjet til ${when(v.due)}`;
  });
}
function showTask(t) {
  const f = subject(t.subject);
  const links = esc(t.note).replace(/https?:\/\/[^\s&]+(?:&#38;[^\s&]+)*/g, u => `<a href="${u}" target="_blank" rel="noopener" style="color:var(--accent)">${u}</a>`);
  open(t.title, `<p>${dot(f)}${esc(f ? f.name : 'Uden fag')} · ${t.type}</p>
    <p>Skal være klar ${when(t.due)}${t.work ? `<br>Du vil lave den ${when(t.work)}` : ''}${t.min ? `<br>Tager ca. ${time(t.min)}` : ''}${t.done ? `<br>Klaret ${when(t.done)}` : ''}</p>
    ${t.note ? `<h3>Noter</h3><p class="note">${links}</p>` : ''}
    <button type="button" class="btn" data-act="tick" data-id="${esc(t.id)}">${t.done ? 'Ikke klaret alligevel' : 'Klaret'}</button><button type="button" class="btn alt" data-act="edit" data-id="${esc(t.id)}">Ret opgave</button>`);
}
function subjectForm(f) {
  const n = f || { days: [], color: COLORS.findIndex((_, i) => !S.subjects.some(s => s.color === i)) };
  if (n.color < 0) n.color = S.subjects.length % COLORS.length;
  open(f ? f.name : 'Nyt fag', `${field('name', 'Navn', n.name)}
    <div class="field">Dage med faget<div class="chips">${DAYS.map((d, i) => `<label><input type="checkbox" name="day" value="${i}" ${n.days.includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div></div>
    <div class="field" role="radiogroup" aria-label="Farve">Farve<div class="chips colors">${COLORS.map(([name, c], i) => `<label style="--c:${c}"><input type="radio" name="color" value="${i}" aria-label="${name}" ${n.color === i ? 'checked' : ''}><span></span></label>`).join('')}</div></div>
    <button class="btn">Gem</button>${f ? `<button type="button" class="quiet danger" data-act="del-subject" data-id="${esc(f.id)}">Slet fag</button>` : ''}`, fd => {
    const v = { name: text(fd, 'name', 'Navn'), days: fd.getAll('day').map(Number), color: Number(fd.get('color')) };
    if (S.subjects.some(s => s !== f && s.name.toLowerCase() === v.name.toLowerCase())) throw new Bad('Du har allerede et fag med det navn.');
    if (f) Object.assign(f, v); else S.subjects.push({ id: uid(), ...v });
  });
}

const acts = {
  close, undo: () => { $('#toast').classList.remove('on'); undo?.(); undo = null; },
  week: b => { week = addDays(week, +b.dataset.n); render(); },
  'this-week': () => { week = monday(today()); render(); },
  'show-week': b => { week = b.dataset.day; go('week'); },
  seg: b => { seg = b.dataset.v; render(); },
  new: b => taskForm(null, b.dataset.day),
  task: b => showTask(task(b.dataset.id)),
  edit: b => taskForm(task(b.dataset.id)),
  tick: b => {
    const id = b.dataset.id, t = task(id), old = t.done;
    if (sheet.open) close();
    t.done = old ? null : today();
    commit(old ? 'Opgaven er ikke klaret alligevel' : `${t.title} er klaret`, () => { const x = task(id); if (x) { x.done = old; commit(); } });
  },
  'del-task': b => {
    const t = task(b.dataset.id); S.tasks = S.tasks.filter(o => o !== t); close();
    commit(`${t.title} er slettet`, () => { S.tasks.push(t); commit(); });
  },
  'new-subject': () => subjectForm(), subject: b => subjectForm(subject(b.dataset.id)),
  'del-subject': b => {
    const id = b.dataset.id, n = S.tasks.filter(t => t.subject === id).length;
    if (!confirm(n ? `Slet faget? ${count(n, 'opgave', 'opgaver')} bliver stående uden fag.` : 'Slet faget?')) return;
    S.subjects = S.subjects.filter(f => f.id !== id); for (const t of S.tasks) if (t.subject === id) t.subject = null;
    close(); commit();
  },
  export: async () => {
    const done = () => { S.lastBackup = today(); commit(); };
    const file = new File([JSON.stringify({ ...S, lastBackup: today() })], `lektieapp-${today()}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return done(); } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    done();
  },
  snooze: () => { S.snooze = today(); commit(); },
  import: () => $('#file').click(),
};
function go(t) { tab = t; render(); scrollTo(0, 0); }

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act]');
  if (b) return acts[b.dataset.act]?.(b);
  const t = ev.target.closest('#tabs button');
  if (t) go(t.dataset.tab);
  else if (ev.target === sheet) close();
});
document.addEventListener('change', async ev => {
  if (ev.target.id === 'filter') { filter = ev.target.value; render(); }
  if (ev.target.id === 'task-due') { dueTouched = true; $('#due-hint').textContent = ''; }
  if (ev.target.id === 'task-subject' && !dueTouched) {
    const d = nextLesson(subject(ev.target.value));
    $('#task-due').value = d || addDays(today(), 1); $('#due-hint').textContent = d ? `Næste time er ${when(d)}` : '';
  }
  if (ev.target.id === 'file' && ev.target.files[0]) {
    try {
      const d = JSON.parse(await ev.target.files[0].text());
      if (!valid(d)) throw 0;
      if (confirm('Erstat alt i appen med kopien?')) { S = upgrade(d); blocked = false; commit('Kopien er hentet ind.'); }
    } catch { toast('Filen er ikke en kopi fra Lektieapp.'); }
    ev.target.value = '';
  }
});
document.addEventListener('submit', ev => {
  ev.preventDefault();
  if (ev.target.id !== 'sheet-form' || !onSubmit) return;
  const err = $('#sheet-error');
  try { const message = onSubmit(new FormData(ev.target)); close(); commit(message); }
  catch (e) { if (!(e instanceof Bad)) throw e; err.textContent = e.message; err.scrollIntoView({ block: 'nearest' }); }
});
// Når appen åbnes igen næste dag, skal den vise den nye dag.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || today() === lastToday) return;
  if (week === monday(lastToday)) week = monday(today());
  lastToday = today(); if (!sheet.open) render();
});

render();
if (blocked) toast('Dine gemte data kan ikke læses. Hent en kopi ind under Overblik.');
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
