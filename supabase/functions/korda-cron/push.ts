// Pure helpers for the training-day push (#40). No Deno or npm imports, so `node --test` runs them.

export type PushRow = {
  subscription_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  local_day: string;
  names_only: boolean;
  circle_id: string;
  goal: string;
  kind: 'light' | 'hard' | 'big';
  /** The session in the circle's own words (#43): "long run", "heavy day". */
  word: string;
  /** The session's own title from an imported calendar ("6 x 800 m"), if any. */
  title: string | null;
  /** First names of everyone with the athlete today, first to write first. */
  names: string[];
  /** The start of the first written message of the day, at most 80 characters. */
  teaser: string | null;
  /** On a quiet day: who wrote the loved message that comes back. */
  came_back: string | null;
};

/** Bare adjectives read oddly ("today's easy"), so they get "one", as in the app. */
const named = (w: string) => (/^(easy|hard|big|light|long)$/i.test(w) ? `${w} one` : w);

/** "Anna", "Anna and Ben", "Anna, Ben and Chris", "Anna, Ben and 2 others". */
export function whoIsWithYou(names: string[]): string {
  const [a, b, c] = names;
  if (names.length === 1) return a;
  if (names.length === 2) return `${a} and ${b}`;
  if (names.length === 3) return `${a}, ${b} and ${c}`;
  return `${a}, ${b} and ${names.length - 2} others`;
}

function line(r: PushRow): string {
  const today = r.title ? `today's ${named(r.word)}, ${r.title}` : `today's ${named(r.word)}`;
  if (r.names.length > 0) {
    const verb = r.names.length === 1 ? 'is' : 'are';
    const words = !r.names_only && r.teaser ? ` “${clip(r.teaser)}”` : '';
    return `${whoIsWithYou(r.names)} ${verb} with you for ${today}.${words}`;
  }
  if (r.came_back) return `Something ${r.came_back} wrote, back for ${today}.`;
  return `Have a good ${today.replace("today's ", '')} today.`;
}

/** A short teaser: whole words, an ellipsis when cut. */
export function clip(text: string, max = 60): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 15)).trimEnd()}…`;
}

/** The one notification for a device today. Several circles with a session today make one line each. */
export function pushText(rows: PushRow[]): { title: string; body: string } {
  const title = rows.length === 1 ? rows[0].goal : 'Today';
  return { title, body: rows.map(line).join(' ') };
}

/** A session of today that is still open in the evening (#55). */
export type ReminderRow = Pick<PushRow, 'subscription_id' | 'endpoint' | 'p256dh' | 'auth' | 'local_day' | 'circle_id' | 'goal' | 'word'>;

/** The evening reminder: a question, with "not today" as good an answer as any. No names, no words from the circle. */
export function reminderText(rows: ReminderRow[]): { title: string; body: string } {
  const what = rows.length === 1 ? `today's ${named(rows[0].word)}` : "today's sessions";
  return {
    title: rows.length === 1 ? rows[0].goal : 'Today',
    body: `How did ${what} go? A photo or a line is enough, and "not today" is fine too.`,
  };
}

/** Group the due rows by device: one notification each. */
export function bySubscription<R extends { subscription_id: string }>(rows: R[]): R[][] {
  const out = new Map<string, R[]>();
  for (const r of rows) out.set(r.subscription_id, [...(out.get(r.subscription_id) ?? []), r]);
  return [...out.values()];
}

/** Where tapping the push leads: the app, told the day's messages were seen. */
export function pushUrl(appUrl: string, day: string): string {
  const url = new URL(appUrl);
  url.searchParams.set('pushed', day);   // not ?from=, which says where an athlete came from (013)
  return url.toString();
}

/** Where tapping the evening reminder leads: "How did it go?" for that day's session, or the list of goals when several are open. */
export function reminderUrl(appUrl: string, rows: ReminderRow[]): string {
  const url = new URL(appUrl);
  url.searchParams.set('howdiditgo', rows[0].local_day);
  if (rows.length === 1) url.searchParams.set('goal', rows[0].circle_id);
  return url.toString();
}
