// Offline-Unterstützung: erst Netzwerk, bei fehlender Verbindung aus dem Cache.
const CACHE = 'karteikarten-v50';
const SHELL = ['./', 'index.html', 'styles.css', 'js/app.js', 'js/store.js', 'js/scheduler.js', 'js/ui.js', 'js/importer.js', 'js/sync.js', 'js/audio.js', 'js/daily.js', 'js/shadowing.js', 'js/podcast.js', 'shadowing.json', 'vokabelplan.json', 'manifest.webmanifest', 'icon.svg',
  // Lernplan-Bereich (seit v28)
  'plan.css', 'js/plan/core.js', 'js/plan/dates.js', 'js/plan/csv.js', 'js/plan/chart.js', 'js/plan/ui.js', 'js/plan/generic.js', 'js/plan/registry.js', 'js/plan/sync.js', 'js/plan/view.js', 'js/plan/own.js', 'js/plan/own-view.js', 'js/plan/klausur.js', 'js/plan/klausur-e.js',
  'js/plan/ko/index.js', 'js/plan/ko/day.js', 'js/plan/ko/plan.js', 'js/plan/ko/store.js', 'js/plan/ko/logic.js', 'js/plan/ko/vocab.js', 'js/plan/ko/test.js', 'plans/index.json',
  'decks/00_Haeufige-Woerter.csv', 'decks/01_Yonsei-Wortschatz.csv', 'decks/02_Grammatik.csv', 'decks/03_Sprechen-Familie.csv', 'decks/04_Sprechen-Freunde.csv',
  'decks/05_Klettern.csv', 'decks/06_Psychologie.csv', 'decks/07_Grundwortschatz.csv',
  'decks/09_Sprechen-Familie-2.csv', 'decks/10_Sprechen-Unterwegs.csv', 'decks/11_Grammatik-2.csv', 'decks/12_Gespraechsreaktionen.csv',
  'decks/13_Sprechen-Meinung.csv', 'decks/14_Forschung-Beruf.csv', 'decks/15_Gefuehle-Beziehungen.csv', 'decks/16_Grammatik-3.csv', 'decks/17_Redewendungen.csv'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    // no-cache: beim Server nachfragen, ob es eine neue Version gibt (statt veraltete Dateien aus dem Browser-Cache)
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
