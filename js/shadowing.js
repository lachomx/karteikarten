// Shadowing: kurze koreanische Texte mit Audio Satz für Satz (Stimme Ji Yeong, ElevenLabs).
// Daten: shadowing.json (erzeugt mit Koreanisch/Shadowing/bauen.py), Audio bei der Lernplan-App (lernplan/shadowing/<id>/<n>.mp3).
// Routen: #/shadowing (Übersicht), #/shadowing/woche (Text der Woche), #/shadowing/<id>.
import { icon, esc, toast } from './ui.js';
import { stop as stopCardAudio } from './audio.js';

let data = null;
const LOG_KEY = 'shadowing-log'; // pro Gerät: { <id>: ['JJJJ-MM-TT', …] }
const PREF_KEY = 'shadowing-prefs';

async function load() {
  if (!data) data = await (await fetch('shadowing.json')).json();
  return data;
}
const read = (k, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// Testmodus: ?datum=JJJJ-MM-TT simuliert einen Tag (wie im Plan-Bereich)
const simDate = () => new URLSearchParams(location.search).get('datum');

/** Text der Woche: jede Woche (ab Montag, 07.12.2026) der nächste Text, danach von vorn */
export function weekTextId(texts, start, date = simDate() ?? todayKey()) {
  const days = Math.floor((Date.parse(date) - Date.parse(start)) / 864e5);
  const i = days < 0 ? 0 : Math.floor(days / 7) % texts.length;
  return texts[i].id;
}

// ---------- Wiedergabe ----------
let player = null;
let run = 0; // laufende Wiedergabe; jede neue Aktion bricht die alte ab
let timer = null;
function halt() {
  run++;
  clearTimeout(timer);
  if (player) player.pause();
}
const wait = (ms, id) => new Promise((res) => (timer = setTimeout(() => res(id === run), ms)));
/** Spielt einen Satz; liefert die Dauer in ms oder null bei Abbruch/Fehler */
function playOne(url, rate, id) {
  return new Promise((res) => {
    player ??= new Audio();
    player.src = url;
    player.playbackRate = rate;
    player.preservesPitch = true;
    const t0 = performance.now();
    player.onended = () => res(id === run ? performance.now() - t0 : null);
    player.onerror = () => res(null);
    player.play().catch(() => res(null));
  });
}

export async function viewShadowing(app, parts, tabbar) {
  const d = await load();
  const [, sel] = parts;
  if (!sel) return list(app, d, tabbar);
  const id = sel === 'woche' ? weekTextId(d.texts, d.start) : sel;
  const t = d.texts.find((x) => x.id === id);
  if (!t) return list(app, d, tabbar);
  player_(app, d, t, sel === 'woche');
}

function list(app, d, tabbar) {
  halt();
  const log = read(LOG_KEY, {});
  const wk = weekTextId(d.texts, d.start);
  const w = d.texts.find((x) => x.id === wk);
  app.innerHTML = `
    <header class="topbar"><a class="icon-btn" href="#/plan" aria-label="Zurück">${icon.back}</a><h1>Shadowing</h1><span class="icon-btn"></span></header>
    <main class="page with-tabbar shadow">
      <p class="page-sub">Kurze Texte zum Nachsprechen und Mitsprechen, gesprochen von Ji Yeong. Jede Woche ist ein Text dran.</p>
      <a class="sh-week" href="#/shadowing/woche">
        <span class="sh-kicker">Text der Woche</span>
        <b>${esc(w.title)}</b>
        <span class="muted small">${esc(w.topic)} · ${esc(w.register)} · ${w.sentences.length} Sätze</span>
        <span class="btn primary">${icon.play} Üben</span>
      </a>
      <h2 class="sh-h">Alle Texte</h2>
      <div class="sh-list">
        ${d.texts.map((x, i) => {
          const n = (log[x.id] ?? []).length;
          return `<a class="sh-item" href="#/shadowing/${x.id}">
            <span class="sh-no">${i + 1}</span>
            <span class="sh-main"><b>${esc(x.title)}</b><small>${esc(x.topic)} · ${esc(x.register)}</small></span>
            <span class="muted small">${n ? `${n}× geübt` : ''}</span>${icon.chevRight ?? ''}
          </a>`;
        }).join('')}
      </div>
    </main>
    ${tabbar('plan')}`;
}

function player_(app, d, t, isWeek) {
  halt();
  stopCardAudio?.();
  const prefs = { mode: 'nach', rate: 1, ko: true, de: true, ...read(PREF_KEY, {}) };
  const url = (i) => `${d.audioBase}${t.id}/${i + 1}.mp3`;
  const log = read(LOG_KEY, {});
  const times = (log[t.id] ?? []).length;
  app.innerHTML = `
    <header class="topbar"><a class="icon-btn" href="#/shadowing" aria-label="Zurück">${icon.back}</a><h1>${esc(t.title)}</h1><span class="icon-btn"></span></header>
    <main class="page with-tabbar shadow">
      <p class="page-sub">${isWeek ? '<b>Text der Woche</b> · ' : ''}${esc(t.topic)} · ${esc(t.register)}${times ? ` · ${times}× geübt` : ''}</p>
      <div class="sh-focus">${icon.speaker}<div><b>Worauf achten</b><span>${esc(t.focus)}</span></div></div>
      <details class="sh-how">
        <summary>So gehst du vor (ca. 10 Minuten)</summary>
        <ol>
          <li><b>Anhören</b> mit Deutsch: einmal „Ganzer Text“ im Modus Mitsprechen, nur zuhören.</li>
          <li><b>Nachsprechen</b>: Modus Nachsprechen, nach jedem Satz in der Pause laut wiederholen. Schwierige Sätze antippen oder mit ↻ dreimal üben.</li>
          <li><b>Mitsprechen</b> mit Text: Modus Mitsprechen, zeitgleich sprechen, auf Melodie und Tempo achten.</li>
          <li><b>Ohne Text</b>: Koreanisch ausblenden und noch einmal mitsprechen.</li>
        </ol>
      </details>
      <div class="sh-ctrl">
        <div class="seg sh-seg" data-k="mode"><button data-v="nach" class="${prefs.mode === 'nach' ? 'active' : ''}">Nachsprechen</button><button data-v="mit" class="${prefs.mode === 'mit' ? 'active' : ''}">Mitsprechen</button></div>
        <div class="seg sh-seg" data-k="rate"><button data-v="0.8" class="${prefs.rate === 0.8 ? 'active' : ''}">0,8×</button><button data-v="1" class="${prefs.rate === 1 ? 'active' : ''}">1×</button><button data-v="1.1" class="${prefs.rate === 1.1 ? 'active' : ''}">1,1×</button></div>
        <div class="sh-toggles">
          <label><input type="checkbox" data-t="ko" ${prefs.ko ? 'checked' : ''}/> Koreanisch</label>
          <label><input type="checkbox" data-t="de" ${prefs.de ? 'checked' : ''}/> Deutsch</label>
        </div>
      </div>
      <ol class="sh-sents ${prefs.ko ? '' : 'hide-ko'} ${prefs.de ? '' : 'hide-de'}">
        ${t.sentences.map((s, i) => `<li data-i="${i}">
          <div class="sh-text" data-play="${i}"><div class="sh-ko">${esc(s.ko)}</div><div class="sh-de muted">${esc(s.de)}</div></div>
          <button class="icon-btn small" data-rep="${i}" aria-label="Satz dreimal üben">↻</button>
        </li>`).join('')}
      </ol>
      <div class="sh-bottom">
        <button class="btn primary big" data-all>${icon.play} Ganzer Text</button>
        <button class="btn ghost" data-done>${icon.check} Heute geübt</button>
      </div>
      ${t.audio ? '' : '<p class="muted small">Für diesen Text gibt es noch kein Audio.</p>'}
    </main>`;

  const rows = [...app.querySelectorAll('.sh-sents li')];
  const allBtn = app.querySelector('[data-all]');
  const mark = (i) => rows.forEach((r, j) => r.classList.toggle('on', j === i));
  const idle = () => {
    mark(-1);
    allBtn.innerHTML = `${icon.play} Ganzer Text`;
    allBtn.dataset.playing = '';
  };
  // Pause zum Nachsprechen: so lang wie der Satz plus Luft
  const gapAfter = (ms) => (prefs.mode === 'nach' ? ms * 1.2 + 900 : 500);

  async function playRange(indices, repeat = 1) {
    halt();
    const id = run;
    allBtn.innerHTML = `${icon.stop} Stopp`;
    allBtn.dataset.playing = '1';
    for (const i of indices) {
      for (let r = 0; r < repeat; r++) {
        mark(i);
        rows[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        const ms = await playOne(url(i), prefs.rate, id);
        if (ms == null || id !== run) return;
        if (!(await wait(gapAfter(ms), id))) return;
      }
    }
    if (id === run) idle();
  }

  allBtn.onclick = () => (allBtn.dataset.playing ? (halt(), idle()) : playRange(t.sentences.map((_, i) => i)));
  app.querySelectorAll('[data-play]').forEach((el) => (el.onclick = () => playRange([+el.dataset.play])));
  app.querySelectorAll('[data-rep]').forEach((el) => (el.onclick = () => playRange([+el.dataset.rep], 3)));
  app.querySelectorAll('.sh-seg').forEach((seg) =>
    seg.querySelectorAll('button').forEach((b) => (b.onclick = () => {
      const k = seg.dataset.k;
      prefs[k] = k === 'rate' ? Number(b.dataset.v) : b.dataset.v;
      write(PREF_KEY, prefs);
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      if (player && k === 'rate') player.playbackRate = prefs.rate;
    })));
  const sents = app.querySelector('.sh-sents');
  app.querySelectorAll('[data-t]').forEach((c) => (c.onchange = () => {
    prefs[c.dataset.t] = c.checked;
    write(PREF_KEY, prefs);
    sents.classList.toggle('hide-' + c.dataset.t, !c.checked);
  }));
  app.querySelector('[data-done]').onclick = () => {
    const l = read(LOG_KEY, {});
    const day = simDate() ?? todayKey();
    l[t.id] = [...new Set([...(l[t.id] ?? []), day])];
    write(LOG_KEY, l);
    toast('Eingetragen – gut gemacht!');
  };
  // Beim Verlassen der Seite nicht weiterspielen
  const off = () => {
    if (!location.hash.startsWith('#/shadowing/' + (isWeek ? 'woche' : t.id))) {
      halt();
      window.removeEventListener('hashchange', off);
    }
  };
  window.addEventListener('hashchange', off);
}
