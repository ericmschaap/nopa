import type { ReactNode } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { fonts, useTheme } from './theme';
import { radius } from './tokens';

export function Button(props: { label: string; onPress: () => void; kind?: 'main' | 'plain' | 'text'; disabled?: boolean; style?: ViewStyle; testID?: string; danger?: boolean; /** Sits on a plum card. */ onCard?: boolean }) {
  const t = useTheme();
  const kind = props.kind ?? 'plain';
  const fg = props.onCard ? t.onCard : t.ink;
  if (kind === 'text') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={props.label} testID={props.testID} disabled={props.disabled} onPress={props.onPress}
        style={[{ minHeight: 44, justifyContent: 'center', alignSelf: 'center', opacity: props.disabled ? 0.45 : 1 }, props.style]}>
        <Text style={{ fontFamily: fonts.text, fontSize: 16, color: props.onCard ? t.onCard : t.muted, opacity: props.onCard ? 0.75 : 1, textDecorationLine: 'underline', textDecorationColor: props.onCard ? t.onCard : t.muted }}>{props.label}</Text>
      </Pressable>
    );
  }
  // main: a lime pill (or the alert colour for a destructive step); plain: an outlined pill.
  const main = kind === 'main';
  const fill = props.danger ? t.alert : t.action;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={props.label} testID={props.testID} disabled={props.disabled} onPress={props.onPress}
      style={[{
        minHeight: 54, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, opacity: props.disabled ? 0.45 : 1,
        borderWidth: main ? 0 : 2, borderColor: props.danger ? t.alert : fg, backgroundColor: main ? fill : 'transparent',
      }, props.style]}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 17, color: main ? (props.danger ? t.ground : t.onAction) : props.danger ? t.alert : fg }}>{props.label}</Text>
    </Pressable>
  );
}

export function Title(props: { children: ReactNode; testID?: string }) {
  const t = useTheme();
  return <Text accessibilityRole="header" testID={props.testID} style={{ fontFamily: fonts.display, fontSize: 40, lineHeight: 42, letterSpacing: -1, color: t.ink }}>{props.children}</Text>;
}

/** A smaller display line: a day, a moment, a section. */
export function Moment(props: { children: ReactNode; testID?: string; style?: TextStyle }) {
  const t = useTheme();
  return <Text testID={props.testID} style={[{ fontFamily: fonts.display, fontSize: 26, lineHeight: 29, letterSpacing: -0.6, color: t.ink }, props.style]}>{props.children}</Text>;
}

export function Body(props: { children: ReactNode; soft?: boolean; style?: TextStyle; testID?: string }) {
  const t = useTheme();
  return <Text testID={props.testID} style={[{ fontFamily: fonts.text, fontSize: 17, lineHeight: 25, color: props.soft ? t.muted : t.ink }, props.style]}>{props.children}</Text>;
}

export function Oops(props: { children: ReactNode }) {
  const t = useTheme();
  return <Text accessibilityRole="alert" style={{ fontFamily: fonts.text, color: t.alert, fontSize: 16 }}>{props.children}</Text>;
}

/** A labelled text field on a soft panel. */
export function Field(props: TextInputProps & { label: string; flex?: number }) {
  const t = useTheme();
  const { label, flex, style, ...rest } = props;
  return (
    <View style={{ flex }}>
      <Text style={{ fontFamily: fonts.text, fontSize: 15, color: t.muted, marginBottom: 6 }}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={t.muted} {...rest}
        style={[{ fontFamily: fonts.text, fontSize: 17, color: t.ink, backgroundColor: t.soft, borderRadius: radius.field, paddingHorizontal: 16, paddingVertical: 12, minHeight: 50 }, style]} />
    </View>
  );
}

export function Rule() {
  const t = useTheme();
  return <View style={{ height: 2, borderRadius: 1, backgroundColor: t.line }} />;
}
