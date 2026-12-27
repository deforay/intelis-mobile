import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { pagesOf } from '../../forms';
import { toDay, toMinute } from '../../forms/shared/dates';
import { change, check, choicesOf, earliestFor, emptyListText, isRequired, isShown, sectionsFor, type Errors } from '../../forms/shared/engine';
import { closeResult, openResult } from '../../forms/shared/saved-result';
import type { Choice, Field, Form, Names, Section, Values } from '../../forms/shared/types';
import { draftName, openForms, readDraft, saveDraft } from '../../samples/drafts';
import { tabletOf, random } from '../../samples/tablet';
import { ACCEPTED, addSample, readSample, SampleClosed, updateSample, type Sample } from '../../samples/samples';
import { discardEdit } from '../../samples/sync';
import { syncSoon } from '../../samples/use-auto-sync';
import type { Test } from '../../samples/tests';
import { ServerError } from '../../server/client';
import { listsFor, readReference, type Reference } from '../../server/reference';
import { entersResults, may, opensReportOf, readsResultOf } from '../../session/may';
import type { Session } from '../../session/sign-in';
import { useOpenSession } from '../../session/session-provider';
import { FieldInput, FieldText } from '../../ui/field-input';
import { Icon } from '../../ui/icon';
import { useMessages } from '../../ui/messages';
import { Page } from '../../ui/page';
import { Button, Notice, Text } from '../../ui/parts';
import { colours, fonts, space, touch } from '../../ui/theme';

/** With `result`, only the answers of the lab are open. */
type Mode = 'add' | 'edit' | 'result' | 'view';

const TITLES: Record<Mode, (name: string) => string> = {
  add: name => `New ${name} Request`, edit: name => `Edit ${name} Request`, result: name => `Enter ${name} Result`, view: name => `${name} Request`,
};

const isAllowed = (session: Session, test: Test, mode: Mode): boolean => (
  mode === 'result' ? entersResults(session, test) : may(session, test, `${test}-requests`, mode)
);

const canChange = (mode: Mode, field: Field): boolean => (
  mode !== 'view' && (mode !== 'result' || !!field.labUsersOnly || !!field.resultOnly)
);

interface Loaded { reference: Reference; sample: Sample | null; values: Values; names: Names; fromDraft: boolean }

export default function RequestForm() {
  const { test: askedTest, code, mode: asked } = useLocalSearchParams<{ test: string; code?: string; mode?: string }>();
  const test: Test = askedTest === 'eid' ? 'eid' : 'vl';
  const pages = pagesOf[test];
  const wanted: Mode = !code ? 'add' : asked === 'result' || asked === 'view' ? asked : 'edit';
  const { db, session } = useOpenSession();
  const [loaded, setLoaded] = useState<Loaded | string>();
  const form = pages.forms[session.form];

  const allowed = isAllowed(session, test, wanted);

  useEffect(() => {
    if (!allowed) {
      setLoaded('Your account cannot do this. Ask your InteLIS administrator.');
      return;
    }
    (async () => {
      const [saved, sample, draft] = await Promise.all([
        readReference(db, session.url), code ? readSample(db, test, session, code) : null,
        wanted === 'view' ? null : readDraft(db, draftName(test, code)),
      ]);
      if (!saved || (code && !sample)) {
        setLoaded('This request cannot be opened. Go back and try again.');
        return;
      }
      const reference = { ...saved, lists: listsFor(saved, sample?.values.labId) };
      const labs = reference.lists[test === 'eid' ? 'eidLabs' : 'vlLabs'];
      const ownLab = sample ? undefined : labs.find(lab => lab.value === saved.ownLabId);
      if (draft) {
        const opened = sample && { ...sample, resultVersion: draft.resultVersion ?? '' };
        setLoaded({ reference, sample: opened, values: draft.values, names: draft.names, fromDraft: true });
      } else {
        setLoaded({
          reference, sample,
          values: openResult(sample?.values ?? (ownLab ? { labId: ownLab.value } : {}), pages.resultKeys, pages.labKeys),
          names: sample?.names ?? (ownLab ? { labId: ownLab.label } : {}), fromDraft: false,
        });
      }
    })().catch(() => setLoaded('This request cannot be opened. Go back and try again.'));
  }, [db, code, session, allowed, wanted, test, pages]);

  const mode = typeof loaded === 'object' && loaded.sample?.resultStatus === ACCEPTED ? 'view' : wanted;
  if (!form || typeof loaded !== 'object') {
    return (
      <Page title={TITLES[mode](pages.name)} onBack={() => router.back()}>
        <View style={{ padding: space.medium }}>{typeof loaded === 'string' && <Notice>{loaded}</Notice>}</View>
      </Page>
    );
  }
  return <Answers key={draftName(test, code)} test={test} form={form} mode={mode} loaded={loaded} />;
}

function Answers({ test, form, mode, loaded }: { test: Test; form: Form; mode: Mode; loaded: Loaded }) {
  const { db, session } = useOpenSession();
  const { ask, tell } = useMessages();
  const { reference, sample } = loaded;
  const draftKey = draftName(test, sample?.appSampleCode);
  const [values, setValues] = useState(loaded.values);
  const [names, setNames] = useState(loaded.names);
  const [errors, setErrors] = useState<Errors>({});
  const user = {
    isLabUser: session.isLabUser, entersResults: entersResults(session, test), onResultPage: mode === 'result',
    readsResult: mode === 'view' && pagesOf[test].isDecided(loaded.values) && !!sample && readsResultOf(session, sample),
  };
  const sections = sectionsFor(form, user);
  const allFields = form.sections.flatMap(section => section.fields);
  const [open, setOpen] = useState(mode === 'result' ? sections.length - 1 : 0);
  const [problem, setProblem] = useState<string>();
  const [saving, setSaving] = useState(false);
  const changed = useRef(loaded.fromDraft);
  const saved = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    if (mode === 'view') {
      return;
    }
    openForms.add(draftKey);
    return () => { openForms.delete(draftKey); };
  }, [draftKey, mode]);

  // The app can lock while the user types. The answers must still be there afterwards.
  useEffect(() => {
    if (!changed.current || saved.current) {
      return;
    }
    const timer = setTimeout(() => {
      if (!saved.current) {
        saveDraft(db, draftKey, { values, names, resultVersion: sample?.resultVersion }).catch(() => undefined);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [db, draftKey, values, names, sample]);

  // Who enters a result cannot correct the request, so a gap in the request does not stop the result.
  const checkSection = (section: Section, now: Values = values) => check(
    form, { ...section, fields: section.fields.filter(field => canChange(mode, field)) }, now, user, toMinute(new Date()), reference.lists
  );

  const answer = (field: Field, value: string, choice?: Choice) => {
    changed.current = true;
    const after = change(form, values, field.key, value, user, toDay(new Date()), choice);
    setValues(after);
    setNames({ ...names, [field.key]: choice?.label ?? '' });
    // One answer can make others needed or not, so a message goes when its problem is gone.
    if (Object.values(errors).some(Boolean)) {
      const still: Errors = Object.assign({}, ...sections.map(section => checkSection(section, after)));
      setErrors(Object.fromEntries(Object.entries(errors).filter(([key]) => key !== field.key && still[key])));
    }
  };

  // The page moves to the top of a section when it opens. Its place is known only after the others closed.
  const tops = useRef<number[]>([]);
  const opening = useRef<number | null>(null);
  const scrollTo = (index: number) => scroll.current?.scrollTo({ y: tops.current[index] - space.small, animated: false });
  const show = (index: number) => {
    if (index === open) {
      scrollTo(index);
      return;
    }
    opening.current = index;
    setOpen(index);
  };
  const placed = (index: number, y: number) => {
    tops.current[index] = y;
    if (opening.current === index) {
      opening.current = null;
      scrollTo(index);
    }
  };

  const next = (index: number) => {
    const found = checkSection(sections[index]);
    setErrors(found);
    show(Object.keys(found).length === 0 ? index + 1 : index);
  };

  const save = async () => {
    const problems = sections.map(section => checkSection(section));
    const first = problems.findIndex(found => Object.keys(found).length > 0);
    setErrors(Object.assign({}, ...problems));
    if (first >= 0) {
      setProblem('Some answers need attention. They are marked in red.');
      show(first);
      return;
    }
    if (saving || mode === 'view' || !isAllowed(session, test, mode)) {
      return;
    }
    setSaving(true);
    try {
      const now = new Date();
      const closed = closeResult(pagesOf[test].beforeSave(values), sample?.extra ?? {}, session.userId, toMinute(now));
      if (sample) {
        await updateSample(db, session, { ...sample, extra: closed.extra }, closed.values, names, toMinute(now));
      } else {
        await addSample(db, {
          test, userId: session.userId, url: session.url, values: closed.values, names, now, nowText: toMinute(now), random,
        });
      }
      saved.current = true;
      await saveDraft(db, draftKey, null);
      router.dismissTo({ pathname: '/[test]', params: mode === 'result' ? { test, list: 'waiting' } : { test } });
      tell(`${mode === 'result' ? 'Result' : 'Request'} saved. The app sends it when there is a connection.`);
      syncSoon();
    } catch (error) {
      setProblem(error instanceof SampleClosed ? error.message : 'The request is not saved. Try again.');
      setSaving(false);
    }
  };

  const discard = async () => {
    const goes = await ask({
      icon: 'discard', danger: true, title: 'Discard your changes?', action: 'Discard',
      text: 'The app gets this sample again as InteLIS has it.',
    });
    if (!goes) {
      return;
    }
    setSaving(true);
    try {
      await discardEdit(tabletOf(db), sample!);
      saved.current = true;
      await saveDraft(db, draftKey, null);
      router.back();
      tell('Your changes are discarded.');
    } catch (error) {
      setProblem(error instanceof ServerError ? error.message : 'The changes are not discarded. Try again.');
      setSaving(false);
    }
  };

  const leave = useCallback(() => {
    if (!changed.current) {
      router.back();
      return true;
    }
    ask({
      icon: 'warning', danger: true, title: 'Leave without saving?', text: 'The answers you entered will be lost.', action: 'Leave', stay: 'Stay',
    }).then(goes => {
      if (goes) {
        saved.current = true;
        saveDraft(db, draftKey, null).finally(() => router.back());
      }
    });
    return true;
  }, [db, draftKey, ask]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', leave);
    return () => listener.remove();
  }, [leave]);

  return (
    <Page title={TITLES[mode](pagesOf[test].name)} onBack={leave}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
          <View style={styles.top}>
            {sample && <Text style={{ color: colours.textMuted }}>{sample.sampleCode || sample.appSampleCode}</Text>}
            {sample?.refusedReason ? <Notice>InteLIS did not accept this request: {sample.refusedReason}</Notice> : null}
            {sample?.refusedReason && sample.serverId && mode !== 'view' ? (
              <Button quiet label="Discard My Changes" onPress={discard} busy={saving} />
            ) : null}
            {loaded.fromDraft && <Notice tone="warning">These answers are not saved yet. Continue where you stopped.</Notice>}
            {problem && <Notice>{problem}</Notice>}
            {mode === 'view' && sample?.resultStatus === ACCEPTED && (
              <Notice tone="warning">The result is approved. InteLIS takes no more changes to this sample from the app.</Notice>
            )}
            {mode === 'view' && sample && opensReportOf(session, sample) && (
              <Button
                outlined icon="report" label="View Report"
                onPress={() => router.push({ pathname: '/[test]/report', params: { test, code: sample.appSampleCode } })}
              />
            )}
          </View>
          {sections.map((section, index) => {
            const isOpen = mode === 'view' || index === open;
            const isLast = index === sections.length - 1;
            const fields = section.fields.filter(field => isShown(field, values, user));
            const isEmpty = !fields.some(field => canChange(mode, field) || values[field.key]);
            const wrong = section.fields.some(field => errors[field.key]);
            const isStarted = section.fields.some(field => values[field.key]);
            const done = !isOpen && isStarted && !wrong && Object.keys(checkSection(section)).length === 0;
            return (
              <View
                key={section.title} onLayout={event => placed(index, event.nativeEvent.layout.y)}
                style={styles.section}
              >
                <Pressable
                  accessibilityRole="button" accessibilityState={{ expanded: isOpen }} accessibilityLabel={section.title}
                  disabled={mode === 'view'} onPress={() => isOpen ? setOpen(-1) : show(index)} style={styles.heading}
                >
                  <Text style={[styles.headingText, wrong && !isOpen && { color: colours.danger }]}>{section.title}</Text>
                  {done && <Icon name="done" filled size={20} color={colours.primary} />}
                  {mode !== 'view' && <Icon name={isOpen ? 'up' : 'down'} size={20} color={colours.textMuted} />}
                </Pressable>
                {isOpen && (
                  <View style={styles.fields}>
                    {isEmpty && <Text style={{ color: colours.textMuted }}>No answers yet</Text>}
                    {fields.map(field => canChange(mode, field) ? (
                      <FieldInput
                        key={field.key} field={field} value={values[field.key] ?? ''} name={names[field.key] ?? ''}
                        choices={choicesOf(field, values, reference.lists)} required={isRequired(field, values, user, reference.lists)}
                        error={errors[field.key] || undefined} emptyText={emptyListText(form, field, values)}
                        earliest={earliestFor(field, allFields, values)}
                        onChange={(value, choice) => answer(field, value, choice)}
                      />
                    ) : values[field.key] ? (
                      <FieldText
                        key={field.key} field={field} value={values[field.key]} name={names[field.key] ?? ''}
                        choices={choicesOf(field, values, reference.lists)}
                      />
                    ) : null)}
                    {!isLast && mode !== 'view' && <Button label="Next" onPress={() => next(index)} />}
                  </View>
                )}
              </View>
            );
          })}
          {mode !== 'view' && (
            <View style={styles.save}><Button label={sample ? 'Update' : 'Save'} onPress={save} busy={saving} /></View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Page>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: space.medium },
  top: { paddingHorizontal: space.medium, paddingBottom: space.small, gap: space.small },
  save: { padding: space.medium },
  // From side to side, so that the answers have the whole width.
  section: { backgroundColor: colours.surface, borderBottomWidth: 1, borderColor: colours.border },
  heading: { minHeight: touch + 4, flexDirection: 'row', alignItems: 'center', gap: space.small, paddingHorizontal: space.medium },
  headingText: { flex: 1, fontFamily: fonts.bold, fontSize: 16 },
  fields: { paddingHorizontal: space.medium, paddingBottom: space.medium },
});
