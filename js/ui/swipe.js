// 영양제 · 물 · 내역을 옆으로 밀어 오간다. 손가락을 따라 움직이고, 조금만 밀면 제자리로 돌아온다
import { $, el, still } from './dom.js';
import { ui } from './view.js';

const GAP = 14, wide = matchMedia('(min-width:1024px)'), EASE = 'cubic-bezier(.2,.8,.2,1)', ORDER = ['supp', 'water', 'history'];   // 아래 메뉴와 같은 순서
// peek: 옆 화면을 미리 그린다. go: 메뉴와 위쪽 답을 바꾼다. done: 다 넘어간 뒤 진짜 화면을 그린다
export function swipe({ peek, go, done }) {
  let g = null, busy = false, ended = 0;
  const here = () => (ui.tab === 'history' ? 'history' : ui.part);
  const place = (x) => { for (const c of g.kids) c.style.transform = `translateX(${x}px)`; g.x = x; };
  const begin = (to) => {                                // 옆 화면을 나란히 놓는다. to가 없으면 더 갈 곳이 없는 쪽이다
    const main = $('#main'), from = here(), two = $('.two', main); let next = null;
    g.to = to; g.side = to ? Math.sign(ORDER.indexOf(to) - ORDER.indexOf(from)) : 0; g.w = two.offsetWidth + GAP;
    if (to && to !== 'history' && from !== 'history') {  // 영양제와 물은 이미 한 화면에 있다
      g.host = two; g.kids = [...two.children]; next = two.children[to === 'water' ? 1 : 0]; next.classList.add('beside');
      next.style.left = `${g.side * g.w}px`; next.style.top = `${scrollY}px`;
    } else {
      g.host = main; g.kids = [...main.children];
      if (to) {
        const pad = getComputedStyle(main); next = g.ghost = el('div', { className: 'ghost' }, peek(to));
        next.style.left = `${two.offsetLeft + g.side * g.w}px`; next.style.top = `${parseFloat(pad.paddingTop) + scrollY}px`; next.style.width = `${two.offsetWidth}px`;
        main.append(next); g.kids.push(next);
      }
    }
    g.host.classList.add('sliding');
  };
  const clean = ({ host, kids, ghost }) => {
    kids.forEach((c) => { c.classList.remove('beside'); c.style.transform = c.style.left = c.style.top = ''; c.getAnimations().forEach((a) => a.id === 'slide' && a.cancel()); });
    ghost?.remove(); host.classList.remove('sliding');
  };
  const finish = (yes) => {
    const was = g, { side, w, x, kids, to } = g, end = yes ? -side * w : 0; g = null;
    if (yes) go(to);                                     // 손을 떼는 즉시 바뀐다
    let once = false; const settle = () => { if (once) return; once = true; clean(was); if (yes) { done(to); scrollTo(0, 0); } busy = false; };
    if (still() || x === end) return settle();
    busy = true;
    const runs = kids.map((c) => c.animate([{ transform: `translateX(${x}px)` }, { transform: `translateX(${end}px)` }], { id: 'slide', duration: 260, easing: EASE, fill: 'forwards' }));
    runs[0].onfinish = settle; setTimeout(settle, 400);
  };
  const area = [$('#main'), $('.lead')];
  area.forEach((a) => a.addEventListener('pointerdown', (e) => {
    if (busy || g || !e.isPrimary || e.button || ui.tab === 'settings' || wide.matches || !$('.two', $('#main'))) return;
    if (e.pointerType !== 'mouse' && (e.clientX < 20 || e.clientX > innerWidth - 20)) return;   // 화면 끝은 사파리의 뒤로 가기 자리
    g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false, last: [[e.timeStamp, e.clientX]] };
  }));
  addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { g = null; return; }   // 위아래로 읽는 중
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      g.on = true; g.x0 += Math.sign(dx) * 10;
    }
    g.last.push([e.timeStamp, e.clientX]); g.last = g.last.filter(([t]) => e.timeStamp - t < 100);
    const d = e.clientX - g.x0, dir = Math.sign(d) || g.dir || Math.sign(dx);
    if (dir !== g.dir) {                                 // 밀던 손을 반대쪽으로 넘기면 그쪽 화면으로 바꿔 놓는다
      if (g.dir) { clean(g); g.ghost = null; }
      g.dir = dir; begin(ORDER[ORDER.indexOf(here()) - dir]);
    }
    place(g.to ? Math.max(-g.w, Math.min(g.w, d)) : d * .2);   // 더 갈 곳이 없으면 무겁게 끌린다
  });
  const up = (e) => {
    if (!g || e.pointerId !== g.id) return;
    if (!g.on) { g = null; return; }
    ended = e.timeStamp;
    const [t, x] = g.last[0], v = (e.clientX - x) / Math.max(1, e.timeStamp - t), way = -g.side;
    finish(!!g.to && e.type === 'pointerup' && g.x * way > 0 && v * way > -.1 && (g.x * way > g.w * .35 || v * way > .35));
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  addEventListener('click', (e) => { if (ended && e.timeStamp - ended < 60) { e.preventDefault(); e.stopPropagation(); } ended = 0; }, true);   // 밀다가 손을 뗀 자리가 눌리지 않게
  return (to) => {                                       // 메뉴를 눌러 갈 때도 같은 방향으로 넘어간다
    if (busy || g) return;
    if (to === here()) return scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' });
    g = { x: 0 }; begin(to); finish(true);
  };
}
