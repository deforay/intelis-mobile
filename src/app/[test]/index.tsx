import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { pagesOf } from '../../forms';
import { readable } from '../../forms/shared/dates';
import { ACCEPTED, isFinal, listSamples, type Sample } from '../../samples/samples';
import { useSynced } from '../../samples/synced';
import { may, readsResultOf } from '../../session/may';
import { useOpenSession } from '../../session/session-provider';
import { Page } from '../../ui/page';
import { Button, Text } from '../../ui/parts';
import { colours, corner, fonts, space, touch } from '../../ui/theme';

const LISTS = {
  requests: { title: (name: string) => `${name} Test Requests`, empty: 'No requests found', has: (_decided: boolean) => true },
  waiting: { title: (name: string) => `Enter ${name} Test Result`, empty: 'No requests waiting for a result', has: (decided: boolean) => !decided },
  results: { title: (name: string) => `${name} Test Results`, empty: 'No results found', has: (decided: boolean) => decided },
};

export default function Requests() {
  const { test: asked, list } = useLocalSearchParams<{ test: string; list?: string }>();
  const test = asked === 'eid' ? 'eid' : 'vl';
  const pages = pagesOf[test];
  const kind = list === 'waiting' || list === 'results' ? list : 'requests';
  const { title, empty, has } = LISTS[kind];
  const { db, session } = useOpenSession();
  const [samples, setSamples] = useState<Sample[]>();
  const [typed, setTyped] = useState('');
  const { count } = useSynced();
  useFocusEffect(useCallback(() => {
    if (may(session, test, `${test}-requests`, 'view')) {
      listSamples(db, test, session).then(setSamples);
    }
  }, [db, session, test, count]));

  const found = useMemo(() => {
    const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
    return samples?.filter(({ values, sampleCode, appSampleCode }) => {
      const text = [values[pages.patientId], values[pages.patientName], sampleCode, appSampleCode].join(' ').toLowerCase();
      return words.every(word => text.includes(word));
    }).filter(sample => has(pages.isDecided(sample.values)))
      .filter(sample => kind !== 'results' || readsResultOf(session, sample));
  }, [samples, typed, has, pages, kind, session]);
  const modeOf = (sample: Sample) => {
    if (kind === 'waiting') {
      return 'result';
    }
    return kind === 'requests' && sample.resultStatus !== ACCEPTED && may(session, test, `${test}-requests`, 'edit') ? 'edit' : 'view';
  };

  return (
    <Page title={title(pages.name)} onBack={() => router.back()}>
      {found && (
        <FlatList
          data={found} keyExtractor={sample => sample.appSampleCode} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: space.medium, paddingTop: 0, gap: 12 }}
          ListHeaderComponent={(
            <TextInput
              value={typed} onChangeText={setTyped} placeholder={pages.search} accessibilityLabel="Search"
              placeholderTextColor={colours.textMuted} autoCorrect={false} style={styles.search}
            />
          )}
          ListEmptyComponent={<Text style={{ color: colours.textMuted }}>{empty}</Text>}
          renderItem={({ item }) => (
            <Card
              sample={item} readsResult={readsResultOf(session, item)}
              onPress={() => router.push({ pathname: '/[test]/form', params: { test, code: item.appSampleCode, mode: modeOf(item) } })}
            />
          )}
        />
      )}
      {kind === 'requests' && may(session, test, `${test}-requests`, 'add') && (
        <View style={{ padding: space.medium }}>
          <Button icon="add" label="New Request" onPress={() => router.push({ pathname: '/[test]/form', params: { test } })} />
        </View>
      )}
    </Page>
  );
}

function Card({ sample, readsResult, onPress }: { sample: Sample; readsResult: boolean; onPress: () => void }) {
  const { values, names } = sample;
  const pages = pagesOf[sample.test];
  const [status, colour] = sample.refusedReason
    ? ['Not accepted', colours.danger]
    : sample.unsent ? ['Not sent', colours.warning]
      : !pages.isDecided(values) ? ['Awaiting result', colours.textMuted]
        : isFinal(sample) ? ['Result', colours.primary] : ['Awaiting approval', colours.warning];
  const isRejected = readsResult && values.isSampleRejected === 'yes';
  const result = readsResult ? pages.resultText(values) : '';
  const reason = names[pages.rejectionReason];
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, pressed && { backgroundColor: colours.primarySoft }]}>
      <View style={{ flexDirection: 'row', gap: space.small }}>
        <Text style={{ flex: 1, fontFamily: fonts.bold }}>{sample.sampleCode || sample.appSampleCode}</Text>
        <Text style={{ fontFamily: fonts.medium, color: colour }}>{status}</Text>
      </View>
      {values[pages.patientName] ? <Text>{values[pages.patientName]}</Text> : null}
      <Text style={styles.small}>{pages.patientIdLabel} {values[pages.patientId]}</Text>
      {values.sampleCollectionDate && <Text style={styles.small}>Collected {readable(values.sampleCollectionDate)}</Text>}
      {names.facilityId && <Text style={styles.small}>{names.facilityId}</Text>}
      {isRejected && <Text style={{ color: colours.danger }}>Rejected{reason ? `: ${reason}` : ''}</Text>}
      {!isRejected && result !== '' && <Text style={{ fontFamily: fonts.medium }}>Result: {result}</Text>}
      {sample.refusedReason !== '' && <Text style={[styles.small, { color: colours.danger }]}>{sample.refusedReason}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  search: {
    minHeight: touch, paddingHorizontal: 12, borderWidth: 1, borderColor: colours.border, borderRadius: corner,
    backgroundColor: colours.surface, fontFamily: fonts.regular, fontSize: 16, color: colours.text,
  },
  card: { backgroundColor: colours.surface, borderRadius: corner, borderWidth: 1, borderColor: colours.border, padding: space.medium, gap: 2 },
  small: { fontSize: 14, color: colours.textMuted },
});
