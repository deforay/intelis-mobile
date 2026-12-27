import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Icon } from './icon';
import { Text } from './parts';
import { colours, fonts } from './theme';

/** One dot for each digit. They shake each time `shakes` goes up. */
export function PinDots({ filled, length, shakes }: { filled: number; length: number; shakes: number }) {
  const shift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (shakes > 0) {
      const steps = [10, -10, 8, -8, 4, 0];
      Animated.sequence(steps.map(toValue => (
        Animated.timing(shift, { toValue, duration: 50, useNativeDriver: true })
      ))).start();
    }
  }, [shakes, shift]);
  return (
    <Animated.View
      accessible accessibilityLabel={`${filled} of ${length} digits entered`}
      style={[styles.dots, { transform: [{ translateX: shift }] }]}
    >
      {Array.from({ length }, (_, i) => <View key={i} style={[styles.dot, i < filled && styles.dotFilled]} />)}
    </Animated.View>
  );
}

const ROWS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'delete']];

export function NumberPad({ onDigit, onDelete }: { onDigit: (digit: string) => void; onDelete: () => void }) {
  // Four rows must fit below the name on a small tablet.
  const size = Math.min(76, Math.max(56, useWindowDimensions().height * 0.09));
  return (
    <View style={{ gap: size * 0.18 }}>
      {ROWS.map(row => (
        <View key={row.join()} style={{ flexDirection: 'row', justifyContent: 'center', gap: size * 0.32 }}>
          {row.map(key => key === ''
            ? <View key="space" style={{ width: size, height: size }} />
            : (
              <Pressable
                key={key} accessibilityRole="button" accessibilityLabel={key === 'delete' ? 'Delete' : key}
                onPress={() => key === 'delete' ? onDelete() : onDigit(key)}
                style={({ pressed }) => [
                  styles.key, { width: size, height: size, borderRadius: size / 2 },
                  key === 'delete' && styles.keyPlain, pressed && styles.keyPressed,
                ]}
              >
                {key === 'delete'
                  ? <Icon name="backspace" size={26} color={colours.textMuted} />
                  : <Text style={styles.digit}>{key}</Text>}
              </Pressable>
            ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 20, paddingVertical: 8 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colours.primary },
  dotFilled: { backgroundColor: colours.primary },
  key: {
    alignItems: 'center', justifyContent: 'center', backgroundColor: colours.surface, borderWidth: 1,
    borderColor: colours.border,
  },
  keyPlain: { backgroundColor: 'transparent', borderWidth: 0 },
  keyPressed: { backgroundColor: colours.primarySoft, borderColor: colours.primary },
  digit: { fontFamily: fonts.medium, fontSize: 26, lineHeight: 34 },
});
