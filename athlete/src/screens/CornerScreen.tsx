import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Share, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  deleteCorner, getCornerStreak, hideNote, letBackIn, listNotes, listRemovedSenders, listReplies, listSessions, newShareToken, removeNote,
  releaseNote, removeSender, removeSession, setSession, type NoteRow, type RemovedSender, type ReplyRow,
} from '../lib/api';
import { config } from '../lib/config';
import { daysUntil, formatDate, ownLink, shareLink, type Corner } from '../lib/corner';
import { heardOutbox } from '../lib/heard';
import {
  closedFor, dayLabel, dotsByDay, howLong, isoDay, KINDS, KIND_TITLE, openedOn, openNow, USUAL_MINUTES, waitingLine,
  type Kind, type PlanSession,
} from '../lib/plan';
import { nudgeState, turnNudgeOff, turnNudgeOn, type NudgeState } from '../lib/push';
import type { Streak } from '../lib/streak';
import { Calendar, type CalendarDay } from '../ui/Calendar';
import { Body, Button, Moment, Oops, Rule, Title } from '../ui/kit';
import { Held, KeptOut } from '../ui/KeptOut';
import { Messages } from '../ui/Messages';
import { Together } from '../ui/Together';
import { fonts, useTheme } from '../ui/theme';

const FULL_DAY = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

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

export function CornerScreen(props: {
  corner: Corner;
  /** Show a way back to the list (there is more than one goal). */
  onBack: (() => void) | null;
  onWeek: () => void;
  onChanged: (corner: Corner) => void;
  onDeleted: () => void;
}) {
  const t = useTheme();
  const { corner } = props;
  const today = isoDay();
  const link = shareLink(config.supporterUrl, corner.share_token);
  const days = daysUntil(corner.finish_date);

  const [sessions, setSessions] = useState<PlanSession[] | null>(null);
  const [allNotes, setNotes] = useState<NoteRow[]>([]);
  const [removed, setRemoved] = useState<RemovedSender[]>([]);
  const [replies, setReplies] = useState<Record<string, ReplyRow>>({});
  // Hidden and held messages are left out of Today, the calendar and the counts.
  const notes = allNotes.filter((n) => !n.hidden_at && !n.held_reason);
  const hidden = allNotes.filter((n) => n.hidden_at);
  const held = allNotes.filter((n) => n.held_reason && !n.hidden_at);
  const [streak, setStreak] = useState<Streak | null>(null);
  const [selected, setSelected] = useState<string>(today);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [nudge, setNudge] = useState<NudgeState>('unsupported');
  const [ask, setAsk] = useState<'delete' | 'new-link' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoadError(false);
    try {
      await heardOutbox.flush();
      const pending = await heardOutbox.pendingIds();
      const [plan, list, shared, out] = await Promise.all([
        listSessions(corner.id), listNotes(corner.id), getCornerStreak(corner.id), listRemovedSenders(corner.id),
      ]);
      // Opened on this phone but not yet on the server: already treated as opened.
      setNotes(list.map((n) => (n.heard_at === null && pending.includes(n.id) ? { ...n, heard_at: new Date().toISOString() } : n)));
      setSessions(plan);
      setStreak(shared);
      setRemoved(out);
      const back = await listReplies(list.filter((n) => n.heard_at).map((n) => n.id)).catch(() => []);
      setReplies(Object.fromEntries(back.map((r) => [r.note_id, r])));
    } catch {
      setLoadError(true);
    }
  }, [corner.id]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { nudgeState().then(setNudge).catch(() => setNudge('unsupported')); }, []);

  if (loadError) {
    return (
      <View style={{ gap: 20 }}>
        <Title>{corner.name}</Title>
        <Body soft>We couldn't open your calendar just now.</Body>
        <Button label="Try again" onPress={refresh} />
      </View>
    );
  }
  if (sessions === null || streak === null) return <ActivityIndicator accessibilityLabel="Loading" color={t.ink} style={{ marginTop: 80 }} />;

  const todaySession = sessions.find((s) => s.day === today) ?? null;
  const waitingNow = openNow(sessions, notes, today);
  const openedToday = openedOn(notes, today);
  const session = sessions.find((s) => s.day === selected) ?? null;
  const dots = dotsByDay(sessions, notes, today);
  const calendar: Record<string, CalendarDay> = {};
  for (const s of sessions) calendar[s.day] = { planned: true, label: '' };
  for (const day of Object.keys(dots)) calendar[day] = { planned: calendar[day]?.planned ?? false, label: '' };
  for (const day of Object.keys(calendar)) {
    const s = sessions.find((x) => x.day === day), d = dots[day];
    calendar[day].dots = d;
    calendar[day].label = `${FULL_DAY(day)}${s ? `, ${KIND_TITLE[s.kind]}` : ''}${d?.waiting ? `, ${d.waiting} waiting` : s && day >= today ? ', no one yet' : ''}`;
  }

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
  const add = (kind: Kind) => act(async () => { await setSession(corner.id, selected, kind, USUAL_MINUTES[kind]); await refresh(); }, saveError);
  const takeOff = () => act(async () => { await removeSession(session!.id); await refresh(); }, saveError);

  async function copy(what: string, value: string) {
    await Clipboard.setStringAsync(value);
    setCopied(what);
    setTimeout(() => setCopied(null), 2500);
  }
  async function share() {
    if (Platform.OS === 'web') return copy('share', link);
    await Share.share({ message: `I'm working towards ${corner.name}. Pick one of my training days and leave me a few words or a voice message. I'll open it that morning: ${link}` });
  }
  const toggleNudge = () => act(async () => setNudge(await (nudge === 'on' ? turnNudgeOff() : turnNudgeOn())), "The morning message couldn't be set up. Try again.");

  // ----- today -----
  const todayTitle = todaySession ? `Today, ${KIND_TITLE[todaySession.kind]}` : 'Today';
  const todayLine = waitingNow.length > 0
    ? waitingLine(waitingNow.length)
    : openedToday.length > 0 ? 'You have opened everything that came in. Here it is again.'
      : todaySession ? 'Nothing yet today. Messages people leave for today show up here.' : 'A rest day. Nothing new is waiting.';

  return (
    <View style={{ gap: 28 }}>
      {props.onBack ? <Button label="all your goals" kind="text" onPress={props.onBack} style={{ alignSelf: 'flex-start', marginBottom: -16 }} /> : null}
      <View style={{ gap: 6 }}>
        <Title>{corner.name}</Title>
        <Body soft>{formatDate(corner.finish_date)}{days > 0 ? ` · ${days} ${days === 1 ? 'day' : 'days'} to go` : days === 0 ? ' · today' : ''}</Body>
      </View>

      <View testID="today" style={{ gap: 12 }}>
        <Moment>{todayTitle}</Moment>
        <Body soft testID="waiting">{todayLine}</Body>
        <Held held={held} busy={busy}
          onShow={(n) => act(async () => { await releaseNote(n.id); setNotes((all) => all.map((x) => (x.id === n.id ? { ...x, held_reason: null } : x))); }, saveError)}
          onRemove={(n) => act(() => remove(n), saveError)}
          onRemoveSender={(n) => act(() => removeWhoSent(n), saveError)} />
        <Messages notes={[...waitingNow, ...openedToday]} cornerId={corner.id} replies={replies} onReplied={refresh} onOpened={opened} onRemove={remove}
          onHide={hide} onRemoveSender={removeWhoSent} />
      </View>

      <Together streak={streak} />

      <Calendar today={today} selected={selected} days={calendar} lastDay={corner.finish_date} onPick={(day) => { setError(null); setSelected(day); }} />

      {selected !== today ? (
        <>
          <Rule />
          <View testID="day-detail" style={{ gap: 12, marginTop: -10 }}>
            <Moment>{dayLabel(selected, today)}{session ? `, ${KIND_TITLE[session.kind]}` : ''}</Moment>
            {session && selected > today ? (
              <>
                <Body soft>{howLong(session.minutes)}. {closedFor(sessions, notes, selected) === 0
                  ? 'No one has left a message for this day yet.'
                  : `${waitingLine(closedFor(sessions, notes, selected))} It opens that morning.`}</Body>
                <Button label="take this day off" kind="text" disabled={busy} onPress={takeOff} />
              </>
            ) : null}
            {selected < today ? (
              openedOn(notes, selected).length > 0
                ? <Messages notes={openedOn(notes, selected)} cornerId={corner.id} replies={replies} onReplied={refresh} onOpened={opened} onRemove={remove}
                    onHide={hide} onRemoveSender={removeWhoSent} />
                : <Body soft>A day gone by.</Body>
            ) : null}
            {!session && selected > today ? (
              <>
                <Body soft>Nothing planned. Add a session?</Body>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {KINDS.map((k) => <Button key={k} label={KIND_TITLE[k]} disabled={busy} onPress={() => add(k)} style={{ flex: 1, paddingHorizontal: 4, minHeight: 46 }} />)}
                </View>
              </>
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
        <Body soft>Send this link to the people close to you, in your group chat or one by one. They pick a training day and leave a few words or a voice message. No app, no account.</Body>
        <Button label={copied === 'share' ? 'Link copied' : 'Send your link'} kind="main" onPress={share} />
        <Text testID="share-link" selectable style={{ fontFamily: fonts.text, fontSize: 14, color: t.muted, textAlign: 'center' }}>{link}</Text>
        {ask === 'new-link' ? (
          <View style={{ gap: 6 }}>
            <Body soft>The old link stops working at once. Only people you send the new one to can leave messages.</Body>
            <Button label="Make a new link" disabled={busy} onPress={() => act(async () => {
              const token = await newShareToken(corner.id);
              setAsk(null);
              props.onChanged({ ...corner, share_token: token });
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
      <View style={{ gap: 10 }}>
        <Moment>Morning message</Moment>
        {nudge === 'needs-home-screen' ? (
          <Body soft>On an iPhone, add Nopa to your home screen first (Share, then Add to Home Screen) and open it from there. Then you can get a message on the morning of a training day when something is waiting.</Body>
        ) : nudge === 'unsupported' ? (
          <Body soft>This browser can't show a morning message. Open your goal in Chrome, Edge, Firefox or Safari to turn it on.</Body>
        ) : nudge === 'blocked' ? (
          <Body soft>Notifications are blocked for Nopa in this browser's settings. Allow them there to get a message on training-day mornings.</Body>
        ) : (
          <>
            <Body soft>{nudge === 'on'
              ? 'On. On the morning of a training day with messages waiting, you get one line, around 7.'
              : 'Get one line on the morning of a training day when messages are waiting, around 7.'}</Body>
            <Button testID="nudge" label={nudge === 'on' ? 'Turn it off' : 'Turn it on'} disabled={busy} onPress={toggleNudge} />
          </>
        )}
      </View>

      <Rule />
      <View style={{ gap: 10 }}>
        <Moment>Your own link</Moment>
        <Body soft>There is no account. This private link opens your goal on another phone or computer, or after you clear your browser. Keep it somewhere safe, and don't share it.</Body>
        <Button label={copied === 'own' ? 'Copied' : 'Copy your own link'} onPress={() => copy('own', ownLink(appUrl(), corner.owner_token))} />
      </View>

      <Rule />
      <View style={{ gap: 4 }}>
        <Button label="set your usual week" kind="text" onPress={props.onWeek} />
        <Button label="look for new messages" kind="text" onPress={refresh} />
        {feedbackUrl() ? <Button label="tell us what would make Nopa better" kind="text" onPress={() => void Linking.openURL(feedbackUrl())} /> : null}
        {ask === 'delete' ? (
          <View style={{ gap: 6, marginTop: 6 }}>
            <Body soft>This deletes {corner.name}, its calendar and every message in it, for good. Your link stops working.</Body>
            <Button label="Delete this goal" danger kind="main" disabled={busy} onPress={() => act(async () => { await deleteCorner(corner.id); props.onDeleted(); }, saveError)} />
            <Button label="keep it" kind="text" onPress={() => setAsk(null)} />
          </View>
        ) : <Button label="delete this goal" kind="text" onPress={() => setAsk('delete')} />}
      </View>
    </View>
  );
}
