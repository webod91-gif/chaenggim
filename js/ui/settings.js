// 설정: 영양제, 물, 시각과 캘린더, 백업
import * as m from '../core/model.js';
import { dateKey, daysBetween, isTime, stamp } from '../core/date.js';
import { isBlank, makeBackup, mergeBackup, readBackup } from '../core/backup.js';
import { makeCalendar, reminderSlots } from '../core/ics.js';
import { commit, get } from '../store.js';
import { $, el, n, openCalendar, sendFile, toast } from './dom.js';
import { askRestore, closePanel, openPanel } from './panels.js';
import { lead } from './view.js';

const VERSION = '1.0.4';
const line = (k, name, sub, val, onclick) => el('button', { className: 'line', k, onclick }, el('span', {}, el('span', { className: 'name', textContent: name }), sub && el('span', { className: 'meta', textContent: sub })), el('span', { className: 'val' }, val ?? ''));
const card = (title, right, ...kids) => el('section', { className: 'card' }, el('div', { className: 'card-head' }, el('h2', { textContent: title }), right), kids);

async function exportBackup() {
  const d = new Date(), at = stamp(d);
  if (await sendFile(`챙김-백업-${dateKey(d)}.json`, 'application/json', makeBackup(get(), at)) && commit((s) => ({ ...s, lastBackupAt: at }))) toast('백업했습니다.');
}
async function importBackup(file) {
  let backup; try { backup = readBackup(await file.text()); } catch { return toast('읽을 수 없는 파일입니다. 챙김이나 물결에서 만든 백업 파일을 골라 주세요.'); }
  const before = get(), undo = () => commit(() => before), took = (a) => [a.supplements && `영양제 ${n(a.supplements)}개`, a.intakes && `체크 ${n(a.intakes)}건`, a.drinks && `음료 ${n(a.drinks)}건`].filter(Boolean).join(', ');
  const run = (how) => {
    if (how === 'replace') { if (commit(() => backup.data)) { closePanel(true); toast('백업 파일의 내용으로 바꿨습니다.', '되돌리기', undo); } return; }
    const r = mergeBackup(get(), backup), text = took(r.added), skip = backup.samples ? ` 물결의 예시 기록 ${backup.samples}건은 뺐습니다.` : '';
    if (!text) { closePanel(true); return toast(`새로 더할 기록이 없습니다.${skip}`); }
    if (commit((s) => mergeBackup(s, backup).state)) { closePanel(true); toast(`${text} 가져왔습니다.${skip}`, '되돌리기', undo); }
  };
  if (backup.from === 'mulgyeol') return run('merge');
  return isBlank(before) ? run('replace') : askRestore(backup, run);
}

export function renderSettings(redraw) {
  const s = get(), today = dateKey(new Date()), ago = s.lastBackupAt && daysBetween(s.lastBackupAt.slice(0, 10), today);
  lead('백업', s.lastBackupAt ? (ago > 0 ? `${ago}일 전에 백업했습니다` : '오늘 백업했습니다') : '아직 백업하지 않았습니다', '기록은 이 기기에만 저장됩니다.');
  const using = s.supplements.filter((x) => !m.isStopped(x)), stopped = s.supplements.filter(m.isStopped);
  const left = (x) => { const d = m.daysLeft(s, x); return d == null ? '' : el('span', { className: m.isLow(s, x) ? 'badge warn' : 'meta', textContent: `${d}일분 남음` }); };
  const what = (x) => { const p = m.latestPlan(x); return `${p.slots.map((i) => m.SLOT_NAME[i]).join('·')} ${p.dose}${x.unit}${p.slots.length > 1 ? '씩' : ''}`; };
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f) importBackup(f); } });
  const time = ([slot, name]) => el('label', { className: 'line plain' }, el('span', { className: 'name', textContent: name }), el('input', { className: 'input', type: 'time', value: s.slotTimes[slot], onchange: (e) => {
    const v = e.target.value; if (!isTime(v) || !commit((x) => ({ ...x, slotTimes: { ...x.slotTimes, [slot]: v } }), { quiet: true })) e.target.value = get().slotTimes[slot]; } }));
  const calendar = async () => { const d = new Date(), k = reminderSlots(get()).length; if (!k) return toast('영양제를 먼저 추가해 주세요.'); await openCalendar('챙김-알림.ics', makeCalendar(get(), dateKey(d), d)); };
  $('#main').replaceChildren(el('div', { className: 'sets' },
    el('div', {},
      card('영양제', el('span', { className: 'acts' }, s.supplements.length > 1 && el('button', { className: 'btn', k: 'order', textContent: '순서', onclick: () => openPanel('order') }), el('button', { className: 'btn soft', k: 'addSupp', textContent: '추가', onclick: () => openPanel('supp') })),
        using.length ? el('div', { className: 'lines' }, using.map((x) => line(x.id, x.name, what(x), left(x), () => openPanel('supp', x.id)))) : el('p', { className: 'empty', textContent: '먹고 있는 영양제가 없습니다.' }),
        stopped.length ? [el('h3', { className: 'sub', textContent: '그만 먹는 영양제' }), el('div', { className: 'lines' }, stopped.map((x) => line(x.id, x.name, '', '', () => openPanel('supp', x.id))))] : null),
      card('물', null, el('div', { className: 'lines' }, line('goal', '하루 목표', '', `${n(m.goalOn(s, today))}mL`, () => openPanel('goal')), line('quick', '빠른 기록 버튼', '', `${s.water.favorites.length}개`, () => openPanel('quick')), line('rates', '음료와 환산율', '', `${Object.keys(s.water.rates).length}가지`, () => openPanel('rates'))))),
    el('div', {},
      card('먹는 시각과 알림', null, el('div', { className: 'lines' }, m.SLOTS.map(time)),
        el('button', { className: 'btn wide soft', k: 'ics', textContent: '캘린더에 매일 알림 추가', onclick: calendar }),
        el('p', { className: 'meta', textContent: '이미 먹었어도 울립니다. 시각을 바꾸면 캘린더의 이전 알림을 지우고 다시 추가하세요.' })),
      card('백업', null, el('div', { className: 'pair' }, el('button', { className: 'btn soft', k: 'export', textContent: '백업 파일 만들기', onclick: exportBackup }), el('button', { className: 'btn', k: 'import', textContent: '불러오기', onclick: () => file.click() })), file,
        el('p', { className: 'meta', textContent: '물결에서 만든 백업 파일도 불러올 수 있습니다.' })),
      el('p', { className: 'meta version', textContent: `챙김 ${VERSION}` }))));
}
