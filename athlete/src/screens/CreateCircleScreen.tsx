import { useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { createCircle } from '../lib/api';
import { validateCircle, type Circle } from '../lib/circle';
import { SPORTS, type Sport } from '../lib/words';
import { Body, Button, Choice, column, Field, Moment, Oops, Page, Title, useEdges } from '../ui/kit';
import { Arch, Place } from '../ui/Place';
import { fonts, OnField } from '../ui/theme';
import { fields, radius } from '../ui/tokens';

export function CreateCircleScreen(props: { first: boolean; claimFailed?: boolean; onCreated: (c: Circle) => void; onCancel: () => void }) {
  const t = fields.sun;
  const [welcome, setWelcome] = useState(props.first);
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

  if (welcome) return <Welcome claimFailed={!!props.claimFailed} onStart={() => setWelcome(false)} />;

  return (
    <Page field="sun">
      <Title>What are you working towards?</Title>
      <Field label="Your first name" value={who} onChangeText={setWho} maxLength={30} autoComplete="given-name" />
      <Field label="Your goal" value={name} onChangeText={setName} maxLength={80} placeholder="A first 10K, a mountain, a long ride…" />
      {Platform.OS === 'web' ? (
        // The browser's own date picker: no day-month-year typing on a phone.
        <View>
          <Text style={{ fontFamily: fonts.strong, fontSize: 15, color: t.ink, marginBottom: 6 }}>The day</Text>
          <input type="date" aria-label="The day" value={year && month && day ? `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : ''}
            onChange={(e) => { const [y = '', m = '', d = ''] = e.currentTarget.value.split('-'); setYear(y); setMonth(m); setDay(d); }}
            style={{ fontFamily: fonts.text, fontSize: 17, color: t.ink, background: t.soft, border: 0, borderRadius: radius.field, padding: '12px 16px', minHeight: 52, width: '100%', boxSizing: 'border-box', colorScheme: 'light',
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
      <View testID="sport" style={{ gap: 8 }}>
        <Text style={{ fontFamily: fonts.strong, fontSize: 15, color: t.ink }}>Your sport</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {SPORTS.map((sp) => <Choice key={sp.id} label={sp.label} picked={sport === sp.id} onPress={() => setSport(sp.id)} />)}
        </View>
      </View>
      {error ? <Oops>{error}</Oops> : null}
      <View style={{ gap: 6 }}>
        <Button label={saving ? 'Saving…' : 'Begin'} kind="main" disabled={saving} onPress={submit} />
        {props.first ? null : <Button label="never mind" kind="text" onPress={props.onCancel} />}
      </View>
    </Page>
  );
}

/** The first thing a new athlete sees: what this is, in one picture, two lines and one button. */
function Welcome(props: { claimFailed: boolean; onStart: () => void }) {
  useEdges('sun', 'cobalt');
  return (
    <ScrollView style={{ flex: 1, backgroundColor: fields.cobalt.ground }} contentContainerStyle={{ flexGrow: 1, backgroundColor: fields.sun.ground }}>
      <OnField value="sun">
        <View style={[column, { paddingTop: 20, paddingBottom: 12, gap: 10 }]}>
          <Text style={{ fontFamily: fonts.strong, fontSize: 18, color: fields.sun.ink }}>korda</Text>
          <Title>Your people, on the days you train</Title>
        </View>
      </OnField>
      <Place sport="run" people={['Anna', 'Mum', 'Ben']} />
      <Arch sport="run" />
      <OnField value="cobalt">
        <View style={{ backgroundColor: fields.cobalt.ground }}>
          <View style={[column, { paddingTop: 10, paddingBottom: 24, gap: 18 }]}>
            {props.claimFailed ? <Body>That private link didn't open a goal. It may have been cut short; try copying it again.</Body> : null}
            <Moment>Set a goal and send one link. They leave you a few words, you read them on the day.</Moment>
            <Button label="Set your goal" kind="main" onPress={props.onStart} />
          </View>
        </View>
      </OnField>
    </ScrollView>
  );
}
