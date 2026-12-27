import { useEffect, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { fonts, OnField, useTheme, type FieldName } from './theme';
import { fields, radius } from './tokens';

/** On the web: the phone's own bars and the bounce at the end of a page take the field's colour. */
export function useEdges(top: FieldName, bottom: FieldName = top) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let meta = document.querySelector<HTMLMetaElement>('meta[name=theme-color]');
    if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta); }
    meta.content = fields[top].ground;
    document.body.style.backgroundColor = fields[bottom].ground;
  }, [top, bottom]);
}

export const column: ViewStyle = { width: '100%', maxWidth: 444, alignSelf: 'center', paddingHorizontal: 22 };

/** A whole screen on one flat field, scrolling when it has to. */
export function Page(props: { field: FieldName; children: ReactNode; testID?: string }) {
  useEdges(props.field);
  return (
    <OnField value={props.field}>
      <ScrollView testID={props.testID} keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: fields[props.field].ground }}
        contentContainerStyle={[column, { paddingTop: 24, paddingBottom: 48, gap: 24 }]}>
        {props.children}
      </ScrollView>
    </OnField>
  );
}

export function Button(props: { label: string; onPress: () => void; kind?: 'main' | 'plain' | 'text'; disabled?: boolean; style?: ViewStyle; testID?: string; danger?: boolean }) {
  const t = useTheme();
  const kind = props.kind ?? 'plain';
  if (kind === 'text') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={props.label} testID={props.testID} disabled={props.disabled} onPress={props.onPress}
        style={[{ minHeight: 44, justifyContent: 'center', alignSelf: 'center', opacity: props.disabled ? 0.45 : 1 }, props.style]}>
        <Text style={{ fontFamily: fonts.text, fontSize: 16, color: t.muted, textDecorationLine: 'underline' }}>{props.label}</Text>
      </Pressable>
    );
  }
  // main: the one thing to tap, a filled pill in capitals; plain: an outlined pill.
  const main = kind === 'main';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={props.label} testID={props.testID} disabled={props.disabled} onPress={props.onPress}
      style={[{
        minHeight: main ? 58 : 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, opacity: props.disabled ? 0.45 : 1,
        borderWidth: main ? 0 : 2, borderColor: props.danger ? t.alert : t.ink, backgroundColor: main ? (props.danger ? t.alert : t.action) : 'transparent',
      }, props.style]}>
      <Text style={main
        ? { fontFamily: fonts.display, fontSize: 22, lineHeight: 32, letterSpacing: 0.8, textTransform: 'uppercase', color: props.danger ? t.ground : t.onAction }
        : { fontFamily: fonts.strong, fontSize: 16, color: props.danger ? t.alert : t.ink }}>{props.label}</Text>
    </Pressable>
  );
}

/** A choice among a few: filled when picked. */
export function Choice(props: { label: string; picked: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={props.label} accessibilityState={{ selected: props.picked }} onPress={props.onPress}
      style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: props.picked ? t.ink : t.soft }}>
      <Text style={{ fontFamily: fonts.strong, fontSize: 15, color: props.picked ? t.ground : t.ink }}>{props.label}</Text>
    </Pressable>
  );
}

/** The biggest words on a screen, in capitals. Longer ones step down in size. */
export function Title(props: { children: string; testID?: string; big?: boolean }) {
  const t = useTheme();
  const n = props.children.length, longest = Math.max(...props.children.split(/\s+/).map((w) => w.length));
  const size = Math.min(props.big ? (n <= 9 ? 76 : n <= 18 ? 56 : n <= 32 ? 42 : 32) : (n <= 20 ? 46 : n <= 36 ? 36 : 28), Math.max(24, Math.floor(640 / longest)));
  return <Text accessibilityRole="header" testID={props.testID} style={{ fontFamily: fonts.display, fontSize: size, lineHeight: Math.round(size * 1.14), textTransform: 'uppercase', color: t.ink }}>{props.children}</Text>;
}

/** A line that matters: a day, a section, who is with you. */
export function Moment(props: { children: ReactNode; testID?: string; style?: TextStyle }) {
  const t = useTheme();
  return <Text testID={props.testID} style={[{ fontFamily: fonts.strong, fontSize: 20, lineHeight: 27, letterSpacing: -0.2, color: t.ink }, props.style]}>{props.children}</Text>;
}

export function Body(props: { children: ReactNode; soft?: boolean; style?: TextStyle; testID?: string }) {
  const t = useTheme();
  return <Text testID={props.testID} style={[{ fontFamily: fonts.text, fontSize: 16, lineHeight: 24, color: props.soft ? t.muted : t.ink }, props.style]}>{props.children}</Text>;
}

export function Oops(props: { children: ReactNode }) {
  const t = useTheme();
  return <Text accessibilityRole="alert" style={{ fontFamily: fonts.strong, color: t.alert, fontSize: 16, lineHeight: 23 }}>{props.children}</Text>;
}

/** A labelled text field on a soft panel. */
export function Field(props: TextInputProps & { label: string; flex?: number }) {
  const t = useTheme();
  const { label, flex, style, ...rest } = props;
  return (
    <View style={{ flex }}>
      <Text style={{ fontFamily: fonts.strong, fontSize: 15, color: t.ink, marginBottom: 6 }}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={t.muted} {...rest}
        style={[{ fontFamily: fonts.text, fontSize: 17, color: t.ink, backgroundColor: t.soft, borderRadius: radius.field, paddingHorizontal: 16, paddingVertical: 12, minHeight: 52 }, style]} />
    </View>
  );
}

/** One row in a list: a label, an optional quiet line under it, and an arrow. */
export function Row(props: { label: string; sub?: string; onPress: () => void; danger?: boolean; disabled?: boolean; testID?: string; /** Shown instead of the label after a tap (e.g. "Copied"). */ done?: string }) {
  const t = useTheme();
  const colour = props.danger ? t.alert : t.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={props.label} testID={props.testID} disabled={props.disabled} onPress={props.onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 12, borderTopWidth: 2, borderTopColor: t.line, opacity: props.disabled ? 0.45 : pressed ? 0.6 : 1 })}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: fonts.strong, fontSize: 17, lineHeight: 23, color: colour }}>{props.done ?? props.label}</Text>
        {props.sub ? <Text style={{ fontFamily: fonts.text, fontSize: 14, lineHeight: 20, color: t.muted }}>{props.sub}</Text> : null}
      </View>
      <Text style={{ fontFamily: fonts.strong, fontSize: 18, color: colour }}>{props.done ? '✓' : '→'}</Text>
    </Pressable>
  );
}

/** The few places in a goal, as plain words along the bottom. */
export function Tabs<T extends string>(props: { tabs: { id: T; label: string }[]; now: T; onPick: (id: T) => void }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.ground }}>
      <View accessibilityRole="tablist" style={[column, { flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 6 }]}>
        {props.tabs.map(({ id, label }) => {
          const on = id === props.now;
          return (
            <Pressable key={id} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => props.onPick(id)}
              style={{ minHeight: 48, minWidth: 56, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: on ? fonts.strong : fonts.text, fontSize: 15, color: on ? t.ink : t.muted }}>{label}</Text>
              <View style={{ height: 3, width: 20, borderRadius: 2, marginTop: 4, backgroundColor: on ? t.ink : 'transparent' }} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
