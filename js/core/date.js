// 날짜와 시각. 날짜는 'YYYY-MM-DD', 시각은 'HH:MM', 순간은 'YYYY-MM-DDTHH:MM:SS.mmm'이며 모두 기기의 현지 시간이다.
export const pad = (v, n = 2) => String(v).padStart(n, '0');
export const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const clock = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const stamp = (d) => `${dateKey(d)}T${clock(d)}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
export const toDate = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (key, n) => { const d = toDate(key); d.setDate(d.getDate() + n); return dateKey(d); };
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
export const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && dateKey(toDate(v)) === v;
export const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
