import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { SplashScreen } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SessionProvider, useSession } from '../session/session-provider';
import { allowHttp } from '../server/device';
import { Notice } from '../ui/parts';
import { MessageProvider } from '../ui/messages';
import { syncInBackground } from '../samples/background-sync';
import { LookForUpdates } from '../samples/updates';
import { AutoSync } from '../samples/use-auto-sync';
import { colours, space } from '../ui/theme';

SplashScreen.preventAutoHideAsync();

export default function Layout() {
  const [fontsReady, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_700Bold });
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      {!allowHttp && <NoScreenshots />}
      <LookForUpdates />
      <Screens ready={fontsReady || fontError !== null} />
    </SessionProvider>
  );
}

/** Patient details must not end up in the gallery. A test build allows pictures. */
function NoScreenshots() {
  usePreventScreenCapture();
  return null;
}

function Screens({ ready }: { ready: boolean }) {
  const { state } = useSession();
  const show = ready && state.step !== 'opening';
  useEffect(() => {
    if (show) {
      SplashScreen.hide();
    }
  }, [show]);

  const { step } = state;
  useEffect(() => {
    if (step === 'open' || step === 'signedOut') {
      syncInBackground(step === 'open').catch(() => undefined);
    }
  }, [step]);

  if (!show) {
    return null;
  }
  if (state.step === 'failed') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: space.large, backgroundColor: colours.background }}>
        <Notice>{state.message} Do not remove the app. Ask your InteLIS administrator for help.</Notice>
      </View>
    );
  }
  return (
    <MessageProvider page={state.step}>
      {state.step === 'open' && <AutoSync db={state.db} />}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colours.background } }}>
        <Stack.Protected guard={state.step === 'open'}>
          <Stack.Screen name="index" />
          <Stack.Screen name="[test]/index" />
          <Stack.Screen name="[test]/form" />
          <Stack.Screen name="[test]/report" />
        </Stack.Protected>
        <Stack.Protected guard={state.step === 'newPin' || state.step === 'locked'}>
          <Stack.Screen name="pin" />
        </Stack.Protected>
        <Stack.Protected guard={state.step === 'signedOut'}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
    </MessageProvider>
  );
}
