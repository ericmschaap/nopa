import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Share, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  deleteCircle, hideNote, letBackIn, listNotes, listPosts, type PostRow, prepareDay, type PushPrefs, listRemovedSenders, listReplies, listSessions, newShareToken, removeNote,
  releaseNote, removeSender, removeSession, setCircleWords, type NoteRow, type RemovedSender, type ReplyRow,
} from '../lib/api';
import { config } from '../lib/config';
import { daysUntil, formatDate, ownLink, shareLink, type Circle } from '../lib/circle';
import { circleLine, circlePeople } from '../lib/avatar';
import { heardOutbox } from '../lib/heard';
import {
  cameBack, closedFor, dayLabel, howLong, isoDay, openedOn, openNow, waitingLine, type Kind, type PlanSession,
} from '../lib/plan';
import { nudgeState, pushPrefs, savePushPrefs, turnNudgeOff, turnNudgeOn, type NudgeState } from '../lib/push';
import { trailSteps } from '../lib/trail';
import { SPORTS, sessionName, withArticle, wordsFor, type Sport } from '../lib/words';
import { Body, Button, Field, Moment, Oops, Panel, Row, Rule, Title } from '../ui/kit';
import { CircleRow } from '../ui/Avatar';
import { Held, KeptOut } from '../ui/KeptOut';
import { HowDidItGo } from '../ui/HowDidItGo';
import { Messages } from '../ui/Messages';
import { Trail } from '../ui/Trail';
import { fonts, useTheme } from '../ui/theme';
import { radius } from '../ui/tokens';

/** This app's own address, for "your own link". */
function appUrl(): string {
  if (config.appUrl) return config.appUrl;
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}${window.location.pathname}`;
  return '';
}

/** The feedback page on the website (013), next to the sender page. */
function feedbackUrl(): string {
  if (config.feedbackUrl) return config.feedbackUrl;
  try { return new URL('../feedback/?from=athlete', config.supporterUrl.replace(/\/?$/, '/')).toString(); } catch { return ''; }
}

export function CircleScreen(props: {
  circle: Circle;
  /** Show a way back to the list (there is more than one goal). */
  onBack: (() => void) | null;
  onWeek: () => void;
  onImport: () => void;
  onChanged: (circle: Circle) => void;
  onDeleted: () => void;
}) {
  const t = useTheme();
  const { circle } = props;
  const today = isoDay();
  const link = shareLink(config.supporterUrl, circle.share_token);
  const days = daysUntil(circle.finish_date);

  const [sessions, setSessions] = useState<PlanSession[] | null>(null);
  const [allNotes, setNotes] = useState<NoteRow[]>([]);
  const [removed, setRemoved] = useState<RemovedSender[]>([]);
  const [replies, setReplies] = useState<Record<string, ReplyRow>>({});
  const [posts, setPosts] = useState<PostRow[]>([]);
  // Hidden and held messages are left out of Today, the calendar and the counts.
  const notes = allNotes.filter((n) => !n.hidden_at && !n.held_reason);
  const hidden = allNotes.filter((n) => n.hidden_at);
  const held = allNotes.filter((n) => n.held_reason && !n.hidden_at);
  const [selected, setSelected] = useState<string>(today);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [nudge, setNudge] = useState<NudgeState>('unsupported');
  const [ask, setAsk] = useState<'delete' | 'new-link' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editWords, setEditWords] = useState<{ sport: Sport; light: string; hard: string; big: string; showTitles: boolean } | null>(null);

  const refresh = useCallback(async () => {
    setLoadError(false);
    try {
      await heardOutbox.flush();
      await prepareDay(circle.id, today).catch(() => undefined);   // gives out today's "any training day" messages (#40)
      const pending = await heardOutbox.pendingIds();
      const [plan, list, out, made] = await Promise.all([
        listSessions(circle.id), listNotes(circle.id), listRemovedSenders(circle.id), listPosts(circle.id),
      ]);
      setPosts(made);
      // Opened on this phone but not yet on the server: already treated as opened.
      setNotes(list.map((n) => (n.heard_at === null && pending.includes(n.id) ? { ...n, heard_at: new Date().toISOString() } : n)));
      setSessions(plan);
      setRemoved(out);
      const back = await listReplies(list.filter((n) => n.heard_at).map((n) => n.id)).catch(() => []);
      setReplies(Object.fromEntries(back.map((r) => [r.note_id, r])));
    } catch {
      setLoadError(true);
    }
  }, [circle.id, today]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { nudgeState().then(setNudge).catch(() => setNudge('unsupported')); }, []);
  const [prefs, setPrefs] = useState<PushPrefs | null>(null);
  useEffect(() => { if (nudge === 'on') pushPrefs().then(setPrefs).catch(() => setPrefs(null)); else setPrefs(null); }, [nudge]);

  if (loadError) {
    return (
      <View style={{ gap: 20 }}>
        <Title>{circle.name}</Title>
        <Body soft>We couldn't open your calendar just now.</Body>
        <Button label="Try again" onPress={refresh} />
      </View>
    );
  }
  if (sessions === null) return <ActivityIndicator accessibilityLabel="Loading" color={t.ink} style={{ marginTop: 80 }} />;

  const todaySession = sessions.find((s) => s.day === today) ?? null;
  const waitingNow = openNow(sessions, notes, today);
  const openedToday = openedOn(notes, today);
  const backToday = cameBack(notes, today);
  const session = sessions.find((s) => s.day === selected) ?? null;
  const words = wordsFor(circle.sport, circle.session_words);
  const named = (kind: Kind) => withArticle(sessionName(words, kind));
  const steps = trailSteps(sessions, today);
  const postFor = (s: PlanSession) => posts.find((p) => p.session_id === s.id) ?? null;

  function opened(n: NoteRow) {
    const at = new Date();
    setNotes((all) => all.map((x) => (x.id === n.id ? { ...x, heard_at: at.toISOString() } : x)));
    // Saved on the phone first, then sent; a mark made with no signal goes out later.
    void heardOutbox.add(n.id, at).then(() => heardOutbox.flush());
  }
  async function remove(n: NoteRow) {
    await removeNote(n.id);
    setNotes((all) => all.filter((x) => x.id !== n.id));
  }
  async function hide(n: NoteRow, hidden = true) {
    await hideNote(n.id, hidden);
    const at = hidden ? new Date().toISOString() : null;
    setNotes((all) => all.map((x) => (x.id === n.id ? { ...x, hidden_at: at } : x)));
  }
  async function removeWhoSent(n: NoteRow) {
    const went = await removeSender(n.id);
    if (went === 0) setNotice(`That message went. It was sent before Nopa could tell senders apart, so to keep ${n.sender_name} out, make a new link below.`);
    await refresh();
  }
  async function act(work: () => Promise<void>, message: string) {
    setError(null);
    setBusy(true);
    try { await work(); } catch { setError(message); } finally { setBusy(false); }
  }
  const saveError = "That couldn't be saved. Check your connection and try again.";
  const takeOff = () => act(async () => { await removeSession(session!.id); await refresh(); }, saveError);

  async function copy(what: string, value: string) {
    await Clipboard.setStringAsync(value);
    setCopied(what);
    setTimeout(() => setCopied(null), 2500);
  }
  async function share() {
    if (Platform.OS === 'web') return copy('share', link);
    await Share.share({ message: `I'm working towards ${circle.name}. Pick one of my training days and leave me a few words or a voice message. I'll open it that morning: ${link}` });
  }
  const toggleNudge = () => act(async () => setNudge(await (nudge === 'on' ? turnNudgeOff() : turnNudgeOn())), "The training-day message couldn't be set up. Try again.");
  const changePrefs = (next: PushPrefs) => act(async () => { await savePushPrefs(next); setPrefs(next); }, saveError);
  const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;

  // ----- today -----
  const todayTitle = todaySession ? `Today, ${named(todaySession.kind)}${todaySession.title && circle.show_titles ? `: ${todaySession.title}` : ''}` : 'Today';
  const todayLine = waitingNow.length > 0
    ? waitingLine(waitingNow.length)
    : openedToday.length > 0 ? 'You have opened everything that came in. Here it is again.'
      : backToday.length > 0 ? 'Something you loved, back for today.'
        : todaySession ? 'Messages people leave for today show up here.' : 'A rest day.';

  return (
    <View style={{ gap: 28 }}>
      {props.onBack ? <Button label="all your goals" kind="text" onPress={props.onBack} style={{ alignSelf: 'flex-start', marginBottom: -16 }} /> : null}
      <View style={{ gap: 6 }}>
        <Title>{circle.name}</Title>
        <Body soft>{formatDate(circle.finish_date)}{days > 0 ? ` · ${days} ${days === 1 ? 'day' : 'days'} to go` : days === 0 ? ' · today' : ''}</Body>
      </View>

      <View testID="today" style={{ gap: 12 }}>
        <Moment>{todayTitle}</Moment>
        <Body soft testID="waiting">{todayLine}</Body>
        <Held held={held} busy={busy}
          onShow={(n) => act(async () => { await releaseNote(n.id); await refresh(); }, saveError)}
          onRemove={(n) => act(() => remove(n), saveError)}
          onRemoveSender={(n) => act(() => removeWhoSent(n), saveError)} />
        <Messages notes={[...waitingNow, ...openedToday, ...backToday]} circleId={circle.id} replies={replies} onReplied={refresh} onOpened={opened} onRemove={remove}
          onHide={hide} onRemoveSender={removeWhoSent} />
        {todaySession ? <HowDidItGo circleId={circle.id} athlete={circle.athlete_name} session={todaySession} post={postFor(todaySession)} onChanged={refresh} /> : null}
      </View>

      <Trail steps={steps} words={words} today={today} selected={selected} onPick={(day) => { setError(null); setSelected(day); }} />

      {selected !== today ? (
        <>
          <Rule />
          <View testID="day-detail" style={{ gap: 12, marginTop: -10 }}>
            <Moment>{dayLabel(selected, today)}{session ? `, ${named(session.kind)}` : ''}</Moment>
            {session && selected > today ? (
              <>
                {session.title ? <Body>{session.title}</Body> : null}
                <Body soft>{howLong(session.minutes)}. {closedFor(sessions, notes, selected) === 0
                  ? 'No one has left a message for this day yet.'
                  : `${waitingLine(closedFor(sessions, notes, selected))} It opens that morning.`}</Body>
                <Button label="take this day off" kind="text" disabled={busy} onPress={takeOff} />
              </>
            ) : null}
            {selected < today ? (
              openedOn(notes, selected).length > 0
                ? <Messages notes={openedOn(notes, selected)} circleId={circle.id} replies={replies} onReplied={refresh} onOpened={opened} onRemove={remove}
                    onHide={hide} onRemoveSender={removeWhoSent} />
                : <Body soft>A day gone by.</Body>
            ) : null}
            {session && selected < today ? (
              <HowDidItGo key={session.id} circleId={circle.id} athlete={circle.athlete_name} session={session} post={postFor(session)} onChanged={refresh} />
            ) : null}
            <Button label="back to today" kind="text" onPress={() => setSelected(today)} />
          </View>
        </>
      ) : null}
      {error ? <Oops>{error}</Oops> : null}
      {notice ? <Body soft testID="notice">{notice}</Body> : null}

      <Rule />
      <View style={{ gap: 10 }}>
        <Moment>Your circle</Moment>
        <CircleRow people={circlePeople(circle.athlete_name, notes)} />
        <Text testID="circle-names" style={{ fontFamily: fonts.medium, fontSize: 15, color: t.ink }}>{circleLine(circlePeople(circle.athlete_name, notes))}</Text>
        <Body soft>Send this link to the people close to you, in your group chat or one by one. They pick a training day and leave a few words or a voice message. No app, no account.</Body>
        <Button label={copied === 'share' ? 'Link copied' : 'Send your link'} kind="main" onPress={share} />
        <Text testID="share-link" selectable style={{ fontFamily: fonts.text, fontSize: 14, color: t.muted, textAlign: 'center' }}>{link}</Text>
        {ask === 'new-link' ? (
          <View style={{ gap: 6 }}>
            <Body soft>The old link stops working at once. Only people you send the new one to can leave messages.</Body>
            <Button label="Make a new link" disabled={busy} onPress={() => act(async () => {
              const token = await newShareToken(circle.id);
              setAsk(null);
              props.onChanged({ ...circle, share_token: token });
            }, saveError)} />
            <Button label="never mind" kind="text" onPress={() => setAsk(null)} />
          </View>
        ) : <Button label="link shared too widely? make a new one" kind="text" onPress={() => setAsk('new-link')} />}
      </View>

      <KeptOut hidden={hidden} removed={removed} busy={busy}
        onBringBack={(n) => act(() => hide(n, false), saveError)}
        onRemove={(n) => act(() => remove(n), saveError)}
        onLetBackIn={(r) => act(async () => { await letBackIn(r.id); setRemoved((all) => all.filter((x) => x.id !== r.id)); }, saveError)} />

      <Rule />
      <View testID="session-words" style={{ gap: 10 }}>
        <Moment>Your sessions</Moment>
        <Body soft>{`Your circle sees ${named('light')}, ${named('hard')} or ${named('big')}.`}</Body>
        {editWords ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {SPORTS.map((sp) => (
                <Button key={sp.id} label={sp.label} kind={editWords.sport === sp.id ? 'main' : undefined}
                  onPress={() => setEditWords({ ...editWords, sport: sp.id, ...wordsFor(sp.id) })} style={{ minHeight: 42, paddingHorizontal: 14 }} />
              ))}
            </View>
            <Field label="A light session" value={editWords.light} maxLength={30} onChangeText={(v) => setEditWords({ ...editWords, light: v })} />
            <Field label="A hard session" value={editWords.hard} maxLength={30} onChangeText={(v) => setEditWords({ ...editWords, hard: v })} />
            <Field label="A big session" value={editWords.big} maxLength={30} onChangeText={(v) => setEditWords({ ...editWords, big: v })} />
            <Button kind="text" label={editWords.showTitles ? 'Your circle sees the titles from your calendar. Hide them?' : 'Calendar titles are hidden from your circle. Show them?'}
              onPress={() => setEditWords({ ...editWords, showTitles: !editWords.showTitles })} />
            <Button label="Save" kind="main" disabled={busy} onPress={() => act(async () => {
              const { sport, light, hard, big, showTitles } = editWords;
              await setCircleWords(circle.id, sport, { light, hard, big }, showTitles);
              props.onChanged({ ...circle, sport, session_words: { light, hard, big }, show_titles: showTitles });
              setEditWords(null);
            }, saveError)} />
            <Button label="never mind" kind="text" onPress={() => setEditWords(null)} />
          </View>
        ) : (
          <Button label="change the sport or the words" kind="text"
            onPress={() => setEditWords({ sport: (circle.sport as Sport) ?? 'other', ...words, showTitles: circle.show_titles })} />
        )}
      </View>

      <Rule />
      <View style={{ gap: 10 }}>
        <Moment>Training-day message</Moment>
        {nudge === 'needs-home-screen' ? (
          <Body soft>On an iPhone, add Nopa to your home screen first (Share, then Add to Home Screen) and open it from there. Then you get one message on every training day, with who is with you.</Body>
        ) : nudge === 'unsupported' ? (
          <Body soft>This browser can't show a training-day message. Open your goal in Chrome, Edge, Firefox or Safari to turn it on.</Body>
        ) : nudge === 'blocked' ? (
          <Body soft>Notifications are blocked for Nopa in this browser's settings. Allow them there to get a message on training days.</Body>
        ) : (
          <>
            <Body soft>{nudge === 'on'
              ? `On. One message on every training day at ${hourLabel(prefs?.hour ?? 7)}, or 30 minutes before a session with a start time.`
              : 'Get one message on every training day, with who is with you. Never more than one a day.'}</Body>
            {nudge === 'on' && prefs ? (
              <View testID="push-prefs" style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Button label="earlier" kind="text" disabled={busy || prefs.hour <= 5} onPress={() => changePrefs({ ...prefs, hour: prefs.hour - 1 })} />
                  <Text testID="push-hour" style={{ fontFamily: fonts.medium, fontSize: 17, color: t.ink }}>{hourLabel(prefs.hour)}</Text>
                  <Button label="later" kind="text" disabled={busy || prefs.hour >= 20} onPress={() => changePrefs({ ...prefs, hour: prefs.hour + 1 })} />
                </View>
                <Button testID="names-only" kind="text"
                  label={prefs.namesOnly ? 'Lock screen: names only. Show the first words too?' : 'Lock screen shows the first words. Names only?'}
                  disabled={busy} onPress={() => changePrefs({ ...prefs, namesOnly: !prefs.namesOnly })} />
              </View>
            ) : null}
            <Button testID="nudge" label={nudge === 'on' ? 'Turn it off' : 'Turn it on'} disabled={busy} onPress={toggleNudge} />
          </>
        )}
      </View>

      <Rule />
      <View style={{ gap: 10 }}>
        <Moment>Your plan</Moment>
        <Panel testID="plan-panel">
          <Row first label="Set your usual week" sub="The days you usually train" onPress={props.onWeek} />
          <Row label="Bring in your plan from a calendar" sub="From a training app or a calendar file" onPress={props.onImport} />
          <Row label="Look for new messages" onPress={refresh} />
        </Panel>
      </View>

      <View style={{ gap: 10 }}>
        <Moment>Keep this goal</Moment>
        <Body soft>Nopa has no sign-up yet, so your goal lives in this browser. Your own link is the key to it: it opens the goal on a laptop or a new phone, or if this browser ever forgets it. Keep it somewhere safe and don't share it.</Body>
        <Panel testID="keep-panel">
          <Row first label="Copy your own link" done={copied === 'own' ? 'Copied' : undefined} onPress={() => copy('own', ownLink(appUrl(), circle.owner_token))} />
          {ask === 'delete' ? (
            <View style={{ gap: 8, paddingVertical: 14, borderTopWidth: 2, borderTopColor: t.line }}>
              <Body soft>This deletes {circle.name}, its calendar and every message in it, for good. Your links stop working.</Body>
              <Button label="Delete this goal" danger kind="main" disabled={busy} onPress={() => act(async () => { await deleteCircle(circle.id); props.onDeleted(); }, saveError)} />
              <Button label="keep it" kind="text" onPress={() => setAsk(null)} />
            </View>
          ) : <Row label="Delete this goal" sub="It and every message, for good" danger onPress={() => setAsk('delete')} />}
        </Panel>
      </View>

      {feedbackUrl() ? (
        <View testID="feedback-card" style={{ backgroundColor: t.card, borderRadius: radius.card, padding: 22, gap: 12 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 29, letterSpacing: -0.6, color: t.onCard }}>Help shape Nopa</Text>
          <Body style={{ color: t.onCard, opacity: 0.85 }}>Nopa is new and small. Tell us what you'd change, or which ideas on the list you'd use.</Body>
          <Button label="Tell us what you think" kind="main" onPress={() => void Linking.openURL(feedbackUrl())} />
        </View>
      ) : null}
    </View>
  );
}
