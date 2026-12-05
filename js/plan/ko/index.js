// Koreanisch-Plan als Plan-Modul für den Lernplan-Bereich (siehe plan/view.js für die Schnittstelle).
import { addDays, diffDays, weekday, longDate, shortDate } from '../dates.js';
import { START, PLAN_END, TRIP_START, TRIP_END, FOLLOW_END, LAST_WEEK, MILESTONES, weekOf, allTasks, isMonthTestDay, targets } from './plan.js';
import { getDay } from './day.js';
import { S, store } from './store.js';
import { loadDecks, newCardsOn, introducedThrough, finishDate, deckTotal } from './vocab.js';
import { dayTasks, dayStatus, streakStats, testWeekFor, morningVariant } from './logic.js';
import { renderTest, testResultRows } from './test.js';
import { lineChart } from '../chart.js';
import { icon, esc, sanitize } from '../ui.js';
import { today } from '../dates.js';
import { pauseOn, openPause, setVocabPause } from '../../daily.js';
import { menu, toast } from '../../ui.js';

/** Steuerung der Vokabel-Pause im Abschnitt „Neue Vokabeln“ */
function pauseBox(date) {
  const open = openPause();
  const p = pauseOn(date);
  const t = today();
  if (date !== t) return p ? '<p class="agent-note muted small">An diesem Tag waren die neuen Vokabeln pausiert.</p>' : '';
  if (open) {
    const later = open.from > t;
    return `<div class="pause-box">${icon.moon}<div><b>${later ? 'Vokabel-Pause ab morgen' : `Neue Vokabeln pausiert seit ${shortDate(open.from)}`}</b>
      <span>Wiederholungen laufen weiter. Danach geht der Vokabelplan dort weiter, wo du aufgehört hast.</span></div>
      <button class="mini-btn" data-action="vocab-pause-off">${later ? 'Abbrechen' : 'Fortsetzen'}</button></div>`;
  }
  if (p) return `<div class="pause-box">${icon.moon}<div><b>${p.to === t ? 'Heute noch Vokabel-Pause' : `Vokabel-Pause bis ${shortDate(p.to)}`}</b><span>Danach gibt es wieder neue Karten.</span></div></div>`;
  return '';
}

export const koreanPlan = {
  id: 'koreanisch',
  name: 'Koreanisch',
  start: START,
  end: FOLLOW_END,
  store,
  logic: { dayTasks, dayStatus, streakStats },
  load: loadDecks,
  getDay,
  allTasks,
  morningVariant,
  hasMinimal: true,
  minimalText: '10 Minuten nur Wiederholungen. Zählt für deine Serie. Neue Karten, die du liegen lässt, kommen morgen wieder dran.',
  milestones: MILESTONES,

  beforeText: () => `Dein Plan startet am ${longDate(START)}.`,
  afterText: () => '<p><b>Plan abgeschlossen.</b></p><p>Mach einen neuen Einstufungstest und erstelle mit Claude den Plan für 2028.</p>',
  eyebrow: (date, day) => (day.inPlan ? `Woche ${day.week}` : ''),
  eveningLabel: (date) => (date >= TRIP_START && date <= TRIP_END ? 'In Korea' : weekday(date) >= 5 ? 'Wochenende' : 'Abends'),

  chips(date, day, t) {
    const toKorea = diffDays(t, TRIP_START);
    const nextMs = MILESTONES.find((m) => m.date >= date);
    return [
      `<span class="chip">${day.week <= 17 ? `Woche ${day.week} von 17` : date <= TRIP_END ? 'Korea' : `Woche ${day.week} von ${LAST_WEEK}`}</span>`,
      toKorea > 0 ? `<span class="chip">${icon.plane}noch ${toKorea} Tage bis Korea</span>` : '',
      nextMs && date <= FOLLOW_END ? `<span class="chip">${icon.trophy}Meilenstein in ${diffDays(date, nextMs.date)} Tagen</span>` : '',
    ].join('');
  },

  testBanner(date) {
    const tw = testWeekFor(date);
    if (tw && !S.tests[tw]?.done && date <= addDays(FOLLOW_END, 3)) {
      const month = isMonthTestDay(addDays(START, (tw - 1) * 7 + 6));
      return `<a class="banner test" href="#/plan/test/${tw}">${icon.trophy}<div><b>${tw > 17 ? 'Monatstest' : month ? 'Wochen- und Monatstest' : 'Wochentest'} · Woche ${tw}</b><span>ca. 15 Minuten${weekday(date) !== 6 ? ' · noch bis Mittwoch nachholbar' : ''}</span></div>${icon.chevRight}</a>`;
    }
    if (tw && S.tests[tw]?.done && weekday(date) === 6) {
      return `<a class="banner done" href="#/plan/test/${tw}">${icon.check}<div><b>${tw > 17 ? 'Monatstest' : 'Wochentest'} erledigt</b><span>Ergebnis ansehen</span></div>${icon.chevRight}</a>`;
    }
    return '';
  },

  testHref: (task, date) => `#/plan/test/${weekOf(date)}`,

  /** Zusätzliche Abschnitte unter den Aufgaben: die neuen Vokabeln des Tages */
  sections(date, { agentStatus }) {
    const groups = newCardsOn(date);
    const total = groups.reduce((s, g) => s + g.cards.length, 0);
    let body;
    const paused = pauseOn(date);
    if (paused && !groups.length) {
      body = '<p class="muted small">Vokabel-Pause: heute keine neuen Karten.</p>';
    } else if (!groups.length) {
      body = `<p class="muted small">${getDay(date).holiday ? 'Feiertag: heute keine neuen Karten.' : date >= TRIP_START && date <= TRIP_END ? 'In Korea keine neuen Karten, nur Wiederholungen.' : 'Laut Vokabelplan heute keine neuen Karten aus den vorgefertigten Decks.'}</p>`;
    } else {
      body = groups.map((g) => `
        <details class="deck">
          <summary>
            <span class="deck-id">${g.deck.id}</span>
            <span class="deck-name"><b>${esc(g.deck.name)}</b><small>Karten ${g.from}–${g.to} von ${deckTotal(g.deck.id)} · ${esc(g.deck.dir)}</small></span>
            <span class="deck-count">${g.cards.length}</span>
          </summary>
          <ol class="vocab" start="${g.from}">
            ${g.cards.map((c) => `<li><div class="v-front">${sanitize(c.front)}</div><div class="v-back">${sanitize(c.back)}</div></li>`).join('')}
          </ol>
        </details>`).join('');
    }
    const deck08 = paused ? '' : date >= '2026-11-21' && date <= PLAN_END ? `<p class="muted small">Dazu Deck 08 „Eigene Sätze“: ${date >= '2027-01-04' ? 'ca. 8' : '5–8'} pro Tag.</p>` : date > TRIP_END && date <= FOLLOW_END ? '<p class="muted small">Dazu Deck 08 „Eigene Sätze“ nach Lust, z. B. Sätze aus Gesprächen und Input.</p>' : '';
    return `
      <section>
        <div class="sec-head">${icon.today}<h2>Neue Vokabeln</h2><span class="muted">${total ? total + ' Karten' : ''}</span>${date === today() && !openPause() && !paused ? '<button class="link-btn pause-btn" data-action="vocab-pause-on">Pausieren</button>' : ''}</div>
        ${pauseBox(date)}
        ${paused ? '' : agentStatus(date, total)}
        <div class="card vocab-card">
          ${body}
          ${deck08}
        </div>
      </section>
      <section>
        <div class="sec-head">${icon.play}<h2>Shadowing</h2><span class="muted">ca. 10 Min.</span></div>
        <a class="card sh-entry" href="#/shadowing/woche">
          <span><b>Text der Woche</b><small class="muted">Satz für Satz nachsprechen und mitsprechen, mit Ji Yeongs Stimme</small></span>
          <span class="btn primary">${icon.play} Üben</span>
        </a>
        <p class="muted small"><a href="#/shadowing">Alle 13 Texte ansehen</a></p>
      </section>`;
  },

  calendarMarks(d, day) {
    const marks = [];
    if (day.evening.some((x) => x.cat === 'sprechen' && x.min >= 10)) marks.push('<i class="mk sprechen"></i>');
    if (day.evening.some((x) => x.isTest)) marks.push('<i class="mk test"></i>');
    if (MILESTONES.some((x) => x.date === d)) marks.push('<i class="mk ms"></i>');
    return marks;
  },
  calendarLegend: '<span><i class="mk sprechen"></i>Sprechen</span><span><i class="mk test"></i>Test</span><span><i class="mk ms"></i>Meilenstein</span>',
  calendarStart: (t) => (t < START ? START : t > FOLLOW_END ? FOLLOW_END : t),

  /** Fortschritt: Kartenzahlen laut Vokabelplan und Verlauf der Wochentests */
  progress(t) {
    const weeks = Object.keys(S.tests).map(Number).filter((w) => S.tests[w]?.done).sort((a, b) => a - b);
    const tg = targets(Math.min(LAST_WEEK, Math.max(1, weekOf(t))));
    const series = (key) => weeks.map((w) => ({ x: w, y: S.tests[w][key] })).filter((p) => p.y != null && p.y !== '');
    const charts = [
      { title: 'Vokabeltest: sofort gewusst', key: 'quizPct', unit: '%', target: 80, max: 100 },
      { title: 'Verständnis Referenzvideo', key: 'refPct', unit: '%', target: 70, max: 100 },
      { title: 'Input-Stunden pro Woche', key: 'inputHours', unit: ' h', target: tg.inputHours, max: null },
      { title: 'Minuten gesprochen pro Woche', key: 'speakMin', unit: ' Min.', target: tg.speakMin, max: null },
    ];
    const through = introducedThrough(t);
    const totalIntro = through.reduce((s, x) => s + x.count, 0);
    const totalAll = through.reduce((s, x) => s + x.total, 0);
    return `
      <section>
        <div class="sec-head"><h2>Karten eingeführt (laut Plan)</h2><span class="muted">${totalIntro} von ${totalAll}</span></div>
        <div class="card">
          ${through.map(({ deck, count, total }) => {
            const fin = finishDate(deck, t);
            return `<div class="deck-bar">
              <div class="deck-bar-head"><span><b>${deck.id}</b> ${esc(deck.name)}</span><span class="muted small">${count}/${total}${count >= total ? ' · fertig' : fin ? ` · fertig ca. ${shortDate(fin)}` : ''}</span></div>
              <div class="bar"><span style="width:${total ? (count / total) * 100 : 0}%"></span></div>
            </div>`;
          }).join('')}
          <p class="muted small">Laut Vokabelplan. Dazu kommen deine eigenen Sätze aus Deck 08.</p>
        </div>
      </section>
      <section>
        <div class="sec-head"><h2>Wochen- und Monatstests</h2></div>
        ${weeks.length ? charts.map((c) => `<div class="card chart-card"><b>${c.title}</b>${lineChart(series(c.key), c)}</div>`).join('') : '<div class="card empty">Nach deinem ersten Wochentest siehst du hier deinen Verlauf.</div>'}
        ${weeks.length ? `<div class="card"><table class="tbl"><thead><tr><th>Woche</th><th>Vokabeln</th><th>Video</th><th>Input</th><th>Sprechen</th></tr></thead><tbody>${weeks.map((w) => testResultRows(w)).join('')}</tbody></table></div>` : ''}
      </section>`;
  },
  milestoneLabel: (m) => `${shortDate(m.date)} · Woche ${weekOf(m.date)}`,

  renderTest: (app, arg, opts) => renderTest(app, Number(arg), opts),

  /** Eigene Aktionen aus der Tagesansicht; true = erledigt (dann wird neu gezeichnet) */
  async onAction(action) {
    if (action === 'vocab-pause-on') {
      const when = await menu([
        { label: 'Ab heute', value: 'today' },
        { label: 'Ab morgen (heute noch lernen)', value: 'tomorrow' },
      ], 'Neue Vokabeln pausieren? Wiederholungen laufen weiter, statt neuer Karten steht ein Gespräch mit Claude im Plan.');
      if (!when) return false;
      setVocabPause(true, when);
      toast(when === 'today' ? 'Neue Vokabeln pausiert' : 'Pause beginnt morgen');
      return true;
    }
    if (action === 'vocab-pause-off') {
      const open = openPause();
      if (!open) return false;
      if (open.from > today()) {
        setVocabPause(false, 'today');
        toast('Pause abgebrochen');
        return true;
      }
      const when = await menu([
        { label: 'Ab heute weiter', value: 'today' },
        { label: 'Ab morgen weiter', value: 'tomorrow' },
      ], 'Neue Vokabeln fortsetzen? Der Plan macht dort weiter, wo die Pause begann.');
      if (!when) return false;
      const res = setVocabPause(false, when);
      toast(when === 'today' ? `Weiter geht’s${res?.added ? `: ${res.added} neue Karten in „Lernen“` : ''}` : 'Ab morgen gibt es wieder neue Karten');
      return true;
    }
    return false;
  },

  /** Eigene Einstellungen in Einstellungen › Lernplan */
  settingsHtml: () => `
    <div class="set-row"><span>Neue Vokabeln<small>${openPause() ? `Pausiert ${openPause().from > today() ? 'ab morgen' : 'seit ' + shortDate(openPause().from)} · Wiederholungen laufen weiter` : 'Laufen nach Vokabelplan'}</small></span>
      <button class="btn ghost small-btn" data-action="${openPause() ? 'vocab-pause-off' : 'vocab-pause-on'}" data-plan-action>${openPause() ? 'Fortsetzen' : 'Pausieren'}</button></div>
    <label class="set-row"><span>Referenzvideo<small>Easy Korean, 3 Minuten, jede Woche ohne Untertitel</small></span><input class="input" data-plan-setting="refVideo" value="${esc(S.settings.refVideo)}" placeholder="YouTube-Link" /></label>
    <label class="set-row"><span>Morgens meistens<small>Bus: Karten am Handy · Laufen: Podcast</small></span>
      <select class="input" data-plan-setting="morning">
        <option value="bus" ${S.settings.morning === 'bus' ? 'selected' : ''}>Bus</option>
        <option value="walk" ${S.settings.morning === 'walk' ? 'selected' : ''}>Laufen</option>
      </select></label>`,
};
