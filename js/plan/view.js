// Lernplan-Bereich der Lern-App (Schritt 1): Tagesplan zum Abhaken, Kalender, Fortschritt, Tests.
// Funktioniert für jeden Plan aus registry.js. Ein Plan liefert getDay(), seinen Speicher (store),
// die Auswertung (logic) und ein paar Bausteine für die Ansicht (chips, testBanner, sections …).
import { today, addDays, weekday, longDate, MONTHS } from './dates.js';
import { icon, esc } from './ui.js';
import { listPlans, activePlan, setActivePlan, loadPlans, onAccessChange } from './registry.js';
import { initPlanSync, syncPlans } from './sync.js';
import { TEST_MODE } from './core.js';
import { S as KS } from '../store.js';
import { dailyCfg } from '../daily.js';
import { menu, toast } from '../ui.js';
import { findDeck } from './generic.js';
import { renderOwnEditor } from './own-view.js';
import { deleteOwn } from './own.js';
import { refreshOwnPlan } from './registry.js';

const CAT = {
  karten: { label: 'Karten', cls: 'cat-karten' },
  input: { label: 'Input', cls: 'cat-input' },
  video: { label: 'Video', cls: 'cat-input' },
  lesen: { label: 'Lesen', cls: 'cat-saetze' },
  sprechen: { label: 'Sprechen', cls: 'cat-sprechen' },
  ueben: { label: 'Üben', cls: 'cat-sprechen' },
  saetze: { label: 'Sätze', cls: 'cat-saetze' },
  orga: { label: 'Wichtig', cls: 'cat-orga' },
  test: { label: 'Test', cls: 'cat-test' },
};

let app = null;
let tabbar = () => '';
let rerender = () => {};
let calMonth = null; // 'JJJJ-MM'
let calPlan = null;
let ready = null;
let loaded = false;

/** Einmal beim Start: Pläne laden, Abgleich starten, Klicks im Lernplan-Bereich abfangen */
export function initPlan(appEl, { tabbar: tb, render }) {
  app = appEl;
  tabbar = tb;
  rerender = render;
  ready = loadPlans().then((plans) => {
    loaded = true;
    initPlanSync(plans, () => isPlanRoute() && rerender());
    return plans;
  });
  // An-/Abmeldung oder anderes Konto: sichtbare Pläne neu zeichnen und eigene abgleichen
  onAccessChange(() => {
    if (!loaded) return;
    if (isPlanRoute() || /^#\/settings\b/.test(location.hash)) rerender();
    syncPlans().catch((e) => console.warn('Lernplan-Abgleich fehlgeschlagen', e));
  });
  app.addEventListener('click', onClick);
  app.addEventListener('change', onChange);
  return ready;
}
export const planReady = () => ready;
const isPlanRoute = () => /^#\/(plan|fortschritt)\b/.test(location.hash) || location.hash === '' || location.hash === '#';

/** Konto ohne eigenen Plan (z. B. ein anderes Konto als Arons) */
function noPlanHtml() {
  return `<div class="card empty">
    <h2>Noch kein Lernplan</h2>
    <p class="muted">Lass dir von Claude einen persönlichen Lernplan für deine Karten schreiben und füge ihn hier ein. Dann erscheint er hier zum Abhaken.</p>
    <p><a class="btn primary" href="#/plan/neu">Lernplan mit Claude erstellen</a></p>
    <p><a class="btn ghost" href="#/">Zu den Karten</a></p>
  </div>`;
}

// ---------- Router für #/plan/… ----------
export function renderPlan(parts) {
  if (!loaded) {
    app.innerHTML = `<div class="lp"><div class="page"><div class="card empty">Lernplan wird geladen …</div></div></div>${tabbar('plan')}`;
    return;
  }
  if (parts[1] === 'neu') {
    renderOwnEditor(app, parts[2] ? decodeURIComponent(parts[2]) : null, { tabbar: tabbar('plan') });
    return;
  }
  const plan = activePlan();
  if (!plan) {
    app.innerHTML = `<div class="lp"><div class="page">${noPlanHtml()}</div></div>${tabbar('plan')}`;
    return;
  }
  const [, sub, arg] = parts; // ['plan', sub, arg]
  const t = today();
  if (sub === 'test') {
    plan.renderTest(app, arg, { tabbar: tabbar('plan') });
    return;
  }
  let html;
  if (sub === 'tag' && /^\d{4}-\d{2}-\d{2}$/.test(arg)) html = viewDay(plan, arg, arg === t);
  else if (sub === 'kalender') html = viewCalendar(plan, t);
  else html = viewDay(plan, t, true);
  app.innerHTML = `<div class="lp">${html}</div>${tabbar('plan')}`;
}

function planSwitch(plan) {
  return `<button class="plan-switch" data-action="pick-plan">${esc(plan.name)}${icon.swap}</button>`;
}

// ---------- Tagesansicht ----------
function viewDay(plan, date, isToday) {
  const { day, tasks } = plan.logic.dayTasks(date);
  const ps = plan.store.S;
  const ds = ps.days[date] ?? {};
  const t = today();
  const required = tasks.filter((x) => !x.optional);
  const doneMin = required.filter((x) => x.done).reduce((s, x) => s + x.min, 0);
  const totalMin = required.reduce((s, x) => s + x.min, 0);
  const doneCount = required.filter((x) => x.done).length;
  const pct = totalMin ? Math.round((doneMin / totalMin) * 100) : required.length ? Math.round((doneCount / required.length) * 100) : 0;
  const stats = plan.logic.streakStats(t);

  const head = `
    <header class="day-head">
      ${isToday ? '' : `<a class="icon-btn" href="#/plan/kalender" aria-label="Zurück">${icon.back}</a>`}
      <div class="day-title">
        <p class="eyebrow">${planSwitch(plan)}<span>${isToday ? 'Heute' : esc(plan.eyebrow(date, day))}</span></p>
        <h1>${esc(longDate(date))}</h1>
      </div>
      <a class="icon-btn" href="#/plan/kalender" aria-label="Kalender">${icon.calendar}</a>
      <div class="streak ${stats.current ? 'on' : ''}" title="Tage am Stück">${icon.flame}<b>${stats.current}</b></div>
    </header>`;

  if (date < plan.start) return `<div class="page">${head}<div class="card empty">${plan.beforeText()}</div></div>`;
  if (date > plan.end) return `<div class="page">${head}<div class="card empty">${plan.afterText()}</div></div>`;

  const morningHtml = day.morning ? sectionMorning(plan, date, day, tasks) : '';
  const evening = tasks.filter((x) => x.id.includes(':e:'));
  const eveningHtml = evening.length ? `
    <section>
      <div class="sec-head">${day.morning ? icon.moon : icon.today}<h2>${esc(plan.eveningLabel(date))}</h2><span class="muted">${minutes(evening.filter((x) => !x.optional))}</span></div>
      <div class="tasks">${evening.map((x) => taskRow(plan, date, x)).join('')}</div>
    </section>` : (day.morning ? '' : '<div class="card empty">Heute stehen keine Aufgaben im Plan.</div>');

  const notes = day.notes.length ? `<div class="notes">${day.notes.map((n) => `<p>${esc(n)}</p>`).join('')}</div>` : '';
  const ms = plan.milestones.find((m) => m.date === date);
  const msHtml = ms ? `<div class="card milestone">${icon.trophy}<div><b>Meilenstein heute</b><ul>${ms.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul><a href="#/fortschritt">Abhaken unter Fortschritt</a></div></div>` : '';

  return `
    <div class="page">
      ${head}
      <p class="phase">${esc(day.phase.name)}</p>
      <div class="chips">${plan.chips(date, day, t)}</div>
      <div class="progress-card card">
        <div class="ring" style="--p:${pct}"><span>${pct}%</span></div>
        <div>
          <b>${totalMin ? `${doneMin} von ${totalMin} Min.` : `${doneCount} von ${required.length} Aufgaben`}</b>
          <p class="muted small">${totalMin ? `${doneCount} von ${required.length} Aufgaben erledigt` : 'erledigt'}${ds.minimal ? ' · Mindestversion' : ''}</p>
        </div>
      </div>
      ${plan.testBanner(date)}
      ${msHtml}
      ${notes}
      ${morningHtml}
      ${eveningHtml}
      ${plan.sections(date, { agentStatus })}
      ${plan.hasMinimal ? `<div class="minimal ${ds.minimal ? 'on' : ''}">
        <button class="btn ${ds.minimal ? 'primary' : 'ghost'}" data-action="minimal" data-date="${date}">${ds.minimal ? icon.check + ' Mindestversion gewählt' : 'Schlechter Tag? Mindestversion'}</button>
        <p class="muted small">${esc(plan.minimalText)}</p>
      </div>` : ''}
    </div>`;
}

const minutes = (tasks) => {
  const m = tasks.reduce((s, t) => s + t.min, 0);
  return m ? `${m} Min.` : '';
};

function sectionMorning(plan, date, day, tasks) {
  const variant = plan.morningVariant(date);
  const keys = Object.keys(day.morning);
  const list = tasks.filter((t) => t.id.includes(':m-'));
  const switcher = keys.length > 1
    ? `<div class="seg">${keys.map((k) => `<button class="${k === variant ? 'active' : ''}" data-action="variant" data-date="${date}" data-v="${k}">${k === 'bus' ? icon.bus + 'Bus' : icon.walk + 'Laufen'}</button>`).join('')}</div>`
    : '';
  return `
    <section>
      <div class="sec-head">${icon.sun}<h2>Morgens</h2><span class="muted">${minutes(list)}</span>${switcher}</div>
      <div class="tasks">${list.map((t) => taskRow(plan, date, t)).join('')}</div>
    </section>`;
}

/** Sprung in den Karten-Bereich, passend zur Aufgabe (Tagesplan, Abendrunde, Vorlesen, Deck) */
function inAppLink(t) {
  if (t.href && /^#\//.test(t.href)) return t.href;
  if (t.deck) {
    const d = findDeck(t.deck);
    return d ? `#/${d.type === 'deck' ? 'study' : 'folder'}/${d.id}` : null;
  }
  if (/vorlesen/i.test(t.text) || /vorlesen/i.test(t.detail ?? '')) return '#/vorlesen';
  if (/^Abendrunde/.test(t.text)) return '#/recap';
  if (t.cat === 'karten') {
    const cfg = dailyCfg();
    return cfg?.enabled && KS.nodes[cfg.folderId] ? `#/folder/${cfg.folderId}` : '#/';
  }
  return null;
}

function taskRow(plan, date, t) {
  const c = CAT[t.cat] ?? CAT.orga;
  const meta = [t.min ? `${t.min} Min.` : '', c.label, t.optional ? 'optional' : ''].filter(Boolean).join(' · ');
  const inApp = inAppLink(t);
  const ext = t.link ?? t.video ?? null;
  const isYt = ext && /youtube\.com|youtu\.be/.test(ext);
  let right = '';
  if (t.isTest) right = `<a class="mini-btn" href="${plan.testHref(t, date)}">Start</a>`;
  else {
    if (inApp && t.button) right += `<a class="mini-btn" href="${esc(inApp)}">${esc(t.button)}</a>`;
    else if (inApp) right += `<a class="icon-btn small accent" href="${esc(inApp)}" aria-label="In der App öffnen">${t.cat === 'karten' || t.deck ? icon.cards : icon.play}</a>`;
    if (ext) right += `<a class="icon-btn small ${isYt ? 'yt' : ''}" href="${esc(ext)}" target="_blank" rel="noopener" aria-label="${isYt ? 'Auf YouTube öffnen' : 'Öffnen'}">${isYt ? icon.play : icon.link}</a>`;
  }
  return `
    <div class="task ${t.done ? 'done' : ''} ${c.cls}">
      <button class="check" data-action="toggle" data-date="${date}" data-id="${t.id}" aria-label="Erledigt">${icon.check}</button>
      <div class="task-main" data-action="toggle" data-date="${date}" data-id="${t.id}">
        <span class="task-text">${esc(t.text)}</span>
        <span class="task-meta"><i class="dot"></i>${esc(meta)}</span>
        ${t.detail ? `<span class="task-detail">${esc(t.detail)}</span>` : ''}
      </div>
      ${right ? `<div class="task-links">${right}</div>` : ''}
    </div>`;
}

/** Was der Tagesplan-Agent im Karten-Bereich heute bereitgestellt hat */
function agentStatus(date, planned) {
  const a = dailyCfg();
  const link = a?.enabled && KS.nodes[a.folderId] ? `#/folder/${a.folderId}` : null;
  if (!a) {
    if (date !== today()) return '';
    return `<p class="agent-note muted small">Der Tagesplan-Agent ist noch nicht eingerichtet (Einstellungen › Tagesplan-Agent).</p>`;
  }
  const r = a.lastResult;
  if (!a.enabled) return `<p class="agent-note muted small">Der Tagesplan-Agent ist ausgeschaltet (Einstellungen › Tagesplan-Agent).</p>`;
  if (r?.day === date) {
    const extra = [r.backlog ? `${r.backlog} noch im Rückstand` : '', r.unmatched ? `${r.unmatched} Karten nicht gefunden` : ''].filter(Boolean).join(' · ');
    return `<a class="agent-note ok" ${link ? `href="${link}"` : ''}>${icon.check}<div><b>${r.added} Karten liegen im Deck „Lernen“</b><span>${r.fromPlan ?? r.added} laut Plan${r.catchUp ? `, ${r.catchUp} nachgeholt` : ''}${r.active ? `, dazu ${r.active} aktiv (Deutsch → Koreanisch)` : ''}${extra ? ' · ' + extra : ''}</span></div>${link ? icon.chevRight : ''}</a>`;
  }
  if (date === today()) return `<p class="agent-note muted small">Noch nicht bereitgestellt: Der Agent legt ${planned ? `die ${planned} Karten` : 'die Karten'} nach dem ersten Abgleich ins Deck „Lernen“.</p>`;
  return '';
}

// ---------- Kalender ----------
function viewCalendar(plan, t) {
  if (!calMonth || calPlan !== plan.id) {
    calMonth = plan.calendarStart(t).slice(0, 7);
    calPlan = plan.id;
  }
  const [y, m] = calMonth.split('-').map(Number);
  const first = `${calMonth}-01`;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = weekday(first);
  const stats = plan.logic.streakStats(t);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span class="cal-cell blank"></span>');
  for (let i = 1; i <= daysInMonth; i++) {
    const d = `${calMonth}-${String(i).padStart(2, '0')}`;
    const st = d > t ? 'future' : plan.logic.dayStatus(d);
    const day = plan.getDay(d);
    cells.push(`<a class="cal-cell st-${st} ${d === t ? 'today' : ''} ${day.inPlan ? '' : 'outside'}" href="#/plan/tag/${d}"><span>${i}</span><span class="mks">${plan.calendarMarks(d, day).join('')}</span></a>`);
  }
  const prev = addDays(first, -1).slice(0, 7);
  const next = addDays(`${calMonth}-${daysInMonth}`, 1).slice(0, 7);
  return `
    <div class="page">
      <header class="day-head">
        <a class="icon-btn" href="#/plan" aria-label="Zurück">${icon.back}</a>
        <div class="day-title"><p class="eyebrow">${planSwitch(plan)}</p><h1>Kalender</h1></div>
      </header>
      <div class="stat-row">
        <div class="stat card"><b class="orange">${icon.flame}${stats.current}</b><span>Serie</span></div>
        <div class="stat card"><b>${stats.longest}</b><span>Längste Serie</span></div>
        <div class="stat card"><b>${stats.total}</b><span>Lerntage</span></div>
      </div>
      <div class="card cal">
        <div class="cal-nav">
          <button class="icon-btn" data-action="month" data-m="${prev}" aria-label="Vorheriger Monat">${icon.chevLeft}</button>
          <h2>${MONTHS[m - 1]} ${y}</h2>
          <button class="icon-btn" data-action="month" data-m="${next}" aria-label="Nächster Monat">${icon.chevRight}</button>
        </div>
        <div class="cal-grid">
          ${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((w) => `<span class="cal-wd">${w}</span>`).join('')}
          ${cells.join('')}
        </div>
        <div class="cal-legend">
          <span><i class="sw st-full"></i>alles erledigt</span>
          <span><i class="sw st-part"></i>teilweise</span>
          <span><i class="sw st-min"></i>Mindestversion</span>
          <span><i class="sw st-none"></i>nichts</span>
          ${plan.calendarLegend}
        </div>
      </div>
      <p class="muted small center">Tipp auf einen Tag zeigt seine Aufgaben. Du kannst auch nachträglich abhaken.</p>
    </div>`;
}

// ---------- Fortschritt (Plan-Teil) ----------
export function planProgressHtml() {
  if (!loaded) return '<p class="muted center">Lernplan wird geladen …</p>';
  const plan = activePlan();
  if (!plan) return `<div class="lp">${noPlanHtml()}</div>`;
  const t = today();
  const ps = plan.store.S;
  return `<div class="lp">
    <p class="eyebrow">${planSwitch(plan)}</p>
    ${plan.milestones.length ? `<section>
      <div class="sec-head"><h2>Meilensteine</h2></div>
      <div class="stack">
        ${plan.milestones.map((m) => {
          const done = ps.milestones[m.id]?.done;
          const due = m.date <= t;
          return `<div class="card ms-card ${done ? 'done' : ''}">
            <button class="check" data-action="milestone" data-id="${esc(m.id)}" aria-label="Erreicht">${icon.check}</button>
            <div><b>${esc(plan.milestoneLabel(m))}</b>${due && !done ? ' <span class="tag">fällig</span>' : ''}
            <ul>${m.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>
          </div>`;
        }).join('')}
      </div>
    </section>` : ''}
    ${plan.progress(t)}
  </div>`;
}

// ---------- Einstellungen (Abschnitt „Lernplan“) ----------
export function planSettingsHtml() {
  if (!loaded) return '';
  const plan = activePlan();
  const createRow = `<div class="set-row"><span>Eigener Plan<small>Claude schreibt dir einen Lernplan für deine Karten, du fügst ihn hier ein</small></span>
        <a class="btn ghost small-btn" href="#/plan/neu">Erstellen</a></div>`;
  if (!plan) return `
    <h3 class="section-label">Lernplan</h3>
    <div class="settings">${createRow}</div>`;
  const plans = listPlans();
  return `
    <h3 class="section-label">Lernplan</h3>
    <div class="settings">
      <label class="set-row"><span>Aktiver Plan<small>${plans.length > 1 ? 'Welcher Plan unter „Plan“ erscheint' : 'Dein Plan unter „Plan“'}</small></span>
        <select class="input" data-plan-active>${plans.map((p) => `<option value="${esc(p.id)}" ${p.id === plan.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      ${plan.settingsHtml()}
      ${plan.own ? `<div class="set-row"><span>Plan ändern<small>Mit Claude anpassen, abgehakte Tage bleiben erhalten</small></span>
        <span class="row-btns"><a class="btn ghost small-btn" href="#/plan/neu/${encodeURIComponent(plan.id)}">Ändern</a><button class="btn small-btn danger" data-plan-delete>Löschen</button></span></div>` : ''}
      ${createRow}
      <div class="set-row"><span>Sicherung des Plans<small>Abgehakte Tage, Tests und Meilensteine als Datei</small></span>
        <span class="row-btns"><button class="btn ghost small-btn" data-plan-export>Exportieren</button><label class="btn ghost small-btn">Importieren<input type="file" accept="application/json" data-plan-import hidden /></label></span></div>
    </div>`;
}

export function bindPlanSettings(root) {
  if (!loaded) return;
  const plan = activePlan();
  if (!plan) return;
  root.querySelector('[data-plan-delete]')?.addEventListener('click', () => {
    if (!window.confirm(`Den Plan „${plan.name}“ löschen? Er verschwindet auf allen deinen Geräten.`)) return;
    deleteOwn(plan.id);
    refreshOwnPlan(plan.id);
    toast('Plan gelöscht');
    rerender();
  });
  root.querySelector('[data-plan-active]')?.addEventListener('change', (e) => {
    setActivePlan(e.target.value);
    toast('Plan gewechselt');
    rerender();
  });
  root.querySelectorAll('[data-plan-setting]').forEach((el) =>
    el.addEventListener('change', () => {
      plan.store.updateSettings({ [el.dataset.planSetting]: el.value.trim() });
      toast('Gespeichert');
    }),
  );
  root.querySelectorAll('[data-plan-action]').forEach((el) =>
    el.addEventListener('click', () => plan.onAction?.(el.dataset.action, el).then((done) => done && rerender())),
  );
  root.querySelector('[data-plan-export]')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(plan.store.snapshot(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `lernplan-${plan.id}-${today()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
  root.querySelector('[data-plan-import]')?.addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then((txt) => {
      try {
        const data = JSON.parse(txt);
        if (!data.days || !data.settings) throw new Error();
        if (!window.confirm(`Den Stand von „${plan.name}“ durch die Datei ersetzen?`)) return;
        plan.store.replaceAll(data);
        toast('Stand importiert');
        rerender();
      } catch {
        toast('Die Datei ist keine gültige Sicherung.');
      }
    });
  });
}

// ---------- Ereignisse ----------
async function pickPlan() {
  const plans = listPlans();
  const cur = activePlan();
  if (!cur) return;
  const items = plans.map((p) => ({ label: `${p.id === cur.id ? '✓ ' : ''}${p.name}`, value: p.id }));
  items.push({ label: '+ Neuer Plan mit Claude', value: '__neu' });
  const v = await menu(items, 'Lernplan wählen');
  if (v === '__neu') location.hash = '#/plan/neu';
  else if (v && v !== cur.id) {
    setActivePlan(v);
    rerender();
  }
}

function onClick(e) {
  const el = e.target.closest('.lp [data-action]');
  if (!el) return;
  const plan = activePlan();
  if (!plan) return;
  const st = plan.store;
  const { action, date } = el.dataset;
  if (action === 'toggle') {
    const task = plan.logic.dayTasks(date).tasks.find((t) => t.id === el.dataset.id);
    if (task?.isTest && !task.done && !st.S.days[date]?.checked?.[task.id]) {
      location.hash = plan.testHref(task, date);
      return;
    }
    st.updateDay(date, (d) => {
      d.checked ??= {};
      if (d.checked[el.dataset.id]) delete d.checked[el.dataset.id];
      else d.checked[el.dataset.id] = true;
    });
    rerender();
  } else if (action === 'variant') {
    st.updateDay(date, (d) => (d.morning = el.dataset.v));
    rerender();
  } else if (action === 'minimal') {
    st.updateDay(date, (d) => (d.minimal = !d.minimal));
    rerender();
  } else if (action === 'month') {
    calMonth = el.dataset.m;
    rerender();
  } else if (action === 'milestone') {
    st.setMilestone(el.dataset.id, !st.S.milestones[el.dataset.id]?.done);
    rerender();
  } else if (action === 'pick-plan') {
    pickPlan();
  } else if (plan.onAction) {
    plan.onAction(action, el).then((done) => done && rerender());
  }
}
function onChange() {}

// Um Mitternacht oder nach längerer Pause neu zeichnen, damit „Heute“ stimmt
let lastDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && today() !== lastDay) {
    lastDay = today();
    if (isPlanRoute()) rerender();
  }
});

export { TEST_MODE };
