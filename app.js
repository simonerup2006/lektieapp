'use strict';
const KEY = 'lektieapp.v1';
const TYPES = ['Lektie', 'Aflevering', 'Prøve'];
const LEVELS = { g: 'Grøn: kan det', y: 'Gul: næsten', r: 'Rød: svært' };
const MONTHS = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
const DAYS = ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn'];
const COLORS = [['Rød', '#c4453c'], ['Blå', '#3565d8'], ['Grøn', '#2c8550'], ['Orange', '#a86200'], ['Lilla', '#8450c4'], ['Turkis', '#14808a'], ['Pink', '#c03f84'], ['Grå', '#66727e']];
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const nf = (n, d = 0) => (Number(n) || 0).toLocaleString('da-DK', { maximumFractionDigits: d });
const count = (n, one, many) => `${nf(n)} ${n === 1 ? one : many}`;
const clock = s => s.replace(':', '.');
const time = m => m < 60 ? `${nf(m)} min.` : m % 60 ? `${Math.floor(m / 60)} t. ${Math.round(m % 60)} min.` : count(m / 60, 'time', 'timer');

/* ---------- Datoer (altid lokal tid) ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date());
const weekday = s => (toDate(s).getDay() + 6) % 7;
const monday = s => addDays(s, -weekday(s));
const between = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(toDate(s)) === s;
const isTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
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
const fresh = () => ({ v: 1, subjects: structuredClone(START_SUBJECTS), tasks: [], notes: {}, extra: [], noted: null, exam: null, hours: upgradeHours(), starts: {}, timer: null, lastBackup: null, snooze: null });
const valid = s => !!s && s.v === 1 && Array.isArray(s.subjects) && Array.isArray(s.tasks)
  && s.subjects.every(f => f && f.id && typeof f.name === 'string') && s.tasks.every(t => t && t.id && typeof t.title === 'string' && isDate(t.due));
/** hours: læsetider for hver ugedag (start og minutter i alt) og pause. set: om brugeren selv har valgt dem. */
function upgradeHours(h) {
  const d = { start: ['16:00', '16:00', '16:00', '16:00', '16:00', '10:00', '10:00'], min: [120, 120, 120, 120, 60, 240, 120], pause: 15, set: false };
  if (!h || !Array.isArray(h.start) || !Array.isArray(h.min)) return d;
  return { start: d.start.map((v, i) => isTime(h.start[i]) ? h.start[i] : v), min: d.min.map((v, i) => h.min[i] >= 15 && h.min[i] <= 720 ? Number(h.min[i]) : v), pause: h.pause >= 0 && h.pause <= 120 ? Number(h.pause) : 15, set: !!h.set };
}
/** parts: tid og status for hver del af et punkt ("dansk + mat" har to dele). auto: tiden er sat af appen, da delen blev krydset af. */
const upgradeParts = a => (Array.isArray(a) ? a : []).map(x => ({ at: isTime(x?.at) ? x.at : null, min: x?.min > 0 ? Number(x.min) : null, done: !!x?.done, auto: !!x?.auto }));
/** exam: eksamensplanen. steps: punkter med dag, notes: noter pr. uge (mandagens dato), topics: emner pr. fag med farve. */
function upgradeExam(x) {
  if (!x || !Array.isArray(x.steps)) return null;
  const texts = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => isDate(k) && typeof v === 'string'));
  return { intro: String(x.intro ?? ''), notes: texts(x.notes),
    steps: x.steps.filter(p => p && p.id && isDate(p.d)).map(p => ({ id: String(p.id), d: p.d, text: String(p.text ?? ''), done: !!p.done, parts: upgradeParts(p.parts) })),
    topics: (Array.isArray(x.topics) ? x.topics : []).filter(t => t && t.key && Array.isArray(t.list)).map(t => ({ key: String(t.key), list: t.list.map(e => ({ name: String(e?.name ?? ''), level: LEVELS[e?.level] ? e.level : null })) })) };
}
/** Tilføjer felter, som ældre data og kopier mangler. */
function upgrade(s) {
  for (const f of s.subjects) { f.color = COLORS[f.color] ? Number(f.color) : 7; f.days = Array.isArray(f.days) ? f.days.filter(d => DAYS[d]) : []; }
  for (const t of s.tasks) {
    if (!s.subjects.some(f => f.id === t.subject)) t.subject = null;
    if (!TYPES.includes(t.type)) t.type = TYPES[0];
    // Første version havde kun én dag (work). Nu kan en opgave have flere planlagte tider.
    if (!Array.isArray(t.plan)) t.plan = isDate(t.work) ? [{ d: t.work }] : [];
    delete t.work;
    t.plan = t.plan.filter(p => p && isDate(p.d)).map(p => ({ id: String(p.id || uid()), d: p.d, at: isTime(p.at) ? p.at : null, min: Number(p.min) > 0 ? Number(p.min) : null, sent: !!p.sent, done: !!p.done }));
    if (!isDate(t.done)) t.done = null;
    if (!isDate(t.made)) t.made = t.done || today();
    t.min = Number(t.min) > 0 ? Number(t.min) : null; t.note = String(t.note ?? '');
  }
  // Historie og Samfundsfag var med fra start i første version. De fjernes, hvis de ikke bruges.
  s.subjects = s.subjects.filter(f => !['historie', 'samfundsfag'].includes(f.id) || s.tasks.some(t => t.subject === f.id));
  // notes: svar på emnernes spørgsmål. extra: brugerens egne noter. noted: dagen, den første note blev skrevet.
  s.notes = s.notes && typeof s.notes === 'object' && !Array.isArray(s.notes) ? Object.fromEntries(Object.entries(s.notes).filter(([, v]) => typeof v === 'string')) : {};
  s.extra = (Array.isArray(s.extra) ? s.extra : []).filter(n => n && n.id && n.topic).map(n => ({ id: String(n.id), topic: String(n.topic), title: String(n.title ?? ''), text: String(n.text ?? '') }));
  // timer: end er sluttidspunktet i ms, mens den kører. left er resten i ms, når den er på pause.
  const c = s.timer, ms = v => Number.isFinite(v) && v >= 0;
  s.timer = c && c.total > 0 && c.total <= 432e5 && (ms(c.end) ? c.end < Date.now() + 432e5 && c.end > Date.now() - 432e5 : ms(c.left) && c.left <= 432e5)
    ? { total: c.total, end: ms(c.end) ? c.end : null, left: ms(c.left) ? c.left : null, label: String(c.label ?? ''), k: c.k ? String(c.k) : null, day: isDate(c.day) ? c.day : null, rang: !!c.rang } : null;
  s.hours = upgradeHours(s.hours);
  s.starts = Object.fromEntries(Object.entries(s.starts && typeof s.starts === 'object' ? s.starts : {}).filter(([d, t]) => isDate(d) && isTime(t) && d >= addDays(today(), -1)));
  s.exam = upgradeExam(s.exam);
  if (!isDate(s.noted)) s.noted = null;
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

/** Gemmer uden at tegne siden igen. Falsk, hvis det ikke lykkes. */
function save() {
  if (blocked) { toast('Dine gemte data kan ikke læses, så ændringen er ikke gemt.'); return false; }
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch { toast('Ændringen kunne ikke gemmes på telefonen.'); return false; }
}
/** Gemmer og tegner siden igen. Beskeden vises kun, hvis det lykkedes at gemme. */
function commit(message, undoFn) {
  const ok = save();
  render();
  if (ok && message) toast(message, undoFn);
}

const task = id => S.tasks.find(t => t.id === id);
const subject = id => S.subjects.find(f => f.id === id);
const byName = () => [...S.subjects].sort((a, b) => a.name.localeCompare(b.name, 'da'));
const byDue = (a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : a.title.localeCompare(b.title, 'da');
const pending = () => S.tasks.filter(t => !t.done).sort(byDue);
const minutes = list => list.reduce((a, t) => a + (t.min || 0), 0);
const color = f => COLORS[f ? f.color : 7][1];
const chip = f => `<span class="chip" style="--c:${color(f)}">${esc(f ? f.name : 'Uden fag')}</span>`;
const byTime = (a, b) => a.d + (a.at || '') < b.d + (b.at || '') ? -1 : 1;
/** Den næste planlagte tid for opgaven fra i dag og frem. */
const nextPlan = t => t.plan.filter(p => p.d >= today() && !p.done).sort(byTime)[0];
/** Alle planlagte tider på en dag. */
const plansOn = d => S.tasks.flatMap(t => t.plan.filter(p => p.d === d).map(p => ({ t, p, d, at: p.at }))).sort(byTime);
/** "16.00–16.45", eller kun start, hvis der ikke er sat tid på. */
function span(p) {
  if (!p.at) return '';
  if (!p.min) return clock(p.at);
  const [h, m] = p.at.split(':').map(Number), e = h * 60 + m + p.min;
  return `${clock(p.at)}–${String(Math.floor(e / 60) % 24).padStart(2, '0')}.${String(e % 60).padStart(2, '0')}`;
}
/** Næste dag efter i dag, hvor faget er på skemaet. Null, hvis faget ikke har dage. */
function nextLesson(f) {
  if (!f?.days.length) return null;
  for (let i = 1; i <= 7; i++) { const d = addDays(today(), i); if (f.days.includes(weekday(d))) return d; }
}
function backupDue() {
  if (S.snooze === today()) return false;
  const from = S.lastBackup || [...S.tasks.map(t => t.made), S.noted].filter(Boolean).sort()[0];
  return !!from && between(from, today()) >= 7;
}

/* ---------- Visning ---------- */
let tab = 'today', lastToday = today(), week = monday(today()), sel = today(), calSeg = 'month', seg = 'open', filter = '';

function render() {
  $('#view').innerHTML = { today: viewToday, week: viewCalendar, tasks: viewTasks, subjects: viewSubjects, me: viewMe }[tab]();
  document.querySelectorAll('.notefield textarea').forEach(grow);
  for (const b of document.querySelectorAll('#tabs button')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
}

function line(t) {
  const f = subject(t.subject), late = !t.done && t.due < today(), p = !t.done && nextPlan(t);
  const info = [t.type === TYPES[0] ? '' : `<span class="tag">${esc(t.type)}</span>`, t.done ? `klaret ${when(t.done)}` : `<span class="${late ? 'late' : ''}">${late ? 'skulle være klar' : 'til'} ${when(t.due)}</span>`,
    p ? `laves ${when(p.d)}${p.at ? ` kl. ${clock(p.at)}` : ''}` : '', t.min ? time(t.min) : ''].filter(Boolean).join(' · ');
  return `<div class="line task ${t.done ? 'done' : ''}" style="--c:${color(f)}"><button class="tickbtn" role="checkbox" aria-checked="${!!t.done}" aria-label="Klaret: ${esc(t.title)}" data-act="tick" data-id="${esc(t.id)}"><span class="tick">${t.done ? '✓' : ''}</span></button>
    <button class="row" data-act="task" data-id="${esc(t.id)}"><span><span class="label">${esc(t.title)}</span><small>${chip(f)} ${info}</small></span></button></div>`;
}
const block = (title, list, empty) => list.length || empty ? `<h2>${title}</h2><div class="list">${list.length ? list.map(t => line(t)).join('') : `<p class="empty">${empty}</p>`}</div>` : '';

function viewToday() {
  const now = today(), left = pending(), late = left.filter(t => t.due < now);
  // Planlagte opgaver kommer frem på dagen, eller hvis alle tider er passeret. Andre kommer frem dagen før, de skal være klar.
  const todo = left.filter(t => t.due >= now && (t.due === now || (t.plan.length ? !nextPlan(t) || nextPlan(t).d === now : t.due <= addDays(now, 1))))
    .sort((a, b) => { const x = nextPlan(a), y = nextPlan(b), k = p => p?.d === now && p.at || '99'; return k(x) < k(y) ? -1 : k(x) > k(y) ? 1 : byDue(a, b); });
  const soon = left.filter(t => t.due >= now && !todo.includes(t) && t.due <= addDays(now, 7));
  const done = S.tasks.filter(t => t.done === now).sort(byDue);
  const steps = stepsOn(now), missed = (S.exam?.steps || []).filter(p => !p.done && p.d < now).length, next = S.exam?.steps.filter(p => !p.done && p.d > now).sort(byStep)[0];
  const parts = dayBlocks(now).filter(b => b.step), undone = parts.filter(b => !b.done);
  const rest = late.length + todo.length + undone.length, cleared = done.length + parts.length - undone.length, all = rest + cleared, min = minutes([...late, ...todo]) + undone.reduce((a, b) => a + b.min, 0);
  return `<div class="head"><h1>I dag<small class="sub">${nice(now)}</small></h1><button class="quiet" data-act="timer">Timer</button></div>
    ${backupDue() ? `<section class="card"><h3>Tid til en kopi</h3><p class="muted" style="margin-top:4px">${S.lastBackup ? `Det er ${between(S.lastBackup, now)} dage siden, du sidst gemte en.` : 'Du har ikke gemt en kopi endnu.'} Vælg Arkivér i Filer og derefter iCloud Drive.</p>
      <div class="two"><button class="btn" data-act="export">Gem en kopi</button><button class="btn alt" style="margin:0" data-act="snooze">I morgen</button></div></section>` : ''}
    <section class="hero"><div class="ring" style="--p:${all ? cleared / all * 100 : 0}"><span>${all ? `${cleared}/${all}` : '✓'}</span></div>
      <div><strong>${!S.tasks.length && !S.exam ? 'Klar til første lektie' : rest ? `${count(rest, 'opgave', 'opgaver')} tilbage` : all ? 'Færdig for i dag' : 'Fri i dag'}</strong><p>${rest ? min ? `Det tager ca. ${time(min)}` : 'Tag dem én ad gangen' : soon.length ? `Næste skal være klar ${when(soon[0].due)}` : next ? `Næste i planen er ${when(next.d)}` : S.tasks.length || S.exam ? 'Der er ikke noget de næste 7 dage' : 'Skriv den ind med knappen herunder'}</p></div></section>
    <div id="live">${viewLive()}</div>
    <button class="btn" data-act="new">Ny opgave</button>
    ${steps.length || missed || next ? `<h2>Lektieplan</h2><div class="list">${!steps.length && next ? stepLine(next, true) : ''}
      ${missed ? missedLine(missed) : ''}<div class="line"><button class="row" data-act="show-plan"><span class="muted">Se hele planen</span><span class="muted">›</span></button></div></div>` : ''}
    ${viewHorizon()}
    ${block('Over tiden', late)}
    ${block('Lav i dag', todo, steps.length ? '' : S.tasks.length ? 'Du har ikke noget, der skal laves i dag.' : 'Intet endnu. Tryk på Ny opgave for at skrive din første lektie ind.')}
    ${block('De næste 7 dage', soon)}
    ${block('Klaret i dag', done)}`;
}

/** En dags indhold: fag, planlagte tider og det, der skal være klar. */
function dayList(d) {
  const due = S.tasks.filter(t => t.due === d).sort((a, b) => !!a.done - !!b.done || byDue(a, b)), lessons = byName().filter(f => f.days.includes(weekday(d)));
  const plans = plansOn(d), steps = stepsOn(d), can = d >= today();
  return `${lessons.length ? `<p class="lessons">${lessons.map(chip).join(' ')}</p>` : ''}
    <p class="cap">Lektieplan${steps.length ? ` · ${blockSpan(dayBlocks(d).filter(b => b.step))} <button class="quiet" data-act="start-form" data-day="${d}">Skift tid</button>` : ''}</p><div class="list">${steps.map(p => stepLine(p)).join('')}<div class="line"><button class="row add" data-act="new-step" data-day="${d}" aria-label="Tilføj til planen ${nice(d)}">+ Tilføj til planen</button>${steps.length ? `<button class="side" data-act="move-day" data-day="${d}" aria-label="Flyt eller byt ${nice(d)}">Flyt dag</button>` : ''}</div></div>
    ${plans.length ? `<div class="list">${plans.map(({ t, p }) => `<div class="line slot ${t.done || p.done ? 'done' : ''}" style="--c:${color(subject(t.subject))}"><button class="row" data-act="slot" data-id="${esc(t.id)}" data-plan="${esc(p.id)}"><span><small class="at">${span(p) || `Hele dagen${p.min ? ` · ${time(p.min)}` : ''}`}</small><span class="label">${esc(t.title)}</span><small>${chip(subject(t.subject))} til ${when(t.due)}</small></span></button></div>`).join('')}</div>` : ''}
    ${due.length ? `<p class="cap">Skal være klar</p><div class="list">${due.map(line).join('')}</div>` : ''}
    ${plans.length || due.length ? '' : '<p class="muted">Ingen opgaver skal være klar denne dag.</p>'}
    <div class="acts">${can ? `<button class="btn" data-act="pick" data-day="${d}">Planlæg lektie</button>` : ''}<button class="btn alt" data-act="new" data-day="${d}">Ny opgave</button></div>`;
}
function monthGrid() {
  const first = sel.slice(0, 8) + '01', start = monday(first), y = toDate(first), last = iso(new Date(y.getFullYear(), y.getMonth() + 1, 0));
  const n = Math.ceil((between(start, last) + 1) / 7) * 7;
  return `<div class="month card"><div class="cols" aria-hidden="true">${DAYS.map(x => `<small>${x}</small>`).join('')}</div><div class="cols">${Array.from({ length: n }, (_, i) => {
    const d = addDays(start, i), due = S.tasks.filter(t => t.due === d && !t.done), plans = plansOn(d).filter(x => !x.t.done && !x.p.done), steps = stepsOn(d);
    const marks = [...due.map(t => ['due', t]), ...plans.map(x => ['', x.t])];
    return `<button data-act="day" data-day="${d}" class="${d.slice(0, 7) === first.slice(0, 7) ? '' : 'out'} ${d === today() ? 'now' : ''}" aria-pressed="${d === sel}" aria-label="${nice(d)}${due.length ? `, ${due.length} skal være klar` : ''}${plans.length ? `, ${plans.length} planlagt` : ''}${steps.length ? `, lektieplan${steps.every(p => p.done) ? ' klaret' : ''}` : ''}"><b>${toDate(d).getDate()}</b><span>${steps.length ? `<i class="exam ${steps.every(p => p.done) ? 'ok' : ''}"></i>` : ''}${marks.slice(0, 3).map(([c, t]) => `<i class="${c}" style="--c:${color(subject(t.subject))}"></i>`).join('')}${marks.length > 3 ? '+' : ''}</span></button>`;
  }).join('')}</div><p class="legend"><span><i class="due"></i>Skal være klar</span><span><i></i>Planlagt arbejde</span>${S.exam ? '<span><i class="exam"></i>Lektieplan</span>' : ''}</p></div>`;
}
const calTabs = () => `<div class="seg">${[['month', 'Måned'], ['week', 'Uge'], ['plan', 'Hele planen']].map(([v, l]) => `<button data-act="cal-seg" data-v="${v}" aria-pressed="${calSeg === v}">${l}</button>`).join('')}</div>`;
function viewCalendar() {
  if (calSeg === 'plan') return viewPlan();
  const n = unsent().length;
  const o = { day: 'numeric', month: 'short' }, m = calSeg === 'month', here = m ? sel === today() : week === monday(today());
  return `<div class="head"><h1>${m ? nice(sel, { month: 'long', year: 'numeric' }) : `Uge ${weekNo(week)}<small class="sub">${nice(week, o)} – ${nice(addDays(week, 6), o)}</small>`}</h1><div>
      ${here ? '' : '<button class="quiet" data-act="cal-now">I dag</button>'}
      <button class="arrow" data-act="cal" data-n="-1" aria-label="${m ? 'Forrige måned' : 'Forrige uge'}">‹</button>
      <button class="arrow" data-act="cal" data-n="1" aria-label="${m ? 'Næste måned' : 'Næste uge'}">›</button></div></div>
    ${calTabs()}
    ${m ? `${monthGrid()}<h2>${nice(sel)}${sel === today() ? ' (i dag)' : ''}</h2>${dayList(sel)}`
      : DAYS.map((_, i) => { const d = addDays(week, i); return `<h2>${nice(d)}${d === today() ? ' (i dag)' : ''}</h2>${dayList(d)}`; }).join('')}
    ${n ? `<section class="card" style="margin-top:28px"><h3>iPhone-kalender</h3><p class="muted" style="margin-top:4px">Du har ${count(n, 'planlagt tid', 'planlagte tider')}, der ikke er sendt. Gem filen i Filer, tryk på den der, og tilføj til kalenderen. Så får du en påmindelse 10 minutter før, eller kl. 15, hvis der ikke er sat klokkeslæt på.</p><button class="btn alt" data-act="send-all">Send ${n === 1 ? 'den' : 'alle'} til iPhone-kalenderen</button></section>` : ''}`;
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

/* ---------- Tidsplan for dagen ---------- */
const toMin = at => +at.slice(0, 2) * 60 + +at.slice(3), toAt = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m) % 60).padStart(2, '0')}`;
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };
const splitStep = text => text.split(/\s+\+\s+/).filter(Boolean);
/** Faget, en tekst handler om. "mat" passer til Matematik, og "engelskemne" til Engelsk. */
function guessSubject(text) {
  const words = text.toLowerCase().match(/\p{L}{3,}/gu) || [];
  return S.subjects.find(f => { const n = f.name.trim().toLowerCase().split(/\s+/)[0]; return n.length > 2 && words.some(w => n.startsWith(w) || w.startsWith(n)); });
}
/**
 * Alle blokke på en dag i rækkefølge, med start og længde i minutter.
 * Blokke med klokkeslæt ligger fast. Resten lægges efter hinanden fra dagens starttid, med pause imellem.
 */
function dayBlocks(d) {
  const w = weekday(d), list = [];
  const parts = stepsOn(d).flatMap(p => splitStep(p.text).map((text, i) => ({ p, text, i, x: p.parts?.[i] || {} })));
  // Den første del får mest tid, så 120 minutter med to dele bliver 75 + 45.
  const unit_ = S.hours.min[w] / (parts.length + 2 / 3);
  parts.forEach(({ p, text, i, x }, n) => {
    const e = topicRefs(text).map(r => S.exam.topics.find(t => t.key === r.key)?.list[r.n - 1]?.name.trim()).filter(Boolean).join(', ');
    list.push({ k: `step:${p.id}:${i}`, step: p, i, title: text[0].toUpperCase() + text.slice(1), sub: e, color: color(guessSubject(text)), done: p.done || !!x.done, at: x.at, min: x.min || Math.max(20, Math.round(unit_ * (n ? 1 : 5 / 3) / 5) * 5) });
  });
  for (const { t, p } of plansOn(d)) list.push({ k: `task:${t.id}:${p.id}`, task: t, plan: p, title: t.title, sub: `${subject(t.subject)?.name ?? 'Uden fag'} · til ${when(t.due)}`, color: color(subject(t.subject)), done: !!(t.done || p.done), at: p.at, min: p.min || t.min || 30 });
  const fixed = list.filter(b => b.at).map(b => Object.assign(b, { start: toMin(b.at) })), pause = S.hours.pause;
  let at = toMin(S.starts[d] || S.hours.start[w]);
  for (const b of list.filter(b => !b.at)) {
    for (let hit; (hit = fixed.find(f => at < f.start + f.min + (f.done && f.start + f.min <= at ? 0 : pause) && at + b.min > f.start));) at = hit.start + hit.min + pause;
    b.start = at; at += b.min + pause;
  }
  return list.sort((a, b) => a.start - b.start);
}
const blockSpan = l => l.length ? `${clock(toAt(l[0].start))}–${clock(toAt(Math.max(...l.map(b => b.start + b.min))))}` : '';
const blockAt = k => dayBlocks(today()).find(b => b.k === k);
const partOf = b => { const a = b.step.parts ||= []; while (a.length <= b.i) a.push({ at: null, min: null, done: false, auto: false }); return a[b.i]; };
const left = m => { m = Math.max(1, Math.ceil(m)); return m < 60 ? `${m} min.` : `${Math.floor(m / 60)} t.${m % 60 ? ` ${m % 60} min.` : ''}`; };

function viewLive() {
  const list = dayBlocks(today()), n = nowMin();
  if (!list.length) return '';
  const now = list.find(b => !b.done && b.start <= n && n < b.start + b.min), behind = list.filter(b => !b.done && b.start + b.min <= n), next = list.find(b => !b.done && b.start > n);
  const act = (a, t, c = 'alt') => `<button class="btn ${c}" data-act="${a}"${['block-tick', 'more', 'timer-block'].includes(a) ? ` data-k="${esc(now.k)}"` : ''}>${t}</button>`;
  const relay = behind.length ? `<p class="behind">${count(behind.length, 'blok', 'blokke')} er ikke nået.</p>` : '';
  const then = next ? `<p class="muted then">Derefter kl. ${clock(toAt(next.start))}: ${esc(next.title)}</p>` : '';
  const card = now ? `<section class="card now" style="--c:${now.color}"><small class="cap">Lige nu · ${blockSpan([now])}</small><h3>${esc(now.title)}</h3>${now.sub ? `<p class="muted">${esc(now.sub)}</p>` : ''}
      <div class="bar"><i style="width:${(n - now.start) / now.min * 100}%"></i></div><p><b>${left(now.start + now.min - n)}</b> tilbage</p>${relay}
      <div class="acts">${S.timer && S.timer.k === now.k ? '' : act('timer-block', 'Start timer', '')}${act('block-tick', 'Færdig', S.timer && S.timer.k === now.k ? '' : 'alt')}${act('more', '+15 min.')}${behind.length ? act('start-now', 'Læg om') : ''}</div>${then}</section>`
    : next && !behind.length ? `<section class="card now" style="--c:${next.color}"><small class="cap">Næste kl. ${clock(toAt(next.start))}</small><h3>${esc(next.title)}</h3>${next.sub ? `<p class="muted">${esc(next.sub)}</p>` : ''}<p>Starter om <b>${left(next.start - n)}</b></p>
      <div class="acts">${act('start-now', 'Start nu', '')}<button class="btn alt" data-act="start-form" data-day="${today()}">Skift tid</button></div></section>`
    : behind.length ? `<section class="card now" style="--c:${behind[0].color}"><small class="cap">Kom i gang</small><h3>${esc(behind[0].title)}</h3>${relay}<p class="muted">Så lægger appen resten af dagen om, så det starter nu.</p>
      <div class="acts">${act('start-now', 'Start nu', '')}<button class="btn alt" data-act="start-form" data-day="${today()}">Vælg tid</button></div></section>` : '';
  // Nu-linjen sidder inde i den blok eller pause, som klokken er nået til.
  const line_ = p => `<i class="nowline" style="top:${p}%"><b>${clock(toAt(n))}</b></i>`, rows = [];
  let end = null, put = false;
  const mark = (a, b) => { if (put || n < a || n >= b) return ''; put = true; return line_((n - a) / (b - a) * 100); };
  if (n < list[0].start) { rows.push(`<div class="free">${mark(0, list[0].start) && line_(50)}</div>`); }
  for (const b of list) {
    if (end !== null && b.start > end) { const g = b.start - end; rows.push(`<div class="free"><span>${g <= 30 ? 'Pause' : 'Fri'} ${left(g)}</span>${mark(end, b.start)}</div>`); }
    rows.push(`<div class="blk ${b.done ? 'done' : ''} ${b === now ? 'on' : ''}" style="--c:${b.color};min-height:${Math.min(150, Math.max(64, b.min))}px"><small>${clock(toAt(b.start))}<br>${clock(toAt(b.start + b.min))}</small>
      <button class="body" data-act="block" data-k="${esc(b.k)}"><span class="label">${esc(b.title)}</span><small>${[esc(b.sub), time(b.min)].filter(Boolean).join(' · ')}</small></button>
      <button class="tickbtn" role="checkbox" aria-checked="${b.done}" aria-label="Klaret: ${esc(b.title)}" data-act="block-tick" data-k="${esc(b.k)}"><span class="tick">${b.done ? '✓' : ''}</span></button>${mark(b.start, b.start + b.min)}</div>`);
    end = Math.max(end ?? 0, b.start + b.min);
  }
  if (!put) rows.push(`<div class="free">${line_(50)}</div>`);
  return `${card}<div class="head tl"><h2>Dagens tidsplan</h2><button class="quiet" data-act="hours">Læsetider</button></div>
    ${S.hours.set ? '' : '<p class="muted">Tiderne er et gæt. Tryk på Læsetider, og vælg, hvornår du kan læse.</p>'}<div class="timeline card">${rows.join('')}</div>`;
}
/** De næste 6 dage med tidsrum og indhold. */
function viewHorizon() {
  const days = Array.from({ length: 6 }, (_, i) => addDays(today(), i + 1)).map(d => ({ d, l: dayBlocks(d), due: pending().filter(t => t.due === d) }));
  if (!days.some(x => x.l.length)) return '';
  return `<h2>De næste dage</h2><div class="list">${days.map(({ d, l, due }) => `<div class="line"><button class="row" data-act="show-day" data-day="${d}"><span><span class="label">${nice(d, { weekday: 'long', day: 'numeric', month: 'short' })}</span><small>${l.length ? l.map(b => `<i class="bead" style="--c:${b.color}"></i>${esc(b.title)}`).join('<br>') : 'Ingen plan'}</small>${due.length ? `<small class="late">${due.map(t => `${esc(t.title)} skal være klar`).join('<br>')}</small>` : ''}</span><span class="num">${blockSpan(l)}<small>${l.length ? time(l.reduce((a, b) => a + b.min, 0)) : ''}</small></span></button></div>`).join('')}</div>`;
}
/** Starter dagen nu: det, der ikke er klaret og er passeret, lægges efter hinanden fra dette minut. */
function startNow() {
  const d = today(), n = nowMin(), list = dayBlocks(d).filter(b => !b.done), old = JSON.stringify([S.starts, S.exam, S.tasks]);
  for (const b of list) if (b.at && b.start + b.min <= n) { if (b.step) partOf(b).at = null; else { b.plan.at = null; b.plan.sent = false; } }
  const first = dayBlocks(d).find(b => !b.done && b.start + b.min > n);
  S.starts[d] = toAt(n);
  if (first?.at && !list.some(b => !b.at || b.start + b.min <= n)) { if (first.step) partOf(first).at = toAt(n); else { first.plan.at = toAt(n); first.plan.sent = false; } }
  commit('Tidsplanen starter nu', () => { [S.starts, S.exam, S.tasks] = JSON.parse(old); commit(); });
}
function tickBlock(b) {
  const n = nowMin(), on = !b.done, old = JSON.stringify([S.exam, S.tasks]);
  // Bliver du færdig før tid, slutter blokken nu, så det næste rykker frem.
  const live = b.start <= n && n < b.start + b.min, min = live ? Math.max(1, Math.round(n - b.start)) : b.min;
  if (b.step) {
    const p = b.step, all = splitStep(p.text).length, was = p.done;
    for (let i = 0; i < all; i++) { const x = partOf({ step: p, i }); if (was) x.done = true; }
    const x = partOf(b); x.done = on;
    if (on) { if (!x.at) x.auto = true; x.at ||= toAt(b.start); x.min = min; } else if (x.auto) Object.assign(x, { at: null, min: null, auto: false });
    p.done = p.parts.slice(0, all).every(x => x.done);
  } else if (on) {
    b.plan.done = true; b.plan.at ||= toAt(b.start); b.plan.min = min;
    // En lektie er klaret, når alle dens tider er brugt. Afleveringer og prøver krydser man selv af.
    if (b.task.type === TYPES[0] && b.task.plan.every(p => p.done)) b.task.done = today();
  } else { b.plan.done = false; b.task.done = null; }
  commit(on ? `${b.title} er klaret` : 'Ikke klaret alligevel', () => { [S.exam, S.tasks] = JSON.parse(old); commit(); });
}
function blockForm(b) {
  open(b.title, `${b.sub ? `<p class="muted">${esc(b.sub)}</p>` : ''}<div class="two"><label>Klokken<input type="time" name="at" value="${toAt(b.start)}"></label>${field('min', 'Minutter', b.min, 'inputmode="numeric"')}</div>
    <button class="btn">Gem tid</button>${b.at ? `<button class="btn alt" name="then" value="auto">Lad appen vælge tiden</button>` : ''}
    <button type="button" class="btn alt" data-act="${b.step ? 'step' : 'task'}" data-id="${esc((b.step || b.task).id)}">${b.step ? 'Ret punktet' : 'Se opgaven'}</button>`, fd => {
    const at = fd.get('at'), min = mins(fd), auto = fd.get('then') === 'auto', x = b.step ? partOf(b) : b.plan;
    if (!auto && !isTime(at)) throw new Bad('Vælg et klokkeslæt.');
    if (!auto && !(min >= 5 && min <= 720)) throw new Bad('Skriv mellem 5 og 720 minutter.');
    if (b.step) x.auto = false; else x.sent = false;
    if (auto) x.at = null; else { if (at !== toAt(b.start) || b.at) x.at = at; x.min = min; }
    return 'Tiden er gemt';
  });
}
function startForm(d) {
  open(`Starttid ${when(d)}`, `<label>Start kl.<input type="time" name="at" value="${S.starts[d] || S.hours.start[weekday(d)]}"></label><p class="muted">Gælder kun den dag. Din faste tid vælger du under Læsetider.</p>
    <button class="btn">Gem</button><button type="button" class="btn alt" data-act="hours">Læsetider</button>`, fd => {
    const at = fd.get('at'); if (!isTime(at)) throw new Bad('Vælg et klokkeslæt.');
    S.starts[d] = at; return `Starter kl. ${clock(at)}`;
  });
}
function hoursForm() {
  const h = S.hours;
  open('Læsetider', `<p class="muted">Hvornår kan du begynde, og hvor mange minutter vil du læse i alt?</p>${DAYS.map((n, i) => `<div class="hour"><b>${n}</b><input type="time" name="at${i}" value="${h.start[i]}" aria-label="${n}: start"><input name="min${i}" value="${h.min[i]}" inputmode="numeric" aria-label="${n}: minutter"></div>`).join('')}
    ${field('pause', 'Pause mellem blokke (minutter)', h.pause, 'inputmode="numeric"')}<button class="btn">Gem</button>`, fd => {
    const start = DAYS.map((n, i) => { const v = fd.get(`at${i}`); if (!isTime(v)) throw new Bad(`Vælg et klokkeslæt for ${n.toLowerCase()}.`); return v; });
    const num_ = (k, a, z, t) => { const s = String(fd.get(k)).trim(), v = Number(s); if (!s || !(Number.isInteger(v) && v >= a && v <= z)) throw new Bad(`${t} skal være et helt tal mellem ${a} og ${z}.`); return v; };
    S.hours = { start, min: DAYS.map((n, i) => num_(`min${i}`, 15, 720, `Minutter for ${n.toLowerCase()}`)), pause: num_('pause', 0, 120, 'Pause'), set: true };
    return 'Læsetiderne er gemt';
  });
}
/** Opdaterer tidsplanen, mens appen er åben, uden at røre resten af siden. */
let drawn = '';
function tickLive() {
  const box = $('#live'), t = toAt(nowMin());
  if (document.hidden || sheet.open || !box || t === drawn) return;
  const a = box.contains(document.activeElement) ? document.activeElement.dataset : null;
  drawn = t; box.innerHTML = viewLive();
  if (a) [...box.querySelectorAll('[data-act]')].find(b => b.dataset.act === a.act && b.dataset.k === a.k)?.focus({ preventScroll: true });
}

/* ---------- Timer ---------- */
const timeLeft = () => S.timer ? S.timer.end === null ? S.timer.left : Math.max(0, S.timer.end - Date.now()) : 0;
const mmss = ms => { const n = Math.ceil(ms / 1000), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, x = String(n % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const timerBlock = () => S.timer?.k && S.timer.day === today() ? blockAt(S.timer.k) : null;
let audio = null, wake = null;
/** Lyd må kun startes af et tryk, så den gøres klar, når timeren startes. */
function readySound() { try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume(); } catch {} }
function ring() {
  navigator.vibrate?.([300, 150, 300, 150, 300]);
  if (!audio) return;
  for (let i = 0; i < 6; i++) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .45;
    o.frequency.value = i % 2 ? 1047 : 784; o.connect(g).connect(audio.destination);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.5, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + .4);
    o.start(t); o.stop(t + .42);
  }
}
/** Holder skærmen tændt, mens timeren kører, så lyden kan nå frem. */
async function keepAwake() {
  const on = S.timer && S.timer.end !== null && !S.timer.rang;
  try {
    if (on && !document.hidden && (!wake || wake.released)) wake = await navigator.wakeLock?.request('screen');
    if (!on && wake) { const w = wake; wake = null; await w.release(); }
  } catch { wake = null; }
}
function startTimer(min, label, k = null) {
  readySound();
  S.timer = { total: min * 6e4, end: Date.now() + min * 6e4, left: null, label, k, day: k ? today() : null, rang: false };
  save(); if (tab === 'today') render(); drawTimer(); keepAwake(); timerSheet();
}
function stopTimer() { S.timer = null; save(); if (sheet.open && $('#timer-big')) close(); if (tab === 'today') render(); drawTimer(); keepAwake(); }
/** Timeren i arket: nedtælling, pause eller valg, når tiden er gået. */
function timerSheet() {
  const c = S.timer;
  if (!c) {
    return open('Timer', `<p class="muted">Hvor længe vil du arbejde?</p><div class="quick">${[10, 25, 45, 60].map(m => `<button type="button" class="btn alt" data-act="timer-start" data-n="${m}">${m} min.</button>`).join('')}</div>
      ${field('min', 'Eller skriv antal minutter', '', 'inputmode="numeric"')}<button class="btn">Start timer</button>`, fd => {
      const m = mins(fd); if (!m || m > 600) throw new Bad('Skriv mellem 1 og 600 minutter.');
      after = () => startTimer(m, 'Timer');
    });
  }
  const over = !timeLeft(), b = timerBlock(), B = (a, t, x = 'alt', n = '') => `<button type="button" class="btn ${x}" data-act="${a}" data-n="${n}">${t}</button>`;
  open(c.label || 'Timer', `<div id="timer-big" data-over="${over}"><div class="ring big" role="timer"><span data-time></span></div>
    ${over ? `<p class="center"><b>Tiden er gået</b><br><span class="muted">${b && !b.done ? 'Er du færdig, eller har du brug for lidt mere tid?' : 'Godt arbejdet.'}</span></p>
      ${b && !b.done ? B('timer-done', 'Jeg er færdig', '') : ''}<div class="acts">${B('timer-add', '5 min. mere', 'alt', 5)}${B('timer-start', `Pause ${S.hours.pause || 10} min.`, 'alt', -(S.hours.pause || 10))}</div>${B('timer-stop', 'Luk timer')}`
      : `<div class="acts">${B('timer-pause', c.end === null ? 'Fortsæt' : 'Pause', '')}${B('timer-add', '+5 min.', 'alt', 5)}</div>${B('timer-stop', 'Stop timer')}<p class="muted center">Hold appen åben, så du kan høre lyden. Tjek også, at telefonen ikke er på lydløs.</p>`}</div>`);
  drawTimer();
}
/** Opdaterer nedtællingen i bjælken og arket. */
function drawTimer() {
  const c = S.timer, bar = $('#timer'), ms = timeLeft(), over = c && !ms;
  document.body.classList.toggle('timing', !!c);
  if (!c) { bar.hidden = true; return; }
  const t = mmss(ms), p = Math.min(100, ms / c.total * 100);
  bar.hidden = false; bar.classList.toggle('over', over);
  const info = over ? 'Tiden er gået' : c.end === null ? 'På pause' : c.label;
  if ($('b', bar).textContent !== t) $('b', bar).textContent = t;
  if ($('span', bar).textContent !== info) $('span', bar).textContent = info;
  const big = $('#timer-big');
  if (sheet.open && big) { if (big.dataset.over !== String(!!over)) return timerSheet(); $('[data-time]', big).textContent = t; $('.ring', big).style.setProperty('--p', p); }
}
function tickTimer() {
  const c = S.timer; if (!c) return;
  if (!c.rang && c.end !== null && !timeLeft()) {
    // Lyden kommer kun, hvis appen var åben, da tiden gik.
    const fresh_ = Date.now() - c.end < 15000;
    c.rang = true; save(); if (fresh_) ring(); keepAwake();
    if (!sheet.open) timerSheet();
  }
  drawTimer();
}

/* ---------- Eksamensplan ---------- */
const byStep = (a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0;
const stepsOn = d => (S.exam?.steps || []).filter(p => p.d === d);
const missedSteps = () => (S.exam?.steps || []).filter(p => !p.done && p.d < today()).sort(byStep);
const missedLine = n => `<div class="line"><div class="row"><span class="late">${count(n, 'punkt', 'punkter')} fra tidligere er ikke klaret</span></div><button class="side" data-act="missed">Flyt</button></div>`;
const freeParts = a => (a || []).map(x => ({ ...x, at: null, min: x.auto ? null : x.min, auto: false }));
/** Ændrer dage i planen og giver brugeren mulighed for at fortryde. */
function moveSteps(list, dayFor, message) {
  const old = list.map(p => [p.id, p.d, p.parts]);
  list.forEach((p, i) => { p.d = dayFor(p, i); p.parts = freeParts(p.parts); });
  commit(message, () => { for (const [id, d, parts] of old) { const p = S.exam?.steps.find(p => p.id === id); if (p) Object.assign(p, { d, parts }); } commit(); });
}
/** Finder den dag i de næste 7 dage, fra i dag, hvor der er færrest punkter tilbage. */
function calmDay() {
  const n = d => stepsOn(d).filter(p => !p.done).length, days = Array.from({ length: 7 }, (_, i) => addDays(today(), i));
  return days.reduce((a, d) => n(d) < n(a) ? d : a);
}
/** Sørger for, at emnelisten har plads til de emner, en tekst nævner. */
function ensureTopics(text) {
  for (const { key, n } of topicRefs(text)) {
    let t = S.exam.topics.find(t => t.key === key); if (!t) S.exam.topics.push(t = { key, list: [] });
    while (t.list.length < n) t.list.push({ name: '', level: null });
  }
}
function moveDayForm(day) {
  open(`Flyt ${nice(day).toLowerCase()}`, `<p class="muted">${stepsOn(day).map(p => esc(p.text)).join('<br>')}</p>
    <label>Til dag<input type="date" name="d" value="${addDays(day, 1)}"></label>
    <button class="btn" name="how" value="swap">Byt de to dage</button><button class="btn alt" name="how" value="move">Flyt kun denne dag</button>`, fd => {
    const to = fd.get('d'), swap = fd.get('how') !== 'move';
    if (!isDate(to)) throw new Bad('Vælg en dag.');
    if (to === day) throw new Bad('Vælg en anden dag.');
    const list = [...stepsOn(day), ...(swap ? stepsOn(to) : [])];
    after = () => moveSteps(list, p => p.d === day ? to : day, swap ? `Byttet med ${when(to)}` : `Flyttet til ${when(to)}`);
  });
}
const topicKey = w => ({ matematik: 'mat' })[w.toLowerCase()] || w.toLowerCase();
const topicName = k => ({ mat: 'Matematik' })[k] || k[0].toUpperCase() + k.slice(1);
/** Alle "dansk emne 4" i en tekst som { key, n }. */
const topicRefs = text => [...text.matchAll(/(\p{L}+) emne (\d{1,2})(?!\d)/giu)].map(m => ({ key: topicKey(m[1]), n: +m[2] })).filter(m => m.n > 0);
function stepLine(p, withDay) {
  const names = topicRefs(p.text).map(x => ({ ...x, e: S.exam.topics.find(t => t.key === x.key)?.list[x.n - 1] })).filter(x => x.e?.name.trim());
  return `<div class="line ${p.done ? 'done' : ''}"><button class="tickbtn" role="checkbox" aria-checked="${p.done}" aria-label="Klaret: ${esc(p.text)}" data-act="step-tick" data-id="${esc(p.id)}"><span class="tick">${p.done ? '✓' : ''}</span></button>
    <button class="row" data-act="step" data-id="${esc(p.id)}"><span>${withDay ? `<small class="at ${!p.done && p.d < today() ? 'late' : ''}">${nice(p.d, { weekday: 'long', day: 'numeric', month: 'short' })}${p.d === today() ? ' (i dag)' : ''}</small>` : ''}<span class="label">${esc(p.text)}</span>${names.map(x => `<small>${levelDot(x.e.level)}${topicName(x.key)} ${x.n}: ${esc(x.e.name)}</small>`).join('')}</span></button></div>`;
}
const levelDot = l => l ? `<i class="level ${l}" role="img" aria-label="${LEVELS[l]}"></i>` : '';
function viewPlan() {
  const x = S.exam, head = `<div class="head"><h1>Lektieplan</h1>${x ? '<button class="quiet" data-act="new-step">Nyt punkt</button>' : ''}</div>${calTabs()}`;
  if (!x) return `${head}<section class="card"><h3>Læg din plan ind</h3><p class="muted" style="margin-top:4px">Kopiér hele planen, og indsæt den her. Appen deler den op i dage, som du kan krydse af.</p><button class="btn" data-act="paste-plan">Indsæt plan</button><button class="btn alt" data-act="new-step">Byg den selv</button></section>`;
  const steps = [...x.steps].sort(byStep), done = steps.filter(p => p.done).length, next = steps.find(p => !p.done && p.d >= today()) || steps.find(p => !p.done);
  const weeks = [...new Set([...steps.map(p => monday(p.d)), ...Object.keys(x.notes)])].sort(), now = weeks.includes(monday(today())) ? monday(today()) : weeks.find(w => w > today());
  const tests = S.tasks.filter(t => t.type === TYPES[2] && t.due >= today()).sort(byDue), o = { day: 'numeric', month: 'short' };
  return `${head}
    <section class="hero"><div class="ring" style="--p:${steps.length ? done / steps.length * 100 : 0}"><span>${done}/${steps.length}</span></div><div><strong>${next ? next.d === today() ? 'I dag' : `Næste: ${when(next.d)}` : 'Planen er klaret'}</strong><p>${next ? esc(next.text) : 'Indsæt en ny plan nederst'}</p></div></section>
    ${x.intro ? `<p class="muted note">${esc(x.intro)}</p>` : ''}
    ${missedSteps().length ? `<div class="list">${missedLine(missedSteps().length)}</div>` : ''}
    <h2>Terminsprøver og prøver</h2><div class="list">${tests.map(t => { const n = between(today(), t.due); return `<div class="line task" style="--c:${color(subject(t.subject))}"><button class="row" data-act="task" data-id="${esc(t.id)}"><span class="label">${esc(t.title)}<small>${chip(subject(t.subject))} ${nice(t.due)}</small></span><span class="num">${n ? count(n, 'dag', 'dage') : 'I dag'}</span></button></div>`; }).join('')}
      <div class="line"><button class="row" data-act="new-test"><span class="muted">${tests.length ? 'Tilføj prøve' : 'Tilføj datoen for din første prøve'}</span></button></div></div>
    <h2>Uge for uge</h2>${weeks.map(w => {
      const list = steps.filter(p => monday(p.d) === w), n = list.filter(p => p.done).length, key = `w:${w}`;
      if (w === now && !shown.has(key + ':seen')) shown.add(key + ':seen').add(key); // denne uge er åben fra start
      return `<details class="card question week" data-q="${key}" ${shown.has(key) ? 'open' : ''}><summary><span>Uge ${weekNo(w)}<small class="muted" style="display:block">${nice(w, o)} – ${nice(addDays(w, 6), o)} · ${n} af ${list.length} klaret</small></span></summary>
        <div class="list">${list.map(p => stepLine(p, true)).join('')}</div>${noteField(`data-week="${w}"`, x.notes[w], 'Mine noter', '')}</details>`;
    }).join('')}
    <h2 id="topics">Mine emner</h2><p class="muted">Skriv emnerne ind, og giv dem en farve. Navnene kommer automatisk med i planen. Brug mest tid på de røde.</p>
    ${x.topics.map((t, i) => `<section class="card"><h3 class="topichead">${esc(topicName(t.key))}<small role="status"></small></h3>${t.list.map((e, j) => `<div class="topic"><b>${j + 1}</b><input data-topic="${i}:${j}" value="${esc(e.name)}" aria-label="${esc(topicName(t.key))} emne ${j + 1}" placeholder="Emne ${j + 1}" autocomplete="off">${Object.entries(LEVELS).map(([l, name]) => `<button data-act="level" data-at="${i}:${j}" data-v="${l}" aria-pressed="${e.level === l}" aria-label="${name}"><i class="level ${l}">${e.level === l ? '✓' : ''}</i></button>`).join('')}</div>`).join('')}
      <button class="quiet" data-act="new-topic" data-n="${i}">Tilføj emne</button></section>`).join('')}
    <div class="legend levels">${Object.entries(LEVELS).map(([l, name]) => `<span><i class="level ${l}"></i>${name}</span>`).join('')}</div>
    <button class="btn alt" style="margin-top:28px" data-act="paste-plan">Indsæt mere, fx februar</button><button class="quiet danger" data-act="del-plan">Slet lektieplanen</button>`;
}
/** Læser en plan fra tekst. Kaster Bad med en forklaring, hvis en dag ikke passer med datoen. */
function parsePlan(src) {
  const mon = '(' + MONTHS.join('|') + ')', lines = src.replace(/\r/g, '').split('\n').map(l => l.trim());
  const year = +(src.match(/\b(20\d\d)\b/)?.[1] || today().slice(0, 4)), first = src.match(new RegExp(mon, 'i'));
  let month = first ? MONTHS.indexOf(first[1].toLowerCase()) : new Date().getMonth(), start = null, date = null, noting = false, begun = false;
  const out = { intro: [], steps: [], notes: {} }, date_ = (m, d) => iso(new Date(year, m, d));
  for (const l of lines) {
    if (!l) continue;
    const box = l.match(/^(?:[-*•]\s*)?(?:\[\s*([xX✓]?)\s*\]|([☐☑✅]))\s*(.+)$/);
    const wk = l.match(new RegExp(`^uge\\s*\\d+\\s*:?\\s*(\\d{1,2})\\.?\\s*${mon}?\\s*[-–—]\\s*(\\d{1,2})\\.?\\s*${mon}`, 'i'));
    const dh = !box && l.match(new RegExp(`^(?:mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag)\\s+(?:d\\.\\s*)?(\\d{1,2})\\.?\\s*${mon}`, 'i'));
    if (wk) {
      const end = MONTHS.indexOf(wk[4].toLowerCase());
      start = date_(wk[2] ? MONTHS.indexOf(wk[2].toLowerCase()) : +wk[1] > +wk[3] ? end - 1 : end, +wk[1]);
      if (wk[2] && MONTHS.indexOf(wk[2].toLowerCase()) > end) start = iso(new Date(year - 1, 11, +wk[1]));
      date = null; noting = false; begun = true;
    } else if (dh) { month = MONTHS.indexOf(dh[2].toLowerCase()); date = date_(month, +dh[1]); start = null; noting = false; begun = true; }
    else if (box) {
      const dm = box[3].match(/^(man|tir|ons|tor|fre|lør|søn)\p{L}*\.?\s+(?:d\.\s*)?(\d{1,2})\.?\s*:\s*(.+)$/iu);
      let d = date, text = box[3];
      if (dm) {
        text = dm[3];
        d = start ? Array.from({ length: 7 }, (_, i) => addDays(start, i)).find(x => toDate(x).getDate() === +dm[2]) : date_(month, +dm[2]);
        if (!d || DAYS[weekday(d)].toLowerCase() !== dm[1].toLowerCase()) throw new Bad(`"${dm[1]} ${dm[2]}" passer ikke med datoen i ${year}. Ret den, og prøv igen.`);
      }
      if (!d) throw new Bad(`Jeg kan ikke se, hvilken dag det her punkt hører til: "${text.slice(0, 60)}"`);
      out.steps.push({ d, text, done: !!box[1] || /[☑✅]/.test(box[2] || '') }); begun = true; noting = false;
    } else if (/^mine noter\s*:?/i.test(l)) { noting = start || date; const t = l.replace(/^mine noter\s*:?\s*/i, ''); if (t && noting) (out.notes[monday(noting)] ||= []).push(t); }
    else if (noting) (out.notes[monday(noting)] ||= []).push(l);
    else if (!begun && !/^terminsprøver/i.test(l) && !/^eksamensplan\b/i.test(l) && !new RegExp(`^${mon}\\s+20\\d\\d$`, 'i').test(l)) out.intro.push(l);
  }
  if (!out.steps.length) throw new Bad('Jeg fandt ingen punkter. Hvert punkt skal stå på sin egen linje og starte med [ ].');
  return out;
}
/** Lægger en indsat plan til den, der er. Punkter, der allerede findes, bliver ikke lagt ind igen. */
function addPlan(src) {
  const p = parsePlan(src), x = S.exam ||= emptyPlan();
  let n = 0;
  for (const s of p.steps) if (!x.steps.some(o => o.d === s.d && o.text === s.text)) { x.steps.push({ id: uid(), ...s }); n++; }
  if (p.intro.length) x.intro = p.intro.join('\n');
  for (const [w, t] of Object.entries(p.notes)) { const v = t.join('\n'); if (!(x.notes[w] || '').includes(v)) x.notes[w] = [x.notes[w], v].filter(Boolean).join('\n'); }
  for (const s of p.steps) ensureTopics(s.text);
  S.noted ||= today();
  return n;
}
const emptyPlan = () => ({ intro: '', steps: [], notes: {}, topics: [] });
function stepForm(p, day) {
  const n = p || { d: day || today(), text: '' };
  open(p ? 'Ret punkt' : 'Nyt punkt', `<label>Hvad skal du lave?<textarea name="text" style="min-height:80px">${esc(n.text)}</textarea></label><label>Dag<input type="date" name="d" value="${n.d}"></label>
    ${p ? '' : `<label>Gentag<select name="repeat">${opt(1, 'Nej', 1)}${[2, 3, 4, 6, 8].map(k => opt(k, `Hver uge i ${k} uger`, 1)).join('')}</select></label>`}
    <button class="btn">Gem</button>${p ? `<div class="acts" style="margin-top:8px"><button type="button" class="btn alt" data-act="nudge" data-id="${esc(p.id)}" data-n="1">Næste dag</button><button type="button" class="btn alt" data-act="nudge" data-id="${esc(p.id)}" data-n="7">En uge frem</button></div><button type="button" class="quiet danger" data-act="del-step" data-id="${esc(p.id)}">Slet punkt</button>` : ''}`, fd => {
    const v = { text: text(fd, 'text', 'Teksten'), d: fd.get('d') };
    if (!isDate(v.d)) throw new Bad('Vælg en dag.');
    const moved = p && p.d !== v.d;
    S.exam ||= emptyPlan(); S.noted ||= today();
    const k = p ? 1 : +fd.get('repeat');
    if (p && splitStep(p.text).length !== splitStep(v.text).length) p.parts = []; else if (moved) p.parts = freeParts(p.parts);
    if (p) Object.assign(p, v); else for (let i = 0; i < k; i++) S.exam.steps.push({ id: uid(), done: false, parts: [], text: v.text, d: addDays(v.d, i * 7) });
    ensureTopics(v.text);
    return moved ? `Flyttet til ${when(v.d)}` : p ? 'Gemt' : k > 1 ? `Lagt ind ${k} gange` : `Lagt ind ${when(v.d)}`;
  });
}

/* ---------- Et fag med emner og noter ---------- */
let subj = null, subTab = 'tasks'; // det åbne fag, og 'tasks' eller et emnes id
const shown = new Set(); // åbne spørgsmål, hints og pointer, så de forbliver åbne, når siden tegnes igen
const topics = f => TOPICS.filter(t => t.subject === f.id || f.name.trim().toLowerCase().split(/\s+/)[0] === t.subject);
const noteField = (attr, value, label, hint) => `<label class="notefield"><span>${label}<small role="status"></small></span><textarea ${attr} placeholder="${hint}">${esc(value)}</textarea></label>`;
function questionCard(q) {
  const parts = [['hint', 'Hint'], ['7', '7'], ['10', '10'], ['12', '12']], on = k => shown.has(`${q.id}:${k}`);
  return `<details class="card question" data-q="${q.id}" ${shown.has(q.id) ? 'open' : ''}><summary><span>${esc(q.title)}<small class="has" ${S.notes[q.id]?.trim() ? '' : 'hidden'}>✓ Du har skrevet noter</small></span></summary>
    ${noteField(`data-note="${q.id}"`, S.notes[q.id], 'Dine noter', 'Prøv selv først')}
    <div class="reveal">${parts.map(([k, l]) => `<button data-act="reveal" data-key="${q.id}:${k}" aria-expanded="${on(k)}" aria-controls="p-${q.id}-${k}" ${k === 'hint' ? '' : `aria-label="Pointer til ${l}"`}>${l}</button>`).join('')}</div>
    ${parts.map(([k, l]) => `<div class="point ${k === 'hint' ? 'hint' : ''}" id="p-${q.id}-${k}" ${on(k) ? '' : 'hidden'}><b>${l}</b><p>${esc(q[k])}</p></div>`).join('')}</details>`;
}
function viewTopic(t) {
  const own = S.extra.filter(n => n.topic === t.id);
  return `<p class="muted">Skriv dit eget svar først. Tryk så på Hint, eller på 7, 10 og 12 for at se pointerne. Dine noter gemmes, mens du skriver.</p>
    ${t.lessons.map(l => `<h2>${esc(l.name)}</h2>${l.questions.map(questionCard).join('')}`).join('')}
    <h2>Mine egne noter</h2>
    ${own.map(n => `<section class="card" data-extra="${esc(n.id)}"><label>Overskrift<input data-field="title" value="${esc(n.title)}" autocomplete="off"></label>${noteField('data-field="text"', n.text, 'Note', '')}
      <button class="quiet danger" data-act="del-note" data-id="${esc(n.id)}">Slet note</button></section>`).join('')}
    <button class="btn" data-act="new-note" data-topic="${t.id}">Tilføj note</button>`;
}
function viewSubject(f) {
  const ts = topics(f), topic = ts.find(t => t.id === subTab), list = pending().filter(t => t.subject === f.id), done = S.tasks.filter(t => t.subject === f.id && t.done).length;
  return `<button class="quiet" data-act="all-subjects" style="padding:0">‹ Alle fag</button>
    <div class="head"><h1>${esc(f.name)}</h1><button class="quiet" data-act="edit-subject" data-id="${esc(f.id)}">Ret fag</button></div>
    ${ts.length ? `<div class="seg"><button data-act="sub-tab" data-v="tasks" aria-pressed="${!topic}">Opgaver</button>${ts.map(t => `<button data-act="sub-tab" data-v="${t.id}" aria-pressed="${t === topic}">${esc(t.name)}</button>`).join('')}</div>` : ''}
    ${topic ? viewTopic(topic) : `<div class="list">${list.length ? list.map(line).join('') : '<p class="empty">Du mangler ingen opgaver i faget.</p>'}</div>
      ${done ? `<p class="muted">${count(done, 'opgave', 'opgaver')} klaret. Du finder dem under Opgaver.</p>` : ''}<button class="btn" data-act="new" data-subject="${esc(f.id)}">Ny opgave</button>`}`;
}
/** Gør et notefelt lige så højt som teksten, hvor CSS ikke kan gøre det selv. */
function grow(el) { if (!CSS.supports('field-sizing', 'content') && el.offsetParent) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; } }

function viewSubjects() {
  const f = subject(subj);
  if (f) return viewSubject(f);
  return `<div class="head"><h1>Fag</h1><button class="quiet" data-act="new-subject">Nyt fag</button></div>
    <p class="muted">Vælg, hvilke dage du har hvert fag. Så foreslår appen selv næste time, når du skriver en lektie ind.</p>
    ${S.subjects.length ? `<div class="tiles">${byName().map(f => {
      const n = S.tasks.filter(t => t.subject === f.id && !t.done).length;
      return `<button data-act="subject" data-id="${esc(f.id)}" style="--c:${color(f)}"><b>${esc(f.name)}</b><span>${f.days.length ? [...f.days].sort().map(d => DAYS[d]).join(', ') : 'Ingen dage valgt'}<br>${n ? count(n, 'opgave', 'opgaver') + ' mangler' : 'Intet mangler'}</span></button>`;
    }).join('')}</div>` : '<p class="empty">Du har ingen fag endnu.</p>'}`;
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

function mins(fd) {
  const s = String(fd.get('min')).trim(), n = Number(s);
  if (!s) return null;
  if (!(Number.isInteger(n) && n >= 1 && n <= 6000)) throw new Bad('Tid skal være et helt antal minutter mellem 1 og 6.000.');
  return n;
}

/* ---------- Handlinger ---------- */
let dueTouched = false; // når brugeren selv har valgt en dato, må faget ikke ændre den
function taskForm(t, day, sub, type = TYPES[0]) {
  const n = t || { due: day || nextLesson(subject(sub)) || addDays(today(), 1), subject: sub, type };
  dueTouched = !!(t || day);
  open(t ? 'Ret opgave' : 'Ny opgave', `${field('title', 'Hvad skal du lave?', n.title, 'enterkeyhint="done"')}
    <label>Fag<select name="subject" id="task-subject">${opt('', 'Uden fag', n.subject)}${byName().map(f => opt(f.id, f.name, n.subject)).join('')}</select></label>
    <div class="field" role="radiogroup" aria-label="Type">Type<div class="chips">${TYPES.map(k => `<label><input type="radio" name="type" value="${k}" ${n.type === k ? 'checked' : ''}><span>${k}</span></label>`).join('')}</div></div>
    <label>Skal være klar<input type="date" name="due" id="task-due" value="${n.due}"><small id="due-hint" style="font-weight:400"></small></label>
    ${field('min', 'Tid i minutter (valgfrit)', n.min ?? '', 'inputmode="numeric"')}
    <label>Noter (valgfrit)<textarea name="note" placeholder="Sider, links eller andet">${esc(n.note)}</textarea></label>
    <button class="btn">Gem</button>${t ? `<button type="button" class="quiet danger" data-act="del-task" data-id="${esc(t.id)}">Slet opgave</button>` : '<button class="btn alt" name="then" value="plan">Gem og planlæg</button>'}`, fd => {
    const v = { title: text(fd, 'title', 'Opgavens navn'), subject: fd.get('subject') || null, type: fd.get('type'), due: fd.get('due'), min: null, note: String(fd.get('note')).trim() };
    if (!isDate(v.due)) throw new Bad('Vælg, hvornår opgaven skal være klar.');
    v.min = mins(fd);
    if (!t) {
      const x = { id: uid(), made: today(), done: null, plan: [], ...v };
      S.tasks.push(x);
      if (fd.get('then')) after = () => planForm(x, null, day);
      return `Tilføjet til ${when(v.due)}`;
    }
    Object.assign(t, v);
    const n = t.plan.length;
    if (v.due >= today()) t.plan = t.plan.filter(p => p.d <= v.due);
    return n > t.plan.length ? 'Rettet. Planlagte tider efter den nye dato er fjernet' : 'Opgaven er rettet';
  });
}
/* ---------- iPhone-kalender ---------- */
/** Planlagte tider fra i dag og frem, som ikke er sendt til iPhone-kalenderen. */
const unsent = () => S.tasks.filter(t => !t.done).flatMap(t => t.plan.filter(p => !p.sent && !p.done && p.d >= today()).map(p => ({ t, p })));
/** Kalenderfil (.ics). Tider er lokale. Påmindelse 10 min. før, eller kl. 15 for hele dage. */
function calendarFile(list) {
  const day = s => s.replaceAll('-', ''), two = n => String(n).padStart(2, '0');
  const safe = x => String(x).replace(/[\\;,]/g, c => '\\' + c).replace(/\r?\n|\r/g, '\\n');
  // Linjer må højst fylde 75 bytes og fortsætter på næste linje efter et mellemrum.
  const fold = l => { let out = '', n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { out += '\r\n '; n = 1; } out += c; n += b; } return out; };
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const events = list.flatMap(({ t, p }) => {
    const f = subject(t.subject), [h, m] = (p.at || '0:0').split(':').map(Number), a = toDate(p.d);
    const at = min => { const e = new Date(a.getFullYear(), a.getMonth(), a.getDate(), h, m + min); return `${day(iso(e))}T${two(e.getHours())}${two(e.getMinutes())}00`; };
    return ['BEGIN:VEVENT', `UID:${safe(t.id)}-${safe(p.id)}@lektieapp`, `DTSTAMP:${stamp}`,
      ...(p.at ? [`DTSTART:${at(0)}`, `DTEND:${at(p.min || 30)}`] : [`DTSTART;VALUE=DATE:${day(p.d)}`, `DTEND;VALUE=DATE:${day(addDays(p.d, 1))}`]),
      `SUMMARY:${safe((f ? f.name + ': ' : '') + t.title)}`, `DESCRIPTION:${safe(`${t.type}, skal være klar ${when(t.due).replace(/^i .*/, () => nice(t.due).toLowerCase())}${t.note ? '\n\n' + t.note : ''}`)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${safe(t.title)}`, `TRIGGER:${p.at ? '-PT10M' : 'PT15H'}`, 'END:VALARM', 'END:VEVENT'];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lektieapp//DA', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
async function sendToCalendar(list) {
  const file = new File([calendarFile(list)], 'lektier.ics', { type: 'text/calendar' });
  if (await shareFile(file)) { for (const { p } of list) p.sent = true; commit('Åbn filen lektier.ics for at tilføje til kalenderen'); }
}
/** Deler en fil, eller henter den, hvis den ikke kan deles. Falsk, hvis brugeren fortryder. */
async function shareFile(file) {
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}

let after = null; // det, der skal åbnes, når arket er gemt
/** Sætter en opgave på en dag, eller retter en tid, der allerede er planlagt. */
function planForm(t, p, day) {
  const first = day && day >= today() ? day : today(), late = t.due < today();
  const n = p || { d: !late && first > t.due ? t.due : first, at: '', min: t.min };
  open(p ? 'Ret planlagt tid' : 'Planlæg lektie', `<p>${chip(subject(t.subject))} <b>${esc(t.title)}</b><br><span class="muted">${late ? 'Skulle være klar' : 'Skal være klar'} ${when(t.due)}</span></p>
    <label>Dag<input type="date" name="d" value="${n.d}"></label>
    <div class="two"><label>Klokken (valgfrit)<input type="time" name="at" value="${n.at || ''}"></label>${field('min', 'Minutter (valgfrit)', n.min ?? '', 'inputmode="numeric"')}</div>
    <button class="btn">${p ? 'Gem' : 'Sæt i kalenderen'}</button>${t.done ? '' : `<button class="btn alt" name="then" value="send">${p ? `Gem og send${p.sent ? ' igen' : ''} til iPhone-kalenderen` : 'Sæt i og send til iPhone-kalenderen'}</button>`}${p ? `<button type="button" class="btn alt" data-act="task" data-id="${esc(t.id)}">Se opgaven</button><button type="button" class="quiet danger" data-act="del-slot" data-id="${esc(t.id)}" data-plan="${esc(p.id)}">Fjern fra kalenderen</button>` : ''}`, fd => {
    const v = { d: fd.get('d'), at: fd.get('at') || null, min: mins(fd) };
    if (!isDate(v.d)) throw new Bad('Vælg en dag.');
    if (v.d < today() && v.d !== p?.d) throw new Bad('Vælg i dag eller en senere dag.');
    if (!late && v.d > t.due) throw new Bad(`Opgaven skal være klar ${when(t.due)}. Vælg den dag eller en tidligere.`);
    if (p) { if (p.d !== v.d || p.at !== v.at || p.min !== v.min) p.sent = false; Object.assign(p, v); }
    else t.plan.push(p = { id: uid(), sent: false, ...v });
    if (fd.get('then')) { const x = p; after = () => sendToCalendar([{ t, p: x }]); }
    return `Planlagt ${when(v.d)}${v.at ? ` kl. ${clock(v.at)}` : ''}`;
  });
}
function pickTask(day) {
  const list = pending().filter(t => t.due >= day || t.due < today());
  open(`Planlæg ${when(day)}`, list.length ? `<p class="muted">Hvilken opgave vil du arbejde på?</p><div class="list">${list.map(t => `<div class="line task" style="--c:${color(subject(t.subject))}"><button type="button" class="row" data-act="plan-task" data-id="${esc(t.id)}" data-day="${day}"><span>${esc(t.title)}<small>${chip(subject(t.subject))} til ${when(t.due)}${t.plan.length ? ` · planlagt ${count(t.plan.length, 'gang', 'gange')}` : ''}</small></span></button></div>`).join('')}</div>`
    : `<p>Du har ingen opgaver, der kan laves den dag.</p><button type="button" class="btn" data-act="new" data-day="${day}">Ny opgave</button>`);
}
function showTask(t) {
  const f = subject(t.subject);
  const links = esc(t.note).replace(/https?:\/\/[^\s&]+(?:&#38;[^\s&]+)*/g, u => `<a href="${u}" target="_blank" rel="noopener" style="color:var(--accent)">${u}</a>`);
  open(t.title, `<p>${chip(f)} ${t.type}</p>
    <p>Skal være klar ${when(t.due)}${t.min ? `<br>Tager ca. ${time(t.min)}` : ''}${t.done ? `<br>Klaret ${when(t.done)}` : ''}</p>
    ${t.note ? `<h3>Noter</h3><p class="note">${links}</p>` : ''}
    ${t.plan.length ? `<h3>I kalenderen</h3><div class="list" style="margin-top:6px">${[...t.plan].sort(byTime).map(p => `<div class="line"><button type="button" class="row" data-act="slot" data-id="${esc(t.id)}" data-plan="${esc(p.id)}"><span>${nice(p.d)}</span><span class="num">${span(p) || (p.min ? time(p.min) : 'Hele dagen')}</span></button></div>`).join('')}</div>` : ''}
    <button type="button" class="btn" data-act="tick" data-id="${esc(t.id)}">${t.done ? 'Ikke klaret alligevel' : 'Klaret'}</button>${t.done ? '' : `<button type="button" class="btn alt" data-act="plan-task" data-id="${esc(t.id)}">Planlæg i kalenderen</button>`}<button type="button" class="btn alt" data-act="edit" data-id="${esc(t.id)}">Ret opgave</button>`);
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
  cal: b => {
    const n = +b.dataset.n;
    if (calSeg === 'week') week = addDays(week, n * 7);
    else { const d = toDate(sel), m = iso(new Date(d.getFullYear(), d.getMonth() + n, 1)); sel = m.slice(0, 7) === today().slice(0, 7) ? today() : m; }
    render();
  },
  'cal-now': () => { week = monday(today()); sel = today(); render(); },
  'cal-seg': b => {
    if (b.dataset.v === calSeg) return;
    const old = calSeg; calSeg = b.dataset.v;
    if (calSeg === 'week') week = monday(sel); else if (old === 'week' && monday(sel) !== week) sel = week;
    render();
  },
  day: b => { sel = b.dataset.day; render(); $(`[data-act=day][data-day="${sel}"]`)?.focus({ preventScroll: true }); },
  'send-all': () => sendToCalendar(unsent()),
  timer: () => timerSheet(),
  'timer-start': b => { const n = +b.dataset.n; startTimer(Math.abs(n), n < 0 ? 'Pause' : 'Timer'); },
  'timer-block': b => { const x = blockAt(b.dataset.k); startTimer(Math.max(1, Math.ceil(x.start + x.min - nowMin())), x.title, x.k); },
  'timer-pause': () => { const c = S.timer; readySound(); if (c.end === null) { c.end = Date.now() + c.left; c.left = null; } else { c.left = timeLeft(); c.end = null; } save(); keepAwake(); timerSheet(); },
  'timer-add': b => {
    const c = S.timer, n = +b.dataset.n * 6e4, over = !timeLeft(), x = timerBlock(); readySound();
    if (c.end === null) c.left += n; else c.end = Math.max(c.end, Date.now()) + n;
    c.total = over ? n : c.total + n; c.rang = false;
    // Blokken i tidsplanen bliver lige så meget længere, så det næste rykker med.
    if (x && !x.done) { const min = Math.max(x.min, Math.ceil(nowMin() + timeLeft() / 6e4 - x.start)); if (x.step) partOf(x).min = min; else x.plan.min = min; }
    save(); if (tab === 'today') render(); keepAwake(); timerSheet();
  },
  'timer-stop': stopTimer,
  'timer-done': () => { const x = timerBlock(); stopTimer(); if (x && !x.done) tickBlock(x); },
  block: b => blockForm(blockAt(b.dataset.k)),
  'block-tick': b => { const x = blockAt(b.dataset.k); if (!x.done && S.timer?.k === x.k) stopTimer(); tickBlock(x); },
  more: b => { const x = blockAt(b.dataset.k); if (x.step) partOf(x).min = x.min + 15; else x.plan.min = x.min + 15; commit('15 minutter mere'); },
  'start-now': startNow,
  'start-form': b => startForm(b.dataset.day),
  hours: hoursForm,
  'show-day': b => { sel = b.dataset.day; calSeg = 'month'; go('week'); $('.month + h2')?.scrollIntoView(); },
  'show-plan': () => { calSeg = 'plan'; go('week'); },
  'paste-plan': () => open('Indsæt plan', `<label>Din plan<textarea name="plan" style="min-height:220px" placeholder="Uge 1: 4.-10. januar&#10;[ ] Man 4: Dansk emne 1"></textarea></label><p class="muted">Hvert punkt skal stå på sin egen linje og starte med [ ]. Det, du allerede har i planen, bliver liggende.</p><button class="btn">Læg ind</button>`,
    fd => { const n = addPlan(text(fd, 'plan', 'Planen')); return n ? `${count(n, 'punkt', 'punkter')} er lagt ind` : 'Punkterne var der allerede'; }),
  'new-test': () => taskForm(null, null, null, TYPES[2]),
  'new-step': b => stepForm(null, b.dataset.day),
  'move-day': b => moveDayForm(b.dataset.day),
  nudge: b => { const p = S.exam.steps.find(p => p.id === b.dataset.id), d = addDays(p.d, +b.dataset.n); close(); moveSteps([p], () => d, `Flyttet til ${when(d)}`); },
  missed: () => {
    const list = missedSteps();
    open('Det, du ikke nåede', `<div class="list">${list.map(p => `<div class="line"><div class="row"><span><small class="at">${nice(p.d)}</small>${esc(p.text)}</span></div></div>`).join('')}</div>
      <p class="muted" style="margin-top:12px">Fordel lægger punkterne på de dage i den næste uge, hvor du har mindst.</p>
      <button type="button" class="btn" data-act="missed-move" data-v="spread">Fordel på den næste uge</button><button type="button" class="btn alt" data-act="missed-move" data-v="today">Flyt ${list.length === 1 ? 'det' : 'alle'} til i dag</button>`);
  },
  'missed-move': b => { const list = missedSteps(), spread = b.dataset.v === 'spread'; close(); moveSteps(list, () => spread ? calmDay() : today(), `${count(list.length, 'punkt', 'punkter')} er flyttet`); },
  step: b => stepForm(S.exam.steps.find(p => p.id === b.dataset.id)),
  'step-tick': b => { const p = S.exam.steps.find(p => p.id === b.dataset.id); 
    // Tiderne fastholdes, så dagens tidsplan viser, hvornår det blev lavet.
    const list = dayBlocks(p.d).filter(b => b.step === p); p.done = !p.done;
    for (const b of list) { const x = partOf(b); if (p.done) { if (!x.at) Object.assign(x, { at: toAt(b.start), min: b.min, auto: true }); } else { x.done = false; if (x.auto) Object.assign(x, { at: null, min: null, auto: false }); } }
    commit();
  },
  'del-step': b => {
    const p = S.exam.steps.find(p => p.id === b.dataset.id); S.exam.steps = S.exam.steps.filter(o => o !== p); close();
    commit('Punktet er slettet', () => { S.exam?.steps.push(p); commit(); });
  },
  level: b => { const [i, j] = b.dataset.at.split(':'), e = S.exam.topics[i].list[j]; e.level = e.level === b.dataset.v ? null : b.dataset.v; commit(); $(`[data-at="${i}:${j}"][data-v="${b.dataset.v}"]`).focus({ preventScroll: true }); },
  'new-topic': b => { const i = +b.dataset.n, l = S.exam.topics[i].list; l.push({ name: '', level: null }); commit(); $(`input[data-topic="${i}:${l.length - 1}"]`).focus(); },
  'del-plan': () => { if (confirm('Slet hele lektieplanen med noter og emner?')) { const x = S.exam; S.exam = null; commit('Planen er slettet', () => { S.exam = x; commit(); }); } },
  pick: b => pickTask(b.dataset.day),
  'plan-task': b => planForm(task(b.dataset.id), null, b.dataset.day),
  slot: b => { const t = task(b.dataset.id); planForm(t, t.plan.find(p => p.id === b.dataset.plan)); },
  'del-slot': b => {
    const id = b.dataset.id, t = task(id), p = t.plan.find(p => p.id === b.dataset.plan);
    t.plan = t.plan.filter(o => o !== p); close();
    commit('Fjernet fra kalenderen', () => { const x = task(id); if (x) { x.plan.push(p); commit(); } });
  },
  'show-week': b => { week = b.dataset.day; calSeg = 'week'; go('week'); },
  seg: b => { seg = b.dataset.v; render(); },
  new: b => taskForm(null, b.dataset.day, b.dataset.subject),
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
  'new-subject': () => subjectForm(), 'edit-subject': b => subjectForm(subject(b.dataset.id)),
  subject: b => { subj = b.dataset.id; subTab = 'tasks'; render(); scrollTo(0, 0); },
  'all-subjects': () => go('subjects'),
  'sub-tab': b => { subTab = b.dataset.v; render(); },
  reveal: b => {
    const k = b.dataset.key, on = !shown.has(k);
    on ? shown.add(k) : shown.delete(k);
    b.setAttribute('aria-expanded', on); $('#' + b.getAttribute('aria-controls')).hidden = !on;
  },
  'new-note': b => {
    const n = { id: uid(), topic: b.dataset.topic, title: '', text: '' };
    S.extra.push(n); S.noted ||= today(); commit();
    $(`[data-extra="${n.id}"] input`).focus();
  },
  'del-note': b => {
    const i = S.extra.findIndex(n => n.id === b.dataset.id), [n] = S.extra.splice(i, 1);
    commit('Noten er slettet', () => { S.extra.splice(i, 0, n); commit(); });
  },
  'del-subject': b => {
    const id = b.dataset.id, n = S.tasks.filter(t => t.subject === id).length;
    if (!confirm(n ? `Slet faget? ${count(n, 'opgave', 'opgaver')} bliver stående uden fag.` : 'Slet faget?')) return;
    S.subjects = S.subjects.filter(f => f.id !== id); for (const t of S.tasks) if (t.subject === id) t.subject = null;
    close(); commit();
  },
  export: async () => {
    const file = new File([JSON.stringify({ ...S, lastBackup: today() })], `lektieapp-${today()}.json`, { type: 'application/json' });
    if (await shareFile(file)) { S.lastBackup = today(); commit(); }
  },
  snooze: () => { S.snooze = today(); commit(); },
  import: () => $('#file').click(),
};
function go(t) { tab = t; subj = null; render(); scrollTo(0, 0); }

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act]');
  if (b) return acts[b.dataset.act]?.(b);
  const t = ev.target.closest('#tabs button');
  if (t) go(t.dataset.tab);
  else if (ev.target === sheet) close();
});
// Noter gemmes ved hvert tastetryk, uden at siden tegnes igen, så tastaturet bliver oppe.
document.addEventListener('input', ev => {
  const el = ev.target, q = el.dataset.note, own = el.closest('[data-extra]'), { week: w, topic: tp } = el.dataset;
  if (!q && !own && !w && !tp) return;
  if (q) {
    if (el.value) S.notes[q] = el.value; else delete S.notes[q];
    $('.has', el.closest('details')).hidden = !el.value.trim();
  } else if (w) S.exam.notes[w] = el.value;
  else if (tp) { const [i, j] = tp.split(':'); S.exam.topics[i].list[j].name = el.value; }
  else S.extra.find(n => n.id === own.dataset.extra)[el.dataset.field] = el.value;
  S.noted ||= today();
  const status = $('[role=status]', el.closest('.card'));
  status.textContent = save() ? 'Gemt' : 'Ikke gemt';
  if (el.tagName === 'TEXTAREA') grow(el);
});
document.addEventListener('toggle', ev => {
  const q = ev.target.dataset?.q; if (!q) return;
  ev.target.open ? shown.add(q) : shown.delete(q);
  const t = $('textarea', ev.target); if (t) grow(t);
}, true);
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
      if (confirm('Erstat alt i appen med kopien?')) { S = upgrade(d); blocked = false; commit('Kopien er hentet ind.'); drawTimer(); keepAwake(); }
    } catch { toast('Filen er ikke en kopi fra Lektieapp.'); }
    ev.target.value = '';
  }
});
document.addEventListener('submit', ev => {
  ev.preventDefault();
  if (ev.target.id !== 'sheet-form' || !onSubmit) return;
  const err = $('#sheet-error');
  try { const message = onSubmit(new FormData(ev.target, ev.submitter)); close(); commit(message); const f = after; after = null; f?.(); }
  catch (e) { if (!(e instanceof Bad)) throw e; err.textContent = e.message; err.scrollIntoView({ block: 'nearest' }); }
});
// Når appen åbnes igen næste dag, skal den vise den nye dag.
setInterval(() => { newDay(); tickLive(); }, 5000);
setInterval(tickTimer, 250);
document.addEventListener('visibilitychange', () => { newDay(); tickLive(); tickTimer(); keepAwake(); });
// Efter en genindlæsning skal lyden gøres klar igen ved første tryk.
document.addEventListener('pointerup', () => { if (S.timer && !S.timer.rang) { readySound(); keepAwake(); } });
function newDay() {
  if (document.hidden || today() === lastToday) return;
  if (sel === lastToday) sel = today();
  if (week === monday(lastToday)) week = monday(today());
  lastToday = today(); if (!sheet.open) render();
}

// Har brugeren selv en plan, eller har de slettet den, bliver den ikke lagt ind igen.
if (!blocked && S.seeded !== START_PLAN.id) { if (!S.exam) addPlan(START_PLAN.text); S.seeded = START_PLAN.id; save(); }
render(); drawTimer(); keepAwake();
if (blocked) toast('Dine gemte data kan ikke læses. Hent en kopi ind under Overblik.');
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
