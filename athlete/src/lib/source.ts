/**
 * Where a new athlete came from (change 013): the sender page, an opened email or the front
 * door add ?from=<source>&ref=<share token> to the app's address. We keep it until the athlete
 * makes their first goal, then record it once. Only the source and the referring circle are
 * kept, never who the sender was.
 */
export const SOURCES = ['after_sending', 'opened_on_link', 'opened_email', 'front_door', 'feedback', 'direct'] as const;
export type Source = (typeof SOURCES)[number];
export type Arrival = { source: Source; ref: string | null };

/** Read ?from and ?ref from an address. Unknown sources and odd refs are ignored. */
export function arrivalFrom(href: string): Arrival | null {
  let url: URL;
  try { url = new URL(href); } catch { return null; }
  const from = url.searchParams.get('from');
  if (!from || !(SOURCES as readonly string[]).includes(from)) return null;
  const ref = url.searchParams.get('ref');
  return { source: from as Source, ref: ref && /^[0-9a-f]{20}$/.test(ref) ? ref : null };
}

/** The same address without ?from and ?ref. */
export function withoutArrival(href: string): string {
  const url = new URL(href);
  url.searchParams.delete('from');
  url.searchParams.delete('ref');
  return url.toString();
}

export type Store = { get(key: string): string | null; set(key: string, value: string): void; remove(key: string): void };
const KEY = 'nopa.arrival';

/** Keep the first arrival only: the moment that first brought them is the one that counts. */
export function rememberArrival(store: Store, a: Arrival | null): void {
  if (!a || store.get(KEY)) return;
  store.set(KEY, JSON.stringify(a));
}

/** The arrival to record with a new goal (direct when nothing brought them), and forget it. */
export function takeArrival(store: Store): Arrival {
  const raw = store.get(KEY);
  store.remove(KEY);
  try {
    const a = raw ? (JSON.parse(raw) as Arrival) : null;
    if (a && (SOURCES as readonly string[]).includes(a.source)) return { source: a.source, ref: a.ref ?? null };
  } catch { /* fall through */ }
  return { source: 'direct', ref: null };
}

/** localStorage on the web; nothing elsewhere (the native app has no address to arrive by). */
export function webStore(): Store {
  const ls = typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
  return {
    get: (k) => { try { return ls?.getItem(k) ?? null; } catch { return null; } },
    set: (k, v) => { try { ls?.setItem(k, v); } catch { /* private mode */ } },
    remove: (k) => { try { ls?.removeItem(k); } catch { /* private mode */ } },
  };
}
