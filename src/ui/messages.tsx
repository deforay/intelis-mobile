import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './icon';
import { Button, Text } from './parts';
import { colours, corner, fonts, space } from './theme';

interface Question {
  title: string;
  text: string;
  /** The button that goes on. The other one is Cancel, unless `stay` names it. */
  action: string;
  stay?: string;
  icon: IconName;
  /** The user loses something. */
  danger?: boolean;
}

interface Toast { text: string; tone: 'done' | 'warning' }

interface Messages {
  /** Asks before an action. Gives false when the user cancels, or when the app locks. */
  ask(question: Question): Promise<boolean>;
  /** Tells how an action ended. It goes away by itself. */
  tell(text: string, tone?: Toast['tone']): void;
}

const Context = createContext<Messages | null>(null);

/** Long enough to read. A longer text stays longer. */
const readingTime = (text: string) => Math.max(3500, text.length * 70);

/** `page` is the step of the session. A message does not outlive it, so nothing shows on top of the PIN page. */
export function MessageProvider({ page, children }: { page: string; children: ReactNode }) {
  const [question, setQuestion] = useState<Question | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const answer = useRef<(yes: boolean) => void>(undefined);

  const close = useCallback((yes: boolean) => {
    setQuestion(null);
    answer.current?.(yes);
    answer.current = undefined;
  }, []);
  useEffect(() => () => { close(false); setToast(null); }, [page, close]);

  const messages = useMemo<Messages>(() => ({
    ask: next => new Promise(resolve => {
      answer.current?.(false);
      answer.current = resolve;
      setToast(null);
      setQuestion(next);
    }),
    tell: (text, tone = 'done') => {
      setToast({ text, tone });
      AccessibilityInfo.announceForAccessibility(text);
    },
  }), []);
  const hideToast = useCallback(() => setToast(null), []);

  return (
    <Context.Provider value={messages}>
      {children}
      {toast && <ToastView key={toast.text} toast={toast} onGone={hideToast} />}
      {question && <Dialog question={question} onAnswer={close} />}
    </Context.Provider>
  );
}

export function useMessages(): Messages {
  const messages = useContext(Context);
  if (messages === null) {
    throw new Error('useMessages needs a MessageProvider.');
  }
  return messages;
}

function Dialog({ question, onAnswer }: { question: Question; onAnswer: (yes: boolean) => void }) {
  const { title, text, action, stay = 'Cancel', icon, danger = false } = question;
  const [front, back] = danger ? [colours.danger, colours.dangerSoft] : [colours.primary, colours.primarySoft];
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => onAnswer(false)}>
      <View style={styles.shade}>
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={() => onAnswer(false)} />
        <View accessibilityViewIsModal style={styles.dialog}>
          <View style={[styles.badge, { backgroundColor: back }]}><Icon name={icon} size={26} color={front} /></View>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Text style={styles.text}>{text}</Text>
          <View style={styles.buttons}>
            <View style={{ flex: 1 }}><Button outlined label={stay} onPress={() => onAnswer(false)} /></View>
            <View style={{ flex: 1 }}><Button danger={danger} label={action} onPress={() => onAnswer(true)} /></View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function ToastView({ toast, onGone }: { toast: Toast; onGone: () => void }) {
  const { bottom } = useSafeAreaInsets();
  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const move = (toValue: number) => Animated.timing(shown, { toValue, duration: 180, useNativeDriver: true });
    move(1).start();
    const timer = setTimeout(() => move(0).start(onGone), readingTime(toast.text));
    return () => clearTimeout(timer);
  }, [shown, toast, onGone]);
  const isDone = toast.tone === 'done';
  return (
    <Animated.View
      style={[styles.toast, {
        bottom: bottom + 88, opacity: shown,
        transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
      }]}
    >
      <Pressable accessibilityRole="alert" accessibilityHint="Closes the message" onPress={onGone} style={styles.toastRow}>
        <Icon name={isDone ? 'done' : 'warning'} filled size={22} color={isDone ? colours.toastDone : colours.toastWarning} />
        <Text style={{ flex: 1, color: colours.surface }}>{toast.text}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, justifyContent: 'center', padding: space.large, backgroundColor: 'rgba(16, 24, 40, 0.55)' },
  dialog: {
    width: '100%', maxWidth: 420, alignSelf: 'center', alignItems: 'center', padding: space.large, borderRadius: corner * 2,
    backgroundColor: colours.surface, elevation: 8,
  },
  badge: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 26, textAlign: 'center' },
  text: { marginTop: 6, marginBottom: 20, textAlign: 'center', color: colours.textMuted },
  buttons: { flexDirection: 'row', gap: 12 },
  toast: {
    position: 'absolute', left: space.medium, right: space.medium, borderRadius: corner, backgroundColor: colours.toast, elevation: 6,
  },
  toastRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space.medium, paddingVertical: 14 },
});
