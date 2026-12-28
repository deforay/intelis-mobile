import { useState, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text as PlainText, TextInput, View,
  type TextInputInstance, type TextInputProps, type TextProps, type ViewProps,
} from 'react-native';
import { Icon, type IconName } from './icon';
import { colours, corner, fonts, space, touch } from './theme';

export function Text({ style, ...props }: TextProps) {
  return <PlainText {...props} style={[styles.text, style]} />;
}

export function Title({ style, ...props }: TextProps) {
  return <Text accessibilityRole="header" {...props} style={[styles.title, style]} />;
}

export function Card({ style, ...props }: ViewProps) {
  return <View {...props} style={[styles.card, style]} />;
}

export function Button({ label, onPress, busy = false, disabled = false, quiet = false, outlined = false, danger = false, oneLine = false, icon }: {
  label: string; onPress: () => void; busy?: boolean; disabled?: boolean; quiet?: boolean; outlined?: boolean; danger?: boolean;
  /** Makes a long label smaller, to keep it on one line. */
  oneLine?: boolean; icon?: IconName;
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
            <Text
              style={[styles.buttonLabel, isLight && { color: colours.primary }, oneLine && { flexShrink: 1 }]}
              numberOfLines={oneLine ? 1 : undefined} adjustsFontSizeToFit={oneLine}
            >
              {label}
            </Text>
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

/** A typed answer of a long form. Its label is inside the box: large while the box is empty, small above the answer. */
export function FormField({ label, value, error, ...input }: TextInputProps & { label: string; value: string; error?: string }) {
  const [typing, setTyping] = useState(false);
  const isEmpty = value === '' && !typing;
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={[formBox.box, typing && { borderColor: colours.primary }, error !== undefined && { borderColor: colours.danger }]}>
        <View style={{ flex: 1 }}>
          <Text importantForAccessibility="no" style={[formBox.label, isEmpty && { opacity: 0 }]}>{label}</Text>
          <TextInput
            accessibilityLabel={label} accessibilityHint={error} {...input} value={value}
            onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} style={formBox.input}
          />
          {isEmpty && (
            <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={formBox.empty}>
              <Text style={formBox.emptyLabel}>{label}</Text>
            </View>
          )}
        </View>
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
  card: { backgroundColor: colours.surface, borderRadius: corner, padding: space.medium + 4, elevation: 1 },
  button: {
    minHeight: touch, borderRadius: corner, backgroundColor: colours.primary, flexDirection: 'row',
    gap: space.small, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.medium,
  },
  buttonQuiet: { backgroundColor: 'transparent' },
  buttonOutlined: { borderWidth: 1, borderColor: colours.border },
  buttonLabel: { fontFamily: fonts.medium, fontSize: 16, color: colours.surface },
  label: { fontFamily: fonts.medium, fontSize: 14, marginBottom: 6 },
  box: {
    flexDirection: 'row', alignItems: 'center', minHeight: touch, borderWidth: 1, borderColor: colours.border,
    borderRadius: corner, backgroundColor: colours.surface,
  },
  input: {
    flex: 1, minHeight: touch, paddingHorizontal: 12, fontFamily: fonts.regular, fontSize: 16, color: colours.text,
  },
  icon: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center' },
  error: { color: colours.danger, fontSize: 13, marginTop: 4 },
  noticeAction: { minHeight: touch, marginBottom: -12, justifyContent: 'center' },
  notice: { flexDirection: 'row', gap: 10, borderRadius: corner, padding: 12, marginBottom: space.medium },
});

/** The look of one answer in a long form: a line, not a box. */
export const formBox = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', minHeight: 56, borderBottomWidth: 1, borderColor: colours.line },
  label: { fontSize: 13, lineHeight: 18, color: colours.textMuted, paddingTop: 6 },
  input: { minHeight: 30, paddingHorizontal: 0, paddingTop: 0, paddingBottom: 6, fontFamily: fonts.regular, fontSize: 16, color: colours.text },
  empty: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'center' },
  emptyLabel: { fontSize: 16, color: colours.label },
});
