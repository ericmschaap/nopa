import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { setUsualWeek } from '../lib/api';
import type { Circle } from '../lib/circle';
import { DEFAULT_WEEK, isoDay, KINDS, LENGTHS, shortLong, USUAL_MINUTES, type Kind, type UsualWeek } from '../lib/plan';
import { sessionName, wordsFor } from '../lib/words';
import { Body, Button, Oops, Title } from '../ui/kit';
import { fonts, useTheme } from '../ui/theme';

const NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Which days you train and what kind of day each is. Tap a day's kind or length to change it. */
export function WeekScreen(props: { circle: Circle; canCancel: boolean; onDone: () => void; onImport: () => void }) {
  const t = useTheme();
  const words = wordsFor(props.circle.sport, props.circle.session_words);
  const word = (k: Kind) => sessionName(words, k);
  const [week, setWeek] = useState<UsualWeek>(DEFAULT_WEEK);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const change = (i: number, next: UsualWeek[number]) => setWeek((w) => w.map((d, j) => (j === i ? next : d)));

  function nextKind(i: number) {
    const now = week[i];
    if (!now) return change(i, { kind: 'light', minutes: USUAL_MINUTES.light });
    const at = KINDS.indexOf(now.kind);
    if (at === KINDS.length - 1) return change(i, null);
    const kind = KINDS[at + 1];
    change(i, { kind, minutes: USUAL_MINUTES[kind] });
  }
  function nextLength(i: number) {
    const now = week[i];
    if (now) change(i, { kind: now.kind, minutes: LENGTHS[(LENGTHS.indexOf(now.minutes) + 1) % LENGTHS.length] });
  }
  async function save() {
    if (week.every((d) => d === null)) { setError('Every day is a rest day. Choose at least one day to train.'); return; }
    setError(null);
    setSaving(true);
    try {
      await setUsualWeek(props.circle.id, week, isoDay());
      props.onDone();
    } catch {
      setError("That couldn't be saved. Check your connection and try again.");
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: 26 }}>
      {props.canCancel ? <Button label="back" kind="text" onPress={props.onDone} style={{ alignSelf: 'flex-start' }} /> : null}
      <View style={{ gap: 10 }}>
        <Title>Your usual week</Title>
        <Body soft>Here is a starting point, not a plan we know about you. Tap a day to change it: rest, an easy one, a hard one or a long one. It fills your calendar up to your goal, and you can change any single day later.</Body>
        <Button label="already have a plan in Garmin, Runna or a calendar? bring it in" kind="text" onPress={props.onImport} style={{ alignSelf: 'flex-start' }} />
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: t.line }}>
        {week.map((d, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, borderBottomWidth: 1, borderBottomColor: t.line }}>
            <Text style={{ width: 52, fontFamily: fonts.text, fontSize: 16, color: t.muted }}>{NAMES[i]}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`${NAMES[i]}: ${d ? word(d.kind) : 'rest'}`} onPress={() => nextKind(i)}
              style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.text, fontSize: 17, color: d ? t.ink : t.muted }}>{d ? word(d.kind) : 'rest'}</Text>
            </Pressable>
            {d ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`${NAMES[i]} length: ${shortLong(d.minutes)}`} onPress={() => nextLength(i)}
                style={{ minWidth: 84, minHeight: 44, justifyContent: 'center', alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: fonts.text, fontSize: 17, color: t.ink }}>{shortLong(d.minutes)}</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
      {error ? <Oops>{error}</Oops> : null}
      <Button label={saving ? 'Saving…' : 'Fill my calendar'} kind="main" disabled={saving} onPress={save} />
    </View>
  );
}
