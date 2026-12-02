import { Text, View } from 'react-native';
import { colourIndex, initials } from '../lib/avatar';
import { fonts, useTheme } from './theme';
import { avatar } from './tokens';

/** A person in the circle: their initials on their own colour (design/tokens.mjs `avatar`). */
export function Avatar(props: { name: string; size?: number; /** A ring in this colour, to sit apart in a row. */ ring?: string }) {
  const size = props.size ?? 44;
  const [bg, fg] = avatar[colourIndex(props.name, avatar.length)];
  const letters = initials(props.name);
  const ring = props.ring ? 3 : 0;
  return (
    <View accessibilityLabel={props.name} accessibilityRole="image"
      style={{ width: size + ring * 2, height: size + ring * 2, borderRadius: size, borderWidth: ring, borderColor: props.ring, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.display, fontSize: size * (letters.length > 1 ? 0.38 : 0.46), letterSpacing: -0.5, color: fg }}>{letters}</Text>
    </View>
  );
}

/** The circle as a row of overlapping faces, then a quiet line. Empty seats show while no one has written. */
export function CircleRow(props: { people: string[]; max?: number }) {
  const t = useTheme();
  const max = props.max ?? 7;
  const shown = props.people.slice(0, max);
  const more = props.people.length - shown.length;
  const seats = Math.max(0, 3 - props.people.length);
  const step = -12;
  return (
    <View testID="circle-row" style={{ flexDirection: 'row', alignItems: 'center' }}>
      {shown.map((p, i) => (
        <View key={p} style={{ marginLeft: i === 0 ? 0 : step, zIndex: max - i }}>
          <Avatar name={p} size={48} ring={t.ground} />
        </View>
      ))}
      {Array.from({ length: seats }, (_, i) => (
        <View key={`seat-${i}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={{ marginLeft: step, width: 54, height: 54, borderRadius: 27, borderWidth: 3, borderColor: t.ground, backgroundColor: t.ground }}>
          <View style={{ flex: 1, borderRadius: 24, borderWidth: 2, borderStyle: 'dashed', borderColor: t.muted }} />
        </View>
      ))}
      {more > 0 ? (
        <View style={{ marginLeft: step, width: 54, height: 54, borderRadius: 27, borderWidth: 3, borderColor: t.ground, backgroundColor: t.ink, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 17, color: t.ground }}>+{more}</Text>
        </View>
      ) : null}
    </View>
  );
}
