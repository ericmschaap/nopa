import type { Circle } from './circle';
import type { Kind, PlanSession, UsualWeek } from './plan';
import type { Sport, Words } from './words';
import { supabase } from './supabase';

const CIRCLE_COLUMNS = 'id, name, athlete_name, finish_date, share_token, owner_token, created_at, sport, session_words, show_titles';

export async function listCircles(): Promise<Circle[]> {
  const { data, error } = await supabase.from('circles').select(CIRCLE_COLUMNS).order('finish_date');
  if (error) throw error;
  return data as Circle[];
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
  /** "Any training day" messages: the day it was given out (#40). */
  due_on: string | null;
  /** A loved message brought back on a quiet training day (#40). */
  resurfaced_on: string | null;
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

/** All notes in a circle, oldest first. */
export async function listNotes(circleId: string): Promise<NoteRow[]> {
  const { data, error } = await supabase
    .from('notes')
    .select('id, session_id, sender_name, kind, body, audio_path, duration_ms, created_at, heard_at, thanked_at, hidden_at, held_reason, due_on, resurfaced_on')
    .eq('circle_id', circleId)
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

/** The circle's sport, its own session words (#43) and whether the circle sees imported titles. */
export async function setCircleWords(circleId: string, sport: Sport, words: Partial<Words>, showTitles: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_circle_words', { p_circle_id: circleId, p_sport: sport, p_words: words, p_show_titles: showTitles });
  if (error) throw error;
}

export async function createCircle(who: string, name: string, finishDate: string, sport: Sport = 'other'): Promise<Circle> {
  const { data, error } = await supabase
    .from('circles')
    .insert({ name, finish_date: finishDate, athlete_name: who, sport })
    .select(CIRCLE_COLUMNS)
    .single();
  if (error) throw error;
  return data as Circle;
}

/** The circle's training sessions, earliest first. */
export async function listSessions(circleId: string): Promise<PlanSession[]> {
  const { data, error } = await supabase.from('sessions').select('id, day, kind, minutes, starts_at, title, done_at, not_today_at').eq('circle_id', circleId).order('day');
  if (error) throw error;
  return data as PlanSession[];
}

export async function setSession(circleId: string, day: string, kind: Kind, minutes: number): Promise<void> {
  const { error } = await supabase.rpc('set_session', { p_circle_id: circleId, p_day: day, p_kind: kind, p_minutes: minutes });
  if (error) throw error;
}

export async function removeSession(sessionId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_session', { p_session_id: sessionId });
  if (error) throw error;
}

/** Fill the calendar from a usual week, starting today. */
export async function setUsualWeek(circleId: string, week: UsualWeek, from: string): Promise<void> {
  const { error } = await supabase.rpc('set_usual_week', { p_circle_id: circleId, p_week: week, p_from: from });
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
export async function importPlan(circleId: string, sessions: { day: string; kind: Kind; minutes: number; start: string | null; title: string | null }[], from: string): Promise<number> {
  const { data, error } = await supabase.rpc('import_plan', { p_circle_id: circleId, p_sessions: sessions, p_from: from });
  if (error) throw error;
  return data as number;
}

/**
 * Get today ready (#40): "any training day" messages are given out one or two a training day,
 * and a quiet training day brings back a loved message. Safe to call again.
 */
export async function prepareDay(circleId: string, day: string): Promise<void> {
  const { error } = await supabase.rpc('prepare_day', { p_circle_id: circleId, p_day: day });
  if (error) throw error;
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
export async function listRemovedSenders(circleId: string): Promise<RemovedSender[]> {
  const { data, error } = await supabase
    .from('blocked_senders')
    .select('id, sender_name, blocked_at')
    .eq('circle_id', circleId)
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
export async function deleteCircle(circleId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_circle', { p_circle_id: circleId });
  if (error) throw error;
}

/** A new share link; the old one stops working. Returns the new token. */
export async function newShareToken(circleId: string): Promise<string> {
  const { data, error } = await supabase.rpc('new_share_token', { p_circle_id: circleId });
  if (error) throw error;
  return data as string;
}

/** Bring a goal to this browser or phone with its owner token ("your own link"). */
export async function claimCircle(ownerToken: string): Promise<void> {
  const { error } = await supabase.rpc('claim_circle', { p_owner_token: ownerToken });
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

export type PushPrefs = { hour: number; namesOnly: boolean };

/** This device's push settings, or null when it has no push. */
export async function getPushPrefs(endpoint: string): Promise<PushPrefs | null> {
  const { data, error } = await supabase.from('push_subscriptions').select('nudge_hour, names_only').eq('endpoint', endpoint).maybeSingle();
  if (error) throw error;
  return data ? { hour: data.nudge_hour, namesOnly: data.names_only } : null;
}

export async function setPushPrefs(endpoint: string, prefs: PushPrefs): Promise<void> {
  const { error } = await supabase.rpc('set_push_prefs', { p_endpoint: endpoint, p_hour: prefs.hour, p_names_only: prefs.namesOnly });
  if (error) throw error;
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
  if (error) throw error;
}

/** Keep a note of where this athlete's first goal came from (013). Never fails the caller. */
export async function recordCircleSource(circleId: string, source: string, fromToken: string | null): Promise<void> {
  const { error } = await supabase.rpc('record_circle_source', { p_circle_id: circleId, p_source: source, p_from_token: fromToken });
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
export async function replyWithVoice(circleId: string, noteId: string, wav: Blob, durationMs: number): Promise<void> {
  const id = globalThis.crypto.randomUUID();
  const path = `replies/${circleId}/${id}.wav`;
  const { error: upError } = await supabase.storage.from('notes').upload(path, wav, { contentType: 'audio/wav' });
  if (upError) throw upError;
  const { error } = await supabase.rpc('reply_to_note', { p_note_id: noteId, p_audio_path: path, p_duration_ms: durationMs });
  if (error) throw error;
}

export async function removeReply(noteId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_reply', { p_note_id: noteId });
  if (error) throw error;
}

// ----- How did it go? (#42) -----

export type PostRow = { id: string; session_id: string; photo_path: string | null; line: string | null; created_at: string };

export async function listPosts(circleId: string): Promise<PostRow[]> {
  const { data, error } = await supabase.from('posts').select('id, session_id, photo_path, line, created_at').eq('circle_id', circleId).order('created_at');
  if (error) throw error;
  return data as PostRow[];
}

/** A photo already shrunk in the phone (photo.ts), into the circle's private folder. Returns its path. */
export async function uploadPhoto(circleId: string, photo: Blob): Promise<string> {
  const path = `${circleId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from('photos').upload(path, photo, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}

/** Post how it went: a photo, a line, or both. Returns the first names of who backed it. */
export async function postSession(sessionId: string, photoPath: string | null, line: string | null): Promise<string[]> {
  const { data, error } = await supabase.rpc('post_session', { p_session_id: sessionId, p_photo_path: photoPath ?? undefined, p_line: line ?? undefined });
  if (error) throw error;
  return (data as string[] | null) ?? [];
}

export async function sessionBackers(sessionId: string): Promise<string[]> {
  const { data, error } = await supabase.rpc('my_session_backers', { p_session_id: sessionId });
  if (error) throw error;
  return (data as string[] | null) ?? [];
}

export async function notToday(sessionId: string, on = true): Promise<void> {
  const { error } = await supabase.rpc('not_today', { p_session_id: sessionId, p_not_today: on });
  if (error) throw error;
}

export async function removePost(sessionId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_post', { p_session_id: sessionId });
  if (error) throw error;
}

/** A link to a post's photo that stops working after an hour. */
export async function photoUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('photos').createSignedUrl(path, 3600);
  if (error) return null;
  return data.signedUrl;
}
