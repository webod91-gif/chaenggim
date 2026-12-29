// 아래(넓은 화면은 오른쪽)에서 열리는 입력 창. 쓰던 내용은 그때그때 남겨, 새로고침하거나 앱이 닫혀도 이어 쓴다.
import * as m from '../core/model.js';
import { clock, dateKey, stamp } from '../core/date.js';
import { commit, draftStore, get, viewStore } from '../store.js';
import { $, el, field, flash, icon, ink, input, n, num, onEnter, options, toast, withUnit } from './dom.js';
import { sortable } from './sort.js';

let opener, open = null, dirty = false, fresh = [];   // fresh: 추가했지만 아직 형광펜을 긋지 않은 것
const wide = matchMedia('(min-width:1024px)'), touchy = matchMedia('(pointer:coarse)');
const builders = {};
const now = () => { const d = new Date(); return { day: dateKey(d), time: clock(d), at: stamp(d) }; };
const uid = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function openPanel(kind, arg = null, draft = null, keepToast = false) {
  const p = $('#panel'), touch = (on = true) => { dirty = on; draftStore.set(on ? { kind, arg, v: open.v } : null); };
  const made = builders[kind](arg, draft, touch); if (!made) { draftStore.set(null); return; }
  if (p.hidden) opener = document.activeElement?.dataset.k;
  open = { kind, arg, v: made.v, draw: made.draw, lost: made.lost }; dirty = !!draft;
  p.replaceChildren(
    el('div', { className: 'panel-head' }, el('h2', { id: 'panelTitle', textContent: made.title }), el('button', { className: 'icon', 'aria-label': '닫기', onclick: () => closePanel() }, icon('x'))),
    el('div', { className: 'panel-body' }, made.body), made.foot ? el('div', { className: 'panel-foot' }, made.foot) : '');
  p.hidden = $('#back').hidden = false; p.scrollTop = 0; if (!keepToast) $('#toast').hidden = true; p.focus({ preventScroll: true });
  document.documentElement.classList.add('has-panel');
}
export function closePanel(done = false) {
  const p = $('#panel'); if (p.hidden) return;
  if (p.contains(document.activeElement)) document.activeElement.blur();   // 적던 칸의 저장을 먼저 끝낸다
  p.hidden = $('#back').hidden = true; document.documentElement.classList.remove('has-panel');
  const last = open, lost = dirty && !done; open = null; dirty = false; draftStore.set(null);
  if (opener) document.querySelector(`[data-k="${CSS.escape(opener)}"]`)?.focus({ preventScroll: true });
  if (lost) toast(last.lost ?? '저장하지 않고 닫았습니다.', '다시 열기', () => openPanel(last.kind, last.arg, last.v));
  setTimeout(showFresh);
}
// 추가한 자리를 형광펜으로 보여 준다. 휴대폰은 창이 목록을 가리므로 창이 닫힌 뒤에 긋는다
function showFresh() { if (open && !wide.matches) return; flash(fresh); fresh = []; }
export const syncPanel = () => open?.draw?.();   // 되돌리기로 기록이 바뀌면 열린 창의 목록도 맞춘다
export function resumeDraft() { const d = draftStore.get(); if (d && builders[d.kind] && d.v) { try { openPanel(d.kind, d.arg, d.v); } catch { draftStore.set(null); } } }
const primary = (text, onclick) => el('button', { className: 'btn primary', textContent: text, onclick });
const save = (update, text, label, undo) => { if (!commit(update)) return false; closePanel(true); if (text) toast(text, label, undo); return true; };
// 되돌리기: 그 뒤에 한 다른 기록은 건드리지 않도록 해당 항목만 되돌린다
const putSupp = (old) => () => commit((s) => ({ ...s, supplements: s.supplements.map((x) => (x.id === old.id ? { ...x, plans: old.plans } : x)) }));

/* 영양제 */
builders.supp = (id, draft, touch) => {
  const s = id ? get().supplements.find((x) => x.id === id) : null; if (id && !s) return null;
  const plan = s && (s.plans.findLast((p) => p.slots.length)), stopped = s && m.isStopped(s), base = s ? m.left(get(), s) : null;
  const v = draft ?? { more: false, name: s?.name ?? '', slots: plan?.slots ?? [], dose: plan?.dose ?? 1, unit: s?.unit ?? '정', count: base ?? '', added: 0, base, adding: false, add: '' };
  const name = field('이름', input({ value: v.name, placeholder: '예: 종합비타민', maxLength: 30, enterKeyHint: 'done', oninput: (e) => { v.name = e.target.value; touch(); } }));
  const chips = m.SLOTS.map(([slot, text]) => el('button', { type: 'button', textContent: text, 'aria-pressed': v.slots.includes(slot), onclick: (e) => {
    v.slots = v.slots.includes(slot) ? v.slots.filter((x) => x !== slot) : [...v.slots, slot]; e.currentTarget.setAttribute('aria-pressed', v.slots.includes(slot)); note(); touch(); } }));
  const slots = field('먹는 시간대', el('div', { className: 'chips' }, chips));
  const out = el('span', { textContent: v.dose, 'aria-live': 'polite' });
  const step = (k) => { v.dose = Math.min(20, Math.max(1, v.dose + k)); out.textContent = v.dose; note(); touch(); };
  const dose = field('한 번에 먹는 개수', el('div', { className: 'pair' },
    el('div', { className: 'stepper' }, el('button', { type: 'button', className: 'icon', 'aria-label': '하나 줄이기', onclick: () => step(-1) }, icon('minus')), out, el('button', { type: 'button', className: 'icon', 'aria-label': '하나 늘리기', onclick: () => step(1) }, icon('plus'))),
    el('select', { className: 'input', 'aria-label': '단위', onchange: (e) => { v.unit = e.target.value; unitBox.dataset.unit = v.unit; touch(); } }, options([...new Set([...m.UNITS, v.unit])], v.unit))));
  const countIn = input({ value: v.count, placeholder: '예: 60', inputMode: 'numeric', oninput: (e) => { v.count = e.target.value; v.added = 0; note(); touch(); } });
  const unitBox = el('div', { className: 'unit', 'data-unit': v.unit }, countIn);
  const hint = el('p', { className: 'meta' });
  const note = () => { const c = num(v.count), per = v.dose * v.slots.length; hint.textContent = v.count === '' ? '적어 두면 며칠분 남았는지 보여 줍니다.' : c >= 0 && per && !stopped ? `하루 ${per}${v.unit}씩 ${Math.floor(c / per)}일분입니다.` : ''; };
  const addIn = input({ value: v.add, placeholder: '새 통 개수', inputMode: 'numeric', 'aria-label': '새 통 개수', oninput: (e) => { v.add = e.target.value; touch(); } });
  const pour = () => { const a = num(v.add); if (!m.okInt(a, 1, 10000)) { count.fail('새 통의 개수를 숫자로 적어 주세요.'); addIn.focus(); return false; }
    v.count = (num(v.count) || 0) + a; v.added += a; v.add = ''; v.adding = false; countIn.value = v.count; addIn.value = ''; addRow.hidden = true; addBtn.hidden = false; note(); touch(); return true; };
  const addRow = el('div', { className: 'pair gap', hidden: !v.adding }, addIn, el('button', { type: 'button', className: 'btn soft', textContent: '더하기', onclick: pour }));
  const addBtn = el('button', { type: 'button', className: 'btn soft', textContent: '새 통 더하기', hidden: v.adding, onclick: () => { v.adding = true; addRow.hidden = false; addBtn.hidden = true; addIn.focus(); touch(); } });
  const count = field('남은 개수 (선택)', s ? el('div', { className: 'pair' }, unitBox, addBtn) : unitBox, addRow, hint);
  if (s) { countIn.setAttribute('aria-label', '남은 개수'); }
  note();
  const submit = (more = false) => {
    if (!m.okName(v.name, 30)) return name.fail('영양제 이름을 적어 주세요.');
    if (!v.slots.length) return slots.fail('먹는 시간대를 하나 이상 골라 주세요.');
    if (v.adding && v.add !== '' && !pour()) return;
    const c = v.count === '' ? null : num(v.count);
    if (c !== null && !m.okInt(c, 0, 100000)) return count.fail('남은 개수를 숫자로 적거나 비워 두세요.');
    const t = now(), data = { name: v.name.trim(), unit: v.unit, slots: v.slots, dose: v.dose };
    if (!s) {
      const nid = uid();
      if (!save((st) => m.addSupplement(st, { id: nid, ...data, count: c }, t.day, t.at), `${data.name}${josa(data.name)} 추가했습니다.`)) return;
      fresh.push(nid, ...v.slots.map((slot) => `${t.day}${slot}${nid}`));
      // 이어서 추가: 같은 시간대에 먹는 것을 연달아 넣는 일이 많아 시간대와 단위는 남긴다
      if (more) { openPanel('supp', null, { ...v, more: true, name: '', dose: 1, count: '', base: null }, true); dirty = false; draftStore.set(null); $('#panel input').focus(); }
      return;
    }
    const changed = !stopped && (plan.dose !== v.dose || [...plan.slots].sort().join() !== [...v.slots].sort().join());
    save((st) => {
      const next = m.updateSupplement(st, id, data, t.day);
      return c === v.base ? next : c !== null && v.base !== null && v.added && c === v.base + v.added ? m.addStock(next, id, v.added, t.at) : m.setStock(next, id, c, t.at);
    }, changed ? '저장했습니다. 오늘부터 바뀝니다.' : '저장했습니다.');
  };
  // 키보드의 완료: 추가할 때 시간대까지 골랐으면 바로 추가하고, 아니면 키보드만 내린다
  onEnter($('input', name), () => { if (!s && v.name.trim() && v.slots.length) submit(v.more); else $('input', name).blur(); });
  let left = null;
  if (!s) left = el('button', { className: 'btn soft', textContent: '추가하고 하나 더', onclick: () => submit(true) });
  else if (!m.hasIntakes(get(), id)) left = el('button', { className: 'btn danger', textContent: '삭제', onclick: () => { const i = get().supplements.indexOf(s); save((st) => m.removeSupplement(st, id), `${s.name} 삭제했습니다.`, '되돌리기', () => commit((st) => ({ ...st, supplements: st.supplements.toSpliced(i, 0, s) }))); } });
  else if (stopped) left = el('button', { className: 'btn soft', textContent: '다시 먹기', onclick: () => save((st) => m.resumeSupplement(st, id, now().day), `${s.name}, 오늘부터 다시 먹습니다.`, '되돌리기', putSupp(s)) });
  else if (s) left = el('button', { className: 'btn danger', textContent: '그만 먹기', onclick: () => save((st) => m.stopSupplement(st, id, now().day), '내일부터 목록에서 빠집니다.', '되돌리기', putSupp(s)) });
  return { v, title: s ? '영양제 수정' : '영양제 추가', body: stopped ? [name, count] : [name, slots, dose, count], foot: [left, primary(s ? '저장' : '영양제 추가', () => submit())] };
};
const josa = (word) => { const c = word.charCodeAt(word.length - 1) - 0xac00; return c >= 0 && c < 11172 ? (c % 28 ? '을' : '를') : '을(를)'; };

/* 음료 */
builders.drink = (arg, draft, touch) => {
  const old = arg?.id ? get().drinks.find((d) => d.id === arg.id) : null; if (arg?.id && !old) return null;
  const t = now(), past = !old && arg?.date && arg.date !== t.day;
  const v = draft ?? (old ? { ...old, amount: String(old.amount) } : { id: uid(), drink: Object.keys(get().water.rates)[0], amount: '', date: arg?.date ?? t.day, time: past ? '' : t.time });
  const box = withUnit('mL', { value: v.amount, placeholder: '예: 250', oninput: (e) => { v.amount = e.target.value; calc(); touch(); } }), amountIn = $('input', box);
  const note = el('p', { className: 'meta' }), chips = el('div', { className: 'chips above' });
  const calc = () => { const a = num(v.amount), r = m.rateFor(get(), v.drink, old); note.textContent = a > 0 && r !== 100 ? `수분 ${n(m.waterOf(a, r))}mL로 기록합니다.` : ''; chips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === String(a))); };
  const draw = () => { const list = m.amountsFor(get(), v.drink); chips.hidden = !list.length; chips.replaceChildren(...list.map((a) => { const b = el('button', { type: 'button', textContent: `${n(a)}mL`, onclick: () => { v.amount = String(a); amountIn.value = a; calc(); touch(); } }); b.dataset.v = a; return b; })); calc(); };
  const drink = field('음료', el('select', { className: 'input', onchange: (e) => { v.drink = e.target.value; draw(); touch(); } }, options([...new Set([...Object.keys(get().water.rates), v.drink])], v.drink)));
  const amount = field('마신 양', chips, box, note);
  const date = field('날짜', input({ type: 'date', value: v.date, max: t.day, onchange: (e) => { v.date = e.target.value; touch(); } }));
  const time = field('시각', input({ type: 'time', value: v.time, onchange: (e) => { v.time = e.target.value; touch(); } }));
  draw();
  const submit = (again) => {
    const at = now(), rec = { id: v.id, drink: v.drink, amount: num(v.amount), date: v.date, time: v.time };
    const bad = m.checkDrink(rec, at.day, at.time);
    if (bad) { const [k, text] = Object.entries(bad)[0]; return { amount, date, time }[k].fail(text); }
    const text = `${rec.drink} ${n(rec.amount)}mL${old ? ' 고쳤습니다.' : ' 기록했습니다.'}`;
    const undo = () => commit((s) => (old ? { ...s, drinks: s.drinks.map((d) => (d.id === old.id ? old : d)) } : m.removeDrink(s, rec.id)));
    if (!save((s) => m.saveDrink(s, rec), text, '되돌리기', undo)) return;
    if (!old) fresh.push(rec.id);
    if (again) { openPanel('drink', arg, { id: uid(), drink: v.drink, amount: '', date: v.date, time: '' }, true); dirty = false; draftStore.set(null); }
  };
  const left = old ? el('button', { className: 'btn danger', textContent: '삭제', onclick: () => save((s) => m.removeDrink(s, old.id), `${old.drink} ${n(old.amount)}mL 삭제했습니다.`, '되돌리기', () => commit((s) => ({ ...s, drinks: [...s.drinks, old] }))) })
    : past ? el('button', { className: 'btn', textContent: '저장하고 하나 더', onclick: () => submit(true) }) : null;
  return { v, title: old ? '음료 수정' : '음료 기록', body: [drink, amount, el('div', { className: 'pair' }, date, time)], foot: [left, primary(old ? '저장' : '기록', () => submit(false))] };
};

/* 물 설정 */
builders.goal = (_, draft, touch) => {
  const ref = viewStore.get()?.ref ?? {}, v = draft ?? { goal: String(m.goalOn(get(), now().day)), kg: ref.kg ?? '', act: ref.act ?? '250' };
  const goal = field('목표', withUnit('mL', { value: v.goal, oninput: (e) => { v.goal = e.target.value; touch(); } })), res = el('p', { className: 'meta' });
  const calc = () => Math.round(num(v.kg) * 30 + Number(v.act));
  const put = el('button', { type: 'button', className: 'btn wide', textContent: '이 값을 목표에 넣기', onclick: () => { v.goal = String(calc()); $('input', goal).value = v.goal; goal.fail(); touch(); } });
  const draw = () => { const ok = m.okInt(num(v.kg), 1, 500); put.hidden = !ok; res.textContent = ok ? `체중 × 30 + 활동량 = ${n(calc())}mL. 어림한 값입니다.` : ''; };
  const keep = () => { viewStore.set({ ...viewStore.get(), ref: { kg: v.kg, act: v.act } }); draw(); touch(); };
  const act = el('select', { className: 'input', onchange: (e) => { v.act = e.target.value; keep(); } }, [['낮음', '0'], ['보통', '250'], ['높음', '500']].map(([a, b]) => new Option(a, b, false, b === v.act)));
  draw();
  return { v, title: '하루 목표', body: [goal, el('details', { className: 'how' }, el('summary', { textContent: '체중으로 참고값 보기' }), el('div', { className: 'pair' }, field('체중', withUnit('kg', { value: v.kg, placeholder: '예: 60', oninput: (e) => { v.kg = e.target.value; keep(); } })), field('활동량', act)), res, put)],
    foot: [primary('저장', () => { const g = num(v.goal); if (!m.okInt(g, 1, 20000)) return goal.fail('1부터 20,000 사이의 숫자로 적어 주세요.'); save((s) => (m.goalOn(s, now().day) === g ? s : m.setGoal(s, g, now().day)), '저장했습니다. 목표는 오늘부터 바뀝니다.'); })] };
};
// 목록 창: 추가·삭제·순서는 누르는 즉시 저장한다. 맨 위 한 줄에서 이어서 추가한다
function addLine(boxes, put) {
  const err = el('p', { className: 'err', role: 'alert', hidden: true });
  const fail = (text, box) => { err.textContent = text ?? ''; err.hidden = !text; boxes.forEach((b) => b.setAttribute('aria-invalid', b === box)); box?.focus(); };
  const run = () => { if (put(fail)) { fail(); if (touchy.matches) document.activeElement.blur(); else boxes.at(-1).focus(); } };
  const go = el('button', { type: 'button', className: 'btn primary', textContent: '추가', onmousedown: (e) => e.preventDefault(), onclick: run });   // 키보드가 먼저 내려가 두 번 눌러야 하는 일을 막는다
  boxes.forEach((b) => { b.addEventListener('input', () => fail()); if (b.matches('input')) onEnter(b, run); });
  return el('div', { className: 'add' }, el('div', { className: 'add-line' }, boxes.map((b) => b.closest('.unit') ?? b), go), err);
}
const keepFocus = (list, nodes) => { const k = document.activeElement?.dataset.k; list.replaceChildren(...nodes); if (!k) return; const q = (x) => list.querySelector(`[data-k="${CSS.escape(x)}"]`), b = q(k); (b?.disabled ? q(k.replace(/^(up|down)/, 'grip')) : b)?.focus({ preventScroll: true }); };
const remove = (label, onclick) => el('button', { type: 'button', className: 'icon del', 'aria-label': `${label} 삭제`, onclick }, icon('x'));

builders.quick = (_, draft, touch) => {
  const names = Object.keys(get().water.rates), v = { drink: names.includes(draft?.drink) ? draft.drink : names[0], ml: draft?.ml ?? '' }, list = el('div');
  const put = (fn) => commit((s) => ({ ...s, water: { ...s.water, favorites: fn(s.water.favorites) } })), same = (a) => (f) => f[0] === a[0] && f[1] === a[1];
  const draw = () => {
    const favs = get().water.favorites;
    keepFocus(list, favs.length ? [sortable(favs.map((f, i) => {
      const title = `${f[0]} ${n(f[1])}mL`;
      return { key: `fav${f[0]}${f[1]}`, title, node: el('div', { className: 'order', k: `fav${f[0]}${f[1]}` }, el('span', {}, ink(f[0])), el('b', {}, ink(`${n(f[1])}mL`)), remove(title, () => {
        if (put((x) => x.toSpliced(i, 1))) toast(`${title} 버튼을 삭제했습니다.`, '되돌리기', () => put((x) => (x.some(same(f)) || x.length >= m.MAX_FAVORITES ? x : x.toSpliced(i, 0, f)))); })) };
    }), (from, to) => put((x) => m.moved(x, from, to)))] : [el('p', { className: 'empty', textContent: '버튼이 없습니다. 위에서 추가하세요.' })]);
  };
  draw();
  const sel = el('select', { className: 'input', 'aria-label': '음료', onchange: (e) => { v.drink = e.target.value; if (v.ml) touch(); } }, options(names, v.drink));
  const box = withUnit('mL', { value: v.ml, placeholder: '예: 250', 'aria-label': '양', oninput: (e) => { v.ml = e.target.value; touch(v.ml !== ''); } }), ml = $('input', box);
  const add = addLine([sel, ml], (fail) => {
    const f = [v.drink, num(v.ml)], favs = get().water.favorites;
    if (!m.okInt(f[1], 1, 10000)) return fail('양을 1부터 10,000 사이로 적어 주세요.', ml);
    if (favs.some(same(f))) return fail('이미 있는 버튼입니다.', ml);
    if (favs.length >= m.MAX_FAVORITES) return fail(`버튼은 ${m.MAX_FAVORITES}개까지입니다. 하나를 지우고 추가하세요.`, ml);
    if (!put((x) => [...x, f])) return false;
    v.ml = ml.value = ''; touch(false); flash([`fav${f[0]}${f[1]}`]); toast(`${f[0]} ${n(f[1])}mL 버튼을 추가했습니다.`); return true;
  });
  return { v, draw, title: '빠른 기록 버튼', lost: '적던 버튼은 추가하지 않았습니다.', body: [add, list] };
};
builders.rates = (_, draft, touch) => {
  const v = { name: draft?.name ?? '', rate: draft?.rate ?? '' }, list = el('div');
  const okRate = (t) => t !== '' && Number(t) >= 0 && Number(t) <= 100;
  const put = (fn, how) => commit((s) => ({ ...s, water: { ...s.water, rates: Object.fromEntries(fn(Object.entries(s.water.rates))) } }), how);
  const setRate = (k, r, how) => put((x) => x.map((e) => (e[0] === k ? [k, r] : e)), how);
  const row = ([k, rate], i) => {
    let was = rate, now = rate;                  // 적는 대로 저장하고, 칸을 벗어나면 알린다
    return el('div', { className: 'order rate', k: `rate${k}` }, el('span', {}, ink(k)),
      withUnit('%', { value: rate, inputMode: 'decimal', 'aria-label': `${k} 환산율`, oninput: (e) => { const t = e.target.value.trim(); if (okRate(t) && setRate(k, Number(t), { quiet: true })) now = Number(t); }, onchange: (e) => {
        if (!okRate(e.target.value.trim())) { setRate(k, was, { quiet: true }); e.target.value = now = was; return toast(`0부터 100 사이로 적어 주세요. ${k} 환산율은 ${was}% 그대로입니다.`); }
        const old = was; if (now === old) return; was = now; toast(`${k} 환산율을 ${now}%로 바꿨습니다.`, '되돌리기', () => setRate(k, old)); } }),
      k === '물' ? el('span') : remove(k, () => {
        if (get().water.favorites.some((f) => f[0] === k)) return toast(`${k}: 빠른 기록 버튼에서 먼저 지워 주세요.`);
        if (put((x) => x.filter((e) => e[0] !== k))) toast(`${k}${josa(k)} 삭제했습니다.`, '되돌리기', () => put((x) => (x.some((e) => e[0] === k) ? x : x.toSpliced(i, 0, [k, was])))); }));
  };
  const draw = () => keepFocus(list, Object.entries(get().water.rates).map(row));
  draw();
  const note = () => touch(v.name.trim() !== '' || v.rate !== '');
  const name = input({ value: v.name, placeholder: '새 음료 이름', 'aria-label': '새 음료 이름', maxLength: 24, enterKeyHint: 'done', oninput: (e) => { v.name = e.target.value; note(); } });
  const box = withUnit('%', { value: v.rate, placeholder: '환산율', 'aria-label': '새 음료 환산율', inputMode: 'decimal', oninput: (e) => { v.rate = e.target.value.trim(); note(); } }), rate = $('input', box);
  const add = addLine([name, rate], (fail) => {
    const k = v.name.trim();
    if (!m.okName(k, 24)) return fail('음료 이름을 적어 주세요.', name);
    if (Object.keys(get().water.rates).some((x) => x.toLowerCase() === k.toLowerCase())) return fail('이미 있는 음료입니다.', name);
    if (!okRate(v.rate)) return fail('환산율을 0부터 100 사이로 적어 주세요.', rate);
    if (!put((x) => [...x, [k, Number(v.rate)]])) return false;
    v.name = v.rate = name.value = rate.value = ''; touch(false); flash([`rate${k}`]); toast(`${k}${josa(k)} 추가했습니다.`); return true;
  });
  return { v, draw, title: '음료와 환산율', lost: '적던 음료는 추가하지 않았습니다.', body: [el('p', { className: 'meta first', textContent: '마신 양 중 수분으로 치는 비율입니다. 다음 기록부터 적용합니다.' }), add, list] };
};

/* 불러오기 */
let picked = null;
export const askRestore = (backup, run, kept = '') => { picked = { backup, run, kept }; openPanel('restore'); };
builders.restore = () => {
  if (!picked) return null;
  const { backup, run, kept } = picked, s = get(), b = backup.data;
  const row = (name, a, c) => el('div', { className: 'order compare' }, el('span', { textContent: name }), el('span', { textContent: n(a) }), el('span', { textContent: n(c) }));
  return { v: null, title: kept ? '보관한 기록' : '백업 불러오기', body: [
    el('p', { className: 'first', textContent: kept ? `${kept}에 보관한 기록입니다. 어떻게 할까요?` : '이 기기에 이미 기록이 있습니다. 어떻게 할까요?' }),
    el('div', { className: 'order compare meta' }, el('span'), el('span', { textContent: kept ? '지금' : '이 기기' }), el('span', { textContent: kept ? '보관한 것' : '백업 파일' })),
    row('영양제', s.supplements.length, b.supplements.length), row('영양제 체크', s.intakes.length, b.intakes.length), row('음료', s.drinks.length, b.drinks.length),
    el('button', { className: 'btn primary wide space', textContent: '합치기', onclick: () => run('merge') }), el('p', { className: 'meta', textContent: `${kept ? '지금' : '이 기기의'} 기록과 설정은 그대로 두고, 없는 기록만 더합니다.` }),
    el('button', { className: 'btn danger wide space', textContent: '모두 바꾸기', onclick: () => run('replace') }), el('p', { className: 'meta', textContent: `기록과 설정을 모두 ${kept ? '그때의 것' : '백업 파일의 내용'}으로 바꿉니다. 지금 것은 자동 보관에 '바꾸기 전'으로 남깁니다.` })],
  foot: [el('button', { className: 'btn', textContent: '취소', onclick: () => closePanel(true) })] };
};

/* 자동 보관 */
builders.keep = ({ rows, pick }) => ({ v: null, title: '자동 보관', body: [
  el('p', { className: 'meta first', textContent: '매주 처음 열 때 기록을 보관하고 최근 4주분을 둡니다. 앱을 지우면 함께 사라집니다.' }),
  rows.length ? el('div', { className: 'lines' }, rows.map((r) => el('button', { className: 'line', onclick: () => pick(r) }, el('span', {}, el('span', { className: 'name', textContent: r.title }), el('span', { className: 'meta', textContent: r.what })), el('span')))) : el('p', { className: 'empty', textContent: '아직 보관한 기록이 없습니다.' })] });
