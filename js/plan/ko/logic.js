// Auswertungen des Koreanisch-Plans: Erledigungsgrad eines Tages, Serie, Wochenwerte.
import { allTasks, START, weekOf, isMonthTestDay, LAST_WEEK } from './plan.js';
import { getDay } from './day.js';
import { addDays, weekday } from '../dates.js';
import { S, store } from './store.js';
import { newCardsOn } from './vocab.js';
import { makeLogic } from '../core.js';

export const morningVariant = (date) => S.days[date]?.morning ?? S.settings.morning ?? 'bus';

const core = makeLogic({ getDay, allTasks, start: START, store, morningVariant, testDone: (task, date) => !!S.tests[weekOf(date)]?.done });
export const { isChecked, dayTasks, dayStatus, learned, streak, streakStats } = core;

export const weekMonday = (w) => addDays(START, (w - 1) * 7);
export const weekSunday = (w) => addDays(START, (w - 1) * 7 + 6);

/** Für welchen Wochentest ist dieser Tag zuständig? Sonntag: diese Woche; Mo–Mi: Nachholen der Vorwoche. */
export function testWeekFor(date) {
  const wd = weekday(date);
  const w = weekOf(date);
  // Bis Februar 2027 jede Woche, nach der Reise nur in Wochen mit Monatstest (letzter Sonntag im Monat)
  const has = (x) => x >= 1 && (x <= 17 || (x <= LAST_WEEK && isMonthTestDay(addDays(START, (x - 1) * 7 + 6))));
  if (wd === 6 && has(w)) return w;
  if (wd <= 2 && has(w - 1)) return w - 1;
  return null;
}

/** Vorschläge für die Wochenkennzahlen aus den abgehakten Aufgaben */
export function weekSuggestions(w) {
  let newCards = 0, inputMin = 0, speakMin = 0, daysLearned = 0, daysMissed = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekMonday(w), i);
    for (const g of newCardsOn(d)) newCards += g.to - g.from + 1;
    const { tasks } = dayTasks(d);
    for (const t of tasks) {
      if (!t.done) continue;
      if (t.cat === 'input') inputMin += t.min;
      if (t.cat === 'sprechen') speakMin += t.min;
    }
    if (learned(d)) daysLearned++;
    else daysMissed++;
  }
  return { newCards, inputHours: Math.round((inputMin / 60) * 10) / 10, speakMin, daysLearned, daysMissed };
}
