import { Pressable, View } from 'react-native';
import { dayLabel } from '../lib/plan';
import type { Step } from '../lib/trail';
import { sessionName, type Words } from '../lib/words';
import { useTheme } from './theme';
import { palette } from './tokens';

/**
 * The trail (#43): one step per session, lit once the athlete said how it went. Bigger sessions
 * are bigger steps. Tap a step to see that session.
 */
export function Trail(props: { steps: Step[]; words: Words; today: string; selected: string | null; onPick: (day: string) => void }) {
  const t = useTheme();
  return (
    <View testID="trail" style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 }}>
      {props.steps.map(({ session, state }) => {
        const size = session.kind === 'big' ? 24 : session.kind === 'hard' ? 18 : 13;
        const picked = session.day === props.selected;
        return (
          <Pressable key={session.id} testID={`day-${session.day}`} accessibilityRole="button"
            accessibilityLabel={`${dayLabel(session.day, props.today)}, ${sessionName(props.words, session.kind)}${state === 'done' ? ', done' : ''}`}
            accessibilityState={{ selected: picked }} onPress={() => props.onPick(session.day)}
            style={{ width: '10%', height: 40, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: picked ? t.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              <View style={{
                width: size, height: size, borderRadius: size / 2,
                backgroundColor: state === 'done' ? palette.sun : state === 'past' ? t.soft : t.ink,
                opacity: state === 'ahead' ? 0.45 : 1,
              }} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
