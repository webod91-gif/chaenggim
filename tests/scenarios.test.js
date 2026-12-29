// 정의서 9장의 수용 시나리오 가운데 계산으로 확인할 수 있는 것
import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../js/core/model.js';
import { addDays, daysBetween, isDate } from '../js/core/date.js';
import { isBlank, makeBackup, mergeBackup, readBackup, readState } from '../js/core/backup.js';
import { makeKept, oldKept, weekOf } from '../js/core/keep.js';
import { makeCalendar } from '../js/core/ics.js';

const T = '2026-12-29';
const add = (s, id, slots, extra = {}, day = T) => m.addSupplement(s, { id, name: id, unit: '정', slots, dose: 1, count: null, ...extra }, day, `${day}T07:00:00.000`);
const check = (s, date, slot, on = true, today = T, at = `${today}T09:00:00.000`) => m.setIntakes(s, date, m.itemsOn(s, date).filter((i) => i.slot === slot), on, today, at);
const three = () => ['a', 'b', 'c'].reduce((s, id) => add(s, id, ['morning']), m.emptyState());

test('1. 오전 9시, 아침 3개', () => {
  const n = m.nowSlots(three(), T, '09:00');
  assert.deepEqual([n.due.name, n.due.rest, n.taken, n.total], ['아침', 3, 0, 3]);
  assert.equal(m.nowSlots(three(), T, '07:59').due, null);
  assert.equal(m.nowSlots(three(), T, '07:59').next.name, '아침');
});
test('2·3. 모두 먹음은 이미 체크한 것을 건드리지 않는다', () => {
  let s = three();
  s = m.setIntakes(s, T, [m.itemsOn(s, T)[0]], true, T, `${T}T08:10:00.000`);
  const all = check(s, T, 'morning');
  assert.equal(all.intakes.length, 3);
  assert.equal(all.intakes[0].takenAt, `${T}T08:10:00.000`);
  assert.equal(m.dayStatus(all, T, T), 'all');
  assert.equal(m.dayStatus(s, T, T), 'part');
  assert.equal(check(all, T, 'morning').intakes.length, 3, '두 번 눌러도 늘지 않음');
});
test('4·5. 남은 개수', () => {
  const d0 = '2026-12-27';
  let s = add(m.emptyState(), 'a', ['morning', 'evening'], { count: 60 }, d0);
  for (let i = 0; i < 3; i++) { const d = addDays(d0, i); s = check(check(s, d, 'morning', true, d), d, 'evening', true, d); }
  assert.deepEqual([m.left(s, s.supplements[0]), m.daysLeft(s, s.supplements[0])], [54, 27]);
  s = check(s, T, 'evening', false);
  assert.equal(m.left(s, s.supplements[0]), 55);
});
test('남은 개수: 새 통, 다시 세기, 0 아래로 안 내려감', () => {
  let s = add(m.emptyState(), 'a', ['morning'], { count: 1, dose: 2 });
  s = check(s, T, 'morning');
  assert.equal(m.left(s, s.supplements[0]), 0);
  s = m.addStock(s, 'a', 60, `${T}T10:00:00.000`);
  assert.equal(m.left(s, s.supplements[0]), 60);
  let r = add(m.emptyState(), 'a', ['morning'], { count: 10 });
  r = m.addStock(check(r, T, 'morning'), 'a', 30, `${T}T10:00:00.000`);
  assert.equal(m.left(r, r.supplements[0]), 39);
  assert.equal(m.left(check(r, T, 'morning', false), r.supplements[0]), 40, '더한 뒤 취소해도 돌아옴');
  r = m.setStock(r, 'a', 25, `${T}T11:00:00.000`);
  assert.equal(m.left(r, r.supplements[0]), 25);
  r = check(add(r, 'b', ['morning'], {}, '2026-12-20'), '2026-12-28', 'morning');
  assert.equal(m.left(r, r.supplements[0]), 25, '다시 센 뒤 지난 날을 채워도 줄지 않음');
});
test('6. 시간대를 바꿔도 지난 날은 그대로', () => {
  let s = add(m.emptyState(), 'a', ['morning'], {}, '2026-12-27');
  s = check(check(s, '2026-12-27', 'morning'), '2026-12-28', 'morning');
  s = m.updateSupplement(s, 'a', { name: 'a', unit: '정', slots: ['evening'], dose: 1 }, T);
  assert.deepEqual(['2026-12-27', '2026-12-28', T].map((d) => m.dayStatus(s, d, T)), ['all', 'all', 'open']);
  assert.deepEqual(m.itemsOn(s, T).map((i) => i.slot), ['evening']);
});
test('오늘 먹은 뒤 시간대를 바꾸면 먹은 기록도 보인다', () => {
  const s = m.updateSupplement(check(three(), T, 'morning'), 'a', { name: 'a', unit: '정', slots: ['evening'], dose: 1 }, T);
  assert.equal(m.itemsOn(s, T).filter((i) => i.supp.id === 'a').length, 2);
});
test('그만 먹기는 내일부터, 다시 먹으면 쉰 기간은 비어 있다', () => {
  let s = add(m.emptyState(), 'a', ['morning'], {}, '2026-12-20');
  s = m.stopSupplement(s, 'a', '2026-12-22');
  assert.equal(m.itemsOn(s, '2026-12-22').length, 1);
  assert.equal(m.itemsOn(s, '2026-12-23').length, 0);
  assert.ok(m.isStopped(s.supplements[0]));
  const back = m.resumeSupplement(s, 'a', '2026-12-25');
  assert.deepEqual(['2026-12-22', '2026-12-24', '2026-12-25'].map((d) => m.dayStatus(back, d, T)), ['none', '', 'none']);
  assert.equal(m.resumeSupplement(s, 'a', '2026-12-22').supplements[0].plans.length, 1, '같은 날 되돌리면 처음 그대로');
});
test('기록이 있는 영양제는 지워지지 않는다', () => {
  assert.equal(m.removeSupplement(three(), 'a').supplements.length, 2);
  assert.equal(m.removeSupplement(check(three(), T, 'morning'), 'a').supplements.length, 3);
});
test('7. 수분 합계', () => {
  let s = m.emptyState();
  [['물', 180], ['애사비', 120], ['아메리카노', 300], ['두유', 190]].forEach(([drink, amount], i) => { s = m.saveDrink(s, { id: `${i}`, drink, amount, date: T, time: '09:00' }); });
  assert.equal(m.waterOn(s, T), 763);
  assert.equal(Math.round(763 / m.goalOn(s, T) * 100), 37);
});
test('환산율과 목표는 지난 기록을 바꾸지 않는다', () => {
  let s = m.saveDrink(m.emptyState(), { id: '1', drink: '라떼', amount: 300, date: '2026-12-01', time: '09:00' });
  s = { ...s, water: { ...s.water, rates: { ...s.water.rates, 라떼: 50 } } };
  assert.equal(s.drinks[0].water, 270);
  s = m.saveDrink(s, { ...s.drinks[0], amount: 200 });
  assert.equal(s.drinks[0].water, 100);
  s = m.setGoal(m.setGoal(s, 1000, '2026-12-20'), 100, T);
  assert.deepEqual(['2026-12-01', '2026-12-20', T].map((d) => m.goalOn(s, d)), [2050, 1000, 100]);
});
test('목록에서 지운 음료의 지난 기록도 고칠 수 있다', () => {
  let s = m.saveDrink(m.emptyState(), { id: '1', drink: '소다', amount: 200, date: T, time: '09:00' });
  const { 소다, ...rates } = s.water.rates;
  s = m.saveDrink({ ...s, water: { ...s.water, rates } }, { ...s.drinks[0], amount: 100 });
  assert.equal(s.drinks[0].water, 소다);
});
test('8. 새벽의 어제 자기 전', () => {
  const y = '2026-12-28';
  let s = add(m.emptyState(), 'a', ['bedtime'], {}, y);
  const late = m.lateBedtime(s, T, '00:30');
  assert.equal(late.length, 1);
  s = m.setIntakes(s, y, late, true, T, `${T}T00:30:00.000`);
  assert.equal(m.dayStatus(s, y, T), 'all');
  assert.equal(m.dayStatus(s, T, T), 'open');
  assert.equal(m.lateBedtime(s, T, '04:00').length, 0);
});
test('자기 전을 새벽 시각으로 두면 하루의 끝으로 친다', () => {
  const s = { ...add(m.emptyState(), 'a', ['bedtime']), slotTimes: { ...m.emptyState().slotTimes, bedtime: '00:30' } };
  assert.equal(m.nowSlots(s, T, '13:00').due, null);
  assert.equal(m.nowSlots(s, T, '13:00').next.time, '24:30');
});
const mulgyeol = () => JSON.stringify({ format: 'mulgyeol-records', version: 1, exportedAt: 'x', rates: { 물: 100, 라떼: 90, 보리차: 95 }, records: [
  { id: 'morning', drink: '물', amount: 240, water: 240, date: '2026-11-23', time: '09:20' },
  { id: 'lunch', drink: '물', amount: 360, water: 360, date: '2026-11-23', time: '12:40' },
  { id: 'latte', drink: '라떼', amount: 300, water: 270, date: '2026-11-22', time: '14:10' },
  ...[1, 2, 3, 4, 5].map((i) => ({ id: `r${i}`, drink: '보리차', amount: 200, water: 190, date: '2026-12-01', time: `1${i}:00`, kind: 'today' }))] });
test('9. 물결 백업: 예시 3건은 빼고 두 번 불러와도 한 번만', () => {
  const b = readBackup(mulgyeol()), one = mergeBackup(m.emptyState(), b), two = mergeBackup(one.state, b);
  assert.deepEqual([b.samples, one.added.drinks, two.added.drinks, two.state.drinks.length], [3, 5, 0, 5]);
  assert.equal(one.state.water.rates.보리차, 95);
  assert.deepEqual(readState(JSON.parse(JSON.stringify(one.state))), one.state);
});
test('물결 예시를 고쳐 쓴 기록은 남긴다', () => {
  const raw = JSON.parse(mulgyeol()); raw.records[0].amount = raw.records[0].water = 500;
  assert.equal(readBackup(JSON.stringify(raw)).samples, 2);
});
test('10. 백업은 그대로 돌아오고, 합치면 이 기기의 것이 남는다', () => {
  let s = m.setGoal(check(add(three(), 'd', ['noon'], { count: 30 }), T, 'morning'), 1800, T);
  s = m.saveDrink(s, { id: 'x', drink: '물', amount: 180, date: T, time: '09:00' });
  const b = readBackup(makeBackup(s, `${T}T10:00:00.000`));
  assert.deepEqual(b.data, { ...s, lastBackupAt: `${T}T10:00:00.000` });
  const mine = add(m.emptyState(), 'a', ['evening'], { name: '내 것' });
  const r = mergeBackup(mine, b);
  assert.deepEqual(r.added, { supplements: 3, intakes: 3, drinks: 1 });
  assert.equal(r.state.supplements[0].name, '내 것');
  assert.ok(isBlank(m.emptyState()) && !isBlank(mine));
});
test('망가지거나 다른 파일은 거절한다', () => {
  const bad = (fn) => { const o = JSON.parse(makeBackup(check(three(), T, 'morning'), `${T}T10:00:00.000`)); fn(o); return JSON.stringify(o); };
  for (const text of ['', '{}', 'null', '[]', bad((o) => { o.version = 2; }), bad((o) => { o.data.supplements[0].plans = []; }), bad((o) => { o.data.intakes[0].supplementId = '없음'; }),
    bad((o) => { o.data.intakes[0].date = '2026-02-30'; }), bad((o) => { o.data.water.goals = [{ from: T, ml: -1 }]; }), mulgyeol().replace('"amount":240', '"amount":"240"')]) assert.throws(() => readBackup(text));
});
test('12. 캘린더: 쓰는 시간대마다 하나, 제품 이름 없음', () => {
  let s = add(add(m.emptyState(), '오메가3', ['noon', 'evening']), '그만둔것', ['bedtime']);
  s = m.stopSupplement(s, '그만둔것', T);
  const ics = makeCalendar(s, T, new Date('2026-12-29T01:02:03.456Z'));
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 2);
  assert.equal(ics.match(/RRULE:FREQ=DAILY/g).length, 2);
  assert.match(ics, /DTSTART:20261229T123000\r\n/); assert.match(ics, /DTSTAMP:20261229T010203Z/);
  assert.doesNotMatch(ics, /오메가3|그만둔것|[^\r]\n/);
});
test('달력: 먹을 것이 없던 날은 비우고 미래는 세지 않는다', () => {
  let s = check(add(m.emptyState(), 'a', ['morning'], {}, '2026-12-27'), '2026-12-27', 'morning');
  s = m.saveDrink(s, { id: 'x', drink: '물', amount: 2050, date: '2026-12-10', time: '09:00' });
  const c = m.monthOf(s, 2026, 11, T);
  assert.deepEqual([c.days.length, c.first, c.full, c.wet], [31, 2, 1, 1]);
  assert.deepEqual([26, 27, 28, 29, 30].map((d) => c.days[d - 1].status), ['', 'all', 'none', 'open', '']);
});
test('음료 입력 확인', () => {
  const ok = { amount: 200, date: T, time: '09:00' };
  assert.equal(m.checkDrink(ok, T, '09:00'), null);
  assert.ok(m.checkDrink({ ...ok, time: '09:01' }, T, '09:00').time);
  assert.equal(m.checkDrink({ ...ok, date: '2026-12-28', time: '23:00' }, T, '09:00'), null);
  assert.ok(m.checkDrink({ ...ok, date: '2026-12-30' }, T, '09:00').date);
  for (const amount of [0, 1.5, 10001, NaN]) assert.ok(m.checkDrink({ ...ok, amount }, T, '09:00').amount);
});
test('날짜 계산', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(daysBetween('2026-12-21', T), 8);
  assert.ok(!isDate('2026-02-30') && isDate('2028-02-29'));
});
test('3년치 기록도 한 달을 바로 계산한다', () => {
  let s = ['a', 'b', 'c', 'd', 'e', 'f'].reduce((x, id) => add(x, id, ['morning'], {}, '2024-01-01'), m.emptyState());
  const intakes = [], drinks = [];
  for (let d = '2024-01-01'; d <= T; d = addDays(d, 1)) { for (const id of 'abcdef') intakes.push({ id: `${d}|morning|${id}`, supplementId: id, slot: 'morning', date: d, dose: 1, takenAt: `${d}T08:00` }); for (let i = 0; i < 6; i++) drinks.push({ id: `${d}${i}`, drink: '물', amount: 350, water: 350, date: d, time: `1${i}:00` }); }
  s = { ...s, intakes, drinks };
  const t = performance.now(), c = m.monthOf(s, 2026, 11, T);
  assert.equal(c.full, 29); assert.ok(performance.now() - t < 200);
});

test('순서: 끌어 옮긴 자리로 가고, 그만 먹는 것은 제자리', () => {
  let s = m.emptyState();
  for (const id of ['a', 'b', 'c', 'd']) s = m.addSupplement(s, { id, name: id, unit: '정', slots: ['morning'], dose: 1, count: null }, '2026-12-01', '2026-12-01T08:00');
  const order = (x) => x.supplements.map((v) => v.id).join('');
  assert.equal(order(m.moveSupplement(s, 0, 3)), 'bcda');
  assert.equal(order(m.moveSupplement(s, 3, 1)), 'adbc');
  s = m.stopSupplement(s, 'b', '2026-12-01');
  assert.equal(order(m.moveSupplement(s, 0, 2)), 'cbda');
  assert.equal(order(s), 'abcd');
});
test('자동 보관: 월요일로 묶고 최근 4주만, 바꾸기 전 것은 세지 않는다', () => {
  assert.deepEqual(['2026-12-28', '2026-12-29', '2027-01-03', '2027-01-04'].map(weekOf), ['2026-12-28', '2026-12-28', '2026-12-28', '2027-01-04']);
  assert.deepEqual(oldKept(['2026-12-07', 'before', '2026-12-28', '2026-11-30', '2026-12-21', '2026-12-14']), ['2026-11-30']);
  assert.deepEqual(oldKept(['before', '2026-12-28']), []);
  const s = m.saveDrink(m.emptyState(), { id: 'x', drink: '물', amount: 180, date: '2026-12-29', time: '09:00' }), k = makeKept(s, '2026-12-28', '2026-12-29T09:00:00.000');
  assert.equal(k.drinks, 1); assert.deepEqual(readState(JSON.parse(k.raw)), s);
});
