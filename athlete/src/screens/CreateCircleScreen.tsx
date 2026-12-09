import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { createCircle } from '../lib/api';
import { validateCircle, type Circle } from '../lib/circle';
import { SPORTS, type Sport } from '../lib/words';
import { Body, Button, Field, Oops, Title } from '../ui/kit';
import { fonts, useTheme } from '../ui/theme';
import { radius } from '../ui/tokens';

export function CreateCircleScreen(props: { first: boolean; onCreated: (c: Circle) => void; onCancel: () => void }) {
  const t = useTheme();
  const [who, setWho] = useState('');
  const [name, setName] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [sport, setSport] = useState<Sport>('other');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const digits = (set: (v: string) => void) => (v: string) => set(v.replace(/[^0-9]/g, ''));

  async function submit() {
    const checked = validateCircle({ who, name, day, month, year });
    if (!checked.ok) { setError(checked.error); return; }
    setError(null);
    setSaving(true);
    try {
      props.onCreated(await createCircle(checked.who, checked.name, checked.finishDate, sport));
    } catch {
      setError("That couldn't be saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: 26 }}>
      {props.first ? (
        <View style={{ gap: 10 }}>
          <Title>Your people, on the days you train</Title>
          <Body soft>Pick a goal and send one link to the people close to you. They leave you a few words for your training days, and on the day you get one message with everyone who is with you. No account, for you or for them.</Body>
        </View>
      ) : <Title>What are you working towards?</Title>}
      <Field label="Your first name" value={who} onChangeText={setWho} maxLength={30} autoComplete="given-name" />
      <Field label="Your goal" value={name} onChangeText={setName} maxLength={80} placeholder="A first 10K, a mountain, a long ride…" />
      {Platform.OS === 'web' ? (
        // The browser's own date picker: no day-month-year typing on a phone.
        <View>
          <Text style={{ fontFamily: fonts.text, fontSize: 15, color: t.muted, marginBottom: 6 }}>The day</Text>
          <input type="date" aria-label="The day" value={year && month && day ? `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : ''}
            onChange={(e) => { const [y = '', m = '', d = ''] = e.currentTarget.value.split('-'); setYear(y); setMonth(m); setDay(d); }}
            style={{ fontFamily: fonts.text, fontSize: 17, color: t.ink, background: t.soft, border: 0, borderRadius: radius.field, padding: '12px 16px', minHeight: 50, width: '100%', boxSizing: 'border-box', colorScheme: 'light dark',
              // iPhone Safari gives a date field its own minimum width and look, which pushed it past the screen edge.
              display: 'block', minWidth: 0, maxWidth: '100%', WebkitAppearance: 'none', appearance: 'none', textAlign: 'left', lineHeight: '26px' }} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <Field flex={1} label="Day" value={day} onChangeText={digits(setDay)} keyboardType="number-pad" maxLength={2} placeholder="DD" />
          <Field flex={1} label="Month" value={month} onChangeText={digits(setMonth)} keyboardType="number-pad" maxLength={2} placeholder="MM" />
          <Field flex={1.4} label="Year" value={year} onChangeText={digits(setYear)} keyboardType="number-pad" maxLength={4} placeholder="YYYY" />
        </View>
      )}
      <View testID="sport" style={{ gap: 6 }}>
        <Text style={{ fontFamily: fonts.text, fontSize: 15, color: t.muted }}>Your sport (it sets the words for your sessions)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {SPORTS.map((sp) => (
            <Button key={sp.id} label={sp.label} kind={sport === sp.id ? 'main' : undefined} onPress={() => setSport(sp.id)}
              style={{ minHeight: 42, paddingHorizontal: 14 }} />
          ))}
        </View>
      </View>
      {error ? <Oops>{error}</Oops> : null}
      <View style={{ gap: 10 }}>
        <Button label={saving ? 'Saving…' : 'Begin'} kind="main" disabled={saving} onPress={submit} />
        {props.first ? null : <Button label="never mind" kind="text" onPress={props.onCancel} />}
      </View>
    </View>
  );
}
