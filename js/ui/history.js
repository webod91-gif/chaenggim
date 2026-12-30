// 내역: 한 달 달력과 고른 날의 기록
import * as m from '../core/model.js';
import { dateKey, stamp, toDate } from '../core/date.js';
import { commit, get } from '../store.js';
import { $, el, icon, longDate, n, still, toast } from './dom.js';
import { openPanel } from './panels.js';
import { drinkLines, pillRow } from './today.js';
import { keepView, lead, ui } from './view.js';

const SAY = { all: '영양제 다 챙김', part: '영양제 일부 챙김', none: '영양제 안 챙김', open: '영양제 아직 안 먹음', '': '' };
const seen = () => {
  const s = get(), today = dateKey(new Date()), picked = ui.picked && ui.picked <= today ? ui.picked : today;
  const [year, month] = ui.month ?? [Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1], thisMonth = today.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`);
  return { s, today, picked, year, month, thisMonth, c: m.monthOf(s, year, month, today) };
};
export function historyLead() { const { year, month, thisMonth, c } = seen(); lead(thisMonth ? '이번 달' : `${year}년 ${month + 1}월`, `다 챙긴 날 ${c.full}일`, `물 목표를 채운 날 ${c.wet}일`); }
export function buildHistory(redraw) {
  const { s, today, picked, year, month, thisMonth, c } = seen();
  const move = (k) => { const d = new Date(year, month + k, 1); ui.month = [d.getFullYear(), d.getMonth()]; keepView(); redraw(); };
  const pick = (date) => { ui.picked = date === today ? null : date; keepView(); redraw(); reveal(); };
  const mark = (cls, text) => el('span', {}, el('span', { className: `day ${cls}` }, el('i')), text);
  const cal = el('section', { className: 'card' },
    el('div', { className: 'card-head' }, el('div', { className: 'month' },
      el('button', { className: 'icon', k: 'prev', 'aria-label': '이전 달', onclick: () => move(-1) }, icon('left')), el('h2', { textContent: `${year}년 ${month + 1}월` }),
      el('button', { className: 'icon', k: 'next', 'aria-label': '다음 달', disabled: thisMonth, onclick: () => move(1) }, icon('right')))),
    el('div', { className: 'cal' }, [...'일월화수목금토'].map((t) => el('span', { textContent: t })), Array.from({ length: c.first }, () => el('span')),
      c.days.map((d) => el('button', { className: `day ${d.status}`, k: d.date, disabled: d.future, 'aria-pressed': d.date === picked, onclick: () => pick(d.date),
        'aria-label': [`${d.day}일`, d.date === today && '오늘', SAY[d.status], d.water && '물 목표 채움'].filter(Boolean).join(', ') },
      el('i', { textContent: d.day }), el('span', { className: 'under' }, d.date === today && '오늘', d.water && icon('drop', 'drop'))))),
    el('div', { className: 'legend' }, mark('all', '다 챙김'), mark('part', '일부'), mark('none', '안 챙김'), el('span', {}, icon('drop', 'drop'), '물 목표 채움')));

  const items = m.itemsOn(s, picked), rest = items.filter((i) => !i.taken), drinks = m.drinksOn(s, picked), past = picked !== today;
  const everything = () => { const at = stamp(new Date()); if (commit((x) => m.setIntakes(x, picked, rest, true, today, at))) toast('이날 영양제를 모두 체크했습니다.', '되돌리기', () => commit((x) => m.setIntakes(x, picked, rest, false, today, at))); };
  const body = m.SLOTS.flatMap(([slot, name]) => { const list = items.filter((i) => i.slot === slot); return list.length ? [el('h3', { className: 'group', textContent: name }), ...list.map((i) => pillRow(i, picked, redraw))] : []; });
  const detail = el('section', { className: 'card day-list' },
    el('div', { className: 'card-head' }, el('h2', { textContent: longDate(toDate(picked)) }), !past ? el('span', { className: 'badge active', textContent: '오늘' }) : rest.length ? el('button', { className: 'btn soft', k: 'everything', textContent: '모두 먹음', onclick: everything }) : null),
    body, el('h3', { className: `sub ${body.length ? '' : 'bare'}` }, '마신 음료', drinks.length && el('span', { className: 'meta', textContent: `수분 ${n(m.waterOn(s, picked))}mL` })),
    drinks.length ? drinkLines(drinks) : el('p', { className: 'empty', textContent: '기록한 음료가 없습니다.' }),
    el('button', { className: 'btn wide', k: 'addPast', textContent: past ? '이날 마신 음료 추가' : '음료 추가', onclick: () => openPanel('drink', { date: picked }) }));
  return el('div', { className: 'two history' }, cal, detail);
}
export function renderHistory(redraw) { historyLead(); $('#main').replaceChildren(buildHistory(redraw)); }
// 휴대폰에서는 고른 날의 내용이 달력 아래에 있어, 보일 만큼만 밀어 준다
function reveal() {
  const [a, b] = document.querySelectorAll('.history>.card'), top = b.getBoundingClientRect().top;
  if (top > a.getBoundingClientRect().top + 40 && top > innerHeight * .55) scrollBy({ top: top - innerHeight * .45, behavior: still() ? 'auto' : 'smooth' });
}
