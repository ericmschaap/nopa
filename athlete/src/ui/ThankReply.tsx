import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { removeReply, replyWithText, replyWithVoice, thankNote, type NoteRow, type ReplyRow } from '../lib/api';
import { canRecord, startRecording, type Recording } from '../lib/recordWav';
import { Body, Button, Oops } from './kit';
import { fonts, useTheme } from './theme';
import { radius } from './tokens';

const MAX_REPLY_SECONDS = 20;
const MAX_REPLY_CHARS = 500;

/**
 * Under an opened message: a heart back, and one reply (a few words or up to 20 s of voice).
 * Only the person who sent the message sees it, on their link, and in their email if they asked.
 * Optional, never counted.
 */
export function ThankReply(props: { circleId: string; note: NoteRow; reply: ReplyRow | null; onChanged: () => void }) {
  const t = useTheme();
  const { note } = props;
  const [thanked, setThanked] = useState(!!note.thanked_at);
  const [reply, setReply] = useState<ReplyRow | null>(props.reply);
  const [mode, setMode] = useState<'closed' | 'write' | 'record'>('closed');
  const [text, setText] = useState('');
  const [rec, setRec] = useState<Recording | null>(null);
  const [voice, setVoice] = useState<{ wav: Blob; durationMs: number; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const first = note.sender_name;

  useEffect(() => setReply(props.reply), [props.reply]);
  useEffect(() => () => { rec?.stop(); if (voice) URL.revokeObjectURL(voice.url); }, [rec, voice]);

  async function toggleHeart() {
    const next = !thanked;
    setThanked(next);
    try { await thankNote(note.id, next); } catch { setThanked(!next); setError("That didn't go through. Try again."); }
  }
  async function send(work: () => Promise<void>, shown: ReplyRow | null) {
    setBusy(true); setError(null);
    try {
      await work();
      setReply(shown); setMode('closed'); setText(''); setVoice(null);
      props.onChanged();
    } catch {
      setError("Your reply didn't go through. Check your connection and try again.");
    } finally { setBusy(false); }
  }
  async function record() {
    if (rec) { rec.stop(); return; }
    setError(null);
    try {
      const r = await startRecording(MAX_REPLY_SECONDS);
      setRec(r);
      const done = await r.done;
      setVoice({ ...done, url: URL.createObjectURL(done.wav) });
    } catch {
      setError("We couldn't record that. Allow the microphone for Korda in your browser and try again.");
    } finally { setRec(null); }
  }

  const onCard = { color: t.onCard };
  return (
    <View style={{ gap: 10 }} testID={`thank-${note.id}`}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: thanked }} accessibilityLabel={thanked ? `You thanked ${first}` : `Thank ${first}`}
          testID={`heart-${note.id}`} onPress={toggleHeart}
          style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 2, borderColor: thanked ? t.action : t.onCard,
            backgroundColor: thanked ? t.action : 'transparent', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: thanked ? t.onAction : t.onCard }}>{thanked ? '♥ Thanked' : `♥ Thank ${first}`}</Text>
        </Pressable>
        {!reply && mode === 'closed' ? <Button label="reply" kind="text" onCard onPress={() => setMode('write')} style={{ minHeight: 44, alignSelf: 'auto' }} /> : null}
      </View>

      {reply && mode === 'closed' ? (
        <View style={{ gap: 2 }} testID={`reply-${note.id}`}>
          <Body style={{ ...onCard, opacity: 0.8 }}>{reply.kind === 'text' ? `You replied: “${reply.body}”` : 'You replied with a voice message.'}</Body>
          <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'center' }}>
            <Button label="change reply" kind="text" onCard onPress={() => setMode('write')} style={{ minHeight: 32 }} />
            <Button label="remove reply" kind="text" onCard disabled={busy}
              onPress={() => send(() => removeReply(note.id), null)} style={{ minHeight: 32 }} />
          </View>
        </View>
      ) : null}

      {mode === 'write' ? (
        <View style={{ gap: 8 }}>
          <TextInput accessibilityLabel={`Reply to ${first}`} testID={`reply-input-${note.id}`} multiline maxLength={MAX_REPLY_CHARS} value={text} onChangeText={setText}
            placeholder={`A few words back to ${first}`} placeholderTextColor={t.onCard}
            style={{ fontFamily: fonts.text, fontSize: 17, color: t.onCard, borderWidth: 2, borderColor: t.onCard, borderRadius: radius.field, padding: 12, minHeight: 80 }} />
          <Button label={busy ? 'Sending…' : 'Send reply'} kind="main" disabled={busy || !text.trim()}
            onPress={() => send(() => replyWithText(note.id, text.trim()), { note_id: note.id, kind: 'text', body: text.trim(), audio_path: null, duration_ms: null })} />
          <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'center' }}>
            {canRecord() ? <Button label="say it instead" kind="text" onCard onPress={() => setMode('record')} style={{ minHeight: 32 }} /> : null}
            <Button label="never mind" kind="text" onCard onPress={() => setMode('closed')} style={{ minHeight: 32 }} />
          </View>
        </View>
      ) : null}

      {mode === 'record' ? (
        <View style={{ gap: 8 }}>
          {voice ? (
            <>
              <audio ref={audio} controls src={voice.url} style={{ width: '100%' }} />
              <Button label={busy ? 'Sending…' : 'Send voice reply'} kind="main" disabled={busy}
                onPress={() => send(() => replyWithVoice(props.circleId, note.id, voice.wav, voice.durationMs),
                  { note_id: note.id, kind: 'voice', body: null, audio_path: '', duration_ms: voice.durationMs })} />
              <Button label="record again" kind="text" onCard onPress={() => { audio.current?.pause(); setVoice(null); }} style={{ minHeight: 32 }} />
            </>
          ) : (
            <>
              <Button label={rec ? 'Stop' : 'Record'} kind="main" onPress={record} />
              <Body style={{ ...onCard, opacity: 0.8, textAlign: 'center' }}>Up to {MAX_REPLY_SECONDS} seconds.</Body>
            </>
          )}
          <Button label="write instead" kind="text" onCard onPress={() => { rec?.stop(); setVoice(null); setMode('write'); }} style={{ minHeight: 32 }} />
        </View>
      ) : null}
      {error ? <Oops>{error}</Oops> : null}
    </View>
  );
}
