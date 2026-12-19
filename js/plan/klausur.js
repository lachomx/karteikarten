// Klausurplan (seit 18.12.2026, Arons Wunsch): ein Lernplan für die Prüfungen im Februar 2027, der sich jeden Tag
// selbst neu verteilt. Aron wählt die Fächer (Häkchen); der Plan zählt pro Fach die Karten, die noch neu sind, und
// teilt sie auf die Tage bis zur Lernphase-Grenze (7 Tage vor der Prüfung) auf. Danach nur noch Wiederholen.
// Die Zahl für heute wird beim ersten Öffnen des Tages festgehalten (S.days[datum].plan), damit sie sich beim
// Lernen nicht ändert; der Vergleich mit gestern ist das „tägliche Update“.
import { today, addDays, diffDays, longDate, shortDate } from './dates.js';
import { makeLogic } from './core.js';
import { makeGenericPlan } from './generic.js';
import { esc } from './ui.js';
import { S as KS, children, descendantDecks } from '../store.js';
import { E_EINHEITEN, E_BUCH, E_ZUSAMMENFASSUNG } from './klausur-e.js';

export const EXAMS = [
  { id: 'E', name: 'E-Modul (mündlich)', short: 'E-Modul', date: '2027-02-15', path: ['Uni Trier', 'E-Modul Prüfung'] },
  { id: 'B1', name: 'Diagnostik (B1)', short: 'Diagnostik', date: '2027-02-16', path: ['Uni Trier', '2. Semester', 'Diagnostik'] },
  // D1 und D2 sind eine gemeinsame Klausur (Vorlesung über zwei Semester), daher gleicher Tag und halbe Übungszeit je Teil
  { id: 'D2', name: 'Konzepte der Psychotherapie (D2)', short: 'Konzepte (D2)', date: '2027-02-24', ueben: 30, path: ['Uni Trier', '3. Semester', 'Konzepte der Psychotherapie'] },
  { id: 'D1', name: 'Klinische Psychologie (D1)', short: 'Klinische (D1)', date: '2027-02-24', ueben: 30, path: ['Uni Trier', '2. Semester', 'Klinische Psychologie'] },
];
const START = '2026-12-18';
const REVIEW_DAYS = 7; // letzte Woche vor der Prüfung: keine neuen Karten mehr
const MIN_NEW = 1; // Minuten je neuer Karte (mit Lernschritten)
const MIN_REVIEW = 0.25; // Minuten je fälliger Wiederholung

/** Gewählte Fächer. Auswahlen von vor D2 (19.12.2026) kennen D2 nicht: dort gehört D2 zu D1, bis Aron neu wählt. */
export function chosenIds({ faecher, faecherMitD2 }) {
  if (!faecher) return EXAMS.map((e) => e.id);
  return faecher.includes('D1') && !faecherMitD2 ? [...faecher, 'D2'] : faecher;
}

const lowerName = (n) => n.name.trim().toLowerCase();
/** Ordner über seinen Pfad finden („Diagnostik“ gibt es mehrmals, daher nicht nur über den Namen) */
export function nodeByPath(path, nodes = KS.nodes) {
  let parent = null;
  let node = null;
  for (const name of path) {
    node = Object.values(nodes).find((n) => (n.parentId ?? null) === parent && lowerName(n) === name.toLowerCase());
    if (!node) return null;
    parent = node.id;
  }
  return node;
}
function examCards(exam) {
  const node = nodeByPath(exam.path);
  if (!node) return { node: null, cards: [] };
  const ids = new Set(descendantDecks(node.id).map((d) => d.id));
  return { node, cards: Object.values(KS.cards).filter((c) => ids.has(c.deckId) && !c.suspended) };
}
const learnEnd = (exam) => addDays(exam.date, -REVIEW_DAYS);

/** Neue Karten pro Tag: offene neue Karten gleichmäßig auf die Lerntage ab `date` bis zur Lernphase-Grenze */
export function newPerDay(newLeft, date, exam) {
  const days = diffDays(date, learnEnd(exam)); // Tage vor der Grenze, heute mitgezählt
  if (newLeft <= 0) return 0;
  return days <= 0 ? newLeft : Math.ceil(newLeft / days);
}
const round5 = (m) => Math.max(5, Math.round(m / 5) * 5);

// E-Modul nach Themen (seit 18.12.2026, Arons Wunsch): an jedem Lesetag ein Abschnitt aus Rief, Schramm & Strauß (2021),
// dazu die Buchkarten mit dem Tag der Einheit, die passenden Folien-Decks und abends die Zusammenfassung des Tages
// (eine Karte im Deck „Tageszusammenfassungen“ mit demselben Tag). Die Inhalte liegen nur in Arons Karten (Supabase),
// hier stehen nur Kapitel, Seiten und Deck-Namen.
const studyTag = (id, tag) => `#/study/${id}${tag ? `/${encodeURIComponent(tag)}` : ''}`;
function cardsIn(node, tag = null) {
  if (!node) return [];
  const ids = new Set(descendantDecks(node.id).map((d) => d.id));
  return Object.values(KS.cards).filter((c) => ids.has(c.deckId) && !c.suspended && (!tag || (c.tags ?? []).includes(tag)));
}
const neuIn = (node, tag) => cardsIn(node, tag).filter((c) => c.state === 'new').length;

// D-Klausur nach Themen (seit 19.12.2026, Arons Wunsch): feste Reihenfolge je Teil, D1 läuft passend zu D2 mit
// (Trauma/DBT-A neben KVT, Tiefenpsychologie neben Psychodynamik, Systemisch neben Systemisch). Erst alle Grundkarten,
// danach in derselben Reihenfolge die Vertiefung (Unterdeck „Ebene 2“). Decks, die hier fehlen (neue Vorlesungen
// im Januar), kommen von selbst ans Ende des jeweiligen Durchgangs.
export const D_THEMEN = {
  D2: ['01 Einführung', 'Psychotherapieforschung', '04 Kognitive Verhaltenstherapie', '09 Psychodynamische Ansätze', '07 Humanistische Ansätze 1', '08 Humanistische Ansätze 2', '06 Systemische Ansätze', '10 Transtheoretische Ansätze', '05 Ausbildungsforschung', 'Diagnosen', '03 Neuropsychologische Therapie'],
  D1: ['1. Einführung', '7. PTBS', '9. PTBS – TF-KVT (Simons)', '8. DBT-A', '2. Tiefenpsychologie', '10. EMDR bei Kindern und Jugendlichen', '3. Musiktherapie', '4. Geschlechtsinkongruenz und -dysphorie', '6. Systemische Psychotherapie', '5. Computerspielstörung'],
};
const E2 = 'ebene-2';
/** Alle Themen eines D-Teils in Lernreihenfolge: [{ id, name, stufe, neu, total }] */
function themenListe(e) {
  const folder = nodeByPath(e.path);
  if (!folder) return [];
  const rang = (n) => {
    const i = D_THEMEN[e.id].findIndex((x) => x.toLowerCase() === lowerName(n));
    return i < 0 ? 999 : i;
  };
  const decks = children(folder.id).sort((a, b) => rang(a) - rang(b) || a.createdAt - b.createdAt);
  return [1, 2].flatMap((stufe) =>
    decks.map((d) => {
      const cards = cardsIn(d).filter((c) => (c.tags ?? []).includes(E2) === (stufe === 2));
      return { id: d.id, name: d.name.replace(/^\d+\.?\s+/, ''), stufe, neu: cards.filter((c) => c.state === 'new').length, total: cards.length };
    })).filter((x) => x.total);
}
/** Nimmt ab Karte `skip` die nächsten n neuen Karten, höchstens `max` je Thema (Tageslimit der App je Deck) */
export function verteile(liste, n, skip = 0, max = Infinity) {
  const out = [];
  for (const x of liste) {
    const weg = Math.min(skip, x.neu);
    skip -= weg;
    const k = Math.min(x.neu - weg, n, max);
    if (k <= 0) continue;
    n -= k;
    out.push({ id: x.id, name: x.name, stufe: x.stufe, n: k });
  }
  return out;
}

function themenTasks(e, date, t) {
  const out = [];
  const buch = nodeByPath([...e.path, E_BUCH]);
  const u = E_EINHEITEN.find((x) => x.date === date);
  if (u) {
    out.push({ id: `${date}:e:E-lesen`, cat: 'lesen', min: u.min, text: `Lies heute Kap. ${u.kap} (${u.abschnitte}, S. ${u.seiten}) zum Thema „${u.thema}“`, detail: `Rief, Schramm & Strauß (2021) · ${u.kapTitel}` });
    const deck = nodeByPath([...e.path, E_BUCH, u.deck]);
    const n = neuIn(deck, u.tag);
    out.push({ id: `${date}:e:E-buch`, cat: 'karten', min: round5(Math.max(n, 1) * MIN_NEW), text: `Karten zum Thema: ${n} neue`, detail: `Nur die Karten zu „${u.thema}“`, href: deck ? studyTag(deck.id, u.tag) : undefined, button: 'Lernen' });
    for (const f of u.folien) {
      const d = nodeByPath(f.split('/'));
      if (!d) continue;
      const m = neuIn(d);
      if (m > 0) out.push({ id: `${date}:e:E-folie-${d.id}`, cat: 'karten', min: round5(Math.min(m, 20) * MIN_NEW), optional: true, text: `Passende Folienkarten: ${d.name}`, detail: `${m} noch neu`, href: studyTag(d.id), button: 'Lernen' });
    }
    const sum = nodeByPath([...e.path, E_BUCH, E_ZUSAMMENFASSUNG]);
    out.push({ id: `${date}:e:E-abend`, cat: 'ueben', min: 10, text: `Abends: Zusammenfassung „${u.thema}“ wiederholen`, detail: 'Erst die Kernpunkte selbst aufsagen, dann umdrehen.', href: sum ? studyTag(sum.id, u.tag) : undefined, button: 'Öffnen' });
  } else if (new Date(date).getDay() === 0) {
    const sum = nodeByPath([...e.path, E_BUCH, E_ZUSAMMENFASSUNG]);
    out.push({ id: `${date}:e:E-woche`, cat: 'ueben', min: 20, text: 'E-Modul: Wochenrückblick', detail: 'Zusammenfassungen der Woche wiederholen und ein Einstiegsthema (5 Min.) laut vortragen.', href: sum ? studyTag(sum.id) : undefined, button: 'Öffnen' });
  } else if (date > E_EINHEITEN[E_EINHEITEN.length - 1].date) {
    out.push({ id: `${date}:e:E-ueben`, cat: 'ueben', min: 30, text: 'E-Modul: Einstiegsthema üben und Altprotokoll-Fragen', detail: '5 Minuten frei vortragen, dann Fragen aus den Gedächtnisprotokollen beantworten.', href: buch ? `#/folder/${buch.id}` : undefined, button: 'Karten' });
  }
  // Nachholen: frühere Einheiten, deren Buchkarten noch neu sind (nur heute)
  if (date === t) {
    for (const v of E_EINHEITEN.filter((x) => x.date < date)) {
      const deck = nodeByPath([...e.path, E_BUCH, v.deck]);
      const n = neuIn(deck, v.tag);
      if (n > 0) out.push({ id: `${date}:e:E-nach-${v.tag}`, cat: 'karten', min: round5(n * MIN_NEW), optional: true, text: `Nachholen: ${v.thema} (Kap. ${v.kap})`, detail: `${n} Karten noch neu · Lesetag war ${shortDate(v.date)}`, href: studyTag(deck.id, v.tag), button: 'Lernen' });
    }
  }
  return out;
}

export function makeKlausurPlan() {
  const base = makeGenericPlan({ id: 'klausur', name: 'Klausuren Februar', start: START, end: EXAMS.reduce((a, e) => (e.date > a ? e.date : a), START) });
  const store = base.store;
  const S = store.S;
  const chosen = () => EXAMS.filter((e) => chosenIds(S.settings).includes(e.id));

  /** Stand je Fach jetzt: offene neue Karten, fällige Wiederholungen */
  function liveCounts() {
    const now = Date.now();
    const out = {};
    for (const e of EXAMS) {
      const { node, cards } = examCards(e);
      out[e.id] = {
        node: node?.id ?? null,
        total: cards.length,
        neu: cards.filter((c) => c.state === 'new').length,
        due: cards.filter((c) => c.state !== 'new' && (c.due ?? 0) <= now).length,
      };
    }
    return out;
  }

  /** Heutigen Plan einmal festhalten (oder neu, wenn sich die Fächerwahl geändert hat) */
  function snapshotFor(date) {
    const snap = S.days[date]?.plan;
    const key = chosen().map((e) => e.id).join(',');
    if (date !== today()) return snap ?? null;
    if (snap && snap.key === key && Object.keys(snap.exams).every((id) => !D_THEMEN[id] || snap.exams[id].themen)) return snap;
    const live = liveCounts();
    const fresh = { key, exams: {} };
    for (const e of chosen()) {
      const l = live[e.id];
      fresh.exams[e.id] = { neuOffen: l.neu, heute: date < learnEnd(e) ? newPerDay(l.neu, date, e) : 0, due: l.due, total: l.total, node: l.node };
      if (D_THEMEN[e.id]) fresh.exams[e.id].themen = verteile(themenListe(e), fresh.exams[e.id].heute, 0, KS.settings.newPerDay);
    }
    store.updateDay(date, (d) => (d.plan = fresh));
    return fresh;
  }

  function getDay(date) {
    const day = { date, week: Math.floor(diffDays(START, date) / 7) + 1, phase: { name: 'Klausurphase' }, morning: null, evening: [], notes: [], holiday: false, inPlan: date >= START && date <= base.end };
    if (!day.inPlan) return day;
    const t = today();
    const snap = date <= t ? snapshotFor(date) : null;
    const live = date > t ? liveCounts() : null;
    const tasks = [];
    for (const e of chosen()) {
      const href = (id) => (id ? `#/folder/${id}` : undefined);
      if (date === e.date) {
        tasks.push({ id: `${date}:e:${e.id}-pruefung`, cat: 'orga', min: 0, text: `Prüfung heute: ${e.name}` });
        continue;
      }
      if (date > e.date) continue;
      const s = snap?.exams?.[e.id];
      if (date < t && !s) continue; // vergangener Tag ohne festgehaltenen Stand
      const neuOffen = s ? s.neuOffen : live[e.id].neu;
      const nodeId = s ? s.node : live[e.id].node;
      if (!nodeId && !(s?.total ?? live?.[e.id]?.total)) {
        if (date === t) tasks.push({ id: `${date}:e:${e.id}-fehlt`, cat: 'orga', min: 0, optional: true, text: `${e.short}: noch keine Karten`, detail: `Ordner „${e.path.join(' / ')}“ fehlt noch. Sobald Karten dort liegen, plant die App sie automatisch ein.` });
        continue;
      }
      if (date < learnEnd(e) && e.id === 'E' && E_EINHEITEN.length) {
        tasks.push(...themenTasks(e, date, t));
        const due = s ? s.due : 0;
        if (due > 0) tasks.push({ id: `${date}:e:${e.id}-wdh`, cat: 'karten', min: round5(due * MIN_REVIEW), text: `${e.short}: ${due} Wiederholungen`, href: href(nodeId), button: 'Lernen' });
      } else if (date < learnEnd(e)) {
        // Zukunft: Schätzung mit dem heutigen Tempo (bis dahin wird ja weitergelernt)
        const n = s ? s.heute : newPerDay(live[e.id].neu, t, e);
        const rest = s ? `${neuOffen} noch neu · ${diffDays(date, learnEnd(e))} Lerntage bis ${shortDate(learnEnd(e))}` : 'Schätzung, wird jeden Tag neu berechnet';
        let themen = s?.themen;
        if (!s && D_THEMEN[e.id]) {
          // schon heute Gelerntes zählt zum heutigen Anteil
          const h = S.days[t]?.plan?.exams?.[e.id];
          const geschafft = h ? Math.max(0, h.neuOffen - live[e.id].neu) : 0;
          themen = verteile(themenListe(e), n, Math.max(0, n * diffDays(t, date) - geschafft), KS.settings.newPerDay);
        }
        if (themen) {
          themen.forEach((x, i) => tasks.push({ id: `${date}:e:${e.id}-neu-${i}`, cat: 'karten', min: round5(x.n * MIN_NEW), text: `${e.short}: ${x.name}${x.stufe === 2 ? ' (Vertiefung)' : ''}, ${x.n} neue Karten`, detail: i ? 'Nächstes Thema' : rest, href: studyTag(x.id, x.stufe === 2 ? E2 : `!${E2}`), button: 'Lernen' }));
        } else if (n > 0) tasks.push({ id: `${date}:e:${e.id}-neu`, cat: 'karten', min: round5(n * MIN_NEW), text: `${e.short}: ${n} neue Karten`, detail: rest, href: href(nodeId), button: 'Lernen' });
        const due = s ? s.due : 0;
        if (due > 0) tasks.push({ id: `${date}:e:${e.id}-wdh`, cat: 'karten', min: round5(due * MIN_REVIEW), text: `${e.short}: ${due} Wiederholungen`, href: href(nodeId), button: 'Lernen' });
      } else {
        tasks.push({ id: `${date}:e:${e.id}-wdh`, cat: 'ueben', min: e.ueben ?? 60, text: `${e.short}: Wiederholen und Altklausur`, detail: `Prüfung am ${shortDate(e.date)} · keine neuen Karten mehr`, href: href(nodeId), button: 'Lernen' });
      }
    }
    day.evening = tasks;
    if (date === t) day.notes = updateNotes(date, snap);
    return day;
  }

  /** Kurzes tägliches Update: Was hat sich gegenüber gestern verschoben? */
  function updateNotes(date, snap) {
    const prev = S.days[addDays(date, -1)]?.plan;
    if (!snap) return [];
    const parts = [];
    for (const e of chosen()) {
      const s = snap.exams[e.id];
      if (!s || !s.total || date >= learnEnd(e) || (e.id === 'E' && E_EINHEITEN.length)) continue;
      const p = prev?.exams?.[e.id];
      if (!p) {
        parts.push(`${e.short}: ${s.heute} neue Karten pro Tag, ${s.neuOffen} noch neu.`);
        continue;
      }
      const rest = s.neuOffen - Math.max(0, p.neuOffen - p.heute); // > 0: gestern liegen geblieben, < 0: mehr geschafft
      const why = rest > 0 ? ` ${rest} von gestern sind auf die übrigen Tage verteilt.` : rest < 0 ? ` Du bist ${-rest} Karten vor dem Plan.` : '';
      parts.push(`${e.short}: ${s.heute === p.heute ? `wie gestern ${s.heute}` : `${s.heute} statt ${p.heute}`} Karten.${why}`);
    }
    return parts.length ? ['Heute neu berechnet. ' + parts.join(' ')] : [];
  }

  const allTasks = (day) => day.evening;
  const logic = makeLogic({ getDay, allTasks, start: START, store });

  function fachToggles() {
    const on = new Set(chosen().map((e) => e.id));
    return `<div class="seg wrap" role="group" aria-label="Fächer">${EXAMS.map((e) => `<button class="${on.has(e.id) ? 'active' : ''}" data-action="fach" data-fach="${e.id}" aria-pressed="${on.has(e.id)}">${esc(e.short)}</button>`).join('')}</div>`;
  }

  return {
    ...base,
    name: 'Klausuren Februar',
    logic,
    getDay,
    allTasks,
    milestones: [],
    hasMinimal: true,
    minimalText: 'Nur die fälligen Wiederholungen. Zählt für deine Serie.',
    beforeText: () => `Dein Klausurplan startet am ${longDate(START)}.`,
    afterText: () => '<p><b>Alle Prüfungen geschafft.</b></p>',
    eyebrow: (date) => `Woche ${Math.floor(diffDays(START, date) / 7) + 1}`,
    eveningLabel: () => 'Heute lernen',
    chips(date) {
      return chosen()
        .filter((e) => e.date >= date)
        .map((e) => `<span class="chip">${esc(e.short)}: noch ${diffDays(date, e.date)} Tage</span>`)
        .join('');
    },
    testBanner: () => '',
    sections: (date) => (date === today() ? `<section><div class="sec-head"><h2>Fächer im Plan</h2></div>${fachToggles()}<p class="muted small">Nur die markierten Prüfungen werden eingeplant. Der Plan rechnet sofort neu.</p></section>` : ''),
    calendarMarks: (d) => (chosen().some((e) => e.date === d) ? ['<i class="mk test"></i>'] : []),
    calendarLegend: '<span><i class="mk test"></i>Prüfung</span>',
    calendarStart: (t) => (t < START ? START : t),
    progress() {
      const live = liveCounts();
      return `<section><div class="sec-head"><h2>Karten je Fach</h2></div><div class="card"><table class="tbl"><thead><tr><th>Fach</th><th>Prüfung</th><th>gelernt</th></tr></thead><tbody>${chosen()
        .map((e) => {
          const l = live[e.id];
          return `<tr><td>${esc(e.short)}</td><td>${shortDate(e.date)}</td><td>${l.total ? `${l.total - l.neu} von ${l.total}` : 'noch keine Karten'}</td></tr>`;
        })
        .join('')}</tbody></table></div></section>` + chosen()
        .filter((e) => D_THEMEN[e.id] && live[e.id].total)
        .map((e) => `<section><div class="sec-head"><h2>Reihenfolge ${esc(e.short)}</h2></div><div class="card"><table class="tbl"><thead><tr><th>Thema</th><th>gelernt</th></tr></thead><tbody>${themenListe(e)
          .map((x, i) => `<tr><td>${i + 1}. ${esc(x.name)}${x.stufe === 2 ? ' (Vertiefung)' : ''}</td><td>${x.total - x.neu} von ${x.total}</td></tr>`)
          .join('')}</tbody></table></div></section>`)
        .join('');
    },
    settingsHtml: () => `<div class="set-row"><span>Fächer<small>Welche Prüfungen der Plan einplant</small></span></div>${fachToggles().replaceAll('data-action="fach"', 'data-plan-action data-action="fach"')}`,
    async onAction(action, el) {
      if (action !== 'fach') return false;
      const cur = new Set(chosen().map((e) => e.id));
      if (cur.has(el.dataset.fach)) cur.delete(el.dataset.fach);
      else cur.add(el.dataset.fach);
      store.updateSettings({ faecher: EXAMS.map((e) => e.id).filter((id) => cur.has(id)), faecherMitD2: true });
      return true;
    },
  };
}
