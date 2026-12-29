// 자동 보관의 규칙: 한 주에 한 벌, 최근 4주. 바꾸기 직전의 것은 따로 한 벌.
import { addDays, toDate } from './date.js';

export const KEEP_WEEKS = 4, BEFORE = 'before';
export const weekOf = (date) => addDays(date, -((toDate(date).getDay() + 6) % 7));   // 그 주 월요일
export const makeKept = (state, id, at) => ({ id, at, supplements: state.supplements.length, intakes: state.intakes.length, drinks: state.drinks.length, raw: JSON.stringify(state) });
export const oldKept = (ids) => ids.filter((id) => id !== BEFORE).sort().reverse().slice(KEEP_WEEKS);
