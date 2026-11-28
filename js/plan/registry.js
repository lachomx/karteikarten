// Alle Lernpläne der App: der Koreanisch-Plan (Code in plan/ko/) und weitere Pläne aus plans/index.json.
//
// Datenschutz: Die Pläne sind Arons persönliche Pläne. Sie erscheinen nur im Konto, dem sie gehören.
// Als Eigentümer gilt das Konto, dessen Zeile „meta / lernplan“ (Stand des Koreanisch-Plans) schon Einträge
// von vor der Zusammenlegung der Apps hat (OWNER_BEFORE). Neue Konten können das nicht haben, auch wenn sie
// später selbst etwas abhaken. So steht weder eine E-Mail noch eine Konto-ID im öffentlichen Code.
// Ohne Anmeldung oder in einem anderen Konto sind diese Pläne unsichtbar und werden nicht abgeglichen.
// Ein Plan mit „public: true“ in plans/index.json ist für alle Konten sichtbar. Im Testmodus ist alles sichtbar.
import { koreanPlan } from './ko/index.js';
import { makeGenericPlan } from './generic.js';
import { TEST_MODE } from './core.js';
import { currentUser, supabaseClient, onStatus } from '../sync.js';

const ACTIVE_KEY = TEST_MODE ? 'lernapp-test-plan' : 'lernapp-plan';
const OWNER_ROW = koreanPlan.store.row; // 'lernplan'
const OWNER_BEFORE = Date.parse('2026-11-28T13:24:20Z'); // Veröffentlichung der Lern-App
const ownerKey = (uid) => `lernapp-owner:${uid}`;

/** Hat der Stand einen Eintrag, der älter als die Lern-App ist? */
function hasOldEntries(data) {
  const ts = [data?.settings?.t];
  for (const coll of ['days', 'decks', 'tests', 'milestones']) for (const v of Object.values(data?.[coll] ?? {})) ts.push(v?.t);
  return ts.some((t) => typeof t === 'number' && t > 0 && t < OWNER_BEFORE);
}
const plans = [koreanPlan];

let access = { uid: null, owner: false };
const listeners = new Set();
export const onAccessChange = (fn) => listeners.add(fn);

/** Prüft, ob das angemeldete Konto Arons Konto ist (gemerkt pro Nutzer-ID auf dem Gerät). */
export async function refreshAccess() {
  const user = currentUser();
  const uid = user?.id ?? null;
  let owner = false;
  if (uid) {
    try {
      owner = localStorage.getItem(ownerKey(uid)) === '1';
    } catch {}
    if (!owner) {
      try {
        const sb = await supabaseClient();
        const { data, error } = await sb.from('items').select('data').eq('kind', 'meta').eq('id', OWNER_ROW).eq('user_id', uid).maybeSingle();
        if (error) throw error;
        owner = hasOldEntries(data?.data);
        if (owner) localStorage.setItem(ownerKey(uid), '1');
      } catch (e) {
        console.warn('Zugriff auf Lernpläne konnte nicht geprüft werden', e);
      }
    }
  }
  const changed = access.uid !== uid || access.owner !== owner;
  access = { uid, owner };
  if (changed) listeners.forEach((fn) => fn());
  return owner;
}
// Bei An- und Abmeldung neu prüfen
let lastState = null;
onStatus((st) => {
  const key = `${st.state}:${currentUser()?.id ?? ''}`;
  if (key !== lastState && ['idle', 'signedOut'].includes(st.state)) {
    lastState = key;
    refreshAccess();
  }
});

/** Darf das aktuelle Konto diesen Plan sehen und abgleichen? */
export const canSee = (p) => TEST_MODE || p.public || (access.owner && access.uid === currentUser()?.id);

export async function loadPlans() {
  try {
    const idx = await fetch('plans/index.json').then((r) => r.json());
    for (const e of idx.plans ?? []) {
      if (!e.file || (e.test && !TEST_MODE) || plans.some((p) => p.id === e.id)) continue;
      try {
        const def = await fetch('plans/' + e.file).then((r) => r.json());
        const plan = makeGenericPlan({ id: e.id, ...def });
        plan.public = !!e.public;
        plans.push(plan);
      } catch (err) {
        console.warn('Plan konnte nicht geladen werden:', e.file, err);
      }
    }
  } catch (err) {
    console.warn('Planliste konnte nicht geladen werden', err);
  }
  await Promise.all([
    refreshAccess(),
    ...plans.map((p) => p.load().catch((err) => console.error('Plan-Daten fehlen:', p.id, err))),
  ]);
  return plans;
}

/** Nur die Pläne, die das aktuelle Konto sehen darf */
export const listPlans = () => plans.filter(canSee);

/** Aktiver Plan oder null, wenn das Konto keinen Plan hat */
export function activePlan() {
  const list = listPlans();
  let id = null;
  try {
    id = localStorage.getItem(ACTIVE_KEY);
  } catch {}
  return list.find((p) => p.id === id) ?? list[0] ?? null;
}

export function setActivePlan(id) {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {}
}
