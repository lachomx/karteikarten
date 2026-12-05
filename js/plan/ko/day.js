// Tag des Koreanisch-Plans mit Vokabel-Pause (seit 28.11.2026).
// plan.js bleibt frei von App-Abhängigkeiten (die Node-Skripte in Koreanisch/tools lesen es);
// die Pause steht in den Einstellungen des Tagesplan-Agenten (settings.daily.pauses) und wird hier eingerechnet.
import { getDay as baseDay, TRIP_START, TRIP_END } from './plan.js';
import { pauseOn } from '../../daily.js';

export const CLAUDE_TALK = {
  cat: 'sprechen',
  text: 'Gespräch mit Claude (Sprachfunktion)',
  detail: 'Auf Koreanisch über deinen Tag oder ein Thema aus deinem Input sprechen. Bitte Claude, am Ende deine häufigsten Fehler kurz zu sammeln.',
  link: 'https://claude.ai/new',
};

/** Während einer Pause: Karten nur noch Wiederholungen (höchstens 10 Min.), die frei werdende Zeit wird ein Gespräch mit Claude */
function withPause(day) {
  let freed = 0;
  const cut = (t) => {
    if (t.cat !== 'karten') return t;
    const min = Math.min(t.min, 10);
    freed += t.min - min;
    return { ...t, min, text: 'Karten: nur Wiederholungen', detail: 'Vokabel-Pause: keine neuen Karten. Im Tagesplan nur „Wiederholen“, damit sich nichts staut.', paused: true };
  };
  const morning = day.morning ? Object.fromEntries(Object.entries(day.morning).map(([k, v]) => [k, v.map(cut)])) : null;
  const freedMorning = freed;
  freed = 0;
  const evening = day.evening.map(cut);
  // Morgens zählt die Bus-Variante (dort liegen die Karten); Gespräch abends, im Bus spricht es sich schlecht
  const min = Math.max(10, Math.round((freed + freedMorning) / 5) * 5);
  evening.push({ ...CLAUDE_TALK, min, id: `${day.date}:e:pause` });
  return { ...day, morning, evening, paused: true, notes: [...day.notes, 'Vokabel-Pause: keine neuen Karten. Wiederholungen laufen weiter, dazu sprichst du mit Claude.'] };
}

export function getDay(date) {
  const day = baseDay(date);
  if (!day.inPlan || (date >= TRIP_START && date <= TRIP_END) || !pauseOn(date)) return day;
  return withPause(day);
}
