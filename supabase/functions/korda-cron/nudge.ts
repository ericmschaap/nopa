// Pure helpers for the morning nudge. No Deno or npm imports, so `node --test` runs them.

export type NudgeRow = {
  subscription_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  local_day: string;
  goal: string;
  kind: 'easy' | 'hard' | 'long';
  waiting: number;
};

const KIND = { easy: 'easy one', hard: 'hard one', long: 'long one' } as const;

/** The notification for one subscription. Several goals with a session today make one line each. */
export function nudgeText(rows: NudgeRow[]): { title: string; body: string } {
  const lines = rows.map((r) => {
    const n = r.waiting === 1 ? 'One message is' : `${r.waiting} messages are`;
    return `${n} waiting for today's ${KIND[r.kind]}.`;
  });
  const title = rows.length === 1 ? rows[0].goal : 'Nopa';
  return { title, body: lines.join(' ') };
}

/** Group the due rows by subscription: one notification each. */
export function bySubscription(rows: NudgeRow[]): NudgeRow[][] {
  const out = new Map<string, NudgeRow[]>();
  for (const r of rows) out.set(r.subscription_id, [...(out.get(r.subscription_id) ?? []), r]);
  return [...out.values()];
}
