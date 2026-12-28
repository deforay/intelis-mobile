import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { pagesOf } from '../forms';
import { tabletOf } from '../samples/tablet';
import { listSamples, unsentOfOthers, unsentElsewhere } from '../samples/samples';
import { prepare, sendSamples, sync } from '../samples/sync';
import { doneRows, failRows, setupRows, tellRow, type StepRow } from '../samples/setup';
import { TESTS, type Test } from '../samples/tests';
import { useSynced } from '../samples/synced';
import { startNewVersion, useUpdateReady } from '../samples/updates';
import { syncSoon } from '../samples/use-auto-sync';
import { describe, useServerJob, useSignOut } from '../samples/use-sync';
import { readSetting } from '../db/settings';
import { readable, toMinute } from '../forms/shared/dates';
import { versionText } from '../server/device';
import { readReference, type Reference } from '../server/reference';
import { entersResults, may, uses } from '../session/may';
import { countUnsent } from '../session/session';
import { useOpenSession } from '../session/session-provider';
import { Icon } from '../ui/icon';
import { useMessages } from '../ui/messages';
import { Line, MenuRow, SmallButton, TextButton } from '../ui/menu';
import { Button, Card, Notice, Text, Title } from '../ui/parts';
import { Setup } from '../ui/setup';
import { colours, fonts, space } from '../ui/theme';

/** Time to see the last tick before the home page opens. */
const LAST_TICK_MS = 700;

const host = (url: string) => url.replace(/^https?:\/\//, '');
const count = (total: number) => `${total} ${total === 1 ? 'sample' : 'samples'}`;

export default function Home() {
  const { db, session } = useOpenSession();
  const [unsent, setUnsent] = useState(0);
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  const { count: syncs, expired } = useSynced();
  const [others, setOthers] = useState<{ userId: string; total: number }[]>([]);
  const [elsewhere, setElsewhere] = useState<{ url: string; total: number }[]>([]);
  const [waiting, setWaiting] = useState<Partial<Record<Test, number>>>({});
  const [reference, setReference] = useState<Reference | null>();
  /** The steps after a sign-in. Null when the tablet has its data, undefined until the app knows. */
  const [setup, setSetup] = useState<StepRow[] | null>();
  const { ask, tell } = useMessages();
  const { busy, problem, run } = useServerJob();
  const leaving = useSignOut();
  const updateReady = useUpdateReady();

  const refresh = useCallback(async () => {
    setUnsent(await countUnsent(db, session.userId));
    setSyncedAt(await readSetting<number>(db, 'requests_at'));
    setOthers(await unsentOfOthers(db, session));
    setReference(await readReference(db, session.url));
    setElsewhere(await unsentElsewhere(db, session.url));
    const counts: Partial<Record<Test, number>> = {};
    for (const test of TESTS.filter(one => entersResults(session, one))) {
      counts[test] = (await listSamples(db, test, session)).filter(({ values }) => !pagesOf[test].isDecided(values)).length;
    }
    setWaiting(counts);
  }, [db, session]);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh, syncs]));

  const getLists = useCallback(() => run(() => prepare(tabletOf(db))).then(refresh).then(syncSoon), [db, run, refresh]);
  const setUp = useCallback(async () => {
    setSetup(setupRows(session));
    const isDone = await run(async () => {
      await prepare(tabletOf(db), (step, count) => setSetup(rows => rows && tellRow(rows, step, count)));
      return true;
    });
    if (!isDone) {
      setSetup(rows => rows && failRows(rows));
      return;
    }
    setSetup(rows => rows && doneRows(rows));
    await refresh();
    await new Promise(done => setTimeout(done, LAST_TICK_MS));
    setSetup(null);
    syncSoon();
  }, [db, session, run, refresh]);
  useEffect(() => {
    (async () => {
      const isNew = await readReference(db, session.url) === null || await readSetting(db, 'requests_at') === null;
      if (isNew) {
        await setUp();
      } else {
        setSetup(null);
        await getLists();
      }
    })();
  }, [db, session.url, setUp, getLists]);

  const syncNow = async () => {
    const synced = await run(() => sync(tabletOf(db)));
    await refresh();
    if (synced) {
      tell(describe(synced) || 'Your samples are all sent. No new results.', synced.refused.length > 0 ? 'warning' : 'done');
    }
  };

  const updateNow = async () => {
    if (!await startNewVersion()) {
      tell('The app is syncing. Try again in a moment.', 'warning');
    }
  };

  const othersTotal = others.reduce((sum, one) => sum + one.total, 0);
  const sendForOthers = async () => {
    const goes = await ask({
      icon: 'send', action: 'Send', title: `Send ${count(othersTotal)}?`,
      text: `${othersTotal === 1 ? 'It goes' : 'They go'} to ${host(session.url)}. InteLIS also records that you sent ${othersTotal === 1 ? 'it' : 'them'}.`,
    });
    if (!goes) {
      return;
    }
    const sent = await run(() => sendSamples(tabletOf(db), others.map(one => one.userId)));
    await refresh();
    if (sent) {
      tell([
        sent.sent > 0 && `${count(sent.sent)} sent.`,
        sent.refused.length > 0 && `InteLIS did not accept ${count(sent.refused.length)}: ${sent.refused[0].reason}`,
      ].filter(Boolean).join(' '), sent.refused.length > 0 ? 'warning' : 'done');
    }
  };

  const tests = TESTS.filter(test => pagesOf[test].forms[session.form] && uses(session, test));
  const hasForm = TESTS.some(test => pagesOf[test].forms[session.form]);
  if (setup === undefined) {
    return null;
  }
  if (setup !== null) {
    const goOn = () => { setSetup(null); refresh(); };
    return <Setup from={host(session.url)} rows={setup} problem={problem} busy={busy} onRetry={setUp} onContinue={goOn} />;
  }
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: space.medium, gap: space.medium }}>
        <View>
          <Title>Hello, {session.userName}</Title>
          <Text style={{ color: colours.textMuted }}>{session.roleName}</Text>
        </View>
        {updateReady && (
          <Card style={{ paddingVertical: space.small, paddingHorizontal: space.medium, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ flex: 1 }}>A new version of the app is ready</Text>
            <TextButton label="Update Now" busy={busy} onPress={updateNow} />
          </Card>
        )}
        {problem && <View><Notice>{problem}</Notice></View>}
        {expired && !problem && <Notice tone="warning">Your sign-in has expired. Tap Sync Now to sign in again.</Notice>}
        {!hasForm && <Notice tone="warning">The forms of your country are not in this app yet.</Notice>}
        {others.length > 0 && (
          <Notice
            tone="warning"
            action={{ label: othersTotal === 1 ? 'Send It Now' : 'Send Them Now', onPress: sendForOthers, busy }}
          >
            {others.map(({ userId, total }) => (
              `${count(total)} from ${reference?.userNames[userId] ?? 'another user'} ${total === 1 ? 'is' : 'are'} not sent yet.`
            )).join('\n')}
          </Notice>
        )}

        {reference && elsewhere.map(({ url, total }) => (
          <Notice key={url} tone="warning">
            {url
              ? `${count(total)} on this tablet ${total === 1 ? 'belongs' : 'belong'} to ${host(url)}. Sign in to that server to send ${total === 1 ? 'it' : 'them'}.`
              : `${count(total)} from the old app ${total === 1 ? 'has' : 'have'} a clinic that this server does not know. Sign in as the user who added ${total === 1 ? 'it' : 'them'}.`}
          </Notice>
        ))}

        {reference === null && tests.length > 0 && (busy
          ? <Text style={{ color: colours.textMuted }}>Getting the lists from InteLIS…</Text>
          : <Button label="Get the Lists From InteLIS" onPress={getLists} />
        )}
        {reference && tests.map(test => {
          const { fullName, icon } = pagesOf[test];
          const open = (list?: string) => router.push({ pathname: '/[test]', params: list ? { test, list } : { test } });
          const views = may(session, test, `${test}-requests`, 'view');
          const rows: ComponentProps<typeof MenuRow>[] = [
            ...(views ? [{ icon: 'list' as const, label: 'Requests', onPress: () => open() }] : []),
            ...(entersResults(session, test)
              ? [{ icon: 'edit' as const, label: 'Enter Results', count: waiting[test], onPress: () => open('waiting') }] : []),
            ...(views ? [{ icon: 'results' as const, label: 'Results', onPress: () => open('results') }] : []),
          ];
          return (
            <Card key={test} style={{ padding: 0, overflow: 'hidden' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: space.medium }}>
                <Icon name={icon} size={24} color={colours.primary} />
                <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 17 }}>{fullName}</Text>
                {may(session, test, `${test}-requests`, 'add') && (
                  <SmallButton
                    icon="add" text="New" label={`New ${pagesOf[test].name} Request`}
                    onPress={() => router.push({ pathname: '/[test]/form', params: { test } })}
                  />
                )}
              </View>
              {rows.map(row => <View key={row.label}><Line /><MenuRow {...row} /></View>)}
            </Card>
          );
        })}

        <Card style={{ paddingVertical: space.small, paddingHorizontal: space.medium, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text>{unsent === 0 ? 'Your samples are all sent' : `${count(unsent)} not sent yet`}</Text>
            {syncedAt !== null && <Text style={{ fontSize: 14, color: colours.textMuted }}>Last sync {readable(toMinute(new Date(syncedAt)))}</Text>}
          </View>
          <TextButton label={busy ? 'Syncing…' : 'Sync Now'} onPress={syncNow} busy={busy} />
        </Card>
        <Button
          quiet icon="signOut" label="Log Out" busy={leaving.busy}
          onPress={() => leaving.ask('Log Out?', 'The app sends your unsent samples first. You need an internet connection to sign in again.', 'Log Out')}
        />
        <Text style={{ fontSize: 13, color: colours.textMuted, textAlign: 'center' }}>{versionText}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}
