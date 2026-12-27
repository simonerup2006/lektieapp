'use strict';
const KEY = 'lektieapp.v1';
const TYPES = ['Lektie', 'Aflevering', 'Prøve'];
const DAYS = ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn'];
const COLORS = [['Rød', '#c4453c'], ['Blå', '#3565d8'], ['Grøn', '#2c8550'], ['Orange', '#a86200'], ['Lilla', '#8450c4'], ['Turkis', '#14808a'], ['Pink', '#c03f84'], ['Grå', '#66727e']];
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const nf = (n, d = 0) => (Number(n) || 0).toLocaleString('da-DK', { maximumFractionDigits: d });
const count = (n, one, many) => `${nf(n)} ${n === 1 ? one : many}`;
const clock = s => s.replace(':', '.');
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
const fresh = () => ({ v: 1, subjects: structuredClone(START_SUBJECTS), tasks: [], notes: {}, extra: [], noted: null, lastBackup: null, snooze: null });
const valid = s => !!s && s.v === 1 && Array.isArray(s.subjects) && Array.isArray(s.tasks)
  && s.subjects.every(f => f && f.id && typeof f.name === 'string') && s.tasks.every(t => t && t.id && typeof t.title === 'string' && isDate(t.due));
/** Tilføjer felter, som ældre data og kopier mangler. */
function upgrade(s) {
  for (const f of s.subjects) { f.color = COLORS[f.color] ? Number(f.color) : 7; f.days = Array.isArray(f.days) ? f.days.filter(d => DAYS[d]) : []; }
  for (const t of s.tasks) {
    if (!s.subjects.some(f => f.id === t.subject)) t.subject = null;
    if (!TYPES.includes(t.type)) t.type = TYPES[0];
    // Første version havde kun én dag (work). Nu kan en opgave have flere planlagte tider.
    if (!Array.isArray(t.plan)) t.plan = isDate(t.work) ? [{ d: t.work }] : [];
    delete t.work;
    t.plan = t.plan.filter(p => p && isDate(p.d)).map(p => ({ id: String(p.id || uid()), d: p.d, at: isTime(p.at) ? p.at : null, min: Number(p.min) > 0 ? Number(p.min) : null, sent: !!p.sent }));
    if (!isDate(t.done)) t.done = null;
    if (!isDate(t.made)) t.made = t.done || today();
    t.min = Number(t.min) > 0 ? Number(t.min) : null; t.note = String(t.note ?? '');
  }
  // Historie og Samfundsfag var med fra start i første version. De fjernes, hvis de ikke bruges.
  s.subjects = s.subjects.filter(f => !['historie', 'samfundsfag'].includes(f.id) || s.tasks.some(t => t.subject === f.id));
  // notes: svar på emnernes spørgsmål. extra: brugerens egne noter. noted: dagen, den første note blev skrevet.
  s.notes = s.notes && typeof s.notes === 'object' && !Array.isArray(s.notes) ? Object.fromEntries(Object.entries(s.notes).filter(([, v]) => typeof v === 'string')) : {};
  s.extra = (Array.isArray(s.extra) ? s.extra : []).filter(n => n && n.id && n.topic).map(n => ({ id: String(n.id), topic: String(n.topic), title: String(n.title ?? ''), text: String(n.text ?? '') }));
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
const nextPlan = t => t.plan.filter(p => p.d >= today()).sort(byTime)[0];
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
  const rest = late.length + todo.length, all = rest + done.length, min = minutes([...late, ...todo]);
  return `<div class="head"><h1>I dag</h1><span class="muted">${nice(now)}</span></div>
    ${backupDue() ? `<section class="card"><h3>Tid til en kopi</h3><p class="muted" style="margin-top:4px">${S.lastBackup ? `Det er ${between(S.lastBackup, now)} dage siden, du sidst gemte en.` : 'Du har ikke gemt en kopi endnu.'} Vælg Arkivér i Filer og derefter iCloud Drive.</p>
      <div class="two"><button class="btn" data-act="export">Gem en kopi</button><button class="btn alt" style="margin:0" data-act="snooze">I morgen</button></div></section>` : ''}
    <section class="hero"><div class="ring" style="--p:${all ? done.length / all * 100 : 0}"><span>${all ? `${done.length}/${all}` : '✓'}</span></div>
      <div><strong>${!S.tasks.length ? 'Klar til første lektie' : rest ? `${count(rest, 'opgave', 'opgaver')} tilbage` : all ? 'Færdig for i dag' : 'Fri i dag'}</strong><p>${rest ? min ? `Det tager ca. ${time(min)}` : 'Tag dem én ad gangen' : soon.length ? `Næste skal være klar ${when(soon[0].due)}` : S.tasks.length ? 'Der er ikke noget de næste 7 dage' : 'Skriv den ind med knappen herunder'}</p></div></section>
    <button class="btn" data-act="new">Ny opgave</button>
    ${block('Over tiden', late)}
    ${block('Lav i dag', todo, S.tasks.length ? 'Du har ikke noget, der skal laves i dag.' : 'Intet endnu. Tryk på Ny opgave for at skrive din første lektie ind.')}
    ${block('De næste 7 dage', soon)}
    ${block('Klaret i dag', done)}`;
}

/** En dags indhold: fag, planlagte tider og det, der skal være klar. */
function dayList(d) {
  const due = S.tasks.filter(t => t.due === d).sort((a, b) => !!a.done - !!b.done || byDue(a, b)), lessons = byName().filter(f => f.days.includes(weekday(d)));
  const plans = plansOn(d), can = d >= today();
  return `${lessons.length ? `<p class="lessons">${lessons.map(chip).join(' ')}</p>` : ''}
    ${plans.length ? `<div class="list">${plans.map(({ t, p }) => `<div class="line slot ${t.done ? 'done' : ''}" style="--c:${color(subject(t.subject))}"><button class="row" data-act="slot" data-id="${esc(t.id)}" data-plan="${esc(p.id)}"><span><small class="at">${span(p) || `Hele dagen${p.min ? ` · ${time(p.min)}` : ''}`}</small><span class="label">${esc(t.title)}</span><small>${chip(subject(t.subject))} til ${when(t.due)}</small></span></button></div>`).join('')}</div>` : ''}
    ${due.length ? `<p class="cap">Skal være klar</p><div class="list">${due.map(line).join('')}</div>` : ''}
    ${plans.length || due.length ? '' : '<p class="muted">Ingen lektier denne dag.</p>'}
    <div class="acts">${can ? `<button class="btn" data-act="pick" data-day="${d}">Planlæg lektie</button>` : ''}<button class="btn alt" data-act="new" data-day="${d}">Ny opgave</button></div>`;
}
function monthGrid() {
  const first = sel.slice(0, 8) + '01', start = monday(first), y = toDate(first), last = iso(new Date(y.getFullYear(), y.getMonth() + 1, 0));
  const n = Math.ceil((between(start, last) + 1) / 7) * 7;
  return `<div class="month card"><div class="cols" aria-hidden="true">${DAYS.map(x => `<small>${x}</small>`).join('')}</div><div class="cols">${Array.from({ length: n }, (_, i) => {
    const d = addDays(start, i), due = S.tasks.filter(t => t.due === d && !t.done), plans = plansOn(d).filter(x => !x.t.done);
    const marks = [...due.map(t => ['due', t]), ...plans.map(x => ['', x.t])];
    return `<button data-act="day" data-day="${d}" class="${d.slice(0, 7) === first.slice(0, 7) ? '' : 'out'} ${d === today() ? 'now' : ''}" aria-pressed="${d === sel}" aria-label="${nice(d)}${due.length ? `, ${due.length} skal være klar` : ''}${plans.length ? `, ${plans.length} planlagt` : ''}"><b>${toDate(d).getDate()}</b><span>${marks.slice(0, 3).map(([c, t]) => `<i class="${c}" style="--c:${color(subject(t.subject))}"></i>`).join('')}${marks.length > 3 ? '+' : ''}</span></button>`;
  }).join('')}</div><p class="legend"><i class="due"></i> Skal være klar <i></i> Planlagt arbejde</p></div>`;
}
function viewCalendar() {
  const n = unsent().length;
  const o = { day: 'numeric', month: 'short' }, m = calSeg === 'month', here = m ? sel === today() : week === monday(today());
  return `<div class="head"><h1>${m ? nice(sel, { month: 'long', year: 'numeric' }) : `Uge ${weekNo(week)}<small class="sub">${nice(week, o)} – ${nice(addDays(week, 6), o)}</small>`}</h1><div>
      ${here ? '' : '<button class="quiet" data-act="cal-now">I dag</button>'}
      <button class="arrow" data-act="cal" data-n="-1" aria-label="${m ? 'Forrige måned' : 'Forrige uge'}">‹</button>
      <button class="arrow" data-act="cal" data-n="1" aria-label="${m ? 'Næste måned' : 'Næste uge'}">›</button></div></div>
    <div class="seg"><button data-act="cal-seg" data-v="month" aria-pressed="${m}">Måned</button><button data-act="cal-seg" data-v="week" aria-pressed="${!m}">Uge</button></div>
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
function taskForm(t, day, sub) {
  const n = t || { due: day || nextLesson(subject(sub)) || addDays(today(), 1), subject: sub, type: TYPES[0] };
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
const unsent = () => S.tasks.filter(t => !t.done).flatMap(t => t.plan.filter(p => !p.sent && p.d >= today()).map(p => ({ t, p })));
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
    calSeg = b.dataset.v;
    if (calSeg === 'week') week = monday(sel); else if (monday(sel) !== week) sel = week;
    render();
  },
  day: b => { sel = b.dataset.day; render(); $(`[data-act=day][data-day="${sel}"]`)?.focus({ preventScroll: true }); },
  'send-all': () => sendToCalendar(unsent()),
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
  const el = ev.target, q = el.dataset.note, own = el.closest('[data-extra]');
  if (!q && !own) return;
  if (q) {
    if (el.value) S.notes[q] = el.value; else delete S.notes[q];
    $('.has', el.closest('details')).hidden = !el.value.trim();
  } else S.extra.find(n => n.id === own.dataset.extra)[el.dataset.field] = el.value;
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
      if (confirm('Erstat alt i appen med kopien?')) { S = upgrade(d); blocked = false; commit('Kopien er hentet ind.'); }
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
document.addEventListener('visibilitychange', () => {
  if (document.hidden || today() === lastToday) return;
  if (sel === lastToday) sel = today();
  if (week === monday(lastToday)) week = monday(today());
  lastToday = today(); if (!sheet.open) render();
});

render();
if (blocked) toast('Dine gemte data kan ikke læses. Hent en kopi ind under Overblik.');
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
