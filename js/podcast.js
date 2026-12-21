// Lernpodcast: Folgen zu einem Deck (Feld „podcast“ am Deck: [{ id, title, min, mb }]).
// Die Tondateien liegen privat unter <user-id>/<id> im Bucket „audio“, nie im Repo; geladene Folgen bleiben auf dem Gerät.
import { S, getAudio, putAudio } from './store.js';
import { currentUser, supabaseClient } from './sync.js';
import { icon, esc, toast } from './ui.js';

// Ein Player für die ganze App: Er läuft weiter, wenn die Ansicht neu gezeichnet oder gewechselt wird
const audio = new Audio();
audio.preload = 'auto';
let playing = null; // { deckId, ep }
let resumeAt = 0; // Stelle, zu der nach dem Laden gesprungen wird
const urls = {}; // id → Objekt-URL der gespeicherten Datei
const loading = new Set();
const RATES = [1, 1.15, 1.3, 1.5, 0.85];

const posKey = (id) => `podcast-pos-${id}`;
const position = (id) => Number(localStorage.getItem(posKey(id))) || 0;
const rate = () => Number(localStorage.getItem('podcast-rate')) || 1;
export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const podcastSub = (d) => `${d.podcast.length} ${d.podcast.length === 1 ? 'Folge' : 'Folgen'} · ${d.podcast.reduce((n, e) => n + e.min, 0)} Min.`;

function savePosition() {
  if (playing && audio.readyState && !resumeAt) localStorage.setItem(posKey(playing.ep.id), audio.ended ? '0' : String(Math.floor(audio.currentTime)));
}

function seek(t) {
  if (!audio.duration) return;
  audio.currentTime = Math.min(Math.max(t, 0), audio.duration);
  savePosition();
}
const skip = (s) => seek(audio.currentTime + s);
const start = () => audio.play().catch((e) => e.name !== 'AbortError' && toast('Die Folge lässt sich nicht abspielen.'));

function play(deckId, ep) {
  if (playing?.ep.id !== ep.id) {
    savePosition();
    playing = { deckId, ep };
    resumeAt = position(ep.id);
    audio.src = urls[ep.id];
    audio.defaultPlaybackRate = audio.playbackRate = rate();
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: ep.title, artist: 'Lernpodcast', album: S.nodes[deckId]?.name ?? '', artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] });
      const on = { play: start, pause: () => audio.pause(), seekbackward: () => skip(-15), seekforward: () => skip(30), seekto: (e) => seek(e.seekTime) };
      for (const [a, fn] of Object.entries(on)) try { navigator.mediaSession.setActionHandler(a, fn); } catch {}
    }
  }
  start();
}

async function download(ep) {
  const user = currentUser();
  if (!user) return toast('Zum Laden bitte erst anmelden (Einstellungen).');
  loading.add(ep.id);
  paint();
  try {
    const { data, error } = await (await supabaseClient()).storage.from('audio').download(`${user.id}/${ep.id}`);
    if (error || !data) throw error ?? new Error('leer');
    await putAudio(ep.id, new Blob([data], { type: 'audio/mp4' }));
    urls[ep.id] = URL.createObjectURL(await getAudio(ep.id));
  } catch (e) {
    console.warn('Podcast nicht geladen', e);
    toast('Die Folge konnte nicht geladen werden.');
  } finally {
    loading.delete(ep.id);
    paint();
  }
}

let paint = () => {};
const onPodcast = () => location.hash.startsWith('#/podcast/') && paint();
for (const ev of ['play', 'pause', 'ended', 'loadedmetadata']) audio.addEventListener(ev, () => {
  if (ev === 'loadedmetadata') {
    if (resumeAt) audio.currentTime = resumeAt;
    resumeAt = 0;
  }
  savePosition();
  onPodcast();
});
audio.addEventListener('timeupdate', () => {
  savePosition();
  const bar = document.querySelector('[data-pod-bar]');
  if (!bar || bar.matches(':active')) return;
  bar.value = audio.currentTime;
  document.querySelector('[data-pod-now]').textContent = mmss(audio.currentTime);
});

export async function viewPodcast(app, deckId) {
  const d = S.nodes[deckId];
  if (!d?.podcast?.length) return (location.hash = d ? `#/deck/${deckId}` : '#/');
  app.innerHTML = `
    <header class="topbar">
      <a class="icon-btn" href="#/deck/${deckId}" aria-label="Zurück">${icon.back}</a>
      <h1></h1><span class="icon-btn"></span>
    </header>
    <main class="page">
      <h2 class="page-title">Podcast</h2>
      <p class="page-sub">${esc(d.name)} · ${podcastSub(d)}</p>
      <div class="stack" data-pod></div>
    </main>`;
  const box = app.querySelector('[data-pod]');
  const row = (ep, i) => {
    const active = playing?.ep.id === ep.id;
    const on = active && !audio.paused;
    const pos = position(ep.id);
    const busy = loading.has(ep.id);
    const sub = busy ? 'Wird geladen …' : !urls[ep.id] ? `${ep.min} Min. · ${ep.mb} MB, noch nicht geladen` : pos > 5 && !on ? `${ep.min} Min. · weiter bei ${mmss(pos)}` : `${ep.min} Min. · offline verfügbar`;
    return `<div class="pod ${active ? 'active' : ''}">
      <button class="pod-head" data-ep="${i}" ${busy ? 'disabled' : ''} aria-label="${!urls[ep.id] ? 'Laden' : on ? 'Pause' : 'Abspielen'}: ${esc(ep.title)}">
        <span class="pod-btn">${!urls[ep.id] ? icon.download : on ? icon.pause : icon.play}</span>
        <span class="row-main"><span class="pod-title">${i + 1}. ${esc(ep.title)}</span><span class="row-sub">${sub}</span></span>
      </button>
      ${active && urls[ep.id] ? `<div class="pod-player">
        <input type="range" data-pod-bar aria-label="Stelle in der Folge" min="0" max="${Math.floor(audio.duration || ep.min * 60)}" value="${resumeAt || audio.currentTime}" />
        <div class="pod-times"><span data-pod-now>${mmss(resumeAt || audio.currentTime)}</span><span>${mmss(audio.duration || ep.min * 60)}</span></div>
        <div class="pod-keys">
          <button class="chip" data-skip="-15">− 15 s</button>
          <button class="chip" data-rate aria-label="Tempo">${String(rate()).replace('.', ',')}×</button>
          <button class="chip" data-skip="30">+ 30 s</button>
        </div></div>` : ''}
    </div>`;
  };
  paint = () => {
    if (!box.isConnected) return;
    box.innerHTML = d.podcast.map(row).join('');
    box.querySelectorAll('[data-ep]').forEach((b) => (b.onclick = () => {
      const ep = d.podcast[b.dataset.ep];
      if (!urls[ep.id]) download(ep);
      else if (playing?.ep.id === ep.id && !audio.paused) audio.pause();
      else play(deckId, ep);
    }));
    box.querySelectorAll('[data-skip]').forEach((b) => (b.onclick = () => skip(Number(b.dataset.skip))));
    const bar = box.querySelector('[data-pod-bar]');
    if (bar) {
      bar.oninput = () => (box.querySelector('[data-pod-now]').textContent = mmss(bar.value));
      bar.onchange = () => seek(Number(bar.value));
    }
    const r = box.querySelector('[data-rate]');
    if (r) r.onclick = () => {
      localStorage.setItem('podcast-rate', RATES[(RATES.indexOf(rate()) + 1) % RATES.length]);
      audio.defaultPlaybackRate = audio.playbackRate = rate();
      paint();
    };
  };
  paint();
  // Vorab bereitlegen: Das iPhone erlaubt Abspielen nur direkt nach dem Tippen
  await Promise.all(d.podcast.filter((ep) => !urls[ep.id]).map(async (ep) => {
    const blob = await getAudio(ep.id).catch(() => null);
    if (blob) urls[ep.id] ??= URL.createObjectURL(blob);
  }));
  paint();
}
