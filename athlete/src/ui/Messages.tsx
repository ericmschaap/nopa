import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { NoteRow, ReplyRow } from '../lib/api';
import { Avatar } from './Avatar';
import { ThankReply } from './ThankReply';
import { playClip, type Clip } from '../lib/clip';
import { Button, Moment, Oops } from './kit';
import { fonts, useTheme } from './theme';

const mmss = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/**
 * Messages one under the other: who, and their words. The athlete got here by tapping Read, so
 * written ones are open (and count as opened for the sender); a voice one plays on tap.
 */
export function Messages(props: {
  notes: NoteRow[];
  circleId: string;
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
  const [playing, setPlaying] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const clip = useRef<Clip | null>(null);
  const queue = useRef<NoteRow[]>([]);
  const told = useRef<Set<string>>(new Set());

  useEffect(() => () => clip.current?.stop(), []);
  useEffect(() => {
    for (const n of props.notes) {
      if (n.kind !== 'text' || n.heard_at || told.current.has(n.id)) continue;
      told.current.add(n.id);
      props.onOpened(n);
    }
  }, [props.notes]);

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

  const voices = props.notes.filter((n) => n.kind === 'voice');
  return (
    <View style={{ gap: 28 }}>
      {voices.length > 1 ? (
        <Button label={playing ? 'Stop' : `Play all ${voices.length} voice messages`} onPress={() => (playing ? stop() : play(voices[0], voices.slice(1)))} />
      ) : null}
      {props.notes.map((n) => (
        <View key={n.id} testID={`card-${n.id}`} style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={n.sender_name} size={44} />
            <Text style={{ flex: 1, fontFamily: fonts.strong, fontSize: 17, color: t.ink }}>
              {n.sender_name}{n.kind === 'voice' ? ` · ${mmss(n.duration_ms ?? 0)}` : ''}
            </Text>
          </View>
          {n.kind === 'text' ? (
            <Text testID={`body-${n.id}`} style={{ fontFamily: fonts.strong, fontSize: 24, lineHeight: 32, letterSpacing: -0.3, color: t.ink }}>{n.body}</Text>
          ) : (
            <Button label={playing === n.id ? 'Stop' : n.heard_at ? 'Play again' : 'Play'} kind={n.heard_at ? 'plain' : 'main'}
              onPress={() => (playing === n.id ? stop() : play(n))} />
          )}
          {n.heard_at ? (
            <ThankReply circleId={props.circleId} note={n} reply={props.replies[n.id] ?? null} onChanged={props.onReplied}
              more={confirm === n.id ? null : () => setConfirm(n.id)} />
          ) : confirm === n.id ? null : <Button label="hide or remove" kind="text" onPress={() => setConfirm(n.id)} style={{ alignSelf: 'flex-start' }} />}
          {confirm === n.id ? (
            <View testID={`choices-${n.id}`}>
              <Moment>Not for you right now?</Moment>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 }}>
                <Button label="hide it" kind="text" onPress={() => choose(n, props.onHide)} />
                <Button label="remove it" kind="text" onPress={() => choose(n, props.onRemove)} />
                <Button label={`remove ${n.sender_name} from your circle`} kind="text" onPress={() => choose(n, props.onRemoveSender)} />
                <Button label="keep it" kind="text" onPress={() => setConfirm(null)} />
              </View>
            </View>
          ) : null}
        </View>
      ))}
      {error ? <Oops>{error}</Oops> : null}
    </View>
  );
}
