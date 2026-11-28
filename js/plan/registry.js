// Alle Lernpläne der App: der Koreanisch-Plan (Code in plan/ko/) und weitere Pläne aus plans/index.json.
import { koreanPlan } from './ko/index.js';
import { makeGenericPlan } from './generic.js';
import { TEST_MODE } from './core.js';

const ACTIVE_KEY = TEST_MODE ? 'lernapp-test-plan' : 'lernapp-plan';
const plans = [koreanPlan];

export async function loadPlans() {
  try {
    const idx = await fetch('plans/index.json').then((r) => r.json());
    for (const e of idx.plans ?? []) {
      if (!e.file || (e.test && !TEST_MODE) || plans.some((p) => p.id === e.id)) continue;
      try {
        const def = await fetch('plans/' + e.file).then((r) => r.json());
        plans.push(makeGenericPlan({ id: e.id, ...def }));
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

export const listPlans = () => plans;

export function activePlan() {
  let id = null;
  try {
    id = localStorage.getItem(ACTIVE_KEY);
  } catch {}
  return plans.find((p) => p.id === id) ?? plans[0];
}

export function setActivePlan(id) {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {}
}
