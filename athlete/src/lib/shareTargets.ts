/** How the athlete sends their link: the words, and a ready-made address per channel. */

/** The message that goes with the link, in the athlete's voice. */
export function shareMessage(goal: string, link: string): string {
  return `I'm working towards ${goal}, and I'd love you to share the journey with me. On Nopa you can pick one of my training days and leave me a message or a voice note. I'll open it that morning, before I head out. The ordinary days are the ones that count, and hearing from you makes them lighter. No app or account needed, just this link: ${link}`;
}

export type ShareTarget = { key: 'whatsapp' | 'messages' | 'email'; label: string; url: string };

/**
 * Channels that take a message by address. Instagram and others have no such address, so they are
 * reached through the phone's own share sheet. `sms:?&body=` works on both iPhone and Android.
 */
export function shareTargets(goal: string, link: string): ShareTarget[] {
  const text = encodeURIComponent(shareMessage(goal, link));
  return [
    { key: 'whatsapp', label: 'WhatsApp', url: `https://wa.me/?text=${text}` },
    { key: 'messages', label: 'Messages', url: `sms:?&body=${text}` },
    { key: 'email', label: 'Email', url: `mailto:?subject=${encodeURIComponent(`Share the journey to ${goal} with me`)}&body=${text}` },
  ];
}
