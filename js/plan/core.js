// Gemeinsame Bausteine aller Lernpläne: Speicher je Plan und die Auswertung (Haken, Serie).
// Jeder Plan hat einen eigenen Stand in localStorage; jeder Eintrag trägt einen Zeitstempel t,
// damit sich die Stände mehrerer Geräte zusammenführen lassen (siehe plan/sync.js).
import { isTestDb } from '../store.js';
import { addDays } from './dates.js';

export const TEST_MODE = isTestDb;

const empty = () => ({ days: {}, decks: {}, tests: {}, milestones: {}, settings: { t: 0, morning: 'bus', refVideo: '' } });

/** Speicher für einen Plan. key: localStorage-Schlüssel, row: Zeilen-ID in Supabase (kind „meta“). */
export function createStore(key, row) {
  const storageKey = TEST_MODE ? key.replace(/-v(\d+)$/, '-test-v$1') : key;
  const load = () => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) return { ...empty(), ...JSON.parse(raw) };
    } catch (e) {
      console.warn('Stand konnte nicht gelesen werden', e);
    }
    return empty();
  };
  const S = load();
  const listeners = new Set();
  const now = () => Date.now();

  function save({ silent = false } = {}) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(S));
    } catch (e) {
      console.warn('Speichern fehlgeschlagen', e);
    }
    if (!silent) listeners.forEach((fn) => fn());
  }

  const store = {
    S,
    row,
    onSave: (fn) => listeners.add(fn),
    save,
    updateDay(date, fn) {
      const d = S.days[date] ?? { checked: {} };
      fn(d);
      d.t = now();
      S.days[date] = d;
      save();
    },
    updateDeck(id, patch) {
      S.decks[id] = { ...(S.decks[id] ?? {}), ...patch, t: now() };
      save();
    },
    setTest(id, data) {
      S.tests[id] = { ...data, t: now() };
      save();
    },
    setMilestone(id, done) {
      S.milestones[id] = { done, t: now() };
      save();
    },
    updateSettings(patch) {
      Object.assign(S.settings, patch, { t: now() });
      save();
    },
    /** Fremden Stand einarbeiten; je Eintrag gewinnt der neuere. Gibt zurück, ob sich lokal etwas geändert hat. */
    merge(remote) {
      let changed = false;
      for (const coll of ['days', 'decks', 'tests', 'milestones']) {
        for (const [k, v] of Object.entries(remote[coll] ?? {})) {
          if (!S[coll][k] || (v.t ?? 0) > (S[coll][k].t ?? 0)) {
            S[coll][k] = v;
            changed = true;
          }
        }
      }
      if (remote.settings && (remote.settings.t ?? 0) > (S.settings.t ?? 0)) {
        S.settings = remote.settings;
        changed = true;
      }
      if (changed) save({ silent: true });
      return changed;
    },
    snapshot: () => ({ days: S.days, decks: S.decks, tests: S.tests, milestones: S.milestones, settings: S.settings }),
    replaceAll(data) {
      const e = empty();
      for (const k of Object.keys(e)) S[k] = data[k] ?? e[k];
      save();
    },
  };
  return store;
}

/**
 * Auswertung eines Plans. plan braucht: getDay(date), allTasks(day, variant), start, store,
 * optional morningVariant(date) und testDone(task, date).
 */
export function makeLogic(plan) {
  const S = plan.store.S;
  const variant = (date) => plan.morningVariant?.(date) ?? null;
  const isChecked = (date, task) => (task.isTest && plan.testDone?.(task, date)) || !!S.days[date]?.checked?.[task.id];

  function dayTasks(date) {
    const day = plan.getDay(date);
    return { day, tasks: plan.allTasks(day, variant(date)).map((t) => ({ ...t, done: isChecked(date, t) })) };
  }
  /** 'none' | 'min' | 'part' | 'full' | 'off' (außerhalb des Plans) */
  function dayStatus(date) {
    const { day, tasks } = dayTasks(date);
    const ds = S.days[date];
    const required = tasks.filter((t) => !t.optional);
    const done = required.filter((t) => t.done).length;
    if (!day.inPlan && !ds) return 'off';
    if (required.length && done === required.length) return 'full';
    if (ds?.minimal) return 'min';
    if (done > 0 || tasks.some((t) => t.done)) return 'part';
    return 'none';
  }
  const learned = (date) => ['min', 'part', 'full'].includes(dayStatus(date));
  /** Aktuelle Serie: Tage am Stück mit Lernen. Ist heute noch nichts erledigt, zählt die Serie bis gestern. */
  function streak(today) {
    let d = learned(today) ? today : addDays(today, -1);
    let n = 0;
    while (d >= plan.start && learned(d)) {
      n++;
      d = addDays(d, -1);
    }
    return n;
  }
  function streakStats(today) {
    let longest = 0, cur = 0, total = 0;
    for (let d = plan.start; d <= today; d = addDays(d, 1)) {
      if (learned(d)) {
        cur++;
        total++;
        longest = Math.max(longest, cur);
      } else cur = 0;
    }
    return { current: streak(today), longest, total };
  }
  return { isChecked, dayTasks, dayStatus, learned, streak, streakStats };
}
