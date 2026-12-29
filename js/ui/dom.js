// 화면 조각을 만드는 도구. 글자는 모두 textContent로만 넣는다.
export const $ = (s, p = document) => p.querySelector(s);
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'k') e.dataset.k = v;                       // 다시 그린 뒤 초점을 돌려줄 이름
    else if (k in e && !k.includes('-') && k !== 'role') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((c) => c != null && c !== false)); return e;
}
const PATHS = { left: 'm15 6-6 6 6 6', right: 'm9 6 6 6-6 6', up: 'm6 15 6-6 6 6', down: 'm6 9 6 6 6-6', x: 'M6 6l12 12M18 6 6 18', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', minus: 'M6 12h12', plus: 'M6 12h12M12 6v12', drop: 'M12 3c-3 4-6.5 7-6.5 11.2a6.5 6.5 0 0 0 13 0C18.5 10 15 7 12 3Z' };
export function icon(name, cls = '') {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
  p.setAttribute('d', PATHS[name]); s.append(p); return s;
}
export const n = (v) => v.toLocaleString('ko-KR');
export const num = (text) => { const t = String(text).replace(/[,\s]/g, ''); return /^\d+$/.test(t) ? Number(t) : NaN; };
export const longDate = (d) => d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
export const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

let timer;
export function toast(text, label, action) {
  const t = $('#toast');
  t.replaceChildren(el('span', { textContent: text }), ...(action ? [el('button', { textContent: label, onclick: () => { t.hidden = true; action(); } })] : []));
  t.classList.toggle('plain', !action); t.hidden = false;
  clearTimeout(timer); timer = setTimeout(() => { t.hidden = true; }, action ? 6000 : 3500);
}

// 형광펜: 방금 추가한 줄의 글자(.ink)에 한 번 긋는다. 안 보이는 자리면 그리로 옮긴 뒤에 긋는다
export const ink = (text) => el('span', { className: 'ink', textContent: text });
export function flash(keys, move = true) {
  const rows = keys.map((k) => $(`[data-k="${CSS.escape(k)}"]`)).filter((r) => r?.getClientRects().length); if (!rows.length) return;
  const { top, bottom } = rows[0].getBoundingClientRect(), away = move && (top < 70 || bottom > innerHeight - (rows[0].closest('.panel') ? 16 : 140));
  if (away) rows[0].scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' });
  setTimeout(() => rows.forEach((r) => { r.classList.add('flash'); setTimeout(() => r.classList.remove('flash'), 2400); }), away && !still() ? 400 : 0);
}
// 한글을 쓰는 중에 누른 Enter는 글자가 확정된 다음에 듣는다
export function onEnter(box, run) {
  let composing = false, later = false;
  box.addEventListener('compositionstart', () => { composing = true; });
  box.addEventListener('compositionend', () => { composing = false; if (later) { later = false; setTimeout(run); } });
  box.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (composing) later = true; else setTimeout(run); });
}

let fid = 0;
export const input = (props) => el('input', { className: 'input', type: 'text', autocomplete: 'off', ...props });
export const withUnit = (unit, props) => el('div', { className: 'unit', 'data-unit': unit }, input({ inputMode: 'numeric', ...props }));
export function field(label, ...kids) {
  const c = kids.map((k) => (k.matches?.('input,select') ? k : k.matches?.('.unit') ? $('input', k) : null)).find(Boolean);
  if (c) c.id ||= `f${++fid}`;
  const err = el('p', { className: 'err', role: 'alert', hidden: true });
  const box = el('div', { className: 'field' }, c ? el('label', { htmlFor: c.id, textContent: label }) : el('span', { className: 'label', textContent: label }), kids, err);
  if (!c) { box.setAttribute('role', 'group'); box.setAttribute('aria-label', label); }
  box.fail = (text) => { err.textContent = text ?? ''; err.hidden = !text; c?.setAttribute('aria-invalid', !!text); if (text) { (c ?? $('button', box)).focus(); box.scrollIntoView({ block: 'nearest' }); } };
  box.addEventListener('input', () => box.fail()); box.addEventListener('click', (e) => { if (e.target.closest('button')) box.fail(); });
  return box;
}
export const options = (list, now) => list.map((v) => new Option(v, v, false, v === now));

// 파일 내보내기: 휴대폰은 공유 창, PC는 내려받기. 취소하면 false
export async function sendFile(name, type, text) {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = el('a', { href: URL.createObjectURL(file), download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
// 캘린더 파일: 아이폰은 파일을 바로 열어야 일정 추가 창이 뜬다. 공유 창에는 캘린더가 없다
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export function openCalendar(name, text) {
  if (!isIOS()) return sendFile(name, 'text/calendar', text);
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  const a = el('a', { href: url }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
