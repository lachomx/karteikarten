// Der Koreanisch-Lernplan aus „Koreanisch-Lernplan.pdf“ als Daten (früher eigene Lernplan-App, seit 28.11.2026 Teil der Lern-App).
// getDay(datum) liefert für jeden Tag die Aufgaben (morgens, abends), Hinweise und Meilensteine.
import { addDays, diffDays, weekday, range } from '../dates.js';

export const START = '2026-11-02';
export const PLAN_END = '2027-02-28';
export const TRIP_START = '2027-03-01';
export const TRIP_END = '2027-03-31';
// Seit 05.12.2026: Der Plan geht nach der Reise weiter, bis Ende 2027, in kleinerem Umfang (ca. 40 Minuten am Tag).
export const FOLLOW_START = '2027-04-01';
export const FOLLOW_END = '2027-12-31';

// ---------- Decks (Kapitel 6, Stand 02.11.: Schwerpunkt häufige Wörter) ----------
// rates: ab Datum gilt diese Anzahl neuer Karten pro Tag
// spread: das ganze Deck gleichmäßig auf jeden Tag vom Start bis zum Plan-Ende verteilen (auch Feiertage)
// cut: [Datum, n] – ab diesem Datum statt der gleichmäßigen Verteilung feste n Karten pro Tag (16.11.: 10 Karten weniger pro Tag, Trefferquote < 80 %)
// later: [Datum, n] – nach der Reise (ab FOLLOW_START) n Karten pro Tag. Während der Reise (März 2027) gibt es nie neue Karten.
export const DECKS = [
  { id: '00', file: '00_Haeufige-Woerter.csv', name: 'Häufige Wörter', dir: 'KO → DE', type: 'vocab', spread: true, cut: ['2026-11-17', 10], later: [FOLLOW_START, 4] },
  { id: '01', file: '01_Yonsei-Wortschatz.csv', name: 'Yonsei-Wortschatz', dir: 'KO → DE', type: 'vocab', spread: true, cut: ['2026-11-17', 3], later: [FOLLOW_START, 3] },
  { id: '02', file: '02_Grammatik.csv', name: 'Grammatik', dir: 'Muster + Satz', type: 'grammar', rates: [['2026-11-02', 2]] },
  { id: '03', file: '03_Sprechen-Familie.csv', name: 'Sprechen Familie', dir: 'DE → KO', type: 'speak', rates: [['2026-11-02', 4]] },
  { id: '07', file: '07_Grundwortschatz.csv', name: 'Grundwortschatz', dir: 'KO → DE', type: 'vocab', rates: [['2026-11-16', 5]] },
  { id: '04', file: '04_Sprechen-Freunde.csv', name: 'Sprechen Freunde', dir: 'DE → KO', type: 'speak', rates: [['2026-11-16', 3]] },
  { id: '05', file: '05_Klettern.csv', name: 'Klettern', dir: 'KO → DE', type: 'vocab', rates: [['2026-12-07', 3]] },
  { id: '06', file: '06_Psychologie.csv', name: 'Psychologie', dir: 'KO → DE', type: 'vocab', rates: [['2026-12-14', 3]] },
  // Seit 05.12.2026 angehängt: setzen ein, wenn 05–07 durch sind (Sprechen für die Reise, Grammatik Yonsei 3–4, Reaktionen)
  { id: '09', file: '09_Sprechen-Familie-2.csv', name: 'Sprechen: Bei der Familie', dir: 'DE → KO', type: 'speak', rates: [['2026-12-21', 2]] },
  { id: '12', file: '12_Gespraechsreaktionen.csv', name: 'Gesprächsreaktionen', dir: 'KO → DE', type: 'vocab', rates: [['2026-12-21', 1]] },
  { id: '11', file: '11_Grammatik-2.csv', name: 'Grammatik 2', dir: 'Muster + Satz', type: 'grammar', rates: [['2026-12-30', 1]] },
  { id: '10', file: '10_Sprechen-Unterwegs.csv', name: 'Sprechen: Unterwegs in Korea', dir: 'DE → KO', type: 'speak', rates: [['2027-01-11', 2]] },
  // Nach der Reise (April–Dezember 2027), seit 05.12.2026: je 1–2 pro Tag, nacheinander
  { id: '13', file: '13_Sprechen-Meinung.csv', name: 'Sprechen: Meinung und Erzählen', dir: 'DE → KO', type: 'speak', rates: [['2027-04-01', 2]] },
  { id: '15', file: '15_Gefuehle-Beziehungen.csv', name: 'Gefühle und Beziehungen', dir: 'KO → DE', type: 'vocab', rates: [['2027-05-05', 1]] },
  { id: '17', file: '17_Redewendungen.csv', name: 'Redewendungen', dir: 'KO → DE', type: 'vocab', rates: [['2027-06-09', 1]] },
  { id: '14', file: '14_Forschung-Beruf.csv', name: 'Forschung und Beruf', dir: 'KO → DE', type: 'vocab', rates: [['2027-08-06', 1]] },
  { id: '16', file: '16_Grammatik-3.csv', name: 'Grammatik 3', dir: 'Muster + Satz', type: 'grammar', rates: [['2027-09-13', 1]] },
  // 12.12.2026 (Aron): Yonsei-4-Muster direkt nach Grammatik 2 (endet 28.02.; März Reise → ab 01.04.). Nr. 18 bleibt frei für Yonsei 3, das davor kommt.
  { id: '19', file: '19_Grammatik-Yonsei-4.csv', name: 'Grammatik Yonsei 4', dir: 'Muster + Satz', type: 'grammar', rates: [['2027-04-01', 1]] },
];

/** Feiertage: Abends nur Karten, kein festes Input-Programm (neue Karten gibt es trotzdem) */
export const HOLIDAYS = new Set(['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-31', '2027-01-01', '2027-12-24', '2027-12-25', '2027-12-26', '2027-12-31']);

// ---------- Meilensteine (Kapitel 3) ----------
// Wortzahlen seit 16.11.: rund 500 sichere Wörter (Einstufung) + bis dahin eingeführte Vokabelkarten laut vokabelplan.json
export const MILESTONES = [
  { id: 'm1', date: '2026-11-29', words: 1100, items: ['ca. 1.100 Wörter (rund 330 häufige und 180 Yonsei-Wörter neu eingeführt)', 'Easy Korean mit koreanischen Untertiteln zu 70 % verstanden', '10 Höflichkeitswendungen frei abrufbar'] },
  { id: 'm2', date: '2026-12-27', words: 1650, items: ['ca. 1.650 Wörter, Grundwortschatz-Deck durch', 'ein Webtoon-Band gelesen', '10 Minuten über deinen Tag ohne Deutsch'] },
  { id: 'm3', date: '2027-01-31', words: 2100, items: ['ca. 2.100 Wörter', 'vertraute Serie mit koreanischen Untertiteln verstanden', 'erstes Videotelefonat mit den Schwiegereltern auf Koreanisch'] },
  { id: 'm4', date: '2027-02-28', words: 2450, items: ['ca. 2.450 Wörter', 'Kletter-Vlog ohne Untertitel zu 75 % verstanden', '20 Minuten Gespräch mit deiner Freundin'] },
  // Nach der Reise (seit 05.12.2026): gleiche Formel, rund 500 sichere Wörter + eingeführte Vokabelkarten
  { id: 'm5', date: '2027-06-30', words: 3200, items: ['ca. 3.200 Wörter, Deck 00 „Häufige Wörter“ fast durch', '5 Minuten frei über deine Forschung erzählen', 'Eine Folge einer vertrauten Serie mit koreanischen Untertiteln ohne Pause verstanden'] },
  { id: 'm6', date: '2027-09-30', words: 3550, items: ['ca. 3.550 Wörter', '30 Minuten Videotelefonat mit den Eltern ohne Hilfe', 'Ein kurzes Buch oder einen Webtoon-Band ganz gelesen'] },
  { id: 'm7', date: '2027-12-19', words: 3650, items: ['ca. 3.650 Wörter, alle Plan-Decks eingeführt', 'Optional: TOPIK-II-Probetest (Ziel Stufe 3–4)', 'Jahresrückblick: Aufnahmen von Februar, Juni und Dezember verglichen'] },
];

// ---------- Zielwerte für die Wochenkennzahlen (Kapitel 10) ----------
export function targets(week) {
  if (week > 21) return { newCards: 50, hitRate: 85, inputHours: 3, speakMin: 45, quiz: 80 }; // ab April 2027 (Monatstest)
  const month = week <= 4 ? 'nov' : week <= 9 ? 'dez' : 'janfeb';
  return {
    newCards: week <= 2 ? 250 : week <= 7 ? 150 : 100, // seit 16.11. an den kleineren Vokabelplan angepasst
    hitRate: 85,
    inputHours: week <= 4 ? 4 : 6,
    speakMin: { nov: 20, dez: 40, janfeb: 60 }[month],
    quiz: 80,
  };
}

// ---------- Links ----------
const yt = (q) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
const L = {
  youtube: 'https://www.youtube.com/',
  easy: yt('Easy Korean Easy Languages'),
  ttmik: yt('Talk To Me In Korean'),
  pororo: yt('뽀롱뽀롱 뽀로로'),
  yumi: 'https://comic.naver.com/search?keyword=' + encodeURIComponent('유미의 세포들'),
  climb: yt('클라이밍 브이로그'),
  psych: yt('닥터프렌즈 심리'),
  reactor: 'https://www.languagereactor.com/',
  reader: 'https://www.google.com/search?q=' + encodeURIComponent('Short Stories in Korean for Beginners Olly Richards'),
};

// ---------- YouTube-Kanäle, die Aron gerade nutzt (seit 28.11.2026) ----------
// Statt allgemeinem „YouTube-Input“ und TTMIK-Podcast: abwechselnd diese beiden Kanäle.
export const CHANNELS = {
  morning: { url: 'https://www.youtube.com/@koreanmorning/videos', name: 'Korean Morning', detail: 'Echte Alltagsgespräche zum Zuhören (z. B. Playlist „Real-life Korean Conversations“), mit koreanischen Untertiteln.' },
  didi: { url: 'https://www.youtube.com/@DidiKoreanPodcast/videos', name: 'Didi-Podcast', detail: 'Didi’s Korean Culture Podcast: koreanische Kultur in leichtem Koreanisch.' },
};
const CHANNELS_FROM = '2026-11-28';
const channelFor = (date) => (diffDays(START, date) % 2 ? CHANNELS.didi : CHANNELS.morning);
function useChannels(date, tasks) {
  if (date < CHANNELS_FROM) return tasks;
  return tasks.map((t) => {
    if (t.cat !== 'input') return t;
    if (t.link === L.ttmik && /Podcast/.test(t.text)) {
      return { ...t, text: t.text.replace(/Podcast( oder Hörbuch)?/, 'Podcast: Didi'), link: CHANNELS.didi.url, detail: [CHANNELS.didi.detail, t.detail].filter(Boolean).join(' ') };
    }
    if (t.link === L.youtube || (!t.link && /^Extensiv/.test(t.text))) {
      const ch = channelFor(date);
      return { ...t, text: `${t.text}: ${ch.name}`, link: ch.url, detail: `${ch.detail} Entspannt, nichts nachschlagen.` };
    }
    return t;
  });
}

// ---------- Aufgaben-Bausteine ----------
// cat: karten · input · sprechen · saetze · orga
const K = (min, text = 'Karten: Rest und Abendrunde', detail = 'Was morgens liegen blieb (erst „Wiederholen“, dann „Lernen“), danach die Abendrunde: die heute gelernten Karten noch einmal') => ({ cat: 'karten', min, text, detail });
const I = (min, text, link, detail) => ({ cat: 'input', min, text, link, detail });
const S = (min, text, detail) => ({ cat: 'sprechen', min, text, detail });
const Z = (min, text, detail) => ({ cat: 'saetze', min, text, detail });
const O = (min, text, detail) => ({ cat: 'orga', min, text, detail });
const opt = (t) => ({ ...t, optional: true });

const SAETZE = Z(5, 'Sätze sammeln', 'Nur Sätze mit genau einem unbekannten Wort, höchstens 5–8. Format: Satz ; Wort = Bedeutung, Übersetzung');
const SHADOW = S(5, 'Shadowing', '1–2 Minuten eines verstandenen Ausschnitts zeitgleich nachsprechen');
const GESPR = (text = 'Gespräch mit deiner Freundin', detail = 'Feste 10 Minuten, höchstens eine Korrektur am Ende. Thema aus deinem Input der Woche.') => S(10, text, detail);
const IMPORT08 = O(10, 'Gesammelte Sätze importieren', 'Massenimport in Deck „08 Eigene Sätze“, Trennzeichen Semikolon, Umkehren aus');
const WOCHENTEST = { cat: 'test', min: 15, text: 'Wochentest und Tracker', detail: 'Vokabeln, Sätze, Grammatik, Referenzvideo, Kennzahlen', isTest: true };
const EXTENSIV = I(30, 'Extensiv nach Lust', null, 'Entspannt schauen, hören oder lesen. Nichts nachschlagen, Lücken aushalten.');

// ---------- Woche 1–4 Tag für Tag (Kapitel 4) ----------
const WEEKS_1_4 = {
  // Woche 1
  '2026-11-02': [K(15, 'Abendrunde: die heutigen Karten noch einmal', 'Karten › Ordner „Tagesplan“ › Abendrunde. Ändert die Planung der Karten nicht.'), I(20, 'YouTube-Input', L.youtube, 'Leichte Videos mit koreanischen Untertiteln'), S(5, '10 Sätze laut vorlesen', 'Karten › Ordner „Tagesplan“ › Vorlesen')],
  '2026-11-03': [K(10), I(25, 'Easy Korean mit Untertiteln (extensiv)', L.easy), S(5, '10 Sätze laut vorlesen', 'Karten › Ordner „Tagesplan“ › Vorlesen')],
  '2026-11-04': [K(10), I(15, 'Talk To Me In Korean', L.ttmik), GESPR('Mit deiner Freundin die Begrüßungssätze üben')],
  '2026-11-05': [K(10), I(25, 'Pororo (extensiv, nur hören und schauen)', L.pororo), S(5, '10 Sätze laut vorlesen', 'Karten › Ordner „Tagesplan“ › Vorlesen')],
  '2026-11-06': [K(10), I(30, 'Extensiv nach Lust: YouTube-Input oder Easy Korean', L.youtube)],
  '2026-11-07': [K(15), O(10, 'Language Reactor in Chrome installieren und an einem Video testen', null), opt(I(45, 'Eine Folge mit deiner Freundin'))],
  '2026-11-08': [K(15), O(10, 'Referenzvideo festlegen (Easy Korean, 3 Min.)', 'In der App unter Einstellungen › Lernplan eintragen. Ab jetzt jede Woche dieselben 3 Minuten ohne Untertitel.'), GESPR(), WOCHENTEST],
  // Woche 2
  '2026-11-09': [K(10), I(25, 'Erster intensiver Ausschnitt mit Language Reactor', L.easy, 'Easy Korean, 3 Minuten, Satz für Satz'), Z(5, 'Sätze notieren')],
  '2026-11-10': [K(10), I(25, '유미의 세포들, Kapitel 1 (Webtoon)', L.yumi)],
  '2026-11-11': [K(10), I(20, 'Talk To Me In Korean', L.ttmik), GESPR('Gespräch: „오늘 하루 어땠어?“')],
  '2026-11-12': [K(10), I(25, 'YouTube-Input', L.youtube), S(5, 'Erster Shadowing-Versuch (1 Minute)')],
  '2026-11-13': [K(10), EXTENSIV],
  '2026-11-14': [K(15), opt(I(45, 'Eine Folge mit koreanischen Untertiteln'))],
  '2026-11-15': [K(15), WOCHENTEST, GESPR()],
  // Woche 3
  '2026-11-16': [K(10), I(25, 'Kletter-Vlog intensiv', L.climb), SAETZE],
  '2026-11-17': [K(10), I(25, 'Webtoon: 유미의 세포들', L.yumi), SHADOW],
  '2026-11-18': [K(10), I(20, 'Easy Korean intensiv', L.easy), SAETZE, GESPR('Gespräch übers Klettern')],
  '2026-11-19': [K(10), I(25, 'Graded Reader', L.reader), SHADOW],
  '2026-11-20': [K(10), EXTENSIV],
  '2026-11-21': [O(15, 'Deck 08 „Eigene Sätze“ anlegen und gesammelte Sätze importieren', 'Massenimport, Trennzeichen Semikolon, Umkehren aus'), K(15)],
  '2026-11-22': [K(15), WOCHENTEST, GESPR()],
  // Woche 4
  '2026-11-23': [K(10), I(25, 'Talk To Me In Korean intensiv', L.ttmik), SAETZE],
  '2026-11-24': [K(10), I(25, 'Webtoon: 유미의 세포들', L.yumi), GESPR()],
  '2026-11-25': [K(10), I(25, 'Kletter-Vlog intensiv', L.climb), SHADOW],
  '2026-11-26': [K(10), I(25, 'Graded Reader', L.reader), GESPR()],
  '2026-11-27': [K(10), EXTENSIV],
  '2026-11-28': [IMPORT08, K(15), I(45, 'Erste Folge 응답하라 1988 mit koreanischen Untertiteln ausprobieren')],
  '2026-11-29': [K(15), { ...WOCHENTEST, text: 'Wochen- und Monatstest', detail: 'Zusätzlich: unbekanntes Video und 2 Minuten über deine Woche aufnehmen' }, O(5, 'Dezember-Abschnitt im Plan lesen')],
};

// ---------- Wochenvorlagen Dezember, Januar, Februar (Kapitel 5) ----------
const DEZ = [
  [K(10), I(25, 'Kletter-Vlog intensiv', L.climb), SAETZE],
  [K(10), I(25, 'Webtoon', L.yumi), GESPR()],
  [K(10), I(25, 'Psychologie-Video intensiv', L.psych), SHADOW],
  [K(10), I(25, 'Serie extensiv (koreanische Untertitel)'), GESPR()],
  [K(10), EXTENSIV],
  [IMPORT08, K(15), I(45, 'Eine Folge mit deiner Freundin (koreanische Untertitel)')],
  [K(15), WOCHENTEST, GESPR()],
];
const JAN = [
  [K(10), I(25, 'Buch: 죽고 싶지만 떡볶이는 먹고 싶어', null, 'Zuerst 5 Seiten am Tag'), SAETZE],
  [K(10), I(25, 'Serie extensiv'), GESPR()],
  [K(10), I(25, 'Kletter- oder Psychologie-Video intensiv', L.climb), SHADOW],
  [S(30, 'Koreanisch-Abend beim Essen'), K(10)],
  [K(10), EXTENSIV],
  [IMPORT08, K(15), I(45, 'Eine Folge')],
  [K(15), WOCHENTEST],
];
const ROLLEN = ['Ankunft bei den Eltern', 'Familienessen', 'Restaurant mit Freunden', 'Kletterhalle', 'Apotheke', 'Taxi'];
const FEB = [
  [K(10), null /* Rollenspiel */, I(15, 'Input nach Wahl')],
  [K(10), I(30, 'Input extensiv')],
  [K(10), null /* Rollenspiel */, S(10, 'Shadowing')],
  [S(30, 'Koreanisch-Abend'), K(10)],
  [K(10), EXTENSIV],
  [IMPORT08, I(45, 'Eine Folge oder ein Kletter-Vlog', L.climb)],
  [K(15), WOCHENTEST],
];

// ---------- Nach der Reise: April bis Dezember 2027 (ca. 40 Minuten am Tag) ----------
const CLAUDE = (min = 15) => ({ cat: 'sprechen', min, text: 'Gespräch mit Claude (Sprachfunktion)', link: 'https://claude.ai/new', detail: 'Auf Koreanisch über deinen Tag, deine Forschung oder ein Thema aus deinem Input. Fehler am Ende sammeln lassen.' });
const NACH = [
  [K(10), I(15, 'Input intensiv', L.youtube, 'Ein kurzer Ausschnitt mit Language Reactor, Satz für Satz'), SAETZE],
  [K(10), GESPR(), SHADOW],
  [K(10), I(20, 'Lesen: Webtoon oder Buch', L.yumi, 'Ca. 5 Seiten, unbekannte Wörter nur markieren')],
  [K(10), CLAUDE(15)],
  [K(10), EXTENSIV],
  [IMPORT08, K(10), opt(I(45, 'Eine Folge mit koreanischen Untertiteln'))],
  [K(10), S(10, 'Wochenrückblick', '2 Minuten auf Koreanisch über deine Woche erzählen und aufnehmen')],
];

// ---------- Morgens (Kapitel 2) ----------
function morning(date, week) {
  if (date >= TRIP_START && date <= TRIP_END) return { trip: [K(15, 'Wiederholungen', 'Damit nichts liegen bleibt. Keine neuen Karten.')] };
  const walk = week >= 3
    ? [I(15, 'Podcast oder Hörbuch', L.ttmik, 'Folgen am Vorabend herunterladen'), S(5, 'Selbstgespräch auf Koreanisch', '„오늘은 … 할 거예요“ – laut oder leise')]
    : [I(20, 'Podcast oder Hörbuch', L.ttmik, 'Folgen am Vorabend herunterladen')];
  return {
    bus: [K(15, 'Karten am Handy', 'Tagesplan: erst „Wiederholen“, dann die neuen Karten in „Lernen“'), I(5, 'Podcast', L.ttmik)],
    walk,
  };
}

// ---------- Tag zusammensetzen ----------
export function weekOf(date) {
  return Math.floor(diffDays(START, date) / 7) + 1;
}
export const LAST_WEEK = weekOf(FOLLOW_END);

export function phaseOf(date) {
  const w = weekOf(date);
  if (date < START) return { name: 'Vor dem Start', short: 'Vorbereitung' };
  if (date > FOLLOW_END) return { name: 'Plan abgeschlossen', short: 'Fertig' };
  if (date > TRIP_END) {
    if (date < '2027-07-01') return { name: 'Nach Korea · Festigen', short: 'Festigen' };
    if (date < '2027-10-01') return { name: 'Sommer · Ausbauen', short: 'Ausbauen' };
    return { name: 'Herbst · Frei sprechen', short: 'Frei sprechen' };
  }
  if (date >= TRIP_START) return { name: 'März · In Korea', short: 'Korea' };
  const names = { 1: 'Start und Reaktivieren', 2: 'Rhythmus finden', 3: 'Neue Wörter, Sentence Mining startet', 4: 'Alles läuft zusammen' };
  if (w <= 4) return { name: `November · ${names[w]}`, short: 'November' };
  if (w <= 9) return { name: 'Dezember · Wortschatz ausbauen', short: 'Dezember' };
  if (w <= 13) return { name: 'Januar · Input übernimmt', short: 'Januar' };
  return { name: 'Februar · Generalprobe für Korea', short: 'Februar' };
}

/** Letzter Sonntag des Monats → Monatstest */
export function isMonthTestDay(date) {
  return weekday(date) === 6 && addDays(date, 7).slice(5, 7) !== date.slice(5, 7) && date >= START && (date <= PLAN_END || (date >= FOLLOW_START && date <= FOLLOW_END));
}

// Aktiver Abruf (Deutsch → Koreanisch) kostet mit der Zeit mehr Kartenzeit; sie geht vom längsten Input-Block ab.
const ACTIVE_HINT = ' Karten mit #aktiv: den Satz laut auf Koreanisch sagen, dann aufdecken.';
function shiftToCards(date, tasks) {
  const extra = date > PLAN_END ? 0 : date >= '2027-01-04' ? 10 : date >= '2026-12-01' ? 5 : 0;
  const card = tasks.find((t) => t.cat === 'karten');
  if (!card) return tasks;
  if (date >= '2026-11-10') card.detail = (card.detail ?? '') + ACTIVE_HINT;
  const input = tasks.filter((t) => t.cat === 'input' && !t.optional && t.min - extra >= 10).sort((a, b) => b.min - a.min)[0];
  if (extra && input) {
    input.min -= extra;
    card.min += extra;
  }
  return tasks;
}

// Ziel: ca. 60 Minuten pro Tag bis zur Reise. Fehlt Zeit (vor allem am Wochenende), kommt passender Zusatz dazu.
const DAILY_TARGET = 60;
const FOLLOW_TARGET = 40; // nach der Reise
function topUp(date, week, wd, morningMin, tasks) {
  if (date >= TRIP_START && date <= TRIP_END) return tasks;
  const target = date > TRIP_END ? FOLLOW_TARGET : DAILY_TARGET;
  const have = morningMin + tasks.filter((t) => !t.optional).reduce((n, t) => n + t.min, 0);
  let gap = Math.round((target - have) / 5) * 5;
  if (gap < 10) return tasks;
  // Eine freiwillige Folge zählt dann fest mit (bei Bedarf gekürzt)
  const out = tasks.map((t) => {
    if (!(t.optional && t.cat === 'input' && gap >= 20)) return t;
    const min = Math.min(t.min, gap);
    gap -= min;
    return { ...t, min, optional: false };
  });
  if (gap >= 20) {
    out.push(S(10, week >= 14 && date <= PLAN_END ? 'Rollenspiel oder freies Erzählen' : 'Selbstgespräch oder Shadowing', week >= 14 && date <= PLAN_END ? 'Eine Situation aus Korea durchspielen (Taxi, Restaurant, bei den Eltern)' : '1–2 Minuten aus deinem Input nachsprechen oder laut über deinen Tag erzählen'));
    gap -= 10;
  }
  if (gap >= 10) out.push(I(gap, wd >= 5 || HOLIDAYS.has(date) ? 'Extensiver Input nach Lust' : 'Zusätzlicher Input', L.youtube, 'Serie, Webtoon, Kletter-Vlog oder YouTube – entspannt, nichts nachschlagen'));
  return out;
}

// Shadowing-Aufgaben öffnen ab 05.12.2026 den Text der Woche in der App (Knopf „Üben“, Texte in shadowing.json)
const SHADOW_FROM = '2026-12-05';
const withShadow = (date, tasks) => (date < SHADOW_FROM ? tasks : tasks.map((t) => (/Shadowing/.test(t.text)
  ? { ...t, min: Math.max(t.min, 10), href: '#/shadowing/woche', button: 'Üben', detail: 'Text der Woche: erst Satz für Satz nachsprechen, dann mitsprechen, zuletzt ohne Text.' }
  : t)));
const withIds = (date, slot, tasks) => tasks.filter(Boolean).map((t, i) => ({ ...t, id: `${date}:${slot}:${i}` }));

export function getDay(date) {
  const week = weekOf(date);
  const wd = weekday(date);
  const day = { date, week, phase: phaseOf(date), wd, morning: null, evening: [], notes: [], holiday: HOLIDAYS.has(date), inPlan: date >= START && date <= FOLLOW_END };
  if (!day.inPlan) return day;

  if (day.holiday) {
    day.evening = withIds(date, 'e', topUp(date, week, wd, 0, shiftToCards(date, [K(15, 'Karten', 'Feiertag: neue Karten und Wiederholungen'), I(30, 'Eine Folge mit koreanischen Untertiteln', null, 'Gern mit deiner Freundin oder der Familie')])));
    day.notes.push('Feiertag: entspannt lernen, gern zusammen mit deiner Freundin.');
    return day;
  }

  if (wd < 5 || (date >= TRIP_START && date <= TRIP_END)) {
    const m = morning(date, week);
    day.morning = Object.fromEntries(Object.entries(m).map(([k, v]) => [k, withIds(date, 'm-' + k, useChannels(date, v))]));
  }

  let tasks;
  if (date > TRIP_END) {
    tasks = [...NACH[wd]];
    if (wd === 6 && isMonthTestDay(date)) tasks.push({ ...WOCHENTEST, text: 'Monatstest und Tracker', detail: 'Vokabeln, Sätze, Grammatik, Referenzvideo, Kennzahlen. Dazu 2 Minuten über deinen Monat aufnehmen.' });
  } else if (date >= TRIP_START) {
    tasks = [Z(10, '5 Sätze notieren, die du heute gehört oder gebraucht hast', 'Nach der Reise importieren'), S(0, 'Bestellungen, Fragen und Smalltalk selbst übernehmen', 'Deine Freundin springt nur ein, wenn du festhängst.')];
    if (wd === 5) tasks.push(opt(S(0, 'Eine Boulderhalle besuchen', 'Auf Naver Map nach „클라이밍“ oder „볼더링“ suchen')));
  } else if (WEEKS_1_4[date]) {
    tasks = WEEKS_1_4[date];
  } else if (week <= 9) {
    tasks = [...DEZ[wd]];
  } else if (week <= 13) {
    tasks = [...JAN[wd]];
  } else {
    const roleIdx = (week - 14) * 2 + (wd === 2 ? 1 : 0);
    tasks = FEB[wd].map((t) => t ?? S(15, `Rollenspiel: ${ROLLEN[roleIdx % ROLLEN.length]}`, 'Mit deiner Freundin, 15 Minuten'));
  }
  tasks = tasks.map((t) => ({ ...t }));
  // Ohne Pendeln (Wochenende) sind die Abendkarten die Hauptrunde des Tages
  if (!day.morning) for (const t of tasks) if (t.cat === 'karten' && t.text === 'Karten: Rest und Abendrunde') Object.assign(t, { text: 'Karten', detail: 'Tagesplan: erst „Wiederholen“, dann die neuen Karten in „Lernen“' });

  // Besondere Tage
  const extra = {
    '2027-01-09': [O(10, 'Videotelefonat vorbereiten: 5 Fragen an die Eltern', 'Höflichkeitsformen aus Deck 03 nutzen')],
    '2027-01-10': [S(10, 'Erstes Videotelefonat mit den Eltern auf Koreanisch')],
    '2027-02-06': [O(10, 'Videotelefonat vorbereiten: Fragen und Themen')],
    '2027-02-07': [S(15, 'Videotelefonat mit den Eltern')],
    '2027-02-27': [O(10, 'Videotelefonat vorbereiten')],
    '2027-02-28': [S(15, 'Videotelefonat mit den Eltern'), O(15, 'Abschlusstest: Aufnahmen von November, Dezember und Februar vergleichen')],
    '2027-04-03': [O(20, 'Sätze aus Korea importieren', 'Deine Notizen aus dem März als „Satz;Bedeutung“ in Deck 08, Umkehren aus')],
    '2027-04-04': [O(10, 'Rückblick Korea: Was hat geklappt, was fehlte?', 'Drei Situationen notieren, in denen dir Wörter fehlten – daraus werden eigene Sätze')],
    '2027-06-27': [O(10, 'Halbzeit 2027: Einstufung wiederholen', 'Gleiches Vorgehen wie im November 2026: welche Wortbänder sitzen?')],
    '2027-12-19': [O(15, 'Jahresrückblick: Aufnahmen von Februar, Juni und Dezember vergleichen', 'Danach entscheiden, wie es 2028 weitergeht')],
  }[date];
  if (extra) tasks.push(...extra);

  // Tagebuch ab 14.12. jeden Abend
  if (date >= '2026-12-14' && date <= PLAN_END) {
    tasks.push(Z(5, 'Tagebuch: 3 Sätze', wd === 6 ? 'Heute korrigiert deine Freundin die Sätze der Woche' : 'Einmal pro Woche korrigiert deine Freundin'));
  }
  // Februar: Sprech-Decks noch einmal komplett laut durchgehen (je Woche ein Samstag)
  if (week >= 14 && week <= 17 && wd === 5) tasks.push(O(15, 'Deck 03 oder 04 komplett laut durchgehen', 'Abwechselnd: Familie und Freunde; Reise- und Arztwortschatz aus Deck 01 auffrischen'));

  if (isMonthTestDay(date) && date <= PLAN_END) {
    const t = tasks.find((x) => x.isTest);
    if (t) Object.assign(t, { text: 'Wochen- und Monatstest', detail: 'Zusätzlich: unbekanntes Video und 2 Minuten über deine Woche aufnehmen' });
  }

  const morningMin = day.morning ? (day.morning.bus ?? day.morning.trip ?? []).reduce((n, t) => n + t.min, 0) : 0;
  day.evening = withIds(date, 'e', useChannels(date, topUp(date, week, wd, morningMin, withShadow(date, date < TRIP_START ? shiftToCards(date, tasks) : tasks))));
  if (date > TRIP_END && date <= '2027-04-30') day.notes.push('April: Neue Karten wieder mit kleinerem Tempo. Was dir in Korea gefehlt hat, kommt als eigene Sätze in Deck 08.');

  // Hinweise
  if (week >= 10 && week <= 13 && date <= PLAN_END) day.notes.push('Januar: Hauptquelle für neue Karten ist Deck 08 mit ca. 8 eigenen Sätzen pro Tag.');
  if (week >= 5 && week <= 9) day.notes.push('Dezember: Serien am Fernseher nur noch mit koreanischen Untertiteln. Intensiv zu extensiv 40 : 60.');
  if (week >= 14 && date <= PLAN_END) day.notes.push('Februar: Wiederholungen und eigene Sätze. Optional 4–6 Tutorstunden als Generalprobe.');
  if (date === '2026-12-23') day.notes.push('Ab morgen Feiertage: abends nur Karten, alles andere freiwillig.');
  return day;
}

export function allTasks(day, morningVariant) {
  const m = day.morning ? day.morning[morningVariant] ?? day.morning.trip ?? Object.values(day.morning)[0] : [];
  return [...(m ?? []), ...day.evening];
}

export const planDays = () => range(START, FOLLOW_END);
