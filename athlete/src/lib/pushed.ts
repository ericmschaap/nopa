// Tapping the training-day push counts as reading the day's messages (#40). The push opens the
// app at ?pushed=YYYY-MM-DD; on that day, everything waiting in every circle is marked opened.
import { Platform } from 'react-native';
import { listNotes, listSessions, prepareDay } from './api';
import type { Circle } from './circle';
import { heardOutbox } from './heard';
import { isoDay, openNow } from './plan';

/** The day in ?pushed= (the day's message), removed from the address so a reload doesn't count again. */
export const takePushedDay = () => takeDay('pushed');
/** ?howdiditgo=YYYY-MM-DD&goal=<circle> (the evening reminder, #55): open "How did it go?" for that day's session. */
export function takeReminder(): { day: string; circleId: string | null } | null {
  const circleId = Platform.OS === 'web' && typeof window !== 'undefined' ? new URL(window.location.href).searchParams.get('goal') : null;
  const day = takeDay('howdiditgo');
  return day ? { day, circleId } : null;
}

function takeDay(param: string): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  const day = url.searchParams.get(param);
  if (!day) return null;
  url.searchParams.delete(param);
  if (param === 'howdiditgo') url.searchParams.delete('goal');
  window.history.replaceState(null, '', url.toString());
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

export async function markDayRead(circles: Circle[], day: string): Promise<void> {
  if (day !== isoDay()) return;   // an old push tapped later opens nothing by itself
  const at = new Date();
  for (const c of circles) {
    await prepareDay(c.id, day).catch(() => undefined);
    const [sessions, notes] = await Promise.all([listSessions(c.id), listNotes(c.id)]);
    const visible = notes.filter((n) => !n.hidden_at && !n.held_reason);
    for (const n of openNow(sessions, visible, day)) await heardOutbox.add(n.id, at);
  }
  await heardOutbox.flush();
}
