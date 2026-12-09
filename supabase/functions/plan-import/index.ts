// plan-import: fetches a calendar link once for the athlete app and returns its text.
// Calendar hosts don't let a browser fetch their links directly (CORS), so the app asks here.
// Only signed-in athletes can call it (verify_jwt). It stores nothing and logs nothing about
// the link or the calendar: the app reads the events and saves only day, kind and minutes.
import { calendarAddress, readLimited } from './address.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MAX_BYTES = 2_000_000;
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'post_only' });
  let url: URL | null = null;
  try {
    url = calendarAddress((await req.json())?.url);
  } catch { /* fall through */ }
  if (!url) return reply(400, { error: 'not_a_link' });

  // Follow up to five redirects by hand, checking each address, so a link can't lead somewhere private.
  let res: Response | null = null;
  try {
    for (let hop = 0; hop < 6 && url; hop++) {
      res = await fetch(url, { headers: { accept: 'text/calendar, */*;q=0.5', 'user-agent': 'Korda calendar import' }, redirect: 'manual', signal: AbortSignal.timeout(10_000) });
      if (res.status < 300 || res.status >= 400) break;
      await res.body?.cancel();
      const next = res.headers.get('location');
      url = next ? calendarAddress(new URL(next, url).toString()) : null;
      res = null;
    }
  } catch {
    return reply(502, { error: 'unreachable' });
  }
  if (!res) return reply(400, { error: 'not_a_link' });
  if (!res.ok) { await res.body?.cancel(); return reply(502, { error: 'unreachable', status: res.status }); }
  const text = await readLimited(res, MAX_BYTES);
  if (text === null) return reply(413, { error: 'too_big' });
  if (!/BEGIN:VCALENDAR/i.test(text)) return reply(422, { error: 'not_a_calendar' });
  return reply(200, { ics: text });
});
