// 보던 자리: 탭, 달, 고른 날. 같은 날에는 새로고침해도 그대로, 날이 바뀌면 오늘·영양제부터 시작한다.
import { dateKey } from '../core/date.js';
import { viewStore } from '../store.js';
import { $ } from './dom.js';

const FIRST = { tab: 'today', part: 'supp', month: null, picked: null };   // month·picked가 null이면 이번 달·오늘
const old = viewStore.get() ?? {}, today = dateKey(new Date());
export const ui = { ...FIRST, tipOff: !!old.tipOff, ...(old.day === today ? { tab: old.tab ?? 'today', part: old.part ?? 'supp', month: old.month ?? null, picked: old.picked ?? null } : {}) };
if (!['today', 'history', 'settings'].includes(ui.tab)) ui.tab = 'today';
export const keepView = () => viewStore.set({ ...viewStore.get(), ...ui, day: dateKey(new Date()) });
export const resetView = () => { Object.assign(ui, FIRST); keepView(); };
export function lead(a, b, c) { for (const [id, text] of [['leadTop', a], ['leadBig', b], ['leadSub', c]]) if ($(`#${id}`).textContent !== text) $(`#${id}`).textContent = text; }
