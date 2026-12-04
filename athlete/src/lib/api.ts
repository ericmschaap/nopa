import type { Corner } from './corner';
import type { Kind, PlanSession, UsualWeek } from './plan';
import type { Streak } from './streak';
import { supabase } from './supabase';

const CORNER_COLUMNS = 'id, name, athlete_name, finish_date, share_token, owner_token, created_at';

export async function listCorners(): Promise<Corner[]> {
  const { data, error } = await supabase.from('corners').select(CORNER_COLUMNS).order('finish_date');
  if (error) throw error;
  return data;
}

export async function createCorner(who: string, name: string, finishDate: string): Promise<Corner> {
  const { data, error } = await supabase
    .from('corners')
    .insert({ name, finish_date: finishDate, athlete_name: who })
    .select(CORNER_COLUMNS)
    .single();
  if (error) throw error;
  return data;
}

export type NoteRow = {
  id: string;
  /** The session it was left for; null is "any time". */
  session_id: string | null;
  sender_name: string;
  kind: 'voice' | 'text';
  /** Written messages only. */
  body: string | null;
  /** Voice messages only. */
  audio_path: string | null;
  duration_ms: number | null;
  created_at: string;
  /** When the athlete opened it (read it, or started playing it). */
  heard_at: string | null;
  /** When the athlete hid it; hidden messages stay out of Today until brought back. */
  hidden_at: string | null;
  /** Why simple rules held it back for the athlete to decide; null when it went straight through. */
  held_reason: 'link' | 'contact' | 'gibberish' | 'words' | null;
  /** When the athlete sent a heart back (013). */
  thanked_at: string | null;
};

/** The athlete's reply to one message (013): a few words, or up to 20 s of voice. */
export type ReplyRow = {
  note_id: string;
  kind: 'voice' | 'text';
  body: string | null;
  audio_path: string | null;
  duration_ms: number | null;
};

/** Someone the athlete removed from a circle: only the first name they used is kept. */
export type RemovedSender = { id: string; sender_name: string; blocked_at: string };

/** All notes in a corner, oldest first. */
export async function listNotes(cornerId: string): Promise<NoteRow[]> {
  const { data, error } = await supabase
    .from('notes')
    .select('id, session_id, sender_name, kind, body, audio_path, duration_ms, created_at, heard_at, thanked_at, hidden_at, held_reason')
    .eq('corner_id', cornerId)
    .order('created_at');
  if (error) throw error;
  return data;
}

/** Short-lived download links for the athlete's own notes, in the same order as `paths`. */
export async function signedAudioUrls(paths: string[]): Promise<string[]> {
  const { data, error } = await supabase.storage.from('notes').createSignedUrls(paths, 3600);
  if (error) throw error;
  return data.map((d) => {
    if (d.error || !d.signedUrl) throw new Error('could not sign audio url');
    return d.signedUrl;
  });
}

/** The shared streak of one of the athlete's corners. */
export async function getCornerStreak(cornerId: string): Promise<Streak> {
  const { data, error } = await supabase.rpc('my_corner_streaks');
  if (error) throw error;
  const row = (data as { corner_id: string; streak_weeks: number; this_week_kept: boolean }[]).find((r) => r.corner_id === cornerId);
  return { streakWeeks: row?.streak_weeks ?? 0, thisWeekKept: row?.this_week_kept ?? false };
}

/** The corner's training sessions, earliest first. */
export async function listSessions(cornerId: string): Promise<PlanSession[]> {
  const { data, error } = await supabase.from('sessions').select('id, day, kind, minutes').eq('corner_id', cornerId).order('day');
  if (error) throw error;
  return data as PlanSession[];
}

export async function setSession(cornerId: string, day: string, kind: Kind, minutes: number): Promise<void> {
  const { error } = await supabase.rpc('set_session', { p_corner_id: cornerId, p_day: day, p_kind: kind, p_minutes: minutes });
  if (error) throw error;
}

export async function removeSession(sessionId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_session', { p_session_id: sessionId });
  if (error) throw error;
}

/** Fill the calendar from a usual week, starting today. */
export async function setUsualWeek(cornerId: string, week: UsualWeek, from: string): Promise<void> {
  const { error } = await supabase.rpc('set_usual_week', { p_corner_id: cornerId, p_week: week, p_from: from });
  if (error) throw error;
}

/**
 * The text of a calendar behind a link, fetched once by the plan-import edge function (calendar
 * hosts don't let browsers fetch them). Throws an Error whose message is the reason:
 * not_a_link, unreachable, too_big or not_a_calendar.
 */
export async function fetchCalendar(link: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('plan-import', { body: { url: link } });
  if (error) {
    const context = (error as { context?: Response }).context;
    const reason = context && typeof context.json === 'function' ? await context.json().then((b: { error?: string }) => b?.error, () => undefined) : undefined;
    throw new Error(reason ?? 'unreachable');
  }
  return (data as { ics: string }).ics;
}

/** Replace the plan from `from` with sessions brought in from a calendar. Returns how many there are now. */
export async function importPlan(cornerId: string, sessions: { day: string; kind: Kind; minutes: number }[], from: string): Promise<number> {
  const { data, error } = await supabase.rpc('import_plan', { p_corner_id: cornerId, p_sessions: sessions, p_from: from });
  if (error) throw error;
  return data as number;
}

/** Take a message out of the circle (and its audio out of storage). */
export async function removeNote(noteId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_note', { p_note_id: noteId });
  if (error) throw error;
}

/** Let a held message through to Today. */
export async function releaseNote(noteId: string): Promise<void> {
  const { error } = await supabase.rpc('release_note', { p_note_id: noteId });
  if (error) throw error;
}

/** Hide a message, or bring it back (hidden = false). */
export async function hideNote(noteId: string, hidden = true): Promise<void> {
  const { error } = await supabase.rpc('hide_note', { p_note_id: noteId, p_hidden: hidden });
  if (error) throw error;
}

/**
 * Remove whoever sent this message: everything they sent goes, and their browser can no longer
 * send to this circle. Returns how many messages went; 0 means the message was older than
 * sender keys, so only it went and a new link is the way to keep its sender out.
 */
export async function removeSender(noteId: string): Promise<number> {
  const { data, error } = await supabase.rpc('remove_sender', { p_note_id: noteId });
  if (error) throw error;
  return data as number;
}

/** The people removed from a circle, most recent first. */
export async function listRemovedSenders(cornerId: string): Promise<RemovedSender[]> {
  const { data, error } = await supabase
    .from('blocked_senders')
    .select('id, sender_name, blocked_at')
    .eq('corner_id', cornerId)
    .order('blocked_at', { ascending: false });
  if (error) throw error;
  return data;
}

/** Let a removed sender leave messages again. */
export async function letBackIn(removedId: string): Promise<void> {
  const { error } = await supabase.rpc('unblock_sender', { p_blocked_id: removedId });
  if (error) throw error;
}

/** Delete a goal with its plan and every message in it. */
export async function deleteCorner(cornerId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_corner', { p_corner_id: cornerId });
  if (error) throw error;
}

/** A new share link; the old one stops working. Returns the new token. */
export async function newShareToken(cornerId: string): Promise<string> {
  const { data, error } = await supabase.rpc('new_share_token', { p_corner_id: cornerId });
  if (error) throw error;
  return data as string;
}

/** Bring a goal to this browser or phone with its owner token ("your own link"). */
export async function claimCorner(ownerToken: string): Promise<void> {
  const { error } = await supabase.rpc('claim_corner', { p_owner_token: ownerToken });
  if (error) throw error;
}

/** The public key the morning message subscribes with; null until the server has made one. */
export async function vapidPublicKey(): Promise<string | null> {
  const { data, error } = await supabase.rpc('vapid_public_key');
  if (error) throw error;
  return (data as string | null) ?? null;
}

export async function savePushSubscription(sub: { endpoint: string; p256dh: string; auth: string }, timeZone: string): Promise<void> {
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: sub.endpoint, p_p256dh: sub.p256dh, p_auth: sub.auth, p_time_zone: timeZone,
  });
  if (error) throw error;
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
  if (error) throw error;
}

/** Keep a note of where this athlete's first goal came from (013). Never fails the caller. */
export async function recordCircleSource(cornerId: string, source: string, fromToken: string | null): Promise<void> {
  const { error } = await supabase.rpc('record_circle_source', { p_corner_id: cornerId, p_source: source, p_from_token: fromToken });
  if (error) console.warn('record_circle_source', error.message);
}

/** The athlete's replies in a circle. */
export async function listReplies(noteIds: string[]): Promise<ReplyRow[]> {
  if (!noteIds.length) return [];
  const { data, error } = await supabase.from('note_replies').select('note_id, kind, body, audio_path, duration_ms').in('note_id', noteIds);
  if (error) throw error;
  return data as ReplyRow[];
}

/** Send a heart back for an opened message, or take it back. */
export async function thankNote(noteId: string, thanked: boolean): Promise<string | null> {
  const { data, error } = await supabase.rpc('thank_note', { p_note_id: noteId, p_thanked: thanked });
  if (error) throw error;
  return (data as string | null) ?? null;
}

/** Reply with a few words. Replaces an earlier reply. */
export async function replyWithText(noteId: string, body: string): Promise<void> {
  const { error } = await supabase.rpc('reply_to_note', { p_note_id: noteId, p_body: body });
  if (error) throw error;
}

/** Reply with a voice message (mono WAV, at most 20 s): upload into the circle, then attach. */
export async function replyWithVoice(cornerId: string, noteId: string, wav: Blob, durationMs: number): Promise<void> {
  const id = globalThis.crypto.randomUUID();
  const path = `replies/${cornerId}/${id}.wav`;
  const { error: upError } = await supabase.storage.from('notes').upload(path, wav, { contentType: 'audio/wav' });
  if (upError) throw upError;
  const { error } = await supabase.rpc('reply_to_note', { p_note_id: noteId, p_audio_path: path, p_duration_ms: durationMs });
  if (error) throw error;
}

export async function removeReply(noteId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_reply', { p_note_id: noteId });
  if (error) throw error;
}
