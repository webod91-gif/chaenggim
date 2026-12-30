// 시작점: 저장을 읽고, 탭을 연결하고, 날짜가 바뀌는 것을 지켜본다.
import { dateKey, stamp } from './core/date.js';
import { swipe } from './ui/swipe.js';
import { get, start, trouble } from './store.js';
import { keepWeekly } from './keep.js';
import { $, toast } from './ui/dom.js';
import { closePanel, openPanel, resumeDraft, syncPanel } from './ui/panels.js';
import { buildToday, head, markPart, navOnly, pulse, refresh, renderToday } from './ui/today.js';
import { buildHistory, historyLead, renderHistory } from './ui/history.js';
import { renderSettings } from './ui/settings.js';
import { keepView, resetView, ui } from './ui/view.js';

const wide = matchMedia('(min-width:1024px)');   // PC는 영양제와 물이 나란히 있어 '오늘' 하나로 연다
const tabs = document.querySelectorAll('[data-tab]');
const drawTab = () => ({ today: renderToday, history: () => renderHistory(redraw), settings: () => renderSettings(redraw) })[ui.tab]();
const draw = () => { drawTab(); navOnly(); };
// 다시 그려도 보던 위치와 초점을 지킨다
function redraw() {
  const y = scrollY, k = document.activeElement?.closest('#main') && document.activeElement.dataset.k;
  draw(); scrollTo(0, y);
  if (k) document.querySelector(`#main [data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
}
function show() {
  $('#leadBar').hidden = ui.tab !== 'today'; markPart(); draw();
}
tabs.forEach((b) => { b.onclick = () => {
  closePanel();
  const again = b.dataset.tab === 'history' && ui.tab === 'history';
  if (again) ui.month = ui.picked = null;   // 내역을 다시 누르면 오늘로
  if (!wide.matches && !again && ui.tab !== 'settings' && b.dataset.tab !== 'settings') return slideTo(b.dataset.part ?? 'history');
  if (b.dataset.part && !wide.matches) ui.part = b.dataset.part;
  ui.tab = b.dataset.tab; keepView(); show(); scrollTo(0, 0);
}; });
const slideTo = swipe({
  peek: (to) => (to === 'history' ? buildHistory(redraw) : buildToday(to)),
  go(to) {
    if (to === 'history') ui.tab = 'history'; else { ui.tab = 'today'; ui.part = to; }
    keepView(); markPart(); if (to === 'history') { $('#leadBar').hidden = true; historyLead(); } else head();
  },
  done: () => show(),
});
$('#plus').onclick = () => (ui.tab === 'history' ? openPanel('drink', ui.picked ? { date: ui.picked } : undefined) : openPanel(ui.part === 'water' ? 'drink' : 'supp'));
$('#back').onclick = () => closePanel();
addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanel(); });

start(() => { ui.tab === 'today' ? refresh() : redraw(); syncPanel(); }, () => toast('저장하지 못했습니다. 기기의 저장 공간을 확인한 뒤 다시 눌러 주세요.'));
show(); keepView(); resumeDraft();
if (trouble === 'blocked') toast('이 브라우저에서는 기록을 저장할 수 없습니다. 개인정보 보호 모드를 끄고 다시 여세요.');
if (trouble === 'damaged') toast('저장된 기록을 읽지 못해 따로 두었습니다. 설정의 자동 보관이나 백업 파일에서 되돌릴 수 있습니다.');

// 보관하지 못해도 기록하는 데는 지장이 없다
const keep = () => { const d = new Date(); keepWeekly(get(), dateKey(d), stamp(d)).catch(() => {}); };
keep();

let day = dateKey(new Date()), beat = pulse();
function tick() {
  if (document.hidden) return;
  const d = dateKey(new Date()), b = pulse(), turned = d !== day;
  if (!turned && b === beat) return;
  day = d; beat = b; if (turned) keep();
  if (turned && $('#panel').hidden) { resetView(); show(); scrollTo(0, 0); }   // 입력 중이면 창은 그대로 둔다
  else if (ui.tab === 'today') refresh(); else if (turned) redraw();
}
setInterval(tick, 20000); document.addEventListener('visibilitychange', tick); addEventListener('focus', tick); addEventListener('pageshow', tick);

navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then((r) => {
    const offer = (w) => { if (w && navigator.serviceWorker.controller) toast('새 버전이 있습니다.', '새로고침', () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); w.postMessage('go'); }); };
    offer(r.waiting);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });   // 껐다 켜지 않고 이어서 열 때도 확인
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); }); });
  }).catch(() => { /* 오프라인 준비가 안 되어도 앱은 돈다 */ });
}
