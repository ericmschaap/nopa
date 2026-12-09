import { Text, View } from 'react-native';
import type { NoteRow, RemovedSender } from '../lib/api';
import { Body, Button, Moment } from './kit';
import { fonts, useTheme } from './theme';

/**
 * What the athlete kept out of their circle: hidden messages (bring back or remove) and the
 * people they removed (let back in). Shows nothing when both are empty.
 */
export function KeptOut(props: {
  hidden: NoteRow[];
  removed: RemovedSender[];
  busy: boolean;
  onBringBack: (note: NoteRow) => void;
  onRemove: (note: NoteRow) => void;
  onLetBackIn: (who: RemovedSender) => void;
}) {
  const t = useTheme();
  if (props.hidden.length === 0 && props.removed.length === 0) return null;
  const row = { borderTopWidth: 1, borderTopColor: t.line, paddingVertical: 10, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 };
  const name = { flex: 1, fontFamily: fonts.text, fontSize: 16, color: t.ink };
  return (
    <View testID="kept-out" style={{ gap: 8 }}>
      <Moment>Kept out</Moment>
      {props.hidden.length > 0 ? (
        <>
          <Body soft>Hidden messages. Nobody is told you hid them.</Body>
          {props.hidden.map((n) => (
            <View key={n.id} testID={`hidden-${n.id}`} style={row}>
              <Text style={name}>{n.sender_name} · {n.kind === 'voice' ? 'voice' : 'written'}</Text>
              <Button label="bring back" kind="text" disabled={props.busy} onPress={() => props.onBringBack(n)} style={{ minHeight: 32 }} />
              <Button label="remove" kind="text" disabled={props.busy} onPress={() => props.onRemove(n)} style={{ minHeight: 32 }} />
            </View>
          ))}
        </>
      ) : null}
      {props.removed.length > 0 ? (
        <>
          <Body soft>People you removed can't leave messages here, even with a new link.</Body>
          {props.removed.map((r) => (
            <View key={r.id} testID={`removed-${r.id}`} style={row}>
              <Text style={name}>{r.sender_name}</Text>
              <Button label="let back in" kind="text" disabled={props.busy} onPress={() => props.onLetBackIn(r)} style={{ minHeight: 32 }} />
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}

const WHY: Record<NonNullable<NoteRow['held_reason']>, string> = {
  link: 'it has a link in it',
  contact: 'it has a phone number or email address in it',
  gibberish: 'it looks like spam',
  words: 'it has words you may not want to read',
};

/**
 * Messages simple rules held back. Nothing is shown until the athlete chooses; the sender is
 * not told.
 */
export function Held(props: {
  held: NoteRow[];
  busy: boolean;
  onShow: (note: NoteRow) => void;
  onRemove: (note: NoteRow) => void;
  onRemoveSender: (note: NoteRow) => void;
}) {
  const t = useTheme();
  if (props.held.length === 0) return null;
  return (
    <View testID="held" style={{ gap: 6 }}>
      {props.held.map((n) => (
        <View key={n.id} testID={`held-${n.id}`} style={{ borderTopWidth: 1, borderTopColor: t.line, paddingTop: 10, gap: 2 }}>
          <Body soft>A message from {n.sender_name} is waiting for you to decide: {WHY[n.held_reason!]}.</Body>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, justifyContent: 'center' }}>
            <Button label="show it" kind="text" disabled={props.busy} onPress={() => props.onShow(n)} />
            <Button label="remove it" kind="text" disabled={props.busy} onPress={() => props.onRemove(n)} />
            <Button label={`remove ${n.sender_name}`} kind="text" disabled={props.busy} onPress={() => props.onRemoveSender(n)} />
          </View>
        </View>
      ))}
    </View>
  );
}
