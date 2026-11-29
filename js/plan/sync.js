// Abgleich der Lernpläne über dasselbe Supabase-Konto wie die Karten.
// Jeder Plan liegt als eine Zeile (kind „meta“) in der Tabelle „items“: Koreanisch als „lernplan“
// (wie in der früheren Lernplan-App), weitere Pläne als „plan-<id>“. Je Eintrag gewinnt der neuere Stand.
import { currentUser, supabaseClient, onStatus, getStatus } from '../sync.js';
import { TEST_MODE } from './core.js';
import { canSee, onPlanAdded, refreshOwnPlan } from './registry.js';
import { OWN_ROW, mergeOwn, ownSnapshot, onOwnChange } from './own.js';

let plans = [];
let onChange = () => {};
let timer = null;
let running = null;
let again = false;
let lastMain = null;

export function initPlanSync(list, changed) {
  if (TEST_MODE) return;
  plans = list;
  onChange = changed;
  for (const p of plans) p.store.onSave(() => schedule(3000));
  onPlanAdded((p) => p.store.onSave(() => schedule(3000)));
  onOwnChange(() => schedule(1000));
  // Lief der erste Abgleich der Karten schon, bevor die Pläne geladen waren: jetzt nachziehen
  const st0 = getStatus();
  if (st0.lastSync) {
    lastMain = st0.lastSync;
    schedule(0);
  }
  // Nach jedem erfolgreichen Abgleich der Karten auch die Pläne abgleichen
  onStatus((st) => {
    if (st.state === 'idle' && st.lastSync && st.lastSync !== lastMain) {
      lastMain = st.lastSync;
      schedule(0);
    }
  });
}

function schedule(ms) {
  clearTimeout(timer);
  timer = setTimeout(() => syncPlans().catch((e) => console.warn('Lernplan-Abgleich fehlgeschlagen', e)), ms);
}

export async function syncPlans() {
  const user = currentUser();
  if (!user || TEST_MODE) return;
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    const sb = await supabaseClient();
    let changed = await syncOwn(sb, user);
    // Nur Pläne des eigenen Kontos abgleichen (sonst landet ein fremder Stand vom Gerät im Konto)
    for (const p of plans.filter(canSee)) {
      const row = { kind: 'meta', id: p.store.row };
      const { data, error } = await sb.from('items').select('data').eq('kind', row.kind).eq('id', row.id).maybeSingle();
      if (error) throw error;
      if (data?.data && p.store.merge(data.data)) changed = true;
      const mine = p.store.snapshot();
      const empty = !Object.keys(mine.days).length && !Object.keys(mine.tests).length && !Object.keys(mine.milestones).length && !mine.settings.t;
      if (empty && !data?.data) continue; // nichts anzulegen
      if (!data?.data || JSON.stringify(mine) !== JSON.stringify(data.data)) {
        const { error: e2 } = await sb.from('items').upsert({ ...row, user_id: user.id, data: mine, deleted: false, updated_at: Date.now() }, { onConflict: 'user_id,kind,id' });
        if (e2) throw e2;
      }
    }
    if (changed) onChange();
  })().finally(() => {
    running = null;
    if (again) {
      again = false;
      schedule(1000);
    }
  });
  return running;
}

/** Eigene Pläne (die Pläne selbst, nicht der Fortschritt) mit dem Konto abgleichen */
async function syncOwn(sb, user) {
  const row = { kind: 'meta', id: OWN_ROW };
  const { data, error } = await sb.from('items').select('data').eq('kind', row.kind).eq('id', row.id).maybeSingle();
  if (error) throw error;
  const ids = data?.data ? mergeOwn(data.data) : [];
  for (const id of ids) refreshOwnPlan(id);
  const mine = ownSnapshot(user.id);
  if (!Object.keys(mine.plans).length && !data?.data) return ids.length > 0;
  if (!data?.data || JSON.stringify(mine) !== JSON.stringify(data.data)) {
    const { error: e2 } = await sb.from('items').upsert({ ...row, user_id: user.id, data: mine, deleted: false, updated_at: Date.now() }, { onConflict: 'user_id,kind,id' });
    if (e2) throw e2;
  }
  return ids.length > 0;
}
