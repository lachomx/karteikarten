// Alle Lernpläne der App: der Koreanisch-Plan (Code in plan/ko/) und weitere Pläne aus plans/index.json.
//
// Datenschutz: Die Pläne sind Arons persönliche Pläne. Sie erscheinen nur in seinem Konto (OWNER_IDS, Supabase-
// Nutzer-ID; sie ist eine Zufallsnummer ohne E-Mail oder Namen). Ohne Anmeldung oder in einem anderen Konto sind
// diese Pläne unsichtbar und werden nicht abgeglichen. Ein Plan mit „public: true“ in plans/index.json ist für alle
// Konten sichtbar, ein Plan mit „owners: [...]“ nur für diese Konten. Im Testmodus ist alles sichtbar.
import { koreanPlan } from './ko/index.js';
import { makeGenericPlan } from './generic.js';
import { TEST_MODE } from './core.js';
import { currentUser, onStatus } from '../sync.js';

const ACTIVE_KEY = TEST_MODE ? 'lernapp-test-plan' : 'lernapp-plan';
const OWNER_IDS = ['39a39f9d-40d1-4a35-8c8e-02e48f7778fb']; // Aron
const plans = [koreanPlan];

const listeners = new Set();
export const onAccessChange = (fn) => listeners.add(fn);
// Bei An- und Abmeldung oder Kontowechsel neu zeichnen
let lastUid;
onStatus(() => {
  const uid = currentUser()?.id ?? null;
  if (uid !== lastUid) {
    lastUid = uid;
    listeners.forEach((fn) => fn());
  }
});

/** Darf das aktuelle Konto diesen Plan sehen und abgleichen? */
export function canSee(p) {
  if (TEST_MODE || p.public) return true;
  const uid = currentUser()?.id;
  return !!uid && (p.owners ?? OWNER_IDS).includes(uid);
}

export async function loadPlans() {
  try {
    const idx = await fetch('plans/index.json').then((r) => r.json());
    for (const e of idx.plans ?? []) {
      if (!e.file || (e.test && !TEST_MODE) || plans.some((p) => p.id === e.id)) continue;
      try {
        const def = await fetch('plans/' + e.file).then((r) => r.json());
        const plan = makeGenericPlan({ id: e.id, ...def });
        plan.public = !!e.public;
        if (Array.isArray(e.owners)) plan.owners = e.owners;
        plans.push(plan);
      } catch (err) {
        console.warn('Plan konnte nicht geladen werden:', e.file, err);
      }
    }
  } catch (err) {
    console.warn('Planliste konnte nicht geladen werden', err);
  }
  await Promise.all(plans.map((p) => p.load().catch((err) => console.error('Plan-Daten fehlen:', p.id, err))));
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
