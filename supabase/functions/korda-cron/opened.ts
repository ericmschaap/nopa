// Pure helpers for the "they opened it" email to a sender. No Deno or npm imports, so
// `node --test` runs them.

export type OpenedRow = {
  note_id: string;
  email: string;
  stop_token: string;
  share_token: string;
  athlete_name: string | null;
  goal: string;
  session_day: string | null;
  session_kind: 'easy' | 'hard' | 'long' | null;
  opened_at: string;
  thanked: boolean;
  reply_kind: 'text' | 'voice' | null;
  reply_body: string | null;
};

export type Links = { senderUrl: string; appUrl: string };

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function withParams(base: string, params: Record<string, string>): string {
  const u = new URL(base);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Subject, plain text and HTML for one sender. The words follow the sender page. */
export function openedEmail(r: OpenedRow, links: Links): { subject: string; text: string; html: string } {
  const who = r.athlete_name?.trim() || 'They';
  const when = r.session_day && r.session_kind
    ? ` for ${DAYS[new Date(`${r.session_day}T12:00:00Z`).getUTCDay()]}'s ${r.session_kind} one`
    : '';
  const link = withParams(links.senderUrl, { c: r.share_token });
  const start = withParams(links.appUrl, { from: 'opened_email', ref: r.share_token });
  const stop = withParams(links.senderUrl, { c: r.share_token, stop: r.stop_token });

  const lines: string[] = [`${who} opened your message${when}.`];
  if (r.thanked) lines.push(`${who} sent you a heart.`);
  if (r.reply_kind === 'text' && r.reply_body) lines.push(`${who} wrote back: "${r.reply_body}"`);
  if (r.reply_kind === 'voice') lines.push(`${who} sent you a voice reply. Hear it on the link: ${link}`);
  else lines.push(`Their goal: ${r.goal}. Be there again: ${link}`);
  const tail = [
    `Got a goal of your own? Start a circle: ${start}`,
    `You asked to hear when your message was opened. This is the only email about it. Stop these: ${stop}`,
  ];

  const p = (s: string, soft = false) => `<p style="margin:0 0 14px;${soft ? 'color:#5b4b7a;font-size:14px;' : ''}">${s}</p>`;
  const linked = (s: string, url: string) => escape(s).replace(escape(url), `<a href="${escape(url)}" style="color:#24123F">${escape(url)}</a>`);
  const html = `<div style="font-family:'Bricolage Grotesque',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.45;color:#24123F;background:#C9B6FF;padding:24px">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:24px">
${lines.map((l) => p(l.includes(link) ? linked(l, link) : escape(l))).join('\n')}
${p(linked(tail[0], start))}
${p(linked(tail[1], stop), true)}
</div></div>`;

  return { subject: `${who} opened your message`, text: [...lines, '', ...tail].join('\n\n'), html };
}
