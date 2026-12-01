import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { calendarDays, dayOfMonth, monthsShown, type DayDots } from '../lib/plan';
import { fonts, useTheme } from './theme';

export type CalendarDay = {
  /** A session is planned (or, in the past, was). */
  planned: boolean;
  dots?: DayDots;
  label: string;
};

/** Five weeks at a time from this Monday, paging to the finish date. Filled dots are messages waiting, a hollow dot is a session with no one yet. */
export function Calendar(props: {
  today: string; selected: string | null; days: Record<string, CalendarDay>; onPick: (day: string) => void;
  /** The last day worth showing (the finish date): paging stops there. */
  lastDay: string;
}) {
  const t = useTheme();
  const [page, setPage] = useState(0);
  const days = calendarDays(props.today, 5, page);
  const dot = (key: string, color: string, hollow = false, faint = false) => (
    <View key={key} style={{ width: 6, height: 6, borderRadius: 3, opacity: faint ? 0.4 : 1, backgroundColor: hollow ? 'transparent' : color, borderWidth: hollow ? 1.2 : 0, borderColor: color }} />
  );
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="earlier weeks" disabled={page === 0} onPress={() => setPage((p) => p - 1)}
          style={{ minWidth: 44, minHeight: 36, justifyContent: 'center', opacity: page === 0 ? 0 : 1 }}>
          <Text style={{ fontFamily: fonts.text, fontSize: 20, color: t.muted }}>‹</Text>
        </Pressable>
        <Text style={{ fontFamily: fonts.text, fontSize: 16, color: t.muted }}>{monthsShown(days)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="later weeks" disabled={days[days.length - 1] >= props.lastDay} onPress={() => setPage((p) => p + 1)}
          style={{ minWidth: 44, minHeight: 36, justifyContent: 'center', alignItems: 'flex-end', opacity: days[days.length - 1] >= props.lastDay ? 0 : 1 }}>
          <Text style={{ fontFamily: fonts.text, fontSize: 20, color: t.muted }}>›</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', fontFamily: fonts.text, fontSize: 13, color: t.muted, paddingBottom: 6 }}>{w}</Text>
        ))}
      </View>
      {[0, 1, 2, 3, 4].map((row) => (
        <View key={row} style={{ flexDirection: 'row' }}>
          {days.slice(row * 7, row * 7 + 7).map((day) => {
            const info = props.days[day];
            const past = day < props.today, selected = day === props.selected, isToday = day === props.today;
            const waiting = info?.dots?.waiting ?? 0, heard = info?.dots?.heard ?? 0;
            return (
              <Pressable key={day} testID={`day-${day}`} accessibilityRole="button" accessibilityLabel={info?.label ?? day}
                accessibilityState={{ selected }} onPress={() => props.onPick(day)}
                style={{ flex: 1, alignItems: 'center', paddingTop: 6, paddingBottom: 4, minHeight: 58, opacity: past ? 0.45 : 1 }}>
                <View style={{
                  width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: selected ? t.ink : 'transparent', borderWidth: isToday && !selected ? 2 : 0, borderColor: t.ink,
                }}>
                  <Text style={{ fontFamily: info?.planned ? fonts.medium : fonts.text, fontSize: 16, color: selected ? t.ground : info?.planned ? t.ink : t.muted }}>
                    {dayOfMonth(day)}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 3, height: 8, alignItems: 'center', marginTop: 3 }}>
                  {Array.from({ length: Math.min(waiting, 3) }, (_, i) => dot(`w${i}`, t.ink))}
                  {waiting > 3 ? <Text style={{ fontFamily: fonts.text, fontSize: 11, lineHeight: 11, color: t.ink }}>+</Text> : null}
                  {waiting === 0 && heard > 0 ? Array.from({ length: Math.min(heard, 3) }, (_, i) => dot(`h${i}`, t.ink, false, true)) : null}
                  {waiting === 0 && heard === 0 && info?.planned && !past ? dot('none', t.muted, true) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: 16, marginTop: 10, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>{dot('l1', t.ink)}<Text style={{ fontFamily: fonts.text, fontSize: 14, color: t.muted }}>a message waiting</Text></View>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>{dot('l2', t.muted, true)}<Text style={{ fontFamily: fonts.text, fontSize: 14, color: t.muted }}>no one yet</Text></View>
      </View>
    </View>
  );
}
