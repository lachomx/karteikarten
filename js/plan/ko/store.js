// Stand des Koreanisch-Plans. Schlüssel und Sync-Zeile wie in der früheren Lernplan-App,
// damit der bisherige Stand (abgehakte Tage, Tests, Meilensteine) erhalten bleibt.
import { createStore, TEST_MODE } from '../core.js';

export { TEST_MODE };
export const store = createStore('lernplan-v1', 'lernplan');
export const { S, onSave, save, updateDay, updateDeck, setTest, setMilestone, updateSettings, merge, snapshot, replaceAll } = store;
