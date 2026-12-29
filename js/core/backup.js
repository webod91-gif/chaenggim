// 백업 만들기, 읽기, 합치기. 파일은 믿지 않고 칸마다 확인한다.
import { isDate, isTime } from './date.js';
import { emptyState, okInt, okName, SLOT_NAME } from './model.js';

const need = (ok, what) => { if (!ok) throw new Error(`읽을 수 없는 백업: ${what}`); };
const id = (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;
const moment = (v) => typeof v === 'string' && isDate(v.slice(0, 10)) && /^T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?$/.test(v.slice(10));
const rate = (v) => Number.isFinite(v) && v >= 0 && v <= 100;
const sorted = (list) => list.every((v, i) => !i || list[i - 1].from < v.from);
const uniq = (list) => [...new Map(list.map((v) => [v.id, v])).values()];

function readDrink(d) {
  need(d && id(d.id) && okName(d.drink, 24) && okInt(d.amount, 1, 10000) && okInt(d.water, 0, d.amount) && isDate(d.date) && isTime(d.time), '음료');
  return { id: d.id, drink: d.drink, amount: d.amount, water: d.water, date: d.date, time: d.time };
}
function readRates(rates) {
  need(rates && typeof rates === 'object' && !Array.isArray(rates), '환산율');
  return Object.fromEntries(Object.entries(rates).map(([k, v]) => { need(okName(k, 24) && rate(v), '환산율'); return [k, v]; }));
}
export function readState(raw) {
  need(raw && raw.schemaVersion === 1 && ['supplements', 'intakes', 'drinks'].every((k) => Array.isArray(raw[k])) && raw.water && raw.slotTimes, '형식');
  const supplements = uniq(raw.supplements.map((s) => {
    need(s && id(s.id) && okName(s.name, 30) && okName(s.unit, 10) && Array.isArray(s.plans) && s.plans.length, '영양제');
    const plans = s.plans.map((p) => {
      need(p && isDate(p.from) && Array.isArray(p.slots) && p.slots.every((v) => Object.hasOwn(SLOT_NAME, v)) && okInt(p.dose, 1, 20), '먹는 시간대');
      return { from: p.from, slots: [...new Set(p.slots)], dose: p.dose };
    });
    need(sorted(plans) && plans.some((p) => p.slots.length), '먹는 시간대');
    need(s.stock === null || (s.stock && okInt(s.stock.count, 0, 1e7) && moment(s.stock.asOf)), '남은 개수');
    return { id: s.id, name: s.name, unit: s.unit, plans, stock: s.stock && { count: s.stock.count, asOf: s.stock.asOf } };
  }));
  const known = new Set(supplements.map((s) => s.id));
  const intakes = uniq(raw.intakes.map((i) => {
    need(i && known.has(i.supplementId) && Object.hasOwn(SLOT_NAME, i.slot) && isDate(i.date) && okInt(i.dose, 1, 20) && moment(i.takenAt), '체크');
    return { id: `${i.date}|${i.slot}|${i.supplementId}`, supplementId: i.supplementId, slot: i.slot, date: i.date, dose: i.dose, takenAt: i.takenAt };
  }));
  const w = raw.water, base = emptyState();
  need(Array.isArray(w.goals) && w.goals.every((g) => g && isDate(g.from) && okInt(g.ml, 1, 20000)) && sorted(w.goals), '물 목표');
  need(Array.isArray(w.favorites) && w.favorites.length <= 8 && w.favorites.every((f) => Array.isArray(f) && okName(f[0], 24) && okInt(f[1], 1, 10000)), '빠른 기록 버튼');
  need(Object.keys(base.slotTimes).every((k) => isTime(raw.slotTimes[k])), '시각');
  return {
    schemaVersion: 1, supplements, intakes, drinks: uniq(raw.drinks.map(readDrink)),
    slotTimes: Object.fromEntries(Object.keys(base.slotTimes).map((k) => [k, raw.slotTimes[k]])),
    water: { goals: w.goals.map(({ from, ml }) => ({ from, ml })), rates: readRates(w.rates), favorites: w.favorites.map(([a, b]) => [a, b]) },
    lastBackupAt: moment(raw.lastBackupAt) ? raw.lastBackupAt : null,
  };
}

export const makeBackup = (state, at) => JSON.stringify({ format: 'chaenggim-backup', version: 1, exportedAt: at, data: { ...state, lastBackupAt: at } });

// 물결을 처음 열면 들어 있던 예시. 내용이 그대로일 때만 뺀다
const SAMPLES = [['morning', '물', 240, 240, '2026-11-23', '09:20'], ['lunch', '물', 360, 360, '2026-11-23', '12:40'], ['latte', '라떼', 300, 270, '2026-11-22', '14:10']];
const isSample = (d) => SAMPLES.some((s) => s.join('|') === [d.id, d.drink, d.amount, d.water, d.date, d.time].join('|'));

export function readBackup(text) {
  const raw = JSON.parse(text);
  if (raw?.format === 'mulgyeol-records') {
    need(raw.version === 1 && Array.isArray(raw.records), '물결 형식');
    const all = uniq(raw.records.map(readDrink)), drinks = all.filter((d) => !isSample(d));
    return { from: 'mulgyeol', drinks, rates: readRates(raw.rates), samples: all.length - drinks.length };
  }
  need(raw?.format === 'chaenggim-backup' && raw.version === 1, '형식');
  return { from: 'chaenggim', data: readState(raw.data) };
}

const fresh = (mine, theirs) => { const had = new Set(mine.map((v) => v.id)); return theirs.filter((v) => !had.has(v.id)); };
// 합치기: 이 기기에 있는 것은 그대로 두고 없는 것만 더한다
export function mergeBackup(state, backup) {
  const theirs = backup.from === 'mulgyeol' ? { supplements: [], intakes: [], drinks: backup.drinks, water: { rates: backup.rates } } : backup.data;
  const add = { supplements: fresh(state.supplements, theirs.supplements), intakes: fresh(state.intakes, theirs.intakes), drinks: fresh(state.drinks, theirs.drinks) };
  return {
    added: { supplements: add.supplements.length, intakes: add.intakes.length, drinks: add.drinks.length },
    state: {
      ...state,
      supplements: [...state.supplements, ...add.supplements], intakes: [...state.intakes, ...add.intakes], drinks: [...state.drinks, ...add.drinks],
      water: { ...state.water, rates: { ...theirs.water.rates, ...state.water.rates } },
    },
  };
}
export const isBlank = (state) => !state.supplements.length && !state.intakes.length && !state.drinks.length;
