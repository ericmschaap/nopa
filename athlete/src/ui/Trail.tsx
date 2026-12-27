import { Pressable, Text, View } from 'react-native';
import { dayLabel } from '../lib/plan';
import { togetherLine, trailLine, type Step } from '../lib/trail';
import { sessionName, type Words } from '../lib/words';
import { fonts, useTheme } from './theme';

/**
 * The trail (#43): one step per session, lit once the athlete said how it went. Replaces the
 * calendar and the streak. Tap a step to see that session.
 */
export function Trail(props: { steps: Step[]; words: Words; today: string; selected: string; onPick: (day: string) => void }) {
  const t = useTheme();
  const done = props.steps.filter((s) => s.state === 'done').length;
  return (
    <View testID="trail" style={{ gap: 10 }}>
      <Text testID="together-head" style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: t.ink }}>{togetherLine(done)}</Text>
      <Text testID="trail-line" style={{ fontFamily: fonts.text, fontSize: 17, lineHeight: 25, color: t.muted }}>{trailLine(props.steps)}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {props.steps.map(({ session, state }) => {
          const size = state === 'today' ? 26 : session.kind === 'big' ? 20 : session.kind === 'hard' ? 17 : 14;
          const picked = session.day === props.selected;
          return (
            <Pressable key={session.id} testID={`day-${session.day}`} accessibilityRole="button"
              accessibilityLabel={`${dayLabel(session.day, props.today)}, ${sessionName(props.words, session.kind)}${state === 'done' ? ', done' : ''}`}
              accessibilityState={{ selected: picked }} onPress={() => props.onPick(session.day)}
              hitSlop={6}
              style={{
                width: size, height: size, borderRadius: size / 2,
                borderWidth: picked ? 3 : 2,
                borderColor: state === 'past' ? t.line : t.ink,
                backgroundColor: state === 'done' ? t.ink : state === 'today' ? t.action : 'transparent',
              }} />
          );
        })}
      </View>
    </View>
  );
}
