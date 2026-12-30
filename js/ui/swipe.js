// 영양제와 물을 옆으로 밀어 오간다. 손가락을 따라 움직이고, 조금만 밀면 제자리로 돌아온다
import { $, still } from './dom.js';
import { ui } from './view.js';

const GAP = 14, wide = matchMedia('(min-width:1024px)'), EASE = 'cubic-bezier(.2,.8,.2,1)';
export function swipe(showPart) {
  let g = null, busy = false, ended = 0;
  const other = () => (ui.part === 'supp' ? 'water' : 'supp');
  const place = (x) => { for (const c of g.two.children) c.style.transform = `translateX(${x}px)`; g.x = x; };
  const begin = () => {                                  // 두 화면을 나란히 놓는다
    g.two = $('.two', $('#main')); g.w = g.two.offsetWidth + GAP; g.side = ui.part === 'supp' ? 1 : -1;
    const next = g.two.children[ui.part === 'supp' ? 1 : 0];
    g.two.classList.add('sliding'); next.classList.add('beside'); next.style.left = `${g.side * g.w}px`; next.style.top = `${scrollY}px`;
  };
  const finish = (go) => {
    const { two, side, w, x } = g, to = go ? -side * w : 0, kids = [...two.children], clean = () => {
      kids.forEach((c) => { c.classList.remove('beside'); c.style.transform = c.style.left = c.style.top = ''; c.getAnimations().forEach((a) => a.id === 'slide' && a.cancel()); });
      two.classList.remove('sliding'); if (go) scrollTo(0, 0); busy = false;
    };
    g = null;
    if (go) showPart(other(), true);                     // 메뉴와 위쪽 답은 손을 떼는 즉시 바뀐다
    const settle = () => { if (go) two.dataset.part = ui.part; clean(); };
    if (still() || x === to) return settle();
    busy = true;
    const runs = kids.map((c) => c.animate([{ transform: `translateX(${x}px)` }, { transform: `translateX(${to}px)` }], { id: 'slide', duration: 260, easing: EASE, fill: 'forwards' }));
    let once = false; const end = () => { if (!once) { once = true; settle(); } };
    runs[0].onfinish = end; setTimeout(end, 400);
  };
  const area = [$('#main'), $('.lead')];
  area.forEach((a) => a.addEventListener('pointerdown', (e) => {
    if (busy || g || !e.isPrimary || e.button || ui.tab !== 'today' || wide.matches || !$('.two', $('#main'))) return;
    if (e.pointerType !== 'mouse' && (e.clientX < 20 || e.clientX > innerWidth - 20)) return;   // 화면 끝은 사파리의 뒤로 가기 자리
    g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false, last: [[e.timeStamp, e.clientX]] };
  }));
  addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { g = null; return; }   // 위아래로 읽는 중
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      g.on = true; g.x0 += Math.sign(dx) * 10; begin();
    }
    g.last.push([e.timeStamp, e.clientX]); g.last = g.last.filter(([t]) => e.timeStamp - t < 100);
    const d = e.clientX - g.x0, right = d * g.side < 0;
    place(right ? Math.max(-g.w, Math.min(g.w, d)) : d * .2);                 // 더 갈 곳이 없으면 무겁게 끌린다
  });
  const up = (e) => {
    if (!g || e.pointerId !== g.id) return;
    if (!g.on) { g = null; return; }
    ended = e.timeStamp;
    const [t, x] = g.last[0], v = (e.clientX - x) / Math.max(1, e.timeStamp - t), way = -g.side;
    finish(e.type === 'pointerup' && g.x * way > 0 && v * way > -.1 && (g.x * way > g.w * .35 || v * way > .35));
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  addEventListener('click', (e) => { if (ended && e.timeStamp - ended < 60) { e.preventDefault(); e.stopPropagation(); } ended = 0; }, true);   // 밀다가 손을 뗀 자리가 눌리지 않게
  return (part) => {                                     // 메뉴를 눌러 갈 때도 같은 방향으로 넘어간다
    if (busy || g) return;
    if (part === ui.part) return scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' });
    g = { x: 0 }; begin(); finish(true);
  };
}
