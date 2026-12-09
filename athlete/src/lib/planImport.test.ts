import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarAddress, durationMinutes, guessKind, minutesInTitle, planFromEvents, readCalendar, type CalendarEvent } from './planImport.ts';

const cal = (...events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//EN', ...events, 'END:VCALENDAR'].join('\r\n');
const ev = (...lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n');
const e = (day: string, title: string, minutes: number | null = null): CalendarEvent => ({ day, title, minutes, start: null });
const core = (plan: { day: string; kind: string; minutes: number }[]) => plan.map(({ day, kind, minutes }) => ({ day, kind, minutes }));

test('plan R6: titles and lengths become kinds, quietly', () => {
  const text = cal(
    ev('UID:1', 'DTSTART;TZID=Europe/Luxembourg:20261206T080000', 'DTEND;TZID=Europe/Luxembourg:20261206T095000', 'SUMMARY:Long run 18 km'),
    ev('UID:2', 'DTSTART;VALUE=DATE:20261208', 'SUMMARY:Threshold 5×5 min'),
    ev('UID:3', 'DTSTART;VALUE=DATE:20261210', 'SUMMARY:Easy Run 5km'),
    ev('UID:4', 'DTSTART;VALUE=DATE:20261211', 'SUMMARY:Rest day'),
  );
  const plan = planFromEvents(readCalendar(text, '2027-05-01'), '2026-12-01', '2027-05-01');
  assert.deepEqual(plan, [
    { day: '2026-12-06', kind: 'long', minutes: 110, start: '08:00', title: 'Long run 18 km' },
    { day: '2026-12-08', kind: 'hard', minutes: 45, start: null, title: 'Threshold 5×5 min' },
    { day: '2026-12-10', kind: 'easy', minutes: 30, start: null, title: 'Easy Run 5km' },
  ]);
});

test('plan R6: two events on one day become one session, the longer one', () => {
  const plan = planFromEvents([e('2026-12-12', 'Easy run', 30), e('2026-12-12', 'Strength', 60)], '2026-12-01', '2027-01-01');
  assert.deepEqual(core(plan), [{ day: '2026-12-12', kind: 'easy', minutes: 60 }]);
});

test('plan R6: nothing before today or after the finish day', () => {
  const plan = planFromEvents([e('2026-11-30', 'Run'), e('2026-12-01', 'Run'), e('2027-01-02', 'Run')], '2026-12-01', '2027-01-01');
  assert.deepEqual(plan.map((s) => s.day), ['2026-12-01']);
});

test('plan R6: a mixed personal calendar keeps only what looks like training', () => {
  const events = [e('2026-12-02', 'Dentist'), e('2026-12-03', 'Team meeting'), e('2026-12-04', 'Dinner with Ana'), e('2026-12-05', 'Long ride', 180)];
  assert.deepEqual(core(planFromEvents(events, '2026-12-01', '2027-01-01')), [{ day: '2026-12-05', kind: 'long', minutes: 180 }]);
});

test('plan R6: a calendar of training keeps workouts with plain names too', () => {
  const events = [e('2026-12-02', 'Run'), e('2026-12-03', 'Base'), e('2026-12-04', 'Easy run'), e('2026-12-05', 'Tempo')];
  assert.equal(planFromEvents(events, '2026-12-01', '2027-01-01').length, 4);
});

test('the kind is long, hard or easy, in a few languages', () => {
  assert.equal(guessKind('Sortie longue', null), 'long');
  assert.equal(guessKind('Lange duurloop', null), 'long');
  assert.equal(guessKind('8x400m track', null), 'hard');
  assert.equal(guessKind('Hill repeats', null), 'hard');
  assert.equal(guessKind('Recovery jog', null), 'easy');
  assert.equal(guessKind('Bike', 120), 'long');
  assert.equal(guessKind('Run', null), 'easy');
});

test('lengths come from the event, or from the title', () => {
  assert.equal(durationMinutes('PT1H30M'), 90);
  assert.equal(durationMinutes('PT45M'), 45);
  assert.equal(durationMinutes('P1D'), null);
  assert.equal(minutesInTitle('Easy 40 min'), 40);
  assert.equal(minutesInTitle('Long ride 2h30'), 150);
  assert.equal(minutesInTitle('Base 30:00'), 30);
  assert.equal(minutesInTitle('Long run 1:15:00'), 75);
  assert.equal(minutesInTitle('Easy run 5km'), null);
});

test('recurring events fill every week up to the end, minus excluded and moved days', () => {
  const text = cal(
    ev('UID:r', 'DTSTART;VALUE=DATE:20261201', 'RRULE:FREQ=WEEKLY;BYDAY=TU,TH', 'EXDATE;VALUE=DATE:20261203', 'SUMMARY:Run club'),
    ev('UID:r', 'RECURRENCE-ID;VALUE=DATE:20261208', 'DTSTART;VALUE=DATE:20261209', 'SUMMARY:Run club'),
    ev('UID:c', 'DTSTART;VALUE=DATE:20261205', 'RRULE:FREQ=DAILY;INTERVAL=2;COUNT=3', 'SUMMARY:Swim'),
  );
  const days = readCalendar(text, '2026-12-15').map((x) => `${x.day} ${x.title}`).sort();
  assert.deepEqual(days, [
    '2026-12-01 Run club', '2026-12-05 Swim', '2026-12-07 Swim', '2026-12-09 Run club', '2026-12-09 Swim', '2026-12-10 Run club', '2026-12-15 Run club',
  ]);
});

test('folded lines, escapes, alarms and cancelled events are handled', () => {
  const text = cal(
    ev('UID:a', 'DTSTART;VALUE=DATE:20261202', 'SUMMARY:Intervals\\, 6×800', ' m with 90s jog', 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'DESCRIPTION:Reminder', 'END:VALARM'),
    ev('UID:b', 'DTSTART;VALUE=DATE:20261203', 'STATUS:CANCELLED', 'SUMMARY:Run'),
    ev('UID:c', 'DTSTART:20261204T063000Z', 'DURATION:PT50M', 'SUMMARY:Easy'),
  );
  const events = readCalendar(text, '2027-01-01');
  assert.equal(events.length, 2);
  assert.equal(events[0].title, 'Intervals, 6×800m with 90s jog');
  assert.equal(events[1].minutes, 50);
});

test('something that is not a calendar is refused', () => {
  assert.throws(() => readCalendar('<html>Sign in</html>', '2027-01-01'), /not_a_calendar/);
});

test('calendar links: webcal becomes https, everything else but https is refused', () => {
  assert.equal(calendarAddress(' webcal://www.trainingpeaks.com/ical/ABC.ics '), 'https://www.trainingpeaks.com/ical/ABC.ics');
  assert.equal(calendarAddress('https://calendar.google.com/calendar/ical/x/basic.ics'), 'https://calendar.google.com/calendar/ical/x/basic.ics');
  assert.equal(calendarAddress('http://example.com/a.ics'), null);
  assert.equal(calendarAddress('file:///etc/passwd'), null);
  assert.equal(calendarAddress('https://localhost/a.ics'), null);
  assert.equal(calendarAddress('not a link'), null);
});

test('#40: a start time in UTC becomes the local time; a floating one stays as written', () => {
  const text = cal(
    ev('UID:1', 'DTSTART:20261206T170000Z', 'SUMMARY:Intervals 6 x 800 m'),
    ev('UID:2', 'DTSTART:20261207T061500', 'SUMMARY:Easy run'),
  );
  const [utc, floating] = readCalendar(text, '2027-01-01');
  const local = new Date(Date.UTC(2026, 11, 6, 17, 0));
  assert.equal(utc.start, `${String(local.getHours()).padStart(2, '0')}:00`);
  assert.equal(floating.start, '06:15');
});
