// Ansicht „Eigenen Lernplan mit Claude erstellen“ (#/plan/neu, Ändern: #/plan/neu/<id>).
// Drei Schritte: Prompt kopieren → bei Claude einfügen → Antwort hier einfügen, prüfen, übernehmen.
import { icon, esc } from './ui.js';
import { longDate } from './dates.js';
import { TEST_MODE } from './core.js';
import { currentUser } from '../sync.js';
import { toast } from '../ui.js';
import { buildPrompt, extractJson, checkPlan, saveOwn, ownEntry } from './own.js';
import { refreshOwnPlan, setActivePlan } from './registry.js';

let draft = { id: null, text: '', result: null, error: '' };

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function renderOwnEditor(app, id, { tabbar }) {
  const entry = id ? ownEntry(id) : null;
  if (id && !entry) {
    location.hash = '#/plan/neu';
    return;
  }
  if (draft.id !== (id ?? null)) draft = { id: id ?? null, text: '', result: null, error: '' };
  const uid = currentUser()?.id ?? (TEST_MODE ? 'test' : null);
  const r = draft.result;
  const s = r?.summary;

  const head = `<header class="day-head"><a class="icon-btn" href="${id ? '#/settings' : '#/plan'}" aria-label="Zurück">${icon.back}</a>
    <div class="day-title"><p class="eyebrow">Lernplan mit Claude</p><h1>${entry ? `„${esc(entry.def.name)}“ ändern` : 'Eigenen Plan erstellen'}</h1></div></header>`;
  const login = uid ? '' : `<div class="notes"><p>Melde dich zuerst an (Einstellungen › Konto). Dann wird dein Plan in deinem Konto gespeichert und erscheint auf allen deinen Geräten.</p></div>`;

  const preview = s
    ? `<div class="card own-preview">
        <b>${esc(s.name)}</b>
        <ul class="plain">
          <li>${longDate(s.start)} bis ${longDate(s.end)} · ${s.weeks} Wochen</li>
          <li>${s.weekTasks} Aufgaben pro Woche · im Schnitt ${s.avgMin} Minuten am Tag</li>
          <li>${s.tests} Tests · ${s.milestones} Meilensteine${s.goal ? ` · Ziel: ${esc(s.goal.label)} am ${longDate(s.goal.date)}` : ''}</li>
        </ul>
      </div>`
    : '';
  const problems = r?.errors?.length
    ? `<div class="card own-msg bad"><b>Das passt noch nicht:</b><ul class="plain">${r.errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="muted small">Schick Claude diese Punkte und bitte um eine korrigierte Fassung.</p></div>`
    : '';
  const hints = r?.warnings?.length ? `<div class="card own-msg"><b>Hinweise</b><ul class="plain">${r.warnings.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  const err = draft.error ? `<div class="card own-msg bad">${esc(draft.error)}</div>` : '';

  app.innerHTML = `<div class="lp"><div class="page own">
    ${head}
    ${login}
    <section>
      <div class="sec-head"><h2>1. Prompt kopieren</h2></div>
      <div class="card">
        <p class="small">${entry ? 'Der Prompt enthält deinen bisherigen Plan und deine Decks. Claude ändert ihn so, dass deine abgehakten Tage erhalten bleiben.' : 'Der Prompt enthält deine Decks mit Kartenzahl und das Format, das die App braucht. Claude fragt dich dann nach deinem Ziel und deiner Zeit.'}</p>
        <button class="btn primary big" data-o="copy">Prompt kopieren</button>
        <details class="own-details"><summary class="muted small">Prompt ansehen</summary><pre class="own-pre">${esc(buildPrompt(entry?.def))}</pre></details>
      </div>
    </section>
    <section>
      <div class="sec-head"><h2>2. Bei Claude einfügen</h2></div>
      <div class="card">
        <p class="small">Öffne einen neuen Chat, füge den Prompt ein und beantworte Claudes Fragen.${entry ? ' Schreib dazu, was sich ändern soll.' : ''} Am Ende schreibt Claude den Plan als JSON-Block.</p>
        <a class="btn ghost big" href="https://claude.ai/new" target="_blank" rel="noopener">Claude öffnen</a>
      </div>
    </section>
    <section>
      <div class="sec-head"><h2>3. Antwort hier einfügen</h2></div>
      <div class="card">
        <p class="small">Kopiere Claudes letzte Antwort mit dem Plan (am einfachsten über den Kopieren-Knopf unter der Nachricht) und füge sie hier ein.</p>
        <textarea class="input own-area" rows="7" spellcheck="false" placeholder="{ &quot;name&quot;: … }" data-o="text">${esc(draft.text)}</textarea>
        <button class="btn ghost big" data-o="check">Plan prüfen</button>
      </div>
      ${err}${problems}${preview}${hints}
      ${s && uid ? `<button class="btn primary big" data-o="save">${entry ? 'Änderungen übernehmen' : 'Plan übernehmen'}</button>` : ''}
    </section>
  </div></div>${tabbar}`;

  const area = app.querySelector('[data-o="text"]');
  area.addEventListener('input', () => (draft.text = area.value));
  app.querySelector('[data-o="copy"]').addEventListener('click', async () => {
    toast((await copyText(buildPrompt(entry?.def))) ? 'Prompt kopiert' : 'Kopieren ging nicht – öffne „Prompt ansehen“ und kopiere ihn von Hand.');
  });
  app.querySelector('[data-o="check"]').addEventListener('click', () => {
    draft.text = area.value;
    draft.error = '';
    draft.result = null;
    try {
      draft.result = checkPlan(extractJson(draft.text));
    } catch (e) {
      draft.error = e.message;
    }
    renderOwnEditor(app, id, { tabbar });
    app.querySelector('.own-msg, .own-preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  app.querySelector('[data-o="save"]')?.addEventListener('click', () => {
    if (entry && !window.confirm(`„${entry.def.name}“ durch die neue Fassung ersetzen? Abgehakte Tage und Testergebnisse bleiben erhalten.`)) return;
    const newId = saveOwn(r.def, entry?.owner ?? uid, id);
    refreshOwnPlan(newId);
    setActivePlan(newId);
    draft = { id: null, text: '', result: null, error: '' };
    toast(entry ? 'Plan geändert' : 'Plan übernommen');
    location.hash = '#/plan';
  });
}
