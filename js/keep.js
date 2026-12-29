// 자동 보관함. 기록 저장소(localStorage)는 5MB쯤에서 막히므로, 기록을 밀어내지 않게 IndexedDB에 따로 둔다.
import { isBlank, readState } from './core/backup.js';
import { BEFORE, makeKept, oldKept, weekOf } from './core/keep.js';

const wait = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function use(mode, work) {
  const ask = indexedDB.open('chaenggim-keep', 1);
  ask.onupgradeneeded = () => ask.result.createObjectStore('kept', { keyPath: 'id' });
  const db = await wait(ask);
  try {
    const tx = db.transaction('kept', mode), end = new Promise((ok, no) => { tx.oncomplete = ok; tx.onabort = () => no(tx.error); });
    const [out] = await Promise.all([work(tx.objectStore('kept')), end]);
    return out;
  } finally { db.close(); }
}
// 이번 주에 보관한 것이 없으면 지금 기록을 보관한다. 빈 기록은 보관하지 않는다
export async function keepWeekly(state, today, at) {
  if (isBlank(state)) return;
  await use('readwrite', async (box) => {
    const ids = await wait(box.getAllKeys()), id = weekOf(today);
    if (ids.includes(id)) return;
    box.put(makeKept(state, id, at));
    oldKept([...ids, id]).forEach((old) => box.delete(old));
  });
}
export const keepBefore = async (state, at) => { if (!isBlank(state)) await use('readwrite', async (box) => { box.put(makeKept(state, BEFORE, at)); }); };
export async function listKept() {
  const all = await use('readonly', (box) => wait(box.getAll()));
  return all.map(({ raw, ...info }) => info).sort((a, b) => b.at.localeCompare(a.at));
}
export const readKept = async (id) => readState(JSON.parse((await use('readonly', (box) => wait(box.get(id)))).raw));
