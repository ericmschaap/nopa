import { Text, View } from 'react-native';
import { colourIndex, initials } from '../lib/avatar';
import { fonts, useTheme } from './theme';
import { avatar, palette } from './tokens';

/** A person in the circle: their initials on their own colour (design/tokens.mjs `avatar`). */
export function Avatar(props: { name: string; size?: number }) {
  const size = props.size ?? 44;
  const [bg, fg] = avatar[colourIndex(props.name, avatar.length)];
  const letters = initials(props.name);
  return (
    <View accessibilityLabel={props.name} accessibilityRole="image"
      style={{ width: size, height: size, borderRadius: size, borderWidth: 2, borderColor: palette.ink, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.strong, fontSize: size * (letters.length > 1 ? 0.34 : 0.4), color: fg }}>{letters}</Text>
    </View>
  );
}

/** The circle as a row of faces. Empty seats show while no one has written. */
export function CircleRow(props: { people: string[]; max?: number }) {
  const t = useTheme();
  const max = props.max ?? 6;
  const shown = props.people.slice(0, max);
  const more = props.people.length - shown.length;
  const seats = Math.max(0, 3 - props.people.length);
  const round = { width: 48, height: 48, borderRadius: 24, borderWidth: 2, alignItems: 'center' as const, justifyContent: 'center' as const };
  return (
    <View testID="circle-row" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {shown.map((p) => <Avatar key={p} name={p} size={48} />)}
      {Array.from({ length: seats }, (_, i) => (
        <View key={`seat-${i}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[round, { borderStyle: 'dashed', borderColor: t.ink }]} />
      ))}
      {more > 0 ? (
        <View style={[round, { borderColor: t.ink, backgroundColor: t.ink }]}>
          <Text style={{ fontFamily: fonts.strong, fontSize: 16, color: t.ground }}>+{more}</Text>
        </View>
      ) : null}
    </View>
  );
}
