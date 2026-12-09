// Bringing in a plan from a calendar (.ics): pure helpers, no React Native imports.
// Reads the events, keeps the training days, and quietly guesses each one's kind and length.
// Day, kind, minutes, start time and title leave this file (019: the circle sees the title).

import { addDays, daysBetween, isoDay, USUAL_MINUTES, weekdayIndex, type Kind } from './plan.ts';

export type CalendarEvent = { day: string; title: string; minutes: number | null; start: string | null };
/** `start` is the local start time, "HH:MM", when the calendar gives one (#40: the push comes 30 min before). */
export type ImportedSession = { day: string; kind: Kind; minutes: number; start: string | null; title: string | null };

type Prop = { name: string; params: Record<string, string>; value: string };

const unescapeText = (v: string) => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();

/** Lines with folding undone (RFC 5545 §3.1). */
function lines(text: string): string[] {
  return text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function parseLine(line: string): Prop | null {
  const colon = findValueColon(line);
  if (colon < 0) return null;
  const [name, ...rawParams] = line.slice(0, colon).split(';');
  const params: Record<string, string> = {};
  for (const p of rawParams) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1) };
}

/** The colon that starts the value: the first one outside a quoted parameter. */
function findValueColon(line: string): number {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ':' && !quoted) return i;
  }
  return -1;
}

type When = { day: string; at: number | null; time: string | null };

/**
 * A DATE or DATE-TIME as a calendar day. UTC times ("Z") become the athlete's local day;
 * floating times and times with a TZID keep the day as written, which is the day the plan meant.
 * `at` is minutes since an arbitrary epoch, only for working out lengths.
 */
function parseWhen(p: Prop): When | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(p.value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, , z] = m;
  if (h === undefined || p.params.VALUE === 'DATE') return { day: `${y}-${mo}-${d}`, at: null, time: null };
  if (z) {
    const t = Date.UTC(+y, +mo - 1, +d, +h, +mi);
    const local = new Date(t);
    const time = `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}`;
    return { day: isoDay(local), at: t / 60_000, time };
  }
  return { day: `${y}-${mo}-${d}`, at: Date.UTC(+y, +mo - 1, +d, +h, +mi) / 60_000, time: `${h}:${mi}` };
}

/** Minutes in an ISO 8601 duration such as PT1H30M; null for whole days or nonsense. */
export function durationMinutes(v: string): number | null {
  const m = /^[+]?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m) return null;
  const [, w, d, h, mi, s] = m;
  if (w || d) return null;
  const total = Number(h ?? 0) * 60 + Number(mi ?? 0) + Math.round(Number(s ?? 0) / 60);
  return total > 0 ? total : null;
}

const BYDAY: Record<string, number> = { MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6 };

/** The days a simple RRULE (daily or weekly) puts the event on, from `start` up to `until`. */
function occurrences(start: string, rule: string, until: string, skip: Set<string>): string[] {
  const r: Record<string, string> = {};
  for (const part of rule.split(';')) {
    const [k, v] = part.split('=');
    if (k && v) r[k.toUpperCase()] = v;
  }
  const interval = Math.max(1, Number(r.INTERVAL ?? 1) || 1);
  const count = r.COUNT ? Number(r.COUNT) : Infinity;
  const ruleUntil = r.UNTIL ? `${r.UNTIL.slice(0, 4)}-${r.UNTIL.slice(4, 6)}-${r.UNTIL.slice(6, 8)}` : null;
  const last = ruleUntil && ruleUntil < until ? ruleUntil : until;
  if (r.FREQ !== 'DAILY' && r.FREQ !== 'WEEKLY') return start <= last && !skip.has(start) ? [start] : [];

  const weekdays = r.FREQ === 'WEEKLY'
    ? new Set((r.BYDAY ? r.BYDAY.split(',') : []).map((d) => BYDAY[d.replace(/^[+-]?\d+/, '')]).filter((d) => d !== undefined))
    : null;
  if (weekdays && weekdays.size === 0) weekdays.add(weekdayIndex(start));
  const startMonday = addDays(start, -weekdayIndex(start));

  const out: string[] = [];
  let seen = 0;
  for (let day = start; day <= last && seen < count; day = addDays(day, 1)) {
    const hit = weekdays
      ? weekdays.has(weekdayIndex(day)) && Math.floor(daysBetween(startMonday, day) / 7) % interval === 0
      : daysBetween(start, day) % interval === 0;
    if (!hit) continue;
    seen++;
    if (!skip.has(day)) out.push(day);
  }
  return out;
}

/**
 * Every event in a calendar, one entry per day it falls on, up to `until` (recurring events are
 * expanded that far). Cancelled events are left out.
 */
export function readCalendar(text: string, until: string): CalendarEvent[] {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('not_a_calendar');
  const raw: Prop[][] = [];
  let current: Prop[] | null = null;
  let depth = 0; // nested components inside an event (alarms)
  for (const line of lines(text)) {
    const p = parseLine(line);
    if (!p) continue;
    if (p.name === 'BEGIN' && p.value.toUpperCase() === 'VEVENT') { current = []; depth = 0; continue; }
    if (!current) continue;
    if (p.name === 'BEGIN') { depth++; continue; }
    if (p.name === 'END' && depth > 0) { depth--; continue; }
    if (p.name === 'END' && p.value.toUpperCase() === 'VEVENT') { raw.push(current); current = null; continue; }
    if (depth === 0) current.push(p);
  }

  // Moved or changed single instances of a recurring event replace the original day.
  const moved = new Map<string, Set<string>>();
  for (const props of raw) {
    const uid = props.find((p) => p.name === 'UID')?.value;
    const rid = props.find((p) => p.name === 'RECURRENCE-ID');
    const when = rid && parseWhen(rid);
    if (uid && when) (moved.get(uid) ?? moved.set(uid, new Set()).get(uid)!).add(when.day);
  }

  const out: CalendarEvent[] = [];
  for (const props of raw) {
    const get = (name: string) => props.find((p) => p.name === name);
    if (get('STATUS')?.value.trim().toUpperCase() === 'CANCELLED') continue;
    const startProp = get('DTSTART');
    const start = startProp && parseWhen(startProp);
    if (!start) continue;
    const title = unescapeText(get('SUMMARY')?.value ?? '');

    let minutes: number | null = null;
    const endProp = get('DTEND');
    const end = endProp && parseWhen(endProp);
    if (start.at !== null && end && end.at !== null) minutes = end.at - start.at > 0 ? end.at - start.at : null;
    else if (start.at !== null && get('DURATION')) minutes = durationMinutes(get('DURATION')!.value);

    const rule = get('RRULE')?.value;
    let days = [start.day];
    if (rule && !get('RECURRENCE-ID')) {
      const skip = new Set<string>(moved.get(get('UID')?.value ?? '') ?? []);
      for (const ex of props.filter((p) => p.name === 'EXDATE')) {
        for (const v of ex.value.split(',')) {
          const w = parseWhen({ ...ex, value: v });
          if (w) skip.add(w.day);
        }
      }
      days = occurrences(start.day, rule, until, skip);
    }
    for (const day of days) out.push({ day, title, minutes, start: start.time });
  }
  return out;
}

const REST = /^\s*(rest|rest day|day off|off|off day|recovery day|ruhetag|rusttag|rustdag|repos|jour de repos|descanso)\s*[.!]?\s*$/i;
const LONG = /\b(long|lsd|sortie longue|longue|lange[rn]?|langer lauf|lange duurloop|duurloop|endurance ride)\b/i;
const HARD = /(interval|tempo|threshold|vo2|hill|race|fartlek|repeat|speed|track|sweet ?spot|progression|\d+\s*[x×]\s*\d|intervall|schwelle|seuil|fractionn|drempel|heuvel)/i;
const SPORT = /(\brun|jog|\bride|bike|cycl|swim|walk|hike|\brow|\bski|workout|training|session|interval|tempo|threshold|easy|\blong|recovery|fartlek|hill|race|strength|\bgym|yoga|pilates|\bcore\b|mobility|brick|\bz[1-5]\b|zone|\d\s*km\b|\d\s*mi\b|miles|\d\s*min|lauf|schwimm|vélo|velo|natation|footing|séance|seance|entra[iî]nement|fiets|zwem|loop|wod|crossfit|spin)/i;

/** A length in minutes written in a title: "45 min", "1h30", "1:15:00" (h:mm:ss), "30:00" (mm:ss). */
export function minutesInTitle(title: string): number | null {
  let m = /(\d{1,2})\s*h(?:ours?|rs?)?\s*(\d{1,2})?\b/i.exec(title);
  if (m) return Number(m[1]) * 60 + Number(m[2] ?? 0);
  m = /(\d{1,3})\s*(?:min|mins|minutes|minuten|')/i.exec(title);
  if (m) return Number(m[1]);
  m = /\b(\d{1,2}):(\d{2}):(\d{2})\b/.exec(title);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /\b(\d{1,3}):(\d{2})\b/.exec(title);
  if (m) return Number(m[1]);
  return null;
}

/** Easy, hard or long, from what the title says and how long it is. */
export function guessKind(title: string, minutes: number | null): Kind {
  if (LONG.test(title)) return 'long';
  if (HARD.test(title)) return 'hard';
  if (minutes !== null && minutes >= 90) return 'long';
  return 'easy';
}

export const isRest = (title: string) => REST.test(title);
export const looksLikeTraining = (title: string) => SPORT.test(title);

const KIND_ORDER: Record<Kind, number> = { easy: 0, hard: 1, long: 2 };
const tidy = (n: number) => Math.min(720, Math.max(5, Math.round(n / 5) * 5));

/**
 * The training days from today (`from`) to the finish day (`until`), one per day.
 * A calendar of mostly training keeps every event but rest days; a mixed calendar (meetings,
 * dinners and runs) keeps only the events that look like training.
 */
export function planFromEvents(events: CalendarEvent[], from: string, until: string): ImportedSession[] {
  const inRange = events.filter((e) => e.day >= from && e.day <= until && !isRest(e.title));
  const training = inRange.filter((e) => looksLikeTraining(e.title));
  const keep = training.length * 2 >= inRange.length ? inRange : training;

  const byDay = new Map<string, ImportedSession>();
  for (const e of keep) {
    // A length in the title counts only when it reads like the whole session ("5×5 min" does not).
    const written = /\d\s*[x×]\s*\d/i.test(e.title) ? null : minutesInTitle(e.title);
    const minutes = e.minutes ?? (written !== null && written >= 15 ? written : null);
    const kind = guessKind(e.title, minutes);
    const s = { day: e.day, kind, minutes: tidy(minutes ?? USUAL_MINUTES[kind]), start: e.start, title: e.title.slice(0, 120) || null };
    const had = byDay.get(e.day);
    if (!had || s.minutes > had.minutes || (s.minutes === had.minutes && KIND_ORDER[s.kind] > KIND_ORDER[had.kind])) byDay.set(e.day, s);
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/** A calendar link as the address to fetch: webcal:// becomes https://; anything but https is refused. */
export function calendarAddress(raw: string): string | null {
  const text = raw.trim().replace(/^webcals?:\/\//i, 'https://');
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && url.hostname.includes('.') ? url.toString() : null;
  } catch {
    return null;
  }
}

/** "34 training days are in your calendar." */
export function importedLine(sessions: ImportedSession[]): string {
  const n = sessions.length;
  return n === 1 ? 'One training day is in your calendar.' : `${n} training days are in your calendar.`;
}
