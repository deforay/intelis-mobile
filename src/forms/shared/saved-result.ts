import type { Rule, Values } from './types.ts';

/** What the user compares with later. An answer that is not ticked counts as empty. */
const decision = (values: Values, keys: string[]) => JSON.stringify(
  keys.map(key => key !== 'isSampleRejected' && values[key] === 'no' ? '' : values[key] ?? '')
);

const answers = (values: Values, keys: string[]) => JSON.stringify(keys.map(key => (values[key] ?? '').trim()));

/**
 * Remembers the saved answers of the lab while the form is open. `keys` are the answers that make up the result,
 * `labKeys` those that a user can enter before there is a result.
 */
export const openResult = (values: Values, keys: string[], labKeys: string[]): Values => ({
  ...values, savedLab: answers(values, labKeys), ...(values.isSampleRejected ? { savedResult: decision(values, keys) } : {}),
});

/**
 * The laboratory section is needed as a whole on the result page, for a sample with a decision, and as soon as the
 * user enters one of its answers in a request. Answers that were there before do not count: InteLIS itself fills Tested By.
 * An empty section is always fine.
 */
export const labIsNeeded = (labKeys: string[]): Rule => (values, user) => (
  user.onResultPage === true || !!values.isSampleRejected
    || ![answers({}, labKeys), values.savedLab].includes(answers(values, labKeys))
);

/** Any change to a saved result needs a reason. */
export const resultChanged = (keys: string[]): Rule => values => !!values.savedResult && values.savedResult !== decision(values, keys);

/** Moves the reason for a changed result into the list that InteLIS keeps. */
export function closeResult(
  values: Values, extra: Record<string, unknown>, userId: string, nowText: string
): { values: Values; extra: Record<string, unknown> } {
  const { savedResult: _saved, savedLab: _lab, reasonForChanging = '', ...others } = values;
  if (reasonForChanging.trim() === '') {
    return { values: others, extra };
  }
  const reasons = Array.isArray(extra.reasonForResultChanges) ? extra.reasonForResultChanges : [];
  return {
    values: others,
    extra: {
      ...extra,
      reasonForResultChanges: [...reasons, { reason: reasonForChanging.trim(), change_datetime: nowText, changed_by: userId }],
    },
  };
}
