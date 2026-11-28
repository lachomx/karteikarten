// Allgemeiner Lernplan aus einer JSON-Datei in plans/ (Format: ../../plans/FORMAT.md).
// Claude erstellt diese Dateien; die App zeigt sie wie den Koreanisch-Plan: Aufgaben zum Abhaken,
// Links (z. B. YouTube), Karten-Decks und Tests (Mehrfachauswahl, auch aus einem Karten-Deck erzeugt).
import { addDays, diffDays, longDate, shortDate } from './dates.js';
import { createStore, makeLogic } from './core.js';
import { lineChart } from './chart.js';
import { icon, esc, rng, shuffle } from './ui.js';
import { S as KS, descendantDecks } from '../store.js';
import { plainText } from '../ui.js';

const DAY_NAMES = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];
const weekdayOf = (d) => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7;

/** Deck der Karteikarten-App über seinen Namen finden (ohne Groß-/Kleinschreibung) */
export function findDeck(name) {
  if (!name) return null;
  const n = String(name).trim().toLowerCase();
  return Object.values(KS.nodes).find((x) => x.name.trim().toLowerCase() === n) ?? null;
}
const deckCardsByName = (name) => {
  const node = findDeck(name);
  if (!node) return [];
  const ids = new Set(descendantDecks(node.id).map((d) => d.id));
  return Object.values(KS.cards).filter((c) => ids.has(c.deckId));
};

export function makeGenericPlan(def) {
  const store = createStore(`plan-${def.id}-v1`, `plan-${def.id}`);
  const S = store.S;
  const start = def.start;
  const end = def.end;
  const tests = def.tests ?? [];
  const milestones = (def.milestones ?? []).map((m, i) => ({ id: m.id ?? `m${i + 1}`, ...m }));
  const weekOf = (date) => Math.floor(diffDays(start, date) / 7) + 1;
  const totalWeeks = weekOf(end);

  function phaseOf(date) {
    const list = def.phases ?? [];
    let cur = null;
    for (const p of list) if (p.from <= date) cur = p;
    return { name: cur?.name ?? def.name };
  }

  function rawTasks(date) {
    if (def.days?.[date]) return def.days[date];
    const wd = weekdayOf(date);
    const tpl = def.week;
    if (Array.isArray(tpl)) return tpl[wd] ?? [];
    if (tpl && typeof tpl === 'object') return tpl[DAY_NAMES[wd]] ?? [];
    return [];
  }

  function getDay(date) {
    const day = { date, week: weekOf(date), phase: phaseOf(date), morning: null, evening: [], notes: [], holiday: false, inPlan: date >= start && date <= end };
    if (!day.inPlan) return day;
    const list = rawTasks(date).map((t) => ({ cat: 'orga', min: 0, ...t }));
    for (const t of tests.filter((x) => x.date === date)) {
      list.push({ cat: 'test', min: t.min ?? 15, text: t.title ?? 'Test', detail: t.detail, isTest: true, testId: t.id });
    }
    day.evening = list.map((t, i) => ({ ...t, id: `${date}:e:${i}` }));
    day.notes = [...(def.notes?.[date] ?? [])];
    return day;
  }
  const allTasks = (day) => day.evening;
  const testDone = (task) => !!S.tests[task.testId]?.done;
  const logic = makeLogic({ getDay, allTasks, start, store, testDone });

  // ---------- Test: Mehrfachauswahl ----------
  let session = null;
  function buildQuestions(test, attempt) {
    const rand = rng([...test.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) + attempt * 104729);
    const qs = (test.questions ?? []).map((q) => ({ q: q.q, answer: q.answer, options: shuffle(q.options?.length ? q.options : [q.answer], rand) }));
    const cards = test.deck ? deckCardsByName(test.deck).filter((c) => !test.tag || (c.tags ?? []).includes(test.tag)) : [];
    const backs = [...new Set(cards.map((c) => plainText(c.back)).filter(Boolean))];
    const want = Math.max(0, (test.count ?? 10) - qs.length);
    for (const c of shuffle(cards, rand).slice(0, want)) {
      const answer = plainText(c.back);
      const front = plainText(c.front);
      if (!answer || !front) continue;
      const others = shuffle(backs.filter((b) => b !== answer), rand).slice(0, 3);
      qs.push({ q: front, answer, options: shuffle([answer, ...others], rand), fromCard: true });
    }
    return shuffle(qs, rand);
  }

  function renderTest(app, testId, { tabbar }) {
    const test = tests.find((x) => x.id === testId);
    if (!test) {
      location.hash = '#/plan';
      return;
    }
    const saved = S.tests[testId];
    if ((!session || session.id !== testId) && saved?.done) {
      app.innerHTML = `<div class="lp">${viewResult(test)}</div>${tabbar}`;
      app.querySelector('[data-t="again"]')?.addEventListener('click', () => {
        if (!window.confirm('Test neu machen? Das bisherige Ergebnis wird ersetzt.')) return;
        startTest(test);
        renderTest(app, testId, { tabbar });
      });
      return;
    }
    if (!session || session.id !== testId) startTest(test);
    const s = session;
    const head = `<header class="day-head"><a class="icon-btn" href="#/plan" aria-label="Schließen">${icon.close}</a><div class="day-title"><p class="eyebrow">${esc(def.name)} · Test</p><h1>${esc(test.title ?? 'Test')}</h1></div></header>`;
    let body;
    if (!s.qs.length) {
      body = `<div class="card empty">Für diesen Test gibt es noch keine Fragen${test.deck ? ` – das Deck „${esc(test.deck)}“ ist leer oder fehlt` : ''}.</div>`;
    } else {
      const q = s.qs[s.i];
      body = `<p class="muted small center">Frage ${s.i + 1} von ${s.qs.length}</p>
        <div class="qcard card"><div class="q-front small-q">${esc(q.q)}</div></div>
        <div class="mc">${q.options.map((o, i) => {
          const cls = q.chosen == null ? '' : o === q.answer ? 'right' : o === q.chosen ? 'wrong' : 'dim';
          return `<button class="btn ghost mc-opt ${cls}" data-t="choose" data-o="${i}" ${q.chosen != null ? 'disabled' : ''}>${esc(o)}</button>`;
        }).join('')}</div>
        ${q.chosen != null ? `<button class="btn primary big" data-t="next">${s.i + 1 < s.qs.length ? 'Weiter' : 'Test abschließen'}</button>` : ''}`;
    }
    app.innerHTML = `<div class="lp"><div class="page">${head}${body}</div></div>${tabbar}`;
    app.querySelectorAll('[data-t]').forEach((b) =>
      b.addEventListener('click', () => {
        const q = s.qs[s.i];
        if (b.dataset.t === 'choose') q.chosen = q.options[Number(b.dataset.o)];
        else if (b.dataset.t === 'next' && ++s.i >= s.qs.length) {
          finish(test);
          session = null;
        }
        renderTest(app, testId, { tabbar });
        if (b.dataset.t === 'next') window.scrollTo(0, 0);
      }),
    );
  }
  function startTest(test) {
    const attempt = (S.tests[test.id]?.attempts ?? 0) + 1;
    session = { id: test.id, attempt, i: 0, qs: buildQuestions(test, attempt).map((q) => ({ ...q, chosen: null })) };
  }
  function finish(test) {
    const qs = session.qs;
    const correct = qs.filter((q) => q.chosen === q.answer).length;
    store.setTest(test.id, {
      done: true,
      attempts: session.attempt,
      date: new Date().toISOString().slice(0, 10),
      correct,
      total: qs.length,
      pct: qs.length ? Math.round((correct / qs.length) * 100) : null,
      wrong: qs.filter((q) => q.chosen !== q.answer).map((q) => ({ q: q.q, answer: q.answer })),
    });
  }
  function viewResult(test) {
    const r = S.tests[test.id];
    const ok = r.pct != null && r.pct >= (test.target ?? 80);
    return `<div class="page">
      <header class="day-head"><a class="icon-btn" href="#/plan" aria-label="Zurück">${icon.back}</a><div class="day-title"><p class="eyebrow">${esc(def.name)} · ${shortDate(test.date)}</p><h1>${esc(test.title ?? 'Test')}</h1></div></header>
      <div class="stat-grid">
        <div class="stat card ${ok ? 'ok' : 'low'}"><b>${r.pct ?? '–'}${r.pct != null ? ' %' : ''}</b><span>richtig · Ziel ${test.target ?? 80} %</span></div>
        <div class="stat card"><b>${r.correct}/${r.total}</b><span>Fragen</span></div>
      </div>
      ${r.wrong?.length ? `<section><div class="sec-head"><h2>Zum Wiederholen</h2><span class="muted">${r.wrong.length}</span></div><div class="card"><ul class="plain">${r.wrong.map((w) => `<li>${esc(w.q)} → <b>${esc(w.answer)}</b></li>`).join('')}</ul></div></section>` : ''}
      <button class="btn ghost big" data-t="again">Test wiederholen</button>
    </div>`;
  }

  return {
    id: def.id,
    name: def.name,
    start,
    end,
    store,
    logic,
    load: async () => {},
    getDay,
    allTasks,
    hasMinimal: def.minimal !== false,
    minimalText: def.minimalText ?? 'Nur das Nötigste: eine kurze Wiederholung. Zählt für deine Serie.',
    milestones,
    beforeText: () => `Dein Plan startet am ${longDate(start)}.`,
    afterText: () => `<p><b>Plan abgeschlossen.</b></p>${def.goal ? `<p>${esc(def.goal.label)}: ${longDate(def.goal.date)}</p>` : ''}`,
    eyebrow: (date, day) => (day.inPlan ? `Woche ${day.week}` : ''),
    eveningLabel: () => 'Aufgaben',
    chips(date, day, t) {
      const toGoal = def.goal ? diffDays(t, def.goal.date) : 0;
      const nextMs = milestones.find((m) => m.date >= date);
      return [
        `<span class="chip">Woche ${day.week} von ${totalWeeks}</span>`,
        toGoal > 0 ? `<span class="chip">${icon.trophy}noch ${toGoal} Tage bis ${esc(def.goal.label)}</span>` : '',
        nextMs ? `<span class="chip">${icon.trophy}Meilenstein in ${diffDays(date, nextMs.date)} Tagen</span>` : '',
      ].join('');
    },
    testBanner(date) {
      const due = tests.filter((x) => x.date <= date && x.date >= addDays(date, -3) && !S.tests[x.id]?.done)[0];
      if (!due) return '';
      return `<a class="banner test" href="#/plan/test/${esc(due.id)}">${icon.trophy}<div><b>${esc(due.title ?? 'Test')}</b><span>ca. ${due.min ?? 15} Minuten${due.date < date ? ' · nachholen' : ''}</span></div>${icon.chevRight}</a>`;
    },
    testHref: (task) => `#/plan/test/${encodeURIComponent(task.testId)}`,
    sections: () => '',
    calendarMarks(d, day) {
      const marks = [];
      if (day.evening.some((x) => x.isTest)) marks.push('<i class="mk test"></i>');
      if (milestones.some((x) => x.date === d)) marks.push('<i class="mk ms"></i>');
      return marks;
    },
    calendarLegend: '<span><i class="mk test"></i>Test</span><span><i class="mk ms"></i>Meilenstein</span>',
    calendarStart: (t) => (t < start ? start : t > end ? end : t),
    progress() {
      const done = tests.filter((x) => S.tests[x.id]?.done);
      const points = done.map((x) => ({ x: weekOf(x.date), y: S.tests[x.id].pct })).filter((p) => p.y != null);
      return `<section>
        <div class="sec-head"><h2>Tests</h2><span class="muted">${done.length} von ${tests.length}</span></div>
        ${points.length ? `<div class="card chart-card"><b>Richtig beantwortet</b>${lineChart(points, { unit: '%', target: 80, max: 100 })}</div>` : ''}
        <div class="card">${tests.length ? `<table class="tbl"><thead><tr><th>Datum</th><th>Test</th><th>Ergebnis</th></tr></thead><tbody>${tests.map((x) => `<tr><td>${shortDate(x.date)}</td><td><a href="#/plan/test/${esc(x.id)}">${esc(x.title ?? x.id)}</a></td><td>${S.tests[x.id]?.done ? S.tests[x.id].pct + ' %' : '–'}</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Dieser Plan hat keine Tests.</p>'}</div>
      </section>`;
    },
    milestoneLabel: (m) => `${shortDate(m.date)} · Woche ${weekOf(m.date)}`,
    renderTest: (app, arg, opts) => renderTest(app, decodeURIComponent(arg ?? ''), opts),
    settingsHtml: () => '',
  };
}
