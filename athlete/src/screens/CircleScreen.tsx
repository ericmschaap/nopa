import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, Share, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  deleteCircle, hideNote, letBackIn, listNotes, listPosts, type PostRow, prepareDay, type PushPrefs, listRemovedSenders, listReplies, listSessions, newShareToken, notToday, removeNote,
  releaseNote, removeSender, removeSession, setCircleWords, type NoteRow, type RemovedSender, type ReplyRow,
} from '../lib/api';
import { config } from '../lib/config';
import { daysUntil, formatDate, ownLink, shareLink, shortDate, type Circle } from '../lib/circle';
import { circleLine, circlePeople } from '../lib/avatar';
import { heardOutbox } from '../lib/heard';
import {
  cameBack, closedFor, dayLabel, howLong, isoDay, nextSession, openedOn, openNow, uniqueNames, waitingLine, withYouLine, type Kind, type PlanSession,
} from '../lib/plan';
import { nudgeState, pushPrefs, savePushPrefs, turnNudgeOff, turnNudgeOn, type NudgeState } from '../lib/push';
import { togetherLine, trailLine, trailShare, trailSteps } from '../lib/trail';
import { SPORTS, sessionName, withArticle, wordsFor, type Sport } from '../lib/words';
import { Body, Button, Choice, column, Field, Moment, Oops, Page, Row, Tabs, Title, useEdges } from '../ui/kit';
import { CircleRow } from '../ui/Avatar';
import { Held, KeptOut } from '../ui/KeptOut';
import { HowDidItGo } from '../ui/HowDidItGo';
import { Messages } from '../ui/Messages';
import { Arch, Place, sportOf } from '../ui/Place';
import { Trail } from '../ui/Trail';
import { fonts, OnField, useTheme, type FieldName } from '../ui/theme';
import { fields, places } from '../ui/tokens';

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

export type Tab = 'today' | 'trail' | 'circle' | 'more';
const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: 'Today' }, { id: 'trail', label: 'Trail' }, { id: 'circle', label: 'Circle' }, { id: 'more', label: 'More' },
];
/** Something opened on top of the tabs: a day's messages, or a session's post. */
type Over = { name: 'messages'; day: string } | { name: 'post'; sessionId: string } | null;

/** How far along the trail is: one quiet bar, no numbers. */
function Progress(props: { share: number; label: string }) {
  const t = useTheme();
  return (
    <View testID="progress" accessibilityRole="progressbar" accessibilityLabel={props.label} style={{ height: 6, borderRadius: 3, backgroundColor: t.line, overflow: 'hidden' }}>
      <View style={{ height: 6, borderRadius: 3, width: `${Math.max(2, Math.round(props.share * 100))}%`, backgroundColor: t.ink }} />
    </View>
  );
}

export function CircleScreen(props: {
  circle: Circle;
  /** Where to start: the circle, to send the link, right after making the goal. */
  start?: Tab;
  /** Came from the evening reminder (#55): open "How did it go?" for this day's session. */
  postDay?: string;
  /** Show a way back to the list (there is more than one goal). */
  onBack: (() => void) | null;
  onNew: () => void;
  onWeek: () => void;
  onImport: () => void;
  onChanged: (circle: Circle) => void;
  onDeleted: () => void;
}) {
  const { circle } = props;
  const [today, setToday] = useState(isoDay());
  const link = shareLink(config.supporterUrl, circle.share_token);
  const days = daysUntil(circle.finish_date);

  const [tab, setTab] = useState<Tab>(props.start ?? 'today');
  const [over, setOver] = useState<Over>(null);
  const [sessions, setSessions] = useState<PlanSession[] | null>(null);
  const [allNotes, setNotes] = useState<NoteRow[]>([]);
  const [removed, setRemoved] = useState<RemovedSender[]>([]);
  const [replies, setReplies] = useState<Record<string, ReplyRow>>({});
  const [posts, setPosts] = useState<PostRow[]>([]);
  // Hidden and held messages are left out of Today, the trail and the counts.
  const notes = allNotes.filter((n) => !n.hidden_at && !n.held_reason);
  const hidden = allNotes.filter((n) => n.hidden_at);
  const held = allNotes.filter((n) => n.held_reason && !n.hidden_at);
  const [selected, setSelected] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [nudge, setNudge] = useState<NudgeState>('unsupported');
  const [ask, setAsk] = useState<'delete' | 'new-link' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editWords, setEditWords] = useState<{ sport: Sport; light: string; hard: string; big: string; showTitles: boolean } | null>(null);
  const loaded = useRef(false);
  const postDay = useRef(props.postDay);

  const refresh = useCallback(async () => {
    setLoadError(false);
    try {
      const now = isoDay();   // the app may have been open since yesterday
      setToday(now);
      await heardOutbox.flush();
      await prepareDay(circle.id, now).catch(() => undefined);   // gives out today's "any training day" messages (#40)
      const pending = await heardOutbox.pendingIds();
      const [plan, list, out, made] = await Promise.all([
        listSessions(circle.id), listNotes(circle.id), listRemovedSenders(circle.id), listPosts(circle.id),
      ]);
      setPosts(made);
      // Opened on this phone but not yet on the server: already treated as opened.
      setNotes(list.map((n) => (n.heard_at === null && pending.includes(n.id) ? { ...n, heard_at: new Date().toISOString() } : n)));
      setSessions(plan);
      setRemoved(out);
      const asked = plan.find((s) => s.day === postDay.current);
      postDay.current = undefined;   // once: going back must not open it again
      if (asked) setOver({ name: 'post', sessionId: asked.id });
      loaded.current = true;
      const back = await listReplies(list.filter((n) => n.heard_at).map((n) => n.id)).catch(() => []);
      setReplies(Object.fromEntries(back.map((r) => [r.note_id, r])));
    } catch {
      if (!loaded.current) setLoadError(true);   // a later look that fails keeps what is already here
    }
  }, [circle.id]);
  useEffect(() => { void refresh(); }, [refresh]);
  // Coming back to the app looks for new messages; there is no button for it.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const look = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [refresh]);
  useEffect(() => { nudgeState().then(setNudge).catch(() => setNudge('unsupported')); }, []);
  const [prefs, setPrefs] = useState<PushPrefs | null>(null);
  useEffect(() => { if (nudge === 'on') pushPrefs().then(setPrefs).catch(() => setPrefs(null)); else setPrefs(null); }, [nudge]);

  if (loadError) {
    return (
      <Page field="sun">
        <Title>{circle.name}</Title>
        <Body>We couldn't open your goal just now.</Body>
        <Button label="Try again" kind="main" onPress={refresh} />
      </Page>
    );
  }
  if (sessions === null) return <Page field="sun"><ActivityIndicator accessibilityLabel="Loading" color={fields.sun.ink} style={{ marginTop: 80 }} /></Page>;

  const words = wordsFor(circle.sport, circle.session_words);
  const named = (kind: Kind) => withArticle(sessionName(words, kind));
  const steps = trailSteps(sessions, today);
  const postFor = (s: PlanSession) => posts.find((p) => p.session_id === s.id) ?? null;
  const go = (next: Tab) => { setError(null); setAsk(null); setEditWords(null); setTab(next); if (next === 'today') void refresh(); };
  const openOver = (next: Over) => { setError(null); setNotice(null); setOver(next); };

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
    if (went === 0) setNotice(`That message went. It was sent before Korda could tell senders apart, so to keep ${n.sender_name} out, make a new link under Circle.`);
    await refresh();
  }
  async function act(work: () => Promise<void>, message: string) {
    setError(null);
    setBusy(true);
    try { await work(); } catch { setError(message); } finally { setBusy(false); }
  }
  const saveError = "That couldn't be saved. Check your connection and try again.";

  async function copy(what: string, value: string) {
    await Clipboard.setStringAsync(value);
    setCopied(what);
    setTimeout(() => setCopied(null), 2500);
  }
  async function share() {
    if (Platform.OS === 'web') return copy('share', link);
    await Share.share({ message: `I'm working towards ${circle.name}. Pick one of my training days and leave me a few words. I'll read them on the day: ${link}` });
  }
  const toggleNudge = () => act(async () => setNudge(await (nudge === 'on' ? turnNudgeOff() : turnNudgeOn())), "The training-day message couldn't be set up. Try again.");
  const changePrefs = (next: PushPrefs) => act(async () => { await savePushPrefs(next); setPrefs(next); }, saveError);
  const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;
  const problems = <>{error ? <Oops>{error}</Oops> : null}{notice ? <Body testID="notice">{notice}</Body> : null}</>;

  const todaySession = sessions.find((s) => s.day === today) ?? null;
  const waitingNow = openNow(sessions, notes, today);
  const openedToday = openedOn(notes, today);
  const backToday = cameBack(notes, today);
  const forToday = [...waitingNow, ...openedToday, ...backToday].sort((a, b) => a.created_at.localeCompare(b.created_at));

  // ----- on top: a day's messages -----
  if (over?.name === 'messages') {
    const list = over.day === today ? forToday : openedOn(notes, over.day);
    return (
      <Page field="cobalt" testID="messages">
        <Button label="back" kind="text" onPress={() => openOver(null)} style={{ alignSelf: 'flex-start', marginBottom: -12 }} />
        {over.day === today ? (
          <Held held={held} busy={busy}
            onShow={(n) => act(async () => { await releaseNote(n.id); await refresh(); }, saveError)}
            onRemove={(n) => act(() => remove(n), saveError)}
            onRemoveSender={(n) => act(() => removeWhoSent(n), saveError)} />
        ) : null}
        <Messages notes={list} circleId={circle.id} replies={replies} onReplied={refresh} onOpened={opened} onRemove={remove} onHide={hide} onRemoveSender={removeWhoSent} />
        {list.length === 0 && (over.day !== today || held.length === 0) ? <Body>Nothing left here.</Body> : null}
        {problems}
      </Page>
    );
  }

  // ----- on top: how a session went -----
  const postSessionRow = over?.name === 'post' ? sessions.find((s) => s.id === over.sessionId) : null;
  if (postSessionRow) {
    return (
      <Page field="sun">
        <Button label="back" kind="text" onPress={() => openOver(null)} style={{ alignSelf: 'flex-start', marginBottom: -12 }} />
        <HowDidItGo circleId={circle.id} athlete={circle.athlete_name} when={`${dayLabel(postSessionRow.day, today)}, ${named(postSessionRow.kind)}`} session={postSessionRow} post={postFor(postSessionRow)} onChanged={refresh}
          onNotToday={postSessionRow.day === today && !postSessionRow.not_today_at ? async () => { await notToday(postSessionRow.id, true); await refresh(); openOver(null); } : undefined} />
      </Page>
    );
  }

  let body, bottom: FieldName;
  if (tab === 'today') {
    const place = places[sportOf(circle.sport)];
    bottom = place.bottom;
    const people = uniqueNames(forToday.map((n) => n.sender_name));
    const post = todaySession ? postFor(todaySession) : null;
    const skipped = !!todaySession?.not_today_at && !post;
    const next = nextSession(sessions, today);
    const line = people.length > 0 ? withYouLine(people)
      : skipped ? "Not today. That's fine, the next one is still yours."
        : held.length > 0 ? (held.length === 1 ? 'One message needs a look from you first.' : `${held.length} messages need a look from you first.`)
          : todaySession ? 'Messages for today show up here.'
            : next ? `A rest day. Next up: ${dayLabel(next.day, today)}, ${named(next.kind)}.` : 'A rest day.';
    const openPost = () => openOver({ name: 'post', sessionId: todaySession!.id });
    const read = () => openOver({ name: 'messages', day: today });
    // One main button: read what is waiting, then say how it went, or else bring someone in.
    const main = waitingNow.length > 0 ? 'read' : todaySession && !skipped ? 'post' : allNotes.length === 0 ? 'invite' : null;
    body = (
      <TodayFrame top={place.top} bottom={place.bottom}
        head={(
          <>
            <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'space-between' }}>
              <Moment testID="today-session" style={{ flex: 1, fontSize: 16, lineHeight: 22 }}>
                {todaySession ? `Today, ${named(todaySession.kind)}${todaySession.title && circle.show_titles ? `: ${todaySession.title}` : ''}` : 'Today'}
              </Moment>
              <Moment style={{ fontSize: 16, lineHeight: 22 }}>{shortDate(circle.finish_date)}</Moment>
            </View>
            <Title big>{circle.name}</Title>
          </>
        )}
        place={<Place sport={circle.sport} people={people} />}
        arch={<Arch sport={circle.sport} />}>
        <Progress share={trailShare(steps)} label={trailLine(steps)} />
        <Moment testID="waiting">{line}</Moment>
        <View>
          {main === 'read' ? <Button label="Read" kind="main" onPress={read} />
            : main === 'post' ? <Button testID="how-did-it-go" label={post ? 'See your post' : 'How did it go?'} kind="main" onPress={openPost} />
              : main === 'invite' ? <Button label="Bring your people in" kind="main" onPress={() => go('circle')} /> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'center', columnGap: 24 }}>
            {main !== 'read' && (forToday.length > 0 || held.length > 0) ? <Button label={held.length > 0 ? 'have a look' : 'read again'} kind="text" onPress={read} /> : null}
            {main === 'post' && !post ? <Button testID="not-today" label="not today" kind="text" disabled={busy}
              onPress={() => act(async () => { await notToday(todaySession!.id, true); await refresh(); }, saveError)} /> : null}
            {skipped ? <Button label="I did it after all" kind="text" onPress={openPost} /> : null}
          </View>
        </View>
        {problems}
      </TodayFrame>
    );
  } else if (tab === 'trail') {
    bottom = 'cobalt';
    const picked = (selected ? sessions.find((s) => s.day === selected) : null) ?? todaySession ?? nextSession(sessions, today) ?? sessions.at(-1) ?? null;
    const closed = picked ? closedFor(sessions, notes, picked.day) : 0;
    const read = picked && picked.day < today ? openedOn(notes, picked.day) : [];
    body = (
      <Page field="cobalt">
        <View style={{ gap: 6 }}>
          <View testID="together-head"><Title>{togetherLine(steps.filter((s) => s.state === 'done').length)}</Title></View>
          <Body testID="trail-line">{trailLine(steps)}</Body>
        </View>
        {picked ? (
          <View testID="day-detail" style={{ gap: 4, minHeight: 118 }}>
            <Moment>{dayLabel(picked.day, today)}, {named(picked.kind)}</Moment>
            {picked.title ? <Body>{picked.title}</Body> : null}
            {picked.day > today ? (
              <Body>{howLong(picked.minutes)}. {closed === 0 ? 'No one has left a message for this day yet.' : `${waitingLine(closed)} It opens that morning.`}</Body>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 }}>
              {picked.day <= today ? <Button testID="day-post" label={postFor(picked) ? 'see your post' : 'how did it go?'} kind="text" onPress={() => openOver({ name: 'post', sessionId: picked.id })} /> : null}
              {read.length > 0 ? <Button label="read again" kind="text" onPress={() => openOver({ name: 'messages', day: picked.day })} /> : null}
              {picked.day > today ? <Button label="take this day off" kind="text" disabled={busy} onPress={() => act(async () => { await removeSession(picked.id); await refresh(); }, saveError)} /> : null}
            </View>
          </View>
        ) : null}
        {problems}
        <Trail steps={steps} words={words} today={today} selected={picked?.day ?? null} onPick={(day) => { setError(null); setSelected(day); }} />
        {editWords ? (
          <View testID="session-words" style={{ gap: 16 }}>
            <Moment>What your sessions are called</Moment>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {SPORTS.map((sp) => (
                <Choice key={sp.id} label={sp.label} picked={editWords.sport === sp.id} onPress={() => setEditWords({ ...editWords, sport: sp.id, ...wordsFor(sp.id) })} />
              ))}
            </View>
            <Field label="A light session" value={editWords.light} maxLength={30} onChangeText={(v) => setEditWords({ ...editWords, light: v })} />
            <Field label="A hard session" value={editWords.hard} maxLength={30} onChangeText={(v) => setEditWords({ ...editWords, hard: v })} />
            <Field label="A big session" value={editWords.big} maxLength={30} onChangeText={(v) => setEditWords({ ...editWords, big: v })} />
            <Button kind="text" style={{ alignSelf: 'flex-start' }} label={editWords.showTitles ? 'Your circle sees the titles from your calendar. Hide them?' : 'Calendar titles are hidden from your circle. Show them?'}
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
          <View testID="plan-panel">
            <Row label="Set your usual week" onPress={props.onWeek} />
            <Row label="Bring in your plan from a calendar" onPress={props.onImport} />
            <Row label="Change the sport or the words"
              onPress={() => setEditWords({ sport: (circle.sport as Sport) ?? 'other', ...words, showTitles: circle.show_titles })} />
          </View>
        )}
      </Page>
    );
  } else if (tab === 'circle') {
    bottom = 'sun';
    const people = circlePeople(circle.athlete_name, notes);
    body = (
      <Page field="sun">
        <Title>Your circle</Title>
        <View style={{ gap: 12 }}>
          <CircleRow people={people} />
          <Moment testID="circle-names">{circleLine(people)}</Moment>
        </View>
        <Body>Send your people this link. They pick a training day and leave you a few words. No app, no account.</Body>
        <View style={{ gap: 12 }}>
          <Button label={copied === 'share' ? 'Link copied' : 'Send your link'} kind="main" onPress={share} />
          <Text testID="share-link" selectable style={{ fontFamily: fonts.text, fontSize: 14, color: fields.sun.muted, textAlign: 'center' }}>{link}</Text>
        </View>
        {ask === 'new-link' ? (
          <View style={{ gap: 12 }}>
            <Body>The old link stops working at once. Only people you send the new one to can leave messages.</Body>
            <Button label="Make a new link" disabled={busy} onPress={() => act(async () => {
              const token = await newShareToken(circle.id);
              setAsk(null);
              props.onChanged({ ...circle, share_token: token });
            }, saveError)} />
            <Button label="never mind" kind="text" onPress={() => setAsk(null)} />
          </View>
        ) : <Button label="link shared too widely? make a new one" kind="text" onPress={() => setAsk('new-link')} style={{ marginTop: -12 }} />}
        <KeptOut hidden={hidden} removed={removed} busy={busy}
          onBringBack={(n) => act(() => hide(n, false), saveError)}
          onRemove={(n) => act(() => remove(n), saveError)}
          onLetBackIn={(r) => act(async () => { await letBackIn(r.id); setRemoved((all) => all.filter((x) => x.id !== r.id)); }, saveError)} />
        {problems}
      </Page>
    );
  } else {
    bottom = 'cream';
    body = (
      <Page field="cream">
        <View style={{ gap: 4 }}>
          <Title>{circle.name}</Title>
          <Body soft>{formatDate(circle.finish_date)}{days > 0 ? ` · ${days} ${days === 1 ? 'day' : 'days'} to go` : days === 0 ? ' · today' : ''}</Body>
        </View>
        <View style={{ gap: 10 }}>
          <Moment>Training-day message</Moment>
          <Body soft>{nudge === 'needs-home-screen' ? 'Add Korda to your home screen first (Share, then Add to Home Screen) and open it from there.'
            : nudge === 'unsupported' ? "This browser can't show it. Open your goal in Chrome, Edge, Firefox or Safari to turn it on."
              : nudge === 'blocked' ? "Notifications are blocked for Korda in this browser's settings. Allow them there first."
                : nudge === 'on' ? `On, at ${hourLabel(prefs?.hour ?? 7)}, or 30 minutes before a session with a start time. In the evening, a reminder if you haven't said how it went.`
                  : 'One message on every training day, with who is with you, and a reminder in the evening if you haven\'t said how it went.'}</Body>
          {nudge === 'on' && prefs ? (
            <View testID="push-prefs">
              <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
                <Button label="earlier" kind="text" disabled={busy || prefs.hour <= 5} onPress={() => changePrefs({ ...prefs, hour: prefs.hour - 1 })} />
                <Text testID="push-hour" style={{ fontFamily: fonts.strong, fontSize: 17, color: fields.cream.ink }}>{hourLabel(prefs.hour)}</Text>
                <Button label="later" kind="text" disabled={busy || prefs.hour >= 20} onPress={() => changePrefs({ ...prefs, hour: prefs.hour + 1 })} />
              </View>
              <Button testID="names-only" kind="text" style={{ alignSelf: 'flex-start' }}
                label={prefs.namesOnly ? 'Lock screen: names only. Show the first words too?' : 'Lock screen shows the first words. Names only?'}
                disabled={busy} onPress={() => changePrefs({ ...prefs, namesOnly: !prefs.namesOnly })} />
            </View>
          ) : null}
          {nudge === 'on' || nudge === 'off' ? <Button testID="nudge" label={nudge === 'on' ? 'Turn it off' : 'Turn it on'} disabled={busy} onPress={toggleNudge} /> : null}
        </View>
        <View testID="keep-panel">
          <Row label="Copy your own link" done={copied === 'own' ? 'Copied' : undefined} sub="Your goal lives in this browser. This link opens it on another phone; keep it to yourself."
            onPress={() => copy('own', ownLink(appUrl(), circle.owner_token))} />
          {props.onBack ? <Row label="All your goals" onPress={props.onBack} /> : null}
          <Row label="Another goal" onPress={props.onNew} />
          {feedbackUrl() ? <Row testID="feedback-card" label="Tell us what you think" onPress={() => void Linking.openURL(feedbackUrl())} /> : null}
          {ask === 'delete' ? (
            <View style={{ gap: 12, paddingVertical: 16, borderTopWidth: 2, borderTopColor: fields.cream.line }}>
              <Body>This deletes {circle.name}, its sessions, posts and every message in it, for good. Your links stop working.</Body>
              <Button label="Delete this goal" danger kind="main" disabled={busy} onPress={() => act(async () => { await deleteCircle(circle.id); props.onDeleted(); }, saveError)} />
              <Button label="keep it" kind="text" onPress={() => setAsk(null)} />
            </View>
          ) : <Row label="Delete this goal" danger onPress={() => setAsk('delete')} />}
        </View>
        {problems}
      </Page>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View key={tab} style={{ flex: 1 }}>{body}</View>
      <OnField value={bottom}><Tabs tabs={TABS} now={tab} onPick={go} /></OnField>
    </View>
  );
}

/** Today: the place fills the screen, and the field below it holds one line and one button. */
function TodayFrame(props: { top: FieldName; bottom: FieldName; head: ReactNode; place: ReactNode; arch: ReactNode; children: ReactNode }) {
  useEdges(props.top, props.bottom);
  return (
    <ScrollView testID="today" style={{ flex: 1, backgroundColor: fields[props.bottom].ground }} showsVerticalScrollIndicator={false}
      contentContainerStyle={{ flexGrow: 1, backgroundColor: fields[props.top].ground }}>
      <OnField value={props.top}>
        <View style={[column, { paddingTop: 20, paddingBottom: 12, gap: 2 }]}>{props.head}</View>
      </OnField>
      {props.place}
      {props.arch}
      <OnField value={props.bottom}>
        <View style={{ backgroundColor: fields[props.bottom].ground }}>
          <View style={[column, { paddingTop: 10, gap: 14 }]}>{props.children}</View>
        </View>
      </OnField>
    </ScrollView>
  );
}
