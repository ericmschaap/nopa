// "How did it go?" (#42): after a session the athlete posts a photo, a line, or both, and the
// post names who backed the session. "Not today" is one tap and tells no one.
import { createElement, useEffect, useRef, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { notToday, photoUrl, postSession, removePost, sessionBackers, uploadPhoto, type PostRow } from '../lib/api';
import { backersLine } from '../lib/post';
import { shrinkPhoto } from '../lib/photo';
import type { PlanSession } from '../lib/plan';
import { Body, Button, Field, Oops } from './kit';
import { useTheme } from './theme';
import { radius } from './tokens';

const MAX_LINE = 280;

export function HowDidItGo(props: {
  circleId: string;
  athlete: string;
  session: PlanSession;
  post: PostRow | null;
  onChanged: () => Promise<void> | void;
}) {
  const t = useTheme();
  const { session, post } = props;
  const [writing, setWriting] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string } | null>(null);
  const [line, setLine] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [backers, setBackers] = useState<string[]>([]);
  const picker = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let live = true;
    if (post?.photo_path) void photoUrl(post.photo_path).then((u) => { if (live) setShown(u); });
    else setShown(null);
    if (post) sessionBackers(session.id).then((b) => { if (live) setBackers(b); }).catch(() => undefined);
    return () => { live = false; };
  }, [post?.id, post?.photo_path, session.id]);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.preview); }, [photo]);

  async function act(work: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try { await work(); } catch { setError("That couldn't be saved. Check your connection and try again."); } finally { setBusy(false); }
  }

  async function picked(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const blob = await shrinkPhoto(file);
      setPhoto({ blob, preview: URL.createObjectURL(blob) });
    } catch {
      setError("That photo couldn't be opened. Try another one.");
    }
  }

  const send = () => act(async () => {
    const path = photo ? await uploadPhoto(props.circleId, photo.blob) : null;
    await postSession(session.id, path, line.trim() || null);
    setWriting(false);
    setPhoto(null);
    setLine('');
    await props.onChanged();
  });

  if (post) {
    const who = backersLine(backers, props.athlete);
    return (
      <View testID="post" style={{ gap: 10 }}>
        {shown ? <Image testID="post-photo" source={{ uri: shown }} accessibilityLabel="Your photo from this session"
          style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.card, backgroundColor: t.soft }} resizeMode="cover" /> : null}
        {post.line ? <Body testID="post-line">{post.line}</Body> : null}
        {who ? <Body soft testID="post-backers">{who}</Body> : null}
        <Button label="take this post down" kind="text" disabled={busy} onPress={() => act(async () => { await removePost(session.id); await props.onChanged(); })} />
        {error ? <Oops>{error}</Oops> : null}
      </View>
    );
  }

  if (session.not_today_at && !writing) {
    return (
      <View testID="not-today-set" style={{ gap: 6 }}>
        <Body soft>Not today. That's fine, the next one is still yours.</Body>
        <Button label="I did it after all" kind="text" disabled={busy} onPress={() => setWriting(true)} />
        {error ? <Oops>{error}</Oops> : null}
      </View>
    );
  }

  if (!writing) {
    return (
      <View style={{ gap: 4 }}>
        <Button testID="how-did-it-go" label="How did it go?" kind="main" onPress={() => setWriting(true)} />
        <Button testID="not-today" label="not today" kind="text" disabled={busy}
          onPress={() => act(async () => { await notToday(session.id, true); await props.onChanged(); })} />
        {error ? <Oops>{error}</Oops> : null}
      </View>
    );
  }

  return (
    <View testID="post-composer" style={{ gap: 10 }}>
      {Platform.OS === 'web' ? createElement('input', {
        ref: picker, type: 'file', accept: 'image/*', capture: 'environment', 'data-testid': 'photo-input',
        style: { display: 'none' },
        onChange: (e: { target: HTMLInputElement }) => { void picked(e.target.files?.[0]); e.target.value = ''; },
      }) : null}
      {photo ? <Image testID="photo-preview" source={{ uri: photo.preview }} accessibilityLabel="The photo you picked"
        style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.card, backgroundColor: t.soft }} resizeMode="cover" /> : null}
      {Platform.OS === 'web' ? (
        <Button testID="add-photo" label={photo ? 'Another photo' : 'Add a photo'} onPress={() => picker.current?.click()} />
      ) : null}
      {photo ? <Button label="no photo" kind="text" onPress={() => setPhoto(null)} /> : null}
      <Field testID="post-line-input" label={`A line, if you like (up to ${MAX_LINE} characters)`} value={line} maxLength={MAX_LINE} multiline
        onChangeText={setLine} />
      <Body soft>For now only you see your posts. Soon your circle will, with the names of who was with you.</Body>
      <Button testID="post-send" label="Post" kind="main" disabled={busy || (!photo && !line.trim())} onPress={send} />
      <Button label="never mind" kind="text" onPress={() => { setWriting(false); setPhoto(null); setLine(''); }} />
      {error ? <Oops>{error}</Oops> : null}
    </View>
  );
}
