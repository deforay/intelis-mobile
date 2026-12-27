import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { StepRow } from '../samples/setup';
import { Icon } from './icon';
import { Line } from './menu';
import { Button, Card, Notice, Text, Title } from './parts';
import { colours, fonts, space } from './theme';

const icons = {
  waiting: { name: 'notChosen', color: colours.border },
  done: { name: 'done', color: colours.done },
  failed: { name: 'warning', color: colours.danger },
} as const;
const spoken = { waiting: 'waiting', running: 'in progress', done: 'done', failed: 'failed' };

/** Shows what the app gets from InteLIS after a sign-in. */
export function Setup({ from, rows, problem, busy, onRetry, onContinue }: {
  from: string; rows: StepRow[]; problem?: string; busy: boolean; onRetry: () => void; onContinue: () => void;
}) {
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: space.medium, paddingTop: space.large * 2, gap: space.medium }}>
        <View style={{ gap: 4 }}>
          <Title>Setting Up</Title>
          <Text style={{ color: colours.textMuted }}>The app gets your data from {from}. This happens once after you sign in.</Text>
        </View>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {rows.map(({ step, label, state, detail }, index) => (
            <View key={step}>
              {index > 0 && <Line />}
              <View
                accessible accessibilityLiveRegion="polite" accessibilityLabel={[label, detail ?? spoken[state]].join(', ')}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: space.medium, minHeight: 72 }}
              >
                <View style={{ width: 24, alignItems: 'center' }}>
                  {state === 'running'
                    ? <ActivityIndicator color={colours.primary} />
                    : <Icon {...icons[state]} size={24} filled={state === 'done'} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[{ fontFamily: fonts.medium }, state === 'waiting' && { color: colours.textMuted }]}>{label}</Text>
                  {detail && <Text style={{ fontSize: 14, color: colours.textMuted }}>{detail}</Text>}
                </View>
              </View>
            </View>
          ))}
        </Card>
        {problem && !busy && (
          <View style={{ gap: space.small }}>
            <Notice>{problem}</Notice>
            <Button label="Try Again" onPress={onRetry} />
            <Button quiet label="Continue Anyway" onPress={onContinue} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
