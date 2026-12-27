import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { startNewVersion, useUpdateReady } from '../samples/updates';
import { useSignOut } from '../samples/use-sync';
import { PIN_LENGTH, pinProblem } from '../session/session';
import { useSession } from '../session/session-provider';
import { NumberPad, PinDots } from '../ui/number-pad';
import { Button, Text, Title } from '../ui/parts';
import { colours, fonts, space } from '../ui/theme';

/** Time to see the last dot before the page answers. */
const LAST_DOT_MS = 120;

/** Below this height, the page leaves out the initials so that everything fits without scrolling. */
const SHORT_SCREEN = 700;

export default function Pin() {
  const { state, choosePin, unlock } = useSession();
  const { ask, busy: leaving } = useSignOut();
  const [pin, setPin] = useState('');
  const [first, setFirst] = useState<string | null>(null);
  const [problem, setProblem] = useState<string>();
  const [shakes, setShakes] = useState(0);
  const typed = useRef('');
  const busy = useRef(false);
  const isShort = useWindowDimensions().height < SHORT_SCREEN;
  const isNew = state.step === 'newPin';
  const session = 'session' in state ? state.session : null;

  // Nobody loses anything here: the page stays the same, and a form behind the lock has its draft.
  const updateReady = useUpdateReady();
  const isUntouched = !isNew && pin === '' && !problem && !leaving;
  useEffect(() => {
    if (updateReady && isUntouched) {
      startNewVersion();
    }
  }, [updateReady, isUntouched]);

  const show = (digits: string) => {
    typed.current = digits;
    setPin(digits);
  };

  /** Gives the problem with a full PIN, or undefined. */
  const complete = async (digits: string) => {
    if (!isNew) {
      const triesLeft = await unlock(digits);
      return triesLeft ? `Wrong PIN. ${triesLeft} ${triesLeft === 1 ? 'try' : 'tries'} left.` : undefined;
    }
    if (first === null) {
      const found = pinProblem(digits) ?? undefined;
      if (!found) {
        setFirst(digits);
      }
      return found;
    }
    if (first !== digits) {
      setFirst(null);
      return 'The two PINs are not the same. Choose a PIN again.';
    }
    await choosePin(digits);
    return undefined;
  };

  const addDigit = async (digit: string) => {
    if (busy.current) {
      return;
    }
    show(typed.current + digit);
    setProblem(undefined);
    if (typed.current.length < PIN_LENGTH) {
      return;
    }
    busy.current = true;
    await new Promise(done => setTimeout(done, LAST_DOT_MS));
    const found = await complete(typed.current).catch(() => 'Could not check the PIN. Try again.');
    setProblem(found);
    if (found) {
      setShakes(count => count + 1);
    }
    show('');
    busy.current = false;
  };

  const askToSignInAgain = (title: string, who: string) => (
    ask(title, `${who} The app sends your unsent samples first. You need an internet connection.`, 'Sign In')
  );

  const line = !isNew ? 'Enter your PIN' : first === null ? 'Choose a PIN with 4 digits' : 'Enter the PIN again';
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.page} bounces={false}>
        <View style={{ alignItems: 'center' }}>
          {!isShort && (
            <View style={styles.initials} accessible={false}>
              <Text style={styles.initialsText}>{initials(session?.userName ?? '')}</Text>
            </View>
          )}
          <Title style={{ textAlign: 'center' }}>{session?.userName}</Title>
          <Text style={{ color: colours.textMuted }}>{session?.roleName}</Text>
        </View>

        <View style={{ alignItems: 'center', gap: space.small }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 16 }}>{line}</Text>
          <PinDots filled={pin.length} length={PIN_LENGTH} shakes={shakes} />
          <Text accessibilityLiveRegion="assertive" style={styles.problem}>{problem ?? ' '}</Text>
        </View>

        <NumberPad onDigit={addDigit} onDelete={() => !busy.current && show(typed.current.slice(0, -1))} />

        <View style={styles.actions}>
          {!isNew && (
            <Button
              quiet label="Forgot PIN?"
              onPress={() => askToSignInAgain('Forgot PIN?', 'Sign in again with your password.')}
            />
          )}
          <Button
            quiet label="Switch User" busy={leaving}
            onPress={() => askToSignInAgain('Switch User?', 'The next user signs in with their own username and password.')}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return [words[0], words.length > 1 ? words.at(-1) : undefined]
    .map(word => word ? [...word][0].toUpperCase() : '').join('');
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'space-evenly', padding: space.medium, gap: space.small },
  initials: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: colours.primary, alignItems: 'center',
    justifyContent: 'center', marginBottom: 12,
  },
  initialsText: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 34, color: colours.surface },
  problem: { color: colours.danger, textAlign: 'center', minHeight: 44 },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: space.medium },
});
