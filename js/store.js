// 저장. 누를 때마다 바로 저장하고, 저장하지 못하면 바꾸지 않은 채 알린다.
import { readState } from './core/backup.js';
import { emptyState } from './core/model.js';

const KEY = 'chaenggim', VIEW = 'chaenggim-view', DRAFT = 'chaenggim-draft';
let state = emptyState(), seen = null;
let onChange = () => {}, onFail = () => {};
export let trouble = null;   // 'blocked' 저장소를 쓸 수 없음, 'damaged' 저장된 기록을 읽지 못함

function read() {
  const raw = localStorage.getItem(KEY);
  if (raw === seen) return;
  if (raw === null) { state = emptyState(); seen = null; return; }
  try { state = readState(JSON.parse(raw)); seen = raw; } catch {
    localStorage.setItem(`${KEY}-damaged-${Date.now()}`, raw);   // 원본은 지우지 않고 따로 둔다
    localStorage.removeItem(KEY);
    trouble = 'damaged'; state = emptyState(); seen = null;
  }
}
export function start(change, fail) {
  onChange = change; onFail = fail;
  try { read(); } catch { trouble = 'blocked'; }
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { try { read(); } catch { return; } onChange(); } });
}
export const get = () => state;
export function commit(update, { quiet = false } = {}) {
  try {
    read();                                    // 다른 창에서 바꾼 것이 있으면 그 위에 더한다
    const next = update(state), raw = JSON.stringify(next);
    localStorage.setItem(KEY, raw);
    state = next; seen = raw;
  } catch { onFail(); return false; }
  if (!quiet) onChange();
  return true;
}
const small = (key) => ({
  get() { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(v) { try { v == null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(v)); } catch { /* 보던 자리와 입력 중 내용은 없어도 앱은 돈다 */ } },
});
export const viewStore = small(VIEW), draftStore = small(DRAFT);
