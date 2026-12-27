import { Pressable, View } from 'react-native';
import { daysUntil, formatDate, type Circle } from '../lib/circle';
import { Body, Button, Page, Title } from '../ui/kit';
import { Place, sportOf } from '../ui/Place';
import { OnField } from '../ui/theme';
import { fields, places, radius } from '../ui/tokens';

/** Every goal as a card with its own place. */
export function CirclesScreen(props: { circles: Circle[]; onOpen: (c: Circle) => void; onNew: () => void }) {
  return (
    <Page field="cream">
      <Title>Your goals</Title>
      <View style={{ gap: 14 }}>
        {props.circles.map((c) => {
          const days = daysUntil(c.finish_date);
          const field = places[sportOf(c.sport)].top;
          return (
            <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`Open ${c.name}`} onPress={() => props.onOpen(c)}
              style={{ flexDirection: 'row', minHeight: 150, borderRadius: radius.card, overflow: 'hidden', backgroundColor: fields[field].ground }}>
              <OnField value={field}>
                <View style={{ flex: 1, padding: 18, gap: 4, justifyContent: 'space-between' }}>
                  <Title>{c.name}</Title>
                  <Body>{days > 0 ? `${days} ${days === 1 ? 'day' : 'days'} to go` : days === 0 ? 'today' : formatDate(c.finish_date)}</Body>
                </View>
                <View style={{ width: 150 }}><Place sport={c.sport} /></View>
              </OnField>
            </Pressable>
          );
        })}
      </View>
      <Button label="Another goal" onPress={props.onNew} />
    </Page>
  );
}
