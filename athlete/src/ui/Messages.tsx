import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { NoteRow, ReplyRow } from '../lib/api';
import { ThankReply } from './ThankReply';
import { playClip, type Clip } from '../lib/clip';
import { Body, Button, Oops } from './kit';
import { fonts, useTheme } from './theme';
import { radius } from './tokens';

/** The sticker on a card: the sender's first letter. */
const initial = (name: string) => (name.trim()[0] ?? '·').toUpperCase();
const mmss = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/**
 * Messages as plum cards with the sender's initial on a lime sticker. A written one opens on tap, a voice one plays on tap. Opening either
 * counts as opened (for the sender and for the streak).
 */
export function Messages(props: {
  notes: NoteRow[];
  cornerId: string;
  /** The athlete's replies, by message id. */
  replies: Record<string, ReplyRow>;
  onReplied: () => void;
  onOpened: (note: NoteRow) => void;
  onRemove: (note: NoteRow) => Promise<void>;
  /** Hide it: out of Today, kept under "Hidden" to bring back. */
  onHide: (note: NoteRow) => Promise<void>;
  /** Remove the sender: everything they sent goes and they can't send again. */
  onRemoveSender: (note: NoteRow) => Promise<void>;
}) {
  const t = useTheme();
  const [read, setRead] = useState<Set<string>>(new Set());
  const [playing, setPlaying] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const clip = useRef<Clip | null>(null);
  const queue = useRef<NoteRow[]>([]);

  useEffect(() => () => clip.current?.stop(), []);

  async function play(n: NoteRow, rest: NoteRow[] = []) {
    clip.current?.stop();
    queue.current = rest;
    setError(null);
    setPlaying(n.id);
    try {
      const c = await playClip(n.audio_path!, n.duration_ms ?? 60_000);
      clip.current = c;
      if (!n.heard_at) props.onOpened(n);
      const result = await c.done;
      if (clip.current === c) clip.current = null;
      const next = queue.current.shift();
      if (result === 'finished' && next) return play(next, queue.current);
      if (result === 'failed') setError("That message didn't play. Check your connection and try again.");
    } catch {
      setError("That message didn't play. Check your connection and try again.");
    }
    setPlaying((p) => (p === n.id ? null : p));
  }
  function choose(n: NoteRow, action: (note: NoteRow) => Promise<void>) {
    setConfirm(null);
    if (playing === n.id) stop();
    void action(n).catch(() => setError("That didn't work. Check your connection and try again."));
  }
  function stop() { queue.current = []; clip.current?.stop(); setPlaying(null); }
  function open(n: NoteRow) {
    setRead((r) => new Set(r).add(n.id));
    if (!n.heard_at) props.onOpened(n);
  }

  const voices = props.notes.filter((n) => n.kind === 'voice');
  return (
    <View style={{ gap: 0 }}>
      {voices.length > 1 ? (
        <Button label={playing ? 'Stop' : `Play all ${voices.length} voice messages`} onPress={() => (playing ? stop() : play(voices[0], voices.slice(1)))}
          style={{ marginBottom: 14 }} />
      ) : null}
      {props.notes.map((n) => {
        const shown = n.kind === 'text' && (read.has(n.id) || !!n.heard_at);
        return (
          <View key={n.id} testID={`card-${n.id}`} style={{ backgroundColor: t.card, borderRadius: radius.card, padding: 16, marginBottom: 12, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.action, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.display, fontSize: 20, color: t.onAction }}>{initial(n.sender_name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.display, fontSize: 22, lineHeight: 26, letterSpacing: -0.4, color: t.onCard }}>{n.sender_name}</Text>
                <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: n.heard_at ? t.onCard : t.action, opacity: n.heard_at ? 0.7 : 1 }}>
                  {n.kind === 'voice' ? `voice · ${mmss(n.duration_ms ?? 0)}` : 'written'}{n.heard_at ? '' : ' · new'}
                </Text>
              </View>
            </View>
            {n.kind === 'text' ? (
              shown ? <Body testID={`body-${n.id}`} style={{ color: t.onCard }}>{n.body}</Body> : <Button label="Read" kind="main" onPress={() => open(n)} />
            ) : (
              <Button label={playing === n.id ? 'Stop' : n.heard_at ? 'Play again' : 'Play'} kind={n.heard_at ? 'plain' : 'main'} onCard
                onPress={() => (playing === n.id ? stop() : play(n))} />
            )}
            {n.heard_at ? <ThankReply cornerId={props.cornerId} note={n} reply={props.replies[n.id] ?? null} onChanged={props.onReplied} /> : null}
            {confirm === n.id ? (
              <View testID={`choices-${n.id}`} style={{ gap: 2, alignItems: 'center' }}>
                <Body style={{ color: t.onCard }}>Not for you right now?</Body>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, justifyContent: 'center' }}>
                  <Button label="hide it" kind="text" onCard onPress={() => choose(n, props.onHide)} />
                  <Button label="remove it" kind="text" onCard onPress={() => choose(n, props.onRemove)} />
                  <Button label={`remove ${n.sender_name} from your circle`} kind="text" onCard onPress={() => choose(n, props.onRemoveSender)} />
                  <Button label="keep it" kind="text" onCard onPress={() => setConfirm(null)} />
                </View>
              </View>
            ) : (
              <Button label="hide or remove" kind="text" onCard onPress={() => setConfirm(n.id)} style={{ minHeight: 32 }} />
            )}
          </View>
        );
      })}
      {error ? <Oops>{error}</Oops> : null}
    </View>
  );
}
