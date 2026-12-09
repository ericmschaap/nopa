import { useState } from 'react';
import { Platform, View } from 'react-native';
import { fetchCalendar, importPlan } from '../lib/api';
import type { Circle } from '../lib/circle';
import { addDays, isoDay } from '../lib/plan';
import { calendarAddress, importedLine, planFromEvents, readCalendar } from '../lib/planImport';
import { Body, Button, Field, Moment, Oops, Title } from '../ui/kit';

const WHERE: [string, string][] = [
  ['Garmin Connect', 'on the web: Calendar, the share button, Publish Calendar'],
  ['TrainingPeaks', 'Settings, Account, Calendar (Premium)'],
  ['Runna', 'Profile, Connected Apps, Calendar'],
  ['TrainerRoad', 'Profile, Calendar Sync'],
  ['Google Calendar', 'Settings for the calendar, Secret address in iCal format'],
  ['Apple Calendar', 'share the calendar as Public, then copy the link'],
];

const SAYS: Record<string, string> = {
  not_a_link: 'That doesn’t look like a calendar link. It starts with webcal:// or https://.',
  unreachable: 'That calendar couldn’t be opened. Check the link and your connection, and try again.',
  too_big: 'That calendar is too big to bring in. A calendar with only your training works best.',
  not_a_calendar: 'That opens a page, not a calendar. Look for the link that ends in .ics or starts with webcal://.',
  nothing: 'That calendar has no training days between today and your goal.',
};

/** On the web: let the athlete pick an .ics file and read it in the browser. Never settles if they cancel. */
function pickFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ics,text/calendar';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return resolve(null);
      file.text().then(resolve, () => resolve(null));
    };
    input.click();
  });
}

/**
 * Bring in a plan from a calendar link or file. One tap: the training days up to the goal
 * replace the calendar from today, each quietly guessed as light, hard or big.
 */
export function ImportScreen(props: { circle: Circle; onDone: () => void; onBack: () => void }) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function bringIn(read: () => Promise<string | null>) {
    setError(null);
    setBusy(true);
    try {
      const text = await read();
      if (text === null) { setBusy(false); return; }
      const from = isoDay();
      const until = props.circle.finish_date < addDays(from, 730) ? props.circle.finish_date : addDays(from, 730);
      let sessions;
      try { sessions = planFromEvents(readCalendar(text, until), from, until); } catch { throw new Error('not_a_calendar'); }
      if (sessions.length === 0) throw new Error('nothing');
      await importPlan(props.circle.id, sessions, from);
      setDone(importedLine(sessions));
    } catch (e) {
      const reason = e instanceof Error ? e.message : '';
      setError(SAYS[reason] ?? (/nothing_to_import/.test(reason) ? SAYS.nothing : 'That couldn’t be saved. Check your connection and try again.'));
    }
    setBusy(false);
  }

  const fromLink = () => bringIn(async () => {
    const address = calendarAddress(link);
    if (!address) throw new Error('not_a_link');
    return fetchCalendar(address);
  });

  if (done) {
    return (
      <View style={{ gap: 22 }}>
        <Title>Your plan is in</Title>
        <Body testID="import-done">{done} Korda guessed which are light, hard or big.</Body>
        <Button label="See your trail" kind="main" onPress={props.onDone} />
      </View>
    );
  }

  return (
    <View style={{ gap: 26 }}>
      <Button label="back" kind="text" onPress={props.onBack} style={{ alignSelf: 'flex-start' }} />
      <View style={{ gap: 10 }}>
        <Title>Bring in your plan</Title>
        <Body soft>
          Already have your training in Garmin, TrainingPeaks, Runna or your own calendar? Paste its calendar link. Korda takes the training days up to your goal and puts them on your trail from today. Messages left for a day that drops out stay, for any time.
        </Body>
      </View>
      <Field label="Calendar link" value={link} onChangeText={setLink} placeholder="webcal://… or https://…" autoCapitalize="none" autoCorrect={false} keyboardType="url" testID="import-link" />
      {error ? <Oops>{error}</Oops> : null}
      <Button label={busy ? 'Bringing it in…' : 'Bring it in'} kind="main" disabled={busy || !link.trim()} onPress={fromLink} />
      {Platform.OS === 'web' ? <Button label="or choose a calendar file (.ics)" kind="text" disabled={busy} onPress={async () => { const text = await pickFile(); if (text !== null) void bringIn(async () => text); }} /> : null}
      <View style={{ gap: 8 }}>
        <Moment>Where to find the link</Moment>
        {WHERE.map(([app, path]) => <Body key={app} soft><Body>{app}</Body>: {path}</Body>)}
        <Body soft style={{ marginTop: 6 }}>Korda reads the calendar once and keeps the days, start times and session names, never the link. You choose whether your circle sees the names.</Body>
      </View>
    </View>
  );
}
