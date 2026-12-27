import type { ReactNode, Ref } from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text as PlainText, TextInput, View,
  type TextInputInstance, type TextInputProps, type TextProps, type ViewProps,
} from 'react-native';
import { Icon, type IconName } from './icon';
import { colours, fonts, space, touch } from './theme';

export function Text({ style, ...props }: TextProps) {
  return <PlainText {...props} style={[styles.text, style]} />;
}

export function Title({ style, ...props }: TextProps) {
  return <Text accessibilityRole="header" {...props} style={[styles.title, style]} />;
}

export function Card({ style, ...props }: ViewProps) {
  return <View {...props} style={[styles.card, style]} />;
}

export function Button({ label, onPress, busy = false, disabled = false, quiet = false, outlined = false, danger = false, icon }: {
  label: string; onPress: () => void; busy?: boolean; disabled?: boolean; quiet?: boolean; outlined?: boolean; danger?: boolean; icon?: IconName;
}) {
  const isLight = quiet || outlined;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ busy, disabled: busy || disabled }} disabled={busy || disabled} onPress={onPress}
      style={({ pressed }) => [
        disabled && { opacity: 0.5 },
        styles.button, isLight && styles.buttonQuiet, outlined && styles.buttonOutlined, danger && { backgroundColor: colours.danger },
        pressed && { backgroundColor: isLight ? colours.primarySoft : danger ? colours.dangerDark : colours.primaryDark },
      ]}
    >
      {busy
        ? <ActivityIndicator color={isLight ? colours.primary : colours.surface} />
        : (
          <>
            {icon && <Icon name={icon} size={20} color={isLight ? colours.primary : colours.surface} />}
            <Text style={[styles.buttonLabel, isLight && { color: colours.primary }]}>{label}</Text>
          </>
        )}
    </Pressable>
  );
}

export function TextField({ label, error, icon, onIconPress, iconLabel, inputRef, ...input }: TextInputProps & {
  label: string; error?: string; icon?: IconName; onIconPress?: () => void; iconLabel?: string; inputRef?: Ref<TextInputInstance>;
}) {
  return (
    <View style={{ marginBottom: space.medium }}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, error !== undefined && { borderColor: colours.danger }]}>
        <TextInput
          ref={inputRef} accessibilityLabel={label} accessibilityHint={error} placeholderTextColor={colours.textMuted}
          {...input} style={styles.input}
        />
        {icon && (
          <Pressable
            disabled={!onIconPress} onPress={onIconPress} style={styles.icon} accessible={!!onIconPress}
            accessibilityRole="button" accessibilityLabel={iconLabel}
          >
            <Icon name={icon} size={22} color={colours.primary} />
          </Pressable>
        )}
      </View>
      {error !== undefined && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    </View>
  );
}

export function Notice({ children, tone = 'danger', action }: {
  children: ReactNode; tone?: 'danger' | 'warning'; action?: { label: string; onPress: () => void; busy?: boolean };
}) {
  const [front, back] = tone === 'danger'
    ? [colours.danger, colours.dangerSoft]
    : [colours.warning, colours.warningSoft];
  return (
    <View accessibilityLiveRegion="assertive" style={[styles.notice, { backgroundColor: back }]}>
      <Icon name="warning" size={20} color={front} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: front }}>{children}</Text>
        {action && (
          <Pressable
            accessibilityRole="button" accessibilityState={{ busy: action.busy, disabled: action.busy }} disabled={action.busy}
            onPress={action.onPress} style={({ pressed }) => [styles.noticeAction, (pressed || action.busy) && { opacity: 0.6 }]}
          >
            <Text style={{ fontFamily: fonts.bold, color: front }}>{action.label}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colours.text },
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32 },
  card: { backgroundColor: colours.surface, borderRadius: 16, padding: space.medium + 4, elevation: 1 },
  button: {
    minHeight: touch, borderRadius: 10, backgroundColor: colours.primary, flexDirection: 'row',
    gap: space.small, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.medium,
  },
  buttonQuiet: { backgroundColor: 'transparent' },
  buttonOutlined: { borderWidth: 1, borderColor: colours.border },
  buttonLabel: { fontFamily: fonts.medium, fontSize: 16, color: colours.surface },
  label: { fontFamily: fonts.medium, fontSize: 14, marginBottom: 6 },
  box: {
    flexDirection: 'row', alignItems: 'center', minHeight: touch, borderWidth: 1, borderColor: colours.border,
    borderRadius: 10, backgroundColor: colours.surface,
  },
  input: {
    flex: 1, minHeight: touch, paddingHorizontal: 12, fontFamily: fonts.regular, fontSize: 16, color: colours.text,
  },
  icon: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center' },
  error: { color: colours.danger, fontSize: 13, marginTop: 4 },
  noticeAction: { minHeight: touch, marginBottom: -12, justifyContent: 'center' },
  notice: { flexDirection: 'row', gap: 10, borderRadius: 10, padding: 12, marginBottom: space.medium },
});
