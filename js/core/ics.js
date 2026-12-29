// 캘린더에 넣을 매일 반복 일정. 제품 이름은 넣지 않는다.
import { isStopped, latestPlan, SLOTS } from './model.js';

export function reminderSlots(state) {
  const used = new Set(state.supplements.filter((s) => !isStopped(s)).flatMap((s) => latestPlan(s).slots));
  return SLOTS.filter(([slot]) => used.has(slot)).map(([slot, name]) => ({ slot, name, time: state.slotTimes[slot] }));
}
export function makeCalendar(state, today, now) {
  const day = today.replaceAll('-', ''), utc = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const events = reminderSlots(state).flatMap(({ slot, name, time }) => [
    'BEGIN:VEVENT', `UID:chaenggim-${slot}`, `DTSTAMP:${utc}`,
    `DTSTART:${day}T${time.replace(':', '')}00`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY', `SUMMARY:${name} 영양제`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${name} 영양제`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT']);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//chaenggim//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...events, 'END:VCALENDAR', ''].join('\r\n');
}
