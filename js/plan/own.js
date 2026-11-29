// Eigene Lernpläne: jemand lässt sich von Claude einen Plan schreiben und fügt ihn in der App ein.
// Die Pläne gehören zum Konto, das sie angelegt hat: lokal in localStorage, online als eine Zeile
// (kind „meta“, id „eigene-plaene“) im eigenen Supabase-Konto. Der Fortschritt läuft wie bei jedem Plan
// über „plan-<id>“ (plan/sync.js). Format der Pläne: plans/FORMAT.md.
import { makeGenericPlan } from './generic.js';
import { TEST_MODE } from './core.js';
import { S as KS, path } from '../store.js';
import { plainText } from '../ui.js';
import { today } from './dates.js';

const KEY = TEST_MODE ? 'lernapp-own-plans-test' : 'lernapp-own-plans';
export const OWN_ROW = 'eigene-plaene';
const CATS = ['karten', 'input', 'video', 'lesen', 'sprechen', 'ueben', 'saetze', 'orga'];
const DAY_NAMES = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ---------- Speicher: { plans: { <id>: { def, owner, t, deleted? } } } ----------
const state = (() => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { plans: {}, ...JSON.parse(raw) };
  } catch {}
  return { plans: {} };
})();
const listeners = new Set();
export const onOwnChange = (fn) => listeners.add(fn);
function persist({ silent = false } = {}) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Eigene Pläne konnten nicht gespeichert werden', e);
  }
  if (!silent) listeners.forEach((fn) => fn());
}

/** Alle nicht gelöschten Einträge als [id, entry] */
export const ownEntries = () => Object.entries(state.plans).filter(([, e]) => !e.deleted && e.def);
export const ownEntry = (id) => (state.plans[id] && !state.plans[id].deleted ? state.plans[id] : null);
export const isOwnId = (id) => !!state.plans[id];

/** Plan-Objekt für die App aus einem Eintrag */
export function planFromEntry(id, entry) {
  const plan = makeGenericPlan({ ...entry.def, id });
  plan.owners = [entry.owner];
  plan.own = true;
  return plan;
}

const slug = (s) =>
  String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'plan';

/** Plan speichern; ohne id neu anlegen. Gibt die id zurück. */
export function saveOwn(def, owner, id = null) {
  if (!id) {
    const base = 'eigen-' + slug(def.name);
    id = base;
    for (let n = 2; state.plans[id]; n++) id = `${base}-${n}`;
  }
  state.plans[id] = { def, owner, t: Date.now() };
  persist();
  return id;
}

export function deleteOwn(id) {
  if (!state.plans[id]) return;
  state.plans[id] = { owner: state.plans[id].owner, deleted: true, t: Date.now() };
  persist();
}

/** Stand aus dem Konto einarbeiten; je Plan gewinnt der neuere. Gibt die geänderten ids zurück. */
export function mergeOwn(remote) {
  const changed = [];
  for (const [id, e] of Object.entries(remote?.plans ?? {})) {
    const mine = state.plans[id];
    if (!mine || (e.t ?? 0) > (mine.t ?? 0)) {
      state.plans[id] = e;
      changed.push(id);
    }
  }
  if (changed.length) persist({ silent: true });
  return changed;
}

/** Nur die Pläne dieses Kontos (ein anderes Konto auf demselben Gerät bleibt draußen) */
export function ownSnapshot(uid) {
  const plans = {};
  for (const [id, e] of Object.entries(state.plans)) if (e.owner === uid) plans[id] = e;
  return { plans };
}

// ---------- Antwort von Claude lesen und prüfen ----------
/** JSON aus einer Antwort holen (mit oder ohne ```json-Block, auch mit Text drumherum) */
export function extractJson(text) {
  const t = String(text ?? '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fence ? fence[1] : t;
  const a = body.indexOf('{');
  const b = body.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('In der Antwort steht kein Plan (kein JSON gefunden). Kopiere die ganze Antwort von Claude.');
  try {
    return JSON.parse(body.slice(a, b + 1));
  } catch {
    throw new Error('Der Plan ist unvollständig oder fehlerhaft. Bitte Claude: „Gib mir den Plan noch einmal komplett als einen JSON-Block.“');
  }
}

const validDate = (d) => typeof d === 'string' && DATE_RE.test(d) && !Number.isNaN(Date.parse(d + 'T12:00:00Z'));
const deckNames = () => new Set(Object.values(KS.nodes).map((n) => n.name.trim().toLowerCase()));

/**
 * Plan prüfen und bereinigen. Gibt { def, errors, warnings, summary } zurück.
 * Fehler verhindern den Import, Hinweise nicht.
 */
export function checkPlan(raw) {
  const errors = [];
  const warnings = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { def: null, errors: ['Der Plan muss ein JSON-Objekt sein.'], warnings, summary: null };
  const def = JSON.parse(JSON.stringify(raw));
  delete def.id;
  if (typeof def.name !== 'string' || !def.name.trim()) errors.push('Der Plan hat keinen Namen („name“).');
  else def.name = def.name.trim().slice(0, 60);
  if (!validDate(def.start)) errors.push('Startdatum („start“) fehlt oder ist kein Datum im Format JJJJ-MM-TT.');
  if (!validDate(def.end)) errors.push('Enddatum („end“) fehlt oder ist kein Datum im Format JJJJ-MM-TT.');
  if (validDate(def.start) && validDate(def.end) && def.end < def.start) errors.push('Das Enddatum liegt vor dem Startdatum.');

  const names = deckNames();
  const missingDecks = new Set();
  let badLinks = 0;
  let badCats = 0;
  const cleanTasks = (list, where) => {
    if (!Array.isArray(list)) {
      if (list != null) errors.push(`Die Aufgaben für ${where} sind keine Liste.`);
      return [];
    }
    return list
      .filter((t) => {
        const ok = t && typeof t === 'object' && typeof t.text === 'string' && t.text.trim();
        if (!ok) warnings.push(`Eine Aufgabe ohne Text (${where}) wurde weggelassen.`);
        return ok;
      })
      .map((t) => {
        const out = { text: t.text.trim() };
        out.cat = CATS.includes(t.cat) ? t.cat : (badCats++, 'orga');
        const min = Number(t.min);
        if (Number.isFinite(min) && min > 0) out.min = Math.round(min);
        if (typeof t.detail === 'string' && t.detail.trim()) out.detail = t.detail.trim();
        if (t.optional) out.optional = true;
        // Nur sichere Links: http(s) nach außen, „#/…“ innerhalb der App
        if (t.link) {
          if (typeof t.link === 'string' && /^https?:\/\//i.test(t.link)) out.link = t.link;
          else badLinks++;
        }
        if (t.href) {
          if (typeof t.href === 'string' && /^#\/[\w\-/]*$/.test(t.href)) out.href = t.href;
          else badLinks++;
        }
        if (typeof t.deck === 'string' && t.deck.trim()) {
          out.deck = t.deck.trim();
          if (!names.has(out.deck.toLowerCase())) missingDecks.add(out.deck);
        }
        return out;
      });
  };

  let weekTasks = 0;
  let weekMin = 0;
  if (Array.isArray(def.week)) {
    def.week = Object.fromEntries(DAY_NAMES.map((d, i) => [d, def.week[i] ?? []]));
  }
  if (def.week && typeof def.week === 'object') {
    const week = {};
    for (const d of DAY_NAMES) {
      week[d] = cleanTasks(def.week[d] ?? [], `„${d}“`);
      weekTasks += week[d].length;
      weekMin += week[d].reduce((n, t) => n + (t.min ?? 0), 0);
    }
    def.week = week;
  } else delete def.week;
  if (def.days && typeof def.days === 'object') {
    const days = {};
    for (const [d, list] of Object.entries(def.days)) {
      if (!validDate(d)) {
        warnings.push(`Der Tag „${d}“ ist kein gültiges Datum und wurde weggelassen.`);
        continue;
      }
      days[d] = cleanTasks(list, d);
    }
    def.days = days;
  } else delete def.days;
  if (!weekTasks && !Object.values(def.days ?? {}).some((l) => l.length)) errors.push('Der Plan enthält keine Aufgaben („week“ oder „days“).');

  if (def.goal && !(validDate(def.goal.date) && typeof def.goal.label === 'string')) {
    warnings.push('Das Ziel („goal“) braucht ein Datum und eine Bezeichnung, es wurde weggelassen.');
    delete def.goal;
  }
  if (def.phases) def.phases = (Array.isArray(def.phases) ? def.phases : []).filter((p) => validDate(p?.from) && typeof p.name === 'string');
  if (def.notes && typeof def.notes === 'object') {
    def.notes = Object.fromEntries(Object.entries(def.notes).filter(([d, l]) => validDate(d) && Array.isArray(l)).map(([d, l]) => [d, l.filter((x) => typeof x === 'string')]));
  } else delete def.notes;
  def.milestones = (Array.isArray(def.milestones) ? def.milestones : [])
    .filter((m) => validDate(m?.date))
    .map((m, i) => ({ id: typeof m.id === 'string' && m.id ? m.id : `m${i + 1}`, date: m.date, items: (Array.isArray(m.items) ? m.items : [m.text ?? m.label ?? 'Meilenstein']).map(String) }));

  const testIds = new Set();
  def.tests = (Array.isArray(def.tests) ? def.tests : [])
    .filter((x) => {
      if (validDate(x?.date)) return true;
      warnings.push('Ein Test ohne gültiges Datum wurde weggelassen.');
      return false;
    })
    .map((x, i) => {
      let id = typeof x.id === 'string' && x.id ? x.id : `t${i + 1}`;
      while (testIds.has(id)) id += 'x';
      testIds.add(id);
      const out = { id, date: x.date, title: String(x.title ?? 'Test'), min: Number(x.min) > 0 ? Math.round(x.min) : 15, count: Number(x.count) > 0 ? Math.round(x.count) : 10, target: Number(x.target) > 0 ? Math.round(x.target) : 80 };
      if (typeof x.deck === 'string' && x.deck.trim()) {
        out.deck = x.deck.trim();
        if (!names.has(out.deck.toLowerCase())) missingDecks.add(out.deck);
      }
      if (typeof x.tag === 'string' && x.tag) out.tag = x.tag;
      out.questions = (Array.isArray(x.questions) ? x.questions : [])
        .filter((q) => q && typeof q.q === 'string' && typeof q.answer === 'string')
        .map((q) => {
          const options = [...new Set([q.answer, ...(Array.isArray(q.options) ? q.options.map(String) : [])])];
          return { q: q.q, answer: q.answer, options };
        });
      if (!out.deck && !out.questions.length) warnings.push(`Der Test „${out.title}“ hat weder ein Deck noch eigene Fragen.`);
      return out;
    });
  if (def.minimal != null) def.minimal = def.minimal !== false;

  if (missingDecks.size) warnings.push(`Diese Decks gibt es in deiner App nicht (der Knopf zum Öffnen fehlt dann): ${[...missingDecks].map((n) => `„${n}“`).join(', ')}. Prüfe die Schreibweise.`);
  if (badLinks) warnings.push(`${badLinks} unsichere oder ungültige Links wurden entfernt.`);
  if (badCats) warnings.push(`${badCats} Aufgaben hatten keine bekannte Art („cat“) und stehen jetzt unter „Wichtig“.`);
  if (validDate(def.end) && def.end < today()) warnings.push('Der Plan ist schon zu Ende (Enddatum liegt in der Vergangenheit).');

  const summary = errors.length
    ? null
    : {
        name: def.name,
        start: def.start,
        end: def.end,
        weeks: Math.ceil((Date.parse(def.end) - Date.parse(def.start)) / 864e5 / 7 + 1 / 7),
        weekTasks,
        avgMin: Math.round(weekMin / 7),
        tests: def.tests.length,
        milestones: def.milestones.length,
        goal: def.goal ?? null,
      };
  return { def: errors.length ? null : def, errors, warnings, summary };
}

// ---------- Prompt für Claude ----------
/** Decks und Ordner mit Kartenzahl und ein paar Beispielen, damit Claude passende Aufgaben planen kann */
export function deckOverview() {
  const cards = Object.values(KS.cards);
  const byDeck = new Map();
  for (const c of cards) {
    if (!byDeck.has(c.deckId)) byDeck.set(c.deckId, []);
    byDeck.get(c.deckId).push(c);
  }
  const lines = [];
  const decks = Object.values(KS.nodes)
    .filter((n) => n.type === 'deck' && byDeck.get(n.id)?.length)
    .sort((a, b) => path(a.id).map((x) => x.name).join('/').localeCompare(path(b.id).map((x) => x.name).join('/'), 'de', { numeric: true }));
  for (const d of decks.slice(0, 80)) {
    const list = byDeck.get(d.id);
    const neu = list.filter((c) => c.state === 'new' && !c.suspended).length;
    const folder = path(d.id).slice(0, -1).map((x) => x.name).join(' / ');
    const sample = list.slice(0, 3).map((c) => plainText(c.front).slice(0, 40)).filter(Boolean).map((s) => `„${s}“`).join(', ');
    lines.push(`- Deck „${d.name}“${folder ? ` (Ordner: ${folder})` : ''}: ${list.length} Karten, davon ${neu} noch neu${sample ? `. Beispiele: ${sample}` : ''}`);
  }
  if (decks.length > 80) lines.push(`- … und ${decks.length - 80} weitere Decks`);
  return lines.length ? lines.join('\n') : '- (noch keine Karten in der App)';
}

const FORMAT = `{
  "name": "Deutsch B1",              // Name des Plans (kurz)
  "start": "JJJJ-MM-TT",             // erster Tag
  "end": "JJJJ-MM-TT",               // letzter Tag
  "goal": { "date": "JJJJ-MM-TT", "label": "Prüfung B1" },          // optional, zeigt einen Countdown
  "phases": [ { "from": "JJJJ-MM-TT", "name": "Grundlagen" } ],      // optional
  "week": {                          // Vorlage je Wochentag: mo di mi do fr sa so
    "mo": [ { "cat": "karten", "min": 15, "text": "Karten wiederholen", "deck": "Exakter Deckname" },
            { "cat": "video", "min": 20, "text": "Video schauen", "link": "https://www.youtube.com/..." } ],
    "di": [ ... ], "mi": [ ... ], "do": [ ... ], "fr": [ ... ], "sa": [ ... ], "so": []
  },
  "days": { "JJJJ-MM-TT": [ ... ] }, // optional: ersetzt an diesem Tag die Wochenvorlage
  "notes": { "JJJJ-MM-TT": ["Hinweis"] },                              // optional
  "milestones": [ { "id": "m1", "date": "JJJJ-MM-TT", "items": ["Was ich dann kann"] } ],
  "tests": [ { "id": "t1", "date": "JJJJ-MM-TT", "title": "Test Woche 2", "min": 10,
               "deck": "Exakter Deckname", "count": 15, "target": 80,
               "questions": [ { "q": "Frage", "answer": "richtig", "options": ["richtig", "falsch 1", "falsch 2", "falsch 3"] } ] } ]
}`;

/** Prompt zum Kopieren. current: bestehender Plan (def), wenn er geändert werden soll. */
export function buildPrompt(current = null) {
  const t = today();
  const intro = current
    ? `Ich nutze eine Karteikarten-App mit Lernplan. Ich habe dort schon einen Lernplan (unten als JSON) und möchte ihn ändern. Frag mich kurz, was ich ändern möchte, falls ich es nicht gleich dazuschreibe. Gib mir danach den ganzen geänderten Plan zurück.`
    : `Ich nutze eine Karteikarten-App mit Lernplan und möchte mir einen persönlichen Lernplan erstellen lassen. Bitte stell mir zuerst ein paar kurze Fragen (eine Nachricht, höchstens 6 Fragen), zum Beispiel: Was ist mein Ziel und bis wann (z. B. eine Prüfung)? Wo stehe ich gerade? Wie viele Minuten habe ich an welchen Tagen? Was mache ich gern (Videos, Podcasts, Lesen, Sprechen)? Erstelle den Plan erst, wenn ich geantwortet habe.`;
  return `${intro}

Antworte mir in der Sprache, in der ich dir schreibe.

Heute ist der ${t}.

Meine Karten in der App:
${deckOverview()}

So muss der fertige Plan aussehen (die App liest ihn ein):
- Gib ihn als genau einen JSON-Codeblock aus (\`\`\`json … \`\`\`), ohne Kommentare im JSON.
- "cat" ist eine von: karten, input, video, lesen, sprechen, ueben, saetze, orga.
- "min" sind Minuten. Halte die Summe pro Tag bei der Zeit, die ich angebe.
- "deck" muss genau ein Deck- oder Ordnername aus meiner Liste oben sein. Die App zeigt dann einen Knopf, der das Deck öffnet. Neue Karten und Wiederholungen verteilt die App selbst; schreib in "text" oder "detail", wie viele neue Karten pro Tag sinnvoll sind.
- "link" ist ein https-Link (z. B. ein YouTube-Kanal oder eine Playlist). Nimm nur Links, bei denen du sicher bist, dass es sie gibt; lieber eine Kanal-Seite als ein einzelnes Video.
- Tests sind Mehrfachauswahl: Die App nimmt Karten aus "deck" (Vorderseite → richtige Rückseite) und/oder deine "questions". Plane ungefähr alle 1–2 Wochen einen kurzen Test.
- Meilensteine sagen, was ich zu einem Datum können soll.
- "optional": true markiert freiwillige Aufgaben.
${current ? '- Wichtig: Ändere keine Tage, die vor heute liegen, und behalte die Reihenfolge der Aufgaben an vergangenen Tagen bei. Die "id" von Tests und Meilensteinen bleibt gleich, sonst gehen meine Ergebnisse verloren.\n' : ''}
Aufbau (die Kommentare mit // nur zur Erklärung, nicht mit ausgeben):
${FORMAT}
${current ? `\nMein bisheriger Plan:\n\`\`\`json\n${JSON.stringify(current, null, 1)}\n\`\`\`\n` : ''}`;
}
