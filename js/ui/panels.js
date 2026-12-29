// 아래(넓은 화면은 오른쪽)에서 열리는 입력 창. 쓰던 내용은 그때그때 남겨, 새로고침하거나 앱이 닫혀도 이어 쓴다.
import * as m from '../core/model.js';
import { clock, dateKey, stamp } from '../core/date.js';
import { commit, draftStore, get, viewStore } from '../store.js';
import { $, el, field, icon, input, n, num, options, toast, withUnit } from './dom.js';

let opener, open = null, dirty = false;
const builders = {};
const now = () => { const d = new Date(); return { day: dateKey(d), time: clock(d), at: stamp(d) }; };
const uid = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function openPanel(kind, arg = null, draft = null, keepToast = false) {
  const p = $('#panel'), touch = () => { dirty = true; draftStore.set({ kind, arg, v: open.v }); };
  const made = builders[kind](arg, draft, touch); if (!made) { draftStore.set(null); return; }
  if (p.hidden) opener = document.activeElement?.dataset.k;
  open = { kind, arg, v: made.v }; dirty = !!draft;
  p.replaceChildren(
    el('div', { className: 'panel-head' }, el('h2', { id: 'panelTitle', textContent: made.title }), el('button', { className: 'icon', 'aria-label': '닫기', onclick: () => closePanel() }, icon('x'))),
    el('div', { className: 'panel-body' }, made.body), el('div', { className: 'panel-foot' }, made.foot));
  p.hidden = $('#back').hidden = false; p.scrollTop = 0; if (!keepToast) $('#toast').hidden = true; p.focus({ preventScroll: true });
  document.documentElement.classList.add('has-panel');
}
export function closePanel(done = false) {
  const p = $('#panel'); if (p.hidden) return;
  p.hidden = $('#back').hidden = true; document.documentElement.classList.remove('has-panel');
  const last = open, lost = dirty && !done; open = null; dirty = false; draftStore.set(null);
  if (opener) document.querySelector(`[data-k="${CSS.escape(opener)}"]`)?.focus({ preventScroll: true });
  if (lost) toast('저장하지 않고 닫았습니다.', '다시 열기', () => openPanel(last.kind, last.arg, last.v));
}
export function resumeDraft() { const d = draftStore.get(); if (d && builders[d.kind] && d.v) { try { openPanel(d.kind, d.arg, d.v); } catch { draftStore.set(null); } } }
const primary = (text, onclick) => el('button', { className: 'btn primary', textContent: text, onclick });
const save = (update, text, label, undo) => { if (!commit(update)) return false; closePanel(true); if (text) toast(text, label, undo); return true; };
// 되돌리기: 그 뒤에 한 다른 기록은 건드리지 않도록 해당 항목만 되돌린다
const putSupp = (old) => () => commit((s) => ({ ...s, supplements: s.supplements.map((x) => (x.id === old.id ? { ...x, plans: old.plans } : x)) }));

/* 영양제 */
builders.supp = (id, draft, touch) => {
  const s = id ? get().supplements.find((x) => x.id === id) : null; if (id && !s) return null;
  const plan = s && (s.plans.findLast((p) => p.slots.length)), stopped = s && m.isStopped(s), base = s ? m.left(get(), s) : null;
  const v = draft ?? { name: s?.name ?? '', slots: plan?.slots ?? [], dose: plan?.dose ?? 1, unit: s?.unit ?? '정', count: base ?? '', added: 0, base, adding: false, add: '' };
  const name = field('이름', input({ value: v.name, placeholder: '예: 종합비타민', maxLength: 30, oninput: (e) => { v.name = e.target.value; touch(); } }));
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
  const submit = () => {
    if (!m.okName(v.name, 30)) return name.fail('영양제 이름을 적어 주세요.');
    if (!v.slots.length) return slots.fail('먹는 시간대를 하나 이상 골라 주세요.');
    if (v.adding && v.add !== '' && !pour()) return;
    const c = v.count === '' ? null : num(v.count);
    if (c !== null && !m.okInt(c, 0, 100000)) return count.fail('남은 개수를 숫자로 적거나 비워 두세요.');
    const t = now(), data = { name: v.name.trim(), unit: v.unit, slots: v.slots, dose: v.dose };
    if (!s) return save((st) => m.addSupplement(st, { id: uid(), ...data, count: c }, t.day, t.at), `${data.name}${josa(data.name)} 추가했습니다.`);
    const changed = !stopped && (plan.dose !== v.dose || [...plan.slots].sort().join() !== [...v.slots].sort().join());
    save((st) => {
      const next = m.updateSupplement(st, id, data, t.day);
      return c === v.base ? next : c !== null && v.base !== null && v.added && c === v.base + v.added ? m.addStock(next, id, v.added, t.at) : m.setStock(next, id, c, t.at);
    }, changed ? '저장했습니다. 오늘부터 바뀝니다.' : '저장했습니다.');
  };
  let left = null;
  if (s && !m.hasIntakes(get(), id)) left = el('button', { className: 'btn danger', textContent: '삭제', onclick: () => { const i = get().supplements.indexOf(s); save((st) => m.removeSupplement(st, id), `${s.name} 삭제했습니다.`, '되돌리기', () => commit((st) => ({ ...st, supplements: st.supplements.toSpliced(i, 0, s) }))); } });
  else if (stopped) left = el('button', { className: 'btn soft', textContent: '다시 먹기', onclick: () => save((st) => m.resumeSupplement(st, id, now().day), `${s.name}, 오늘부터 다시 먹습니다.`, '되돌리기', putSupp(s)) });
  else if (s) left = el('button', { className: 'btn danger', textContent: '그만 먹기', onclick: () => save((st) => m.stopSupplement(st, id, now().day), '내일부터 목록에서 빠집니다.', '되돌리기', putSupp(s)) });
  return { v, title: s ? '영양제 수정' : '영양제 추가', body: stopped ? [name, count] : [name, slots, dose, count], foot: [left, primary(s ? '저장' : '영양제 추가', submit)] };
};
const josa = (word) => { const c = word.charCodeAt(word.length - 1) - 0xac00; return c >= 0 && c < 11172 ? (c % 28 ? '을' : '를') : '을(를)'; };

builders.order = (_, __, touch) => {
  const list = el('div');
  const draw = () => list.replaceChildren(...get().supplements.map((s, i, all) => {
    const b = (name, label, off, k) => el('button', { className: 'icon', k: `${s.id}${k}`, 'aria-label': `${s.name} ${label}`, disabled: off, onclick: () => { if (commit((st) => m.moveSupplement(st, s.id, k))) { draw(); list.querySelector(`[data-k="${CSS.escape(`${s.id}${k}`)}"]`)?.focus(); } } }, icon(name));
    return el('div', { className: 'order two-act' }, el('span', { textContent: s.name }), b('up', '위로', !i, -1), b('down', '아래로', i === all.length - 1, 1));
  }));
  draw(); return { v: null, title: '영양제 순서', body: [list], foot: [primary('완료', () => closePanel(true))] };
};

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
builders.quick = (_, draft, touch) => {
  const v = draft ?? { favs: get().water.favorites.map((f) => [...f]), drink: Object.keys(get().water.rates)[0], ml: '' }, list = el('div');
  const draw = () => list.replaceChildren(...(v.favs.length ? v.favs.map((f, i) => {
    const b = (name, label, off, fn) => el('button', { type: 'button', className: 'icon', 'aria-label': `${f[0]} ${f[1]}mL ${label}`, disabled: off, onclick: () => { fn(); draw(); touch(); } }, icon(name));
    return el('div', { className: 'order' }, el('span', { textContent: f[0] }), el('b', { textContent: `${n(f[1])}mL` }), b('up', '위로', !i, () => v.favs.splice(i - 1, 0, v.favs.splice(i, 1)[0])), b('down', '아래로', i === v.favs.length - 1, () => v.favs.splice(i + 1, 0, v.favs.splice(i, 1)[0])), b('x', '삭제', false, () => v.favs.splice(i, 1)));
  }) : [el('p', { className: 'empty', textContent: '버튼이 없습니다. 아래에서 추가하세요.' })]));
  draw();
  const sel = el('select', { className: 'input', onchange: (e) => { v.drink = e.target.value; touch(); } }, options(Object.keys(get().water.rates), v.drink));
  const ml = field('양', withUnit('mL', { value: v.ml, placeholder: '예: 250', oninput: (e) => { v.ml = e.target.value; touch(); } }));
  const put = () => {
    const a = num(v.ml); if (!m.okInt(a, 1, 10000)) { ml.fail('1부터 10,000 사이로 적어 주세요.'); return false; }
    if (v.favs.some((f) => f[0] === sel.value && f[1] === a)) { ml.fail('이미 있는 버튼입니다.'); return false; }
    if (v.favs.length >= m.MAX_FAVORITES) { ml.fail(`버튼은 ${m.MAX_FAVORITES}개까지입니다.`); return false; }
    v.favs.push([sel.value, a]); v.ml = ''; $('input', ml).value = ''; draw(); touch(); return true;
  };
  return { v, title: '빠른 기록 버튼', body: [list, el('h3', { className: 'sub', textContent: '버튼 추가' }), el('div', { className: 'pair gap' }, field('음료', sel), ml), el('button', { type: 'button', className: 'btn wide soft flat', textContent: '목록에 추가', onclick: put })],
    foot: [primary('저장', () => { if (v.ml !== '' && !put()) return; save((s) => ({ ...s, water: { ...s.water, favorites: v.favs } }), '저장했습니다.'); })] };
};
builders.rates = (_, draft, touch) => {
  const v = draft ?? { rates: Object.entries(get().water.rates).map(([k, r]) => [k, String(r)]), name: '', rate: '' }, list = el('div'), fault = el('p', { className: 'err', role: 'alert', hidden: true });
  const fail = (text) => { fault.textContent = text ?? ''; fault.hidden = !text; };
  const okRate = (t) => t !== '' && Number(t) >= 0 && Number(t) <= 100;
  const draw = () => list.replaceChildren(...v.rates.map((r) => el('div', { className: 'order rate' }, el('span', { textContent: r[0] }),
    withUnit('%', { value: r[1], inputMode: 'decimal', 'aria-label': `${r[0]} 환산율`, oninput: (e) => { r[1] = e.target.value.trim(); fail(); touch(); } }),
    r[0] === '물' ? el('span') : el('button', { type: 'button', className: 'icon', 'aria-label': `${r[0]} 삭제`, onclick: () => {
      if (get().water.favorites.some((f) => f[0] === r[0])) return fail(`${r[0]}: 빠른 기록 버튼에서 먼저 지워 주세요.`);
      v.rates.splice(v.rates.indexOf(r), 1); fail(); draw(); touch(); } }, icon('x')))));
  draw();
  const name = field('이름', input({ value: v.name, placeholder: '예: 보리차', maxLength: 24, oninput: (e) => { v.name = e.target.value; touch(); } })), rate = field('환산율', withUnit('%', { value: v.rate, placeholder: '예: 100', inputMode: 'decimal', oninput: (e) => { v.rate = e.target.value.trim(); touch(); } }));
  const put = () => {
    const k = v.name.trim(); if (!m.okName(k, 24)) { name.fail('음료 이름을 적어 주세요.'); return false; }
    if (v.rates.some((r) => r[0].toLowerCase() === k.toLowerCase())) { name.fail('이미 있는 음료입니다.'); return false; }
    if (!okRate(v.rate)) { rate.fail('0부터 100 사이로 적어 주세요.'); return false; }
    v.rates.push([k, v.rate]); v.name = v.rate = ''; $('input', name).value = $('input', rate).value = ''; draw(); touch(); return true;
  };
  return { v, title: '음료와 환산율', body: [el('p', { className: 'meta first', textContent: '마신 양 중 수분으로 치는 비율입니다. 다음 기록부터 적용합니다.' }), list, fault, el('h3', { className: 'sub', textContent: '음료 추가' }), el('div', { className: 'pair gap' }, name, rate), el('button', { type: 'button', className: 'btn wide soft flat', textContent: '목록에 추가', onclick: put })],
    foot: [primary('저장', () => {
      if ((v.name.trim() || v.rate) && !put()) return;
      const bad = v.rates.find((r) => !okRate(r[1])); if (bad) return fail(`${bad[0]}: 0부터 100 사이로 적어 주세요.`);
      save((s) => ({ ...s, water: { ...s.water, rates: Object.fromEntries(v.rates.map(([k, r]) => [k, Number(r)])) } }), '저장했습니다.');
    })] };
};

/* 불러오기 */
let picked = null;
export const askRestore = (backup, run) => { picked = { backup, run }; openPanel('restore'); };
builders.restore = () => {
  if (!picked) return null;
  const { backup, run } = picked, s = get(), b = backup.data;
  const row = (name, a, c) => el('div', { className: 'order compare' }, el('span', { textContent: name }), el('span', { textContent: n(a) }), el('span', { textContent: n(c) }));
  return { v: null, title: '백업 불러오기', body: [
    el('p', { className: 'first', textContent: '이 기기에 이미 기록이 있습니다. 어떻게 할까요?' }),
    el('div', { className: 'order compare meta' }, el('span'), el('span', { textContent: '이 기기' }), el('span', { textContent: '백업 파일' })),
    row('영양제', s.supplements.length, b.supplements.length), row('영양제 체크', s.intakes.length, b.intakes.length), row('음료', s.drinks.length, b.drinks.length),
    el('button', { className: 'btn primary wide space', textContent: '합치기', onclick: () => run('merge') }), el('p', { className: 'meta', textContent: '이 기기의 기록과 설정은 그대로 두고, 없는 기록만 더합니다.' }),
    el('button', { className: 'btn danger wide space', textContent: '모두 바꾸기', onclick: () => run('replace') }), el('p', { className: 'meta', textContent: '이 기기의 기록과 설정을 지우고 백업 파일의 내용으로 바꿉니다.' })],
  foot: [el('button', { className: 'btn', textContent: '취소', onclick: () => closePanel(true) })] };
};
