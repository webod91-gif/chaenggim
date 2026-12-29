// 앱의 규칙. 화면과 저장을 모르는 순수 함수만 둔다. 바꾸는 함수는 새 상태를 돌려준다.
import { addDays, isDate, isTime } from './date.js';

export const SLOTS = [['morning', '아침'], ['noon', '점심'], ['evening', '저녁'], ['bedtime', '자기 전']];
export const SLOT_NAME = Object.fromEntries(SLOTS);
export const UNITS = ['정', '캡슐', '포', '스푼', '방울'];
export const DEFAULT_AMOUNTS = { 물: [120, 180, 250, 360], 애사비: [120, 180], 아메리카노: [300], 라떼: [300], 두유: [190], 소다: [250] };
export const LOW_DAYS = 7;
export const MAX_FAVORITES = 8;

export const emptyState = () => ({
  schemaVersion: 1,
  supplements: [], intakes: [], drinks: [],
  slotTimes: { morning: '08:00', noon: '12:30', evening: '19:00', bedtime: '22:30' },
  water: {
    goals: [],
    rates: { 물: 100, 애사비: 98, 아메리카노: 98, 라떼: 90, 두유: 90, 소다: 90 },
    favorites: [['물', 180], ['애사비', 120], ['아메리카노', 300], ['두유', 190]],
  },
  lastBackupAt: null,
});
export const DEFAULT_GOAL = 2050;

/* 영양제 계획: 바꾼 날부터 새 줄. slots가 비면 먹지 않는 기간 */
export const planOn = (supp, date) => supp.plans.findLast((p) => p.from <= date) ?? null;
export const latestPlan = (supp) => supp.plans.at(-1);
export const isStopped = (supp) => latestPlan(supp).slots.length === 0;
const samePlan = (a, b) => a && a.dose === b.dose && a.slots.join() === b.slots.join();
export function withPlan(supp, from, slots, dose) {
  const before = supp.plans.filter((p) => p.from < from);
  const next = { from, slots: SLOTS.map(([id]) => id).filter((id) => slots.includes(id)), dose };
  return { ...supp, plans: samePlan(before.at(-1), next) ? before : [...before, next] };
}
const editSupp = (state, id, fn) => ({ ...state, supplements: state.supplements.map((s) => (s.id === id ? fn(s) : s)) });

export function addSupplement(state, { id, name, unit, slots, dose, count }, today, at) {
  const supp = withPlan({ id, name, unit, plans: [], stock: count == null ? null : { count, asOf: at } }, today, slots, dose);
  return { ...state, supplements: [...state.supplements, supp] };
}
export function updateSupplement(state, id, { name, unit, slots, dose }, today) {
  return editSupp(state, id, (s) => ({ ...(isStopped(s) ? s : withPlan(s, today, slots, dose)), name, unit }));
}
// 그만 먹기: 오늘까지는 목록에 있고 내일부터 빠진다
export const stopSupplement = (state, id, today) => editSupp(state, id, (s) => withPlan(s, addDays(today, 1), [], latestPlan(s).dose));
export const resumeSupplement = (state, id, today) => editSupp(state, id, (s) => {
  const last = s.plans.findLast((p) => p.slots.length);
  return withPlan(s, today, last.slots, last.dose);
});
export const hasIntakes = (state, id) => state.intakes.some((i) => i.supplementId === id);
export const removeSupplement = (state, id) => (hasIntakes(state, id) ? state : { ...state, supplements: state.supplements.filter((s) => s.id !== id) });
// 목록에서 from번째를 to번째로 옮긴다
export function moved(list, from, to) { const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next; }
// 먹고 있는 영양제끼리만 순서를 바꾼다. 그만 먹는 것은 제자리에 남는다
export function moveSupplement(state, from, to) {
  const using = moved(state.supplements.filter((s) => !isStopped(s)), from, to);
  return { ...state, supplements: state.supplements.map((s) => (isStopped(s) ? s : using.shift())) };
}

/* 체크 */
const intakeId = (date, slot, suppId) => `${date}|${slot}|${suppId}`;
// 그날 화면에 보일 항목. 계획을 바꾸기 전에 이미 먹은 것도 함께 보인다
export function itemsOn(state, date) {
  const done = new Map(state.intakes.filter((i) => i.date === date).map((i) => [`${i.slot}|${i.supplementId}`, i]));
  return SLOTS.flatMap(([slot]) => state.supplements.flatMap((supp) => {
    const plan = planOn(supp, date), intake = done.get(`${slot}|${supp.id}`), due = !!plan?.slots.includes(slot);
    return due || intake ? [{ slot, supp, taken: !!intake, dose: intake?.dose ?? plan.dose }] : [];
  }));
}
// 오늘 체크는 누른 순간으로, 지난 날 체크는 그 시간대의 시각으로 적는다. 남은 개수를 셀 때 쓴다
export function setIntakes(state, date, items, on, today, at) {
  const ids = new Set(items.map((i) => intakeId(date, i.slot, i.supp.id)));
  if (!on) return { ...state, intakes: state.intakes.filter((i) => !ids.has(i.id)) };
  const had = new Set(state.intakes.map((i) => i.id));
  const fresh = items.filter((i) => !had.has(intakeId(date, i.slot, i.supp.id))).map((i) => ({
    id: intakeId(date, i.slot, i.supp.id), supplementId: i.supp.id, slot: i.slot, date, dose: i.dose,
    takenAt: date === today ? at : `${date}T${state.slotTimes[i.slot]}`,
  }));
  return { ...state, intakes: [...state.intakes, ...fresh] };
}
// 'all' 다 챙김, 'part' 일부, 'none' 안 챙김, 'open' 오늘 아직 안 먹음, '' 먹을 것이 없던 날
export function dayStatus(state, date, today) {
  const items = itemsOn(state, date), taken = items.filter((i) => i.taken).length;
  if (!items.length) return '';
  if (taken === items.length) return 'all';
  return taken ? 'part' : date === today ? 'open' : 'none';
}

/* 남은 개수 */
const rawLeft = (state, supp) => supp.stock.count - state.intakes.reduce((a, i) => a + (i.supplementId === supp.id && i.takenAt >= supp.stock.asOf ? i.dose : 0), 0);
export const left = (state, supp) => (supp.stock ? Math.max(0, rawLeft(state, supp)) : null);
export function daysLeft(state, supp) {
  const p = latestPlan(supp), n = left(state, supp);
  return n == null || !p.slots.length ? null : Math.floor(n / (p.dose * p.slots.length));
}
export const isLow = (state, supp) => { const d = daysLeft(state, supp); return d != null && d <= LOW_DAYS; };
export const setStock = (state, id, count, at) => editSupp(state, id, (s) => ({ ...s, stock: count == null ? null : { count, asOf: at } }));
// 새 통을 더해도 기준 순간은 그대로라, 앞서 한 체크를 취소하면 여전히 되돌아온다
export const addStock = (state, id, n, at) => editSupp(state, id, (s) => (s.stock
  ? { ...s, stock: { ...s.stock, count: s.stock.count + n + Math.max(0, -rawLeft(state, s)) } }
  : { ...s, stock: { count: n, asOf: at } }));

/* 지금 챙길 것. 자정 넘어 자는 사람의 '자기 전'(새벽 4시 전)은 그날의 끝으로 본다 */
export const slotClock = (state, slot) => { const t = state.slotTimes[slot]; return slot === 'bedtime' && t < '04:00' ? `${24 + Number(t.slice(0, 2))}${t.slice(2)}` : t; };
export function nowSlots(state, date, clock) {
  const items = itemsOn(state, date);
  const slots = SLOTS.map(([slot, name]) => ({ slot, name, time: slotClock(state, slot), rest: items.filter((i) => i.slot === slot && !i.taken).length }))
    .filter((s) => s.rest).sort((a, b) => a.time.localeCompare(b.time));
  const due = slots.find((s) => s.time <= clock) ?? null;
  return { total: items.length, taken: items.filter((i) => i.taken).length, due, next: slots.find((s) => s.time > clock) ?? null };
}
export const lateBedtime = (state, today, clock) => (clock < '04:00' ? itemsOn(state, addDays(today, -1)).filter((i) => i.slot === 'bedtime') : []);

/* 물과 음료 */
export const waterOf = (amount, rate) => Math.round(amount * rate / 100);
export const drinksOn = (state, date) => state.drinks.filter((d) => d.date === date).sort((a, b) => b.time.localeCompare(a.time));
export const waterOn = (state, date) => state.drinks.reduce((a, d) => a + (d.date === date ? d.water : 0), 0);
export const goalOn = (state, date) => (state.water.goals.findLast((g) => g.from <= date) ?? state.water.goals[0])?.ml ?? DEFAULT_GOAL;
export const metGoal = (state, date) => waterOn(state, date) >= goalOn(state, date);
export function setGoal(state, ml, today) {
  // 처음 바꾸는 것이면 지난 날에는 처음 값을 남긴다
  const past = state.water.goals.length ? state.water.goals.filter((g) => g.from < today) : [{ from: '2000-01-01', ml: DEFAULT_GOAL }];
  return { ...state, water: { ...state.water, goals: [...past, { from: today, ml }] } };
}
export const rateFor = (state, name, record) => (Object.hasOwn(state.water.rates, name) ? state.water.rates[name] : record ? record.water / record.amount * 100 : 100);
export function saveDrink(state, record) {
  const old = state.drinks.find((d) => d.id === record.id);
  const next = { id: record.id, drink: record.drink, amount: record.amount, water: waterOf(record.amount, rateFor(state, record.drink, old)), date: record.date, time: record.time };
  return { ...state, drinks: old ? state.drinks.map((d) => (d.id === record.id ? next : d)) : [...state.drinks, next] };
}
export const removeDrink = (state, id) => ({ ...state, drinks: state.drinks.filter((d) => d.id !== id) });
// 양 버튼: 그 음료로 최근에 기록한 양을 먼저, 모자라면 처음 값으로 채운다
export function amountsFor(state, name) {
  const recent = state.drinks.filter((d) => d.drink === name).sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`)).map((d) => d.amount);
  const fav = state.water.favorites.filter((f) => f[0] === name).map((f) => f[1]);
  return [...new Set([...fav, ...recent, ...(Object.hasOwn(DEFAULT_AMOUNTS, name) ? DEFAULT_AMOUNTS[name] : [])])].slice(0, 4).sort((a, b) => a - b);
}

/* 달력 */
export function monthOf(state, year, month, today) {
  const last = new Date(year, month + 1, 0).getDate(), p = (v) => String(v).padStart(2, '0');
  const water = new Map(); for (const d of state.drinks) water.set(d.date, (water.get(d.date) ?? 0) + d.water);
  const days = Array.from({ length: last }, (_, i) => {
    const date = `${year}-${p(month + 1)}-${p(i + 1)}`, future = date > today;
    return { day: i + 1, date, future, status: future ? '' : dayStatus(state, date, today), water: !future && (water.get(date) ?? 0) >= goalOn(state, date) };
  });
  return { days, first: new Date(year, month, 1).getDay(), full: days.filter((d) => d.status === 'all').length, wet: days.filter((d) => d.water).length };
}

/* 입력 확인: 잘못된 칸의 이름과 고칠 말을 돌려준다 */
export const okName = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !['__proto__', 'constructor', 'prototype'].includes(v.trim().toLowerCase());
export const okInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
export function checkDrink({ amount, date, time }, today, clock) {
  if (!okInt(amount, 1, 10000)) return { amount: '1부터 10,000 사이의 숫자로 적어 주세요.' };
  if (!isDate(date) || date > today) return { date: '오늘이나 지난 날짜를 골라 주세요.' };
  if (!isTime(time)) return { time: '시각을 골라 주세요.' };
  if (date === today && time > clock) return { time: '지금보다 늦은 시각은 기록할 수 없습니다.' };
  return null;
}
