// 오늘: 영양제 약통과 물
import * as m from '../core/model.js';
import { addDays, clock, dateKey, stamp } from '../core/date.js';
import { commit, get } from '../store.js';
import { $, el, flash, icon, ink, isIOS, longDate, n, toast } from './dom.js';
import { openPanel } from './panels.js';
import { ui, keepView, lead } from './view.js';

const main = $('#main'), wide = matchMedia('(min-width:1024px)');
const now = () => { const d = new Date(); return { d, day: dateKey(d), time: clock(d), at: stamp(d) }; };
let boxes = [], shape = '', carry = null;   // carry: 새벽에 보여 주기 시작한 어제 날짜
let water;

export function pillRow(item, date, done) {
  const { supp, slot } = item, low = m.isLow(get(), supp);
  return el('button', { className: 'pill', role: 'checkbox', 'aria-checked': item.taken, k: `${date}${slot}${supp.id}`, onclick: (e) => {
    const on = e.currentTarget.getAttribute('aria-checked') !== 'true', t = now();
    if (commit((s) => m.setIntakes(s, date, [item], on, t.day, t.at), { quiet: true })) done(on);
  } }, el('span', { className: 'dot' }), el('span', { className: 'name' }, ink(supp.name)),
  low ? el('span', { className: 'badge warn', textContent: `${m.daysLeft(get(), supp)}일분 남음` }) : el('span'), el('span', { className: 'dose', textContent: `${item.dose}${supp.unit}` }));
}

function plan() {
  const t = now(), s = get(), y = addDays(t.day, -1), late = m.lateBedtime(s, t.day, t.time);
  if (late.some((i) => !i.taken)) carry = y; else if (carry !== y || !late.length) carry = null;
  const list = m.itemsOn(s, t.day), out = carry ? [{ date: y, slot: 'bedtime', name: '어제 자기 전', time: '', items: late }] : [];
  for (const [slot, name] of m.SLOTS) { const items = list.filter((i) => i.slot === slot); if (items.length) out.push({ date: t.day, slot, name, time: s.slotTimes[slot], items }); }
  return out;
}
const shapeOf = (list) => JSON.stringify([now().day, ...list.map((b) => [b.date, b.slot, b.time, ...b.items.map((i) => [i.supp.id, i.supp.name, i.supp.unit, i.dose])])]);

function makeBox(b) {
  const current = () => { const ids = new Set(b.items.map((i) => i.supp.id)); return m.itemsOn(get(), b.date).filter((i) => i.slot === b.slot && ids.has(i.supp.id)); };
  const rows = el('div'), title = `${b.name} 영양제`, note = el('span', { className: 'meta lid-note' });
  const all = el('button', { className: 'btn slot-all', k: `all${b.date}${b.slot}`, onclick: () => {
    if (box.done) { box.peek = false; box.sync(); $('.lid', box).focus({ preventScroll: true }); return; }   // 다 먹은 칸을 펼쳐 본 뒤 접기
    const rest = current().filter((i) => !i.taken), t = now(); if (!rest.length) return;
    if (!commit((s) => m.setIntakes(s, b.date, rest, true, t.day, t.at), { quiet: true })) return;
    refresh(box);
    toast(`${title}를 모두 체크했습니다.`, '되돌리기', () => commit((s) => m.setIntakes(s, b.date, rest, false, t.day, t.at)));
  } });
  const box = el('section', { className: 'slot', 'aria-label': title },
    el('div', { className: 'slot-head' }, el('h2', {}, b.name, b.time && el('span', { className: 'meta', textContent: b.time })), all),
    el('button', { className: 'lid', 'aria-label': `${b.name} 칸 열기`, onclick: () => { box.peek = true; box.sync(); $('.pill', box)?.focus({ preventScroll: true }); } }, el('b', { textContent: b.name }), note),
    el('div', { className: 'slot-body' }, rows));
  let wait;
  box.sync = (how = '') => {                     // how: 'tap' 하나 체크함, 'all' 한꺼번에 체크함, '' 그 밖
    const items = current(), done = items.length > 0 && items.every((i) => i.taken), low = items.filter((i) => m.isLow(get(), i.supp));
    items.forEach((i, x) => { const old = rows.children[x], row = pillRow(i, b.date, () => refresh(box, 'tap')); if (!old) rows.append(row); else { old.setAttribute('aria-checked', i.taken); old.replaceChild(row.children[2], old.children[2]); old.onclick = row.onclick; } });
    box.done = done; if (!done) box.peek = false;
    const close = done && !box.peek;
    all.disabled = done && !box.peek; all.textContent = !done ? '모두 먹음' : box.peek ? '접기' : '다 먹음';
    note.replaceChildren(...(low.length ? [el('span', { className: 'badge warn', textContent: low.length === 1 ? `${low[0].supp.name} ${m.daysLeft(get(), low[0].supp)}일분 남음` : `곧 떨어짐 ${low.length}개` })] : []), el('span', { className: 'num', textContent: `${items.length}개 먹음` }));
    clearTimeout(wait);
    if (close && how === 'tap') wait = setTimeout(() => box.classList.add('closed', 'snap'), 420);
    else { box.classList.toggle('snap', close && how === 'all'); box.classList.toggle('closed', close); }
  };
  box.sync(); return box;
}

export function refresh(from = null, how = 'all') {
  const list = plan();
  if (shapeOf(list) !== shape || !boxes.every((b) => b.isConnected)) return renderToday();
  paint(from, how); head();
}
function paint(from = null, how = '') {
  boxes.forEach((b) => b.sync(b === from ? how : ''));
  let hit = false;                               // 지금 챙길 칸의 버튼 하나만 진하게
  boxes.forEach((b) => { const on = !hit && !b.done; $('.slot-all', b).classList.toggle('primary', on); $('.slot-all', b).classList.toggle('soft', !on); hit ||= on; });
  water.draw();
}

export function progress(q, pct) {   // 아래 메뉴: 그림이 차오르고, 이름 옆에 숫자
  $('#navSupp').textContent = q.total ? `${q.taken}/${q.total}` : ''; $('#navWater').textContent = `${pct}%`;
  $('#fillSupp').setAttribute('y', q.total ? 19 - 14 * q.taken / q.total : 24); $('#fillWater').setAttribute('y', 21 - 18 * Math.min(100, pct) / 100);
}
export function navOnly() { const s = get(), t = now(); progress(m.nowSlots(s, t.day, t.time), Math.floor(m.waterOn(s, t.day) / m.goalOn(s, t.day) * 100)); }
export function head() {
  const s = get(), t = now(), q = m.nowSlots(s, t.day, t.time), sum = m.waterOn(s, t.day), goal = m.goalOn(s, t.day), rest = goal - sum, pct = Math.floor(sum / goal * 100);
  progress(q, pct);
  const onWater = ui.part === 'water' && !wide.matches, day = longDate(t.d), count = `영양제 ${q.total}개 중 ${q.taken}개 먹음`;
  const at = (x) => (x.time >= '24:00' ? `${x.name} ${s.slotTimes[x.slot]}` : `${x.name} ${x.time}`);
  $('#leadBar i').style.width = `${Math.min(100, onWater ? pct : q.total ? q.taken / q.total * 100 : 0)}%`;
  $('#leadBar').hidden = !onWater && !q.total;
  if (onWater) return lead(day, rest > 0 ? `물 ${n(rest)}mL 남음` : '물 목표를 채웠습니다', `목표 ${n(goal)}mL 중 ${n(sum)}mL 마심`);
  const late = carry ? m.lateBedtime(s, t.day, t.time).filter((i) => !i.taken).length : 0;
  if (late) return lead(day, `어제 자기 전 영양제 ${late}개`, '체크하면 어제 기록으로 남습니다.');
  if (!q.total) return s.supplements.length ? lead(day, '오늘 먹을 영양제가 없습니다', '설정에서 다시 먹기를 누르거나 새로 추가하세요.') : lead(day, '어떤 영양제를 드시나요?', '한 번 등록하면 매일 이 화면에서 체크합니다.');
  if (q.due) return lead(day, `${q.due.name} 영양제 ${q.due.rest}개`, wide.matches ? count : q.next ? `다음은 ${at(q.next)}` : '오늘 마지막 영양제입니다.');
  if (q.next) return lead(day, `다음은 ${at(q.next)}`, wide.matches ? count : `${q.next.name} 영양제 ${q.next.rest}개`);
  lead(day, '영양제를 다 챙겼습니다', rest > 0 ? `물은 ${n(rest)}mL 남았습니다.` : '물 목표도 채웠습니다.');
}

export function drinkLines(list) {
  return el('div', { className: 'lines' }, list.map((d) => el('button', { className: 'line', k: d.id, onclick: () => openPanel('drink', { id: d.id }) },
    el('span', {}, el('span', { className: 'name' }, ink(d.drink)), el('span', { className: 'meta', textContent: d.time })),
    el('span', { className: 'val' }, ink(`${n(d.amount)}mL`), d.water !== d.amount && el('span', { className: 'meta', textContent: `수분 ${n(d.water)}mL` })))));
}
function waterCard() {
  const card = el('section', { className: 'card water', 'aria-label': '물' }), bar = el('i');
  card.draw = () => {
    const s = get(), t = now(), list = m.drinksOn(s, t.day), sum = m.waterOn(s, t.day), goal = m.goalOn(s, t.day), focus = document.activeElement?.dataset.k;
    card.replaceChildren(
      el('div', { className: 'card-head' }, el('h2', {}, el('span', { className: 'pc', textContent: '물' }), el('span', { className: 'mo', textContent: '빠른 기록' })), el('span', { className: 'meta pc', textContent: sum >= goal ? '목표를 채웠습니다' : `${n(goal - sum)}mL 남음` })),
      el('div', { className: 'amount pc' }, el('b', { className: 'num', textContent: `${n(sum)}mL` }), el('span', { className: 'meta', textContent: `목표 ${n(goal)}mL의 ${Math.floor(sum / goal * 100)}%` })),
      el('div', { className: 'bar pc' }, bar),
      s.water.favorites.length ? el('div', { className: 'quick' }, s.water.favorites.map(([drink, amount]) => el('button', { k: `q${drink}${amount}`, onclick: () => {
        const q = now(), id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
        if (commit((x) => m.saveDrink(x, { id, drink, amount, date: q.day, time: q.time }))) { flash([id], false); toast(`${drink} ${n(amount)}mL 기록했습니다.`, '되돌리기', () => commit((x) => m.removeDrink(x, id))); }
      } }, el('span', { textContent: drink }), el('b', { textContent: `${n(amount)}mL` })))) : '',
      el('button', { className: 'btn wide', k: 'other', textContent: '다른 음료나 양 기록', onclick: () => openPanel('drink') }),
      ...(list.length ? [el('h3', { className: 'sub' }, '오늘 마신 음료', el('span', { className: 'meta', textContent: `${list.length}번` })), drinkLines(list)] : []));
    bar.style.width = `${Math.min(100, sum / goal * 100)}%`;
    if (focus) card.querySelector(`[data-k="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  };
  return card;
}

// 아이폰은 사파리와 홈 화면 앱의 저장소가 다르다. 기록을 시작하기 전에 알린다
function homeTip() {
  if (!isIOS() || navigator.standalone || ui.tipOff) return null;
  const tip = el('section', { className: 'tip' }, el('div', {}, el('b', { textContent: '홈 화면에 추가한 뒤 시작하세요' }), el('p', { textContent: '사파리에서 공유 → 더 보기 → 홈 화면에 추가를 누르고, 새로 생긴 아이콘으로 여세요. 여기서 적은 기록은 그 아이콘으로 옮겨지지 않습니다.' })),
    el('button', { className: 'icon', 'aria-label': '안내 닫기', onclick: () => { ui.tipOff = true; keepView(); tip.remove(); } }, icon('x')));
  return tip;
}

export function buildToday(part) {
  const list = plan(); shape = shapeOf(list); boxes = list.map(makeBox); water = waterCard();
  const left = boxes.length ? el('div', { className: 'pillbox' }, boxes)
    : el('section', { className: 'card' }, el('div', { className: 'card-head' }, el('h2', { textContent: '영양제' })), el('p', { className: 'empty', textContent: '이름과 먹는 시간대만 정하면 됩니다.' }), el('button', { className: 'btn primary', k: 'addSupp', textContent: '영양제 추가', onclick: () => openPanel('supp') }));
  const two = el('div', { className: 'two' }, left, water); two.dataset.part = part;
  paint(); return [homeTip(), two].filter(Boolean);
}
export function renderToday() { main.replaceChildren(...buildToday(ui.part)); head(); }
export function markPart() {
  const today = ui.tab === 'today'; document.documentElement.dataset.tabNow = ui.tab; $('#plus').setAttribute('aria-label', ui.tab === 'history' || (today && ui.part === 'water') ? '음료 기록' : '영양제 추가'); document.documentElement.dataset.on = today && !wide.matches ? ui.part : '';
  document.querySelectorAll('[data-tab]').forEach((b) => (b.dataset.tab === ui.tab && (!today || wide.matches || b.dataset.part === ui.part) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
}
wide.onchange = () => { markPart(); if (ui.tab === 'today') head(); };
// 날짜가 바뀌거나 다음 시간대가 되면 화면을 맞춘다
export const pulse = () => { const t = now(), q = m.nowSlots(get(), t.day, t.time); return [t.day, q.due?.slot, m.lateBedtime(get(), t.day, t.time).length].join(); };
