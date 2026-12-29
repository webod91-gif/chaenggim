// 순서 바꾸기: 손잡이를 끌어 옮긴다. 끌기 어려우면 손잡이를 눌러 나오는 화살표로 옮긴다.
import { el, icon, still } from './dom.js';

let armed = '';   // 화살표로 옮겨 다시 그린 뒤에도 그 줄의 화살표를 남긴다
// rows: { key, title, node }의 목록. onMove(from, to)는 저장하고 다시 그리는 일까지 맡는다
export function sortable(rows, onMove) {
  const list = el('div', { className: 'sorts' }), arms = [];
  if (rows.length < 2) { list.append(...rows.map((r) => el('div', { className: 'sort one' }, r.node))); return list; }
  rows.forEach(({ key, title, node }, i) => {
    const step = (k) => { armed = key; onMove(i, i + k); };
    const arrow = (name, label, k, off) => el('button', { type: 'button', className: 'icon', k: `${name}${key}`, 'aria-label': `${title} ${label}`, disabled: off, onclick: () => step(k) }, icon(name));
    const arrows = el('div', { className: 'arrows' }, arrow('up', '위로', -1, !i), arrow('down', '아래로', 1, i === rows.length - 1));
    const grip = el('button', { type: 'button', className: 'icon grip', k: `grip${key}`, 'aria-label': `${title} 순서 바꾸기` }, icon('grip'));
    const row = el('div', { className: 'sort' }, grip, node, arrows);
    const arm = (on) => { arrows.hidden = !on; row.classList.toggle('armed', on); grip.setAttribute('aria-expanded', on); };
    arms.push(arm); arm(armed === key); if (armed === key) armed = '';
    let dragged = false;
    const toggle = () => { const on = arrows.hidden; arms.forEach((f) => f(false)); arm(on); };
    // 터치는 사파리의 누름 처리를 끄고 직접 구분한다. 맡겨 두면 끌고 난 뒤 바로 다음 누름을 놓친다
    grip.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    grip.onclick = () => { if (dragged) dragged = false; else toggle(); };
    grip.onkeydown = (e) => { const k = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (k && rows[i + k]) { e.preventDefault(); step(k); } };
    grip.onpointerdown = (e) => { dragged = false; if (!e.button) drag(e, grip, row, i, list, e.pointerType === 'touch' ? toggle : null, (to) => { dragged = true; setTimeout(() => { dragged = false; }, 50); if (to !== i) onMove(i, to); }); };
    list.append(row);
  });
  return list;
}

function drag(start, grip, row, from, list, tap, drop) {
  const panel = list.closest('.panel'), others = [...list.children], pos = () => (panel ? panel.scrollTop : scrollY);
  const tops = others.map((r) => r.offsetTop - others[0].offsetTop), size = row.offsetHeight, end = tops.at(-1) + others.at(-1).offsetHeight - size;
  const y0 = start.clientY, s0 = pos();
  let y = y0, to = from, on = false, frame = 0;
  const draw = () => {
    const top = Math.max(0, Math.min(end, tops[from] + y - y0 + pos() - s0)), half = (i) => tops[i] + others[i].offsetHeight / 2;
    // 끄는 줄의 앞선 끝이 이웃의 가운데를 지나면 자리를 바꾼다
    to = others.filter((r, i) => (i < from ? half(i) <= top : i > from && half(i) < top + size)).length;
    others.forEach((r, i) => { if (i !== from) r.style.transform = i > from && i <= to ? `translateY(${-size}px)` : i < from && i >= to ? `translateY(${size}px)` : ''; });
    row.style.transform = `translateY(${top - tops[from]}px)`;
    return top > 0 && top < end;
  };
  // 화면 끝에 닿으면 밀어 준다
  const roll = () => {
    const box = panel?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight - 70 }, k = y < box.top + 80 ? -7 : y > box.bottom - 50 ? 7 : 0;
    if (draw() && k) (panel ?? window).scrollBy(0, k);
    frame = requestAnimationFrame(roll);
  };
  grip.setPointerCapture(start.pointerId);
  grip.onpointermove = (e) => { y = e.clientY; if (!on && Math.abs(y - y0) > 4) { on = true; list.classList.add('sorting'); row.classList.add('drag'); roll(); } };
  const stop = (keep) => {
    cancelAnimationFrame(frame); grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
    if (!on) { if (keep) tap?.(); return; }
    if (!keep) to = from;
    // 놓은 자리로 미끄러져 들어간 뒤에 저장한다
    const land = to > from ? tops[to] + others[to].offsetHeight - size : tops[to];
    row.classList.add('land'); row.style.transform = `translateY(${land - tops[from]}px)`;
    if (!keep) others.forEach((r) => { r.style.transform = ''; });
    const done = () => { list.classList.remove('sorting'); row.classList.remove('drag', 'land'); others.forEach((r) => { r.style.transform = ''; }); if (list.isConnected) drop(to); };
    if (still()) done(); else setTimeout(done, 160);
  };
  grip.onpointerup = () => stop(true); grip.onpointercancel = () => stop(false);
}
