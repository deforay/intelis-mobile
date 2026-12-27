import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from './icon';
import { Text } from './parts';
import { colours, corner, fonts, space, touch } from './theme';

/** A page to open, as one line of a card. `count` says how much waits there. */
export function MenuRow({ icon, label, count = 0, onPress }: { icon: IconName; label: string; count?: number; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={count > 0 ? `${label}, ${count}` : label} onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colours.primarySoft }]}
    >
      <Icon name={icon} size={20} color={colours.textMuted} />
      <Text style={{ flex: 1, fontSize: 16 }}>{label}</Text>
      {count > 0 && <Text style={styles.count}>{count}</Text>}
      <Icon name="forward" size={16} color={colours.textMuted} />
    </Pressable>
  );
}

/** The one filled button of a card. `label` is what a screen reader says. */
export function SmallButton({ icon, text, label, onPress }: { icon: IconName; text: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}
      style={({ pressed }) => [styles.small, pressed && { backgroundColor: colours.primaryDark }]}
    >
      <Icon name={icon} size={18} color={colours.surface} />
      <Text style={{ fontFamily: fonts.medium, color: colours.surface }}>{text}</Text>
    </Pressable>
  );
}

/** An action inside a card, as text. */
export function TextButton({ label, onPress, busy = false }: { label: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={onPress}
      style={({ pressed }) => [styles.text, (pressed || busy) && { opacity: 0.6 }]}
    >
      <Text style={{ fontFamily: fonts.bold, color: colours.primary }}>{label}</Text>
    </Pressable>
  );
}

export const Line = () => <View style={styles.line} />;

const styles = StyleSheet.create({
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space.medium },
  count: { fontFamily: fonts.medium, color: colours.textMuted },
  small: {
    minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 12, paddingRight: 16,
    borderRadius: corner, backgroundColor: colours.primary,
  },
  text: { minHeight: touch, justifyContent: 'center' },
  line: { height: StyleSheet.hairlineWidth, marginLeft: space.medium, backgroundColor: colours.border },
});
