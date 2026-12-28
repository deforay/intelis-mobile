import { useEffect, useRef, useState } from 'react';
import {
  Image, KeyboardAvoidingView, Linking, Pressable, ScrollView, StyleSheet, View, type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ServerError } from '../server/client';
import { allowHttp, device, versionText } from '../server/device';
import { onBlocked } from '../session/blocked';
import { countUnsent, readLastSignIn } from '../session/session';
import { useSession } from '../session/session-provider';
import { checkEntry, signIn, SignInError, type Entry, type EntryErrors } from '../session/sign-in';
import { Button, Notice, Text, TextField, Title } from '../ui/parts';
import { colours, fonts, space, touch } from '../ui/theme';

const PRIVACY = 'https://deforay.github.io/intelis-mobile/privacy.html';

export default function SignIn() {
  const { state, signedIn } = useSession();
  const [entry, setEntry] = useState<Entry>({ url: '', userName: '', password: '' });
  const [errors, setErrors] = useState<EntryErrors>({});
  const [problem, setProblem] = useState(state.step === 'signedOut' ? state.reason : undefined);
  const [unsent, setUnsent] = useState(0);
  const [knownServer, setKnownServer] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const userName = useRef<TextInputInstance>(null);
  const password = useRef<TextInputInstance>(null);
  const edges = useSafeAreaInsets();
  const db = state.step === 'signedOut' ? state.db : null;

  useEffect(() => {
    if (db !== null) {
      readLastSignIn(db).then(last => {
        if (last) {
          setEntry(now => ({ ...now, url: last.url, userName: last.userName }));
          setKnownServer(true);
        }
      });
      const count = () => { countUnsent(db).then(setUnsent); };
      count();
      return onBlocked(count);
    }
    return undefined;
  }, [db]);

  const change = (field: keyof Entry) => (value: string) => {
    setEntry(now => ({ ...now, [field]: value }));
    setErrors(now => ({ ...now, [field]: undefined }));
  };

  const submit = async () => {
    const found = checkEntry(entry, allowHttp);
    setErrors(found);
    setProblem(undefined);
    if (found.url) {
      setKnownServer(false);
    }
    if (busy || Object.keys(found).length > 0) {
      return;
    }
    setBusy(true);
    try {
      await signedIn(await signIn(entry, device), entry.userName);
    } catch (error) {
      setProblem(error instanceof SignInError || error instanceof ServerError
        ? error.message
        : 'Could not sign in. Try again. If the problem continues, ask your InteLIS administrator.');
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled" bounces={false}
        contentContainerStyle={[styles.page, { paddingTop: edges.top + space.large, paddingBottom: edges.bottom + space.small }]}
      >
        <View style={styles.form}>
          <Image source={require('../../assets/logo.png')} style={styles.logo} accessible={false} />
          <Title style={styles.title}>InteLIS Mobile</Title>
          {problem && <Notice>{problem}</Notice>}
          {unsent > 0 && (
            <Notice tone="warning">
              {unsent === 1 ? '1 sample is' : `${unsent} samples are`} still on this tablet and not sent to InteLIS. Sign
              in to send {unsent === 1 ? 'it' : 'them'}.
            </Notice>
          )}
          {!knownServer && (
            <TextField
              label="Server URL" value={entry.url} onChangeText={change('url')} error={errors.url}
              placeholder="intelis.example.org" inputMode="url" autoCapitalize="none" autoCorrect={false}
              returnKeyType="next" onSubmitEditing={() => userName.current?.focus()} submitBehavior="submit"
            />
          )}
          <TextField
            label="Username" value={entry.userName} onChangeText={change('userName')} error={errors.userName}
            autoCapitalize="none" autoCorrect={false} autoComplete="username" returnKeyType="next"
            inputRef={userName} onSubmitEditing={() => password.current?.focus()} submitBehavior="submit"
          />
          <TextField
            label="Password" value={entry.password} onChangeText={change('password')} error={errors.password}
            icon={showPassword ? 'show' : 'hide'} onIconPress={() => setShowPassword(!showPassword)}
            iconLabel={showPassword ? 'Hide password' : 'Show password'} secureTextEntry={!showPassword}
            autoCapitalize="none" autoCorrect={false} returnKeyType="go" inputRef={password} onSubmitEditing={submit}
          />
          <Button label="Log in" onPress={submit} busy={busy} />
          {knownServer && (
            <Pressable
              accessibilityRole="button" accessibilityLabel="Change server" onPress={() => setKnownServer(false)}
              style={styles.server}
            >
              <Text numberOfLines={1} style={styles.serverName}>{entry.url.replace(/^https?:\/\//, '')}</Text>
              <Text style={styles.link}>Change</Text>
            </Pressable>
          )}
        </View>
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY)} style={styles.footer}>
          <Text style={styles.small}>Privacy Policy</Text>
        </Pressable>
        <Text style={[styles.small, { textAlign: 'center' }]}>{versionText}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.surface },
  page: { flexGrow: 1, paddingHorizontal: space.large },
  form: { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 400, alignSelf: 'center' },
  logo: { width: 56, height: 56, alignSelf: 'center' },
  title: { textAlign: 'center', marginTop: space.small, marginBottom: space.large + space.small },
  server: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.small, minHeight: touch,
    marginTop: space.small,
  },
  serverName: { flexShrink: 1, fontSize: 14, color: colours.textMuted },
  link: { fontFamily: fonts.medium, fontSize: 14, color: colours.primary },
  footer: { minHeight: touch, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: space.medium },
  small: { fontSize: 13, color: colours.textMuted },
});
