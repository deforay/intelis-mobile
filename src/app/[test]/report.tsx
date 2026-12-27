import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ReportView } from '../../../modules/report-view';
import { pagesOf } from '../../forms';
import { tabletOf } from '../../samples/tablet';
import { fetchReport } from '../../samples/report';
import { readSample } from '../../samples/samples';
import { useServerJob } from '../../samples/use-sync';
import { opensReportOf } from '../../session/may';
import { useOpenSession } from '../../session/session-provider';
import { Page } from '../../ui/page';
import { Button, Notice, Text } from '../../ui/parts';
import { colours, space } from '../../ui/theme';

/** The report as InteLIS prints it. The tablet never stores it, so each opening needs a connection. */
export default function Report() {
  const { test: asked, code } = useLocalSearchParams<{ test: string; code: string }>();
  const test = asked === 'eid' ? 'eid' : 'vl';
  const { db, session } = useOpenSession();
  const { busy, problem, run } = useServerJob();
  const [pdf, setPdf] = useState<string>();
  const [shown, setShown] = useState<'shown' | 'failed'>();

  // A report that nobody waits for any more must not arrive, such as after the app locks.
  const current = useRef<AbortController>(undefined);
  const load = useCallback(async () => {
    current.current?.abort();
    const mine = current.current = new AbortController();
    setPdf(undefined);
    setShown(undefined);
    const found = await run(async () => {
      const sample = await readSample(db, test, session, code);
      if (!sample || !opensReportOf(session, sample)) {
        throw new Error('No report for this user.');
      }
      return fetchReport(tabletOf(db), sample, mine.signal);
    });
    if (!mine.signal.aborted) {
      setPdf(found);
    }
  }, [db, session, test, code, run]);
  useEffect(() => {
    load();
    return () => current.current?.abort();
  }, [load]);

  const failure = problem ?? (shown === 'failed' ? 'This tablet cannot show the report.' : undefined);
  return (
    <Page title={`${pagesOf[test].name} Report`} onBack={() => router.back()}>
      {pdf && shown !== 'failed' && (
        <ReportView
          pdf={pdf} accessibilityLabel="Report" style={{ flex: 1 }} onShown={() => setShown('shown')} onFailed={() => setShown('failed')}
        />
      )}
      {failure ? (
        <View style={{ padding: space.medium }}>
          <Notice>{failure}</Notice>
          <Button label="Try Again" onPress={load} busy={busy} />
        </View>
      ) : shown !== 'shown' && (
        <View style={styles.wait}>
          <ActivityIndicator size="large" color={colours.primary} />
          <Text style={{ color: colours.textMuted }}>Getting the report</Text>
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  wait: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: space.medium, pointerEvents: 'none' },
});
