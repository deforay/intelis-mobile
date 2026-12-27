import type { Choice, Field, Form, Lists, Section, User, Values } from './types.ts';

export type Errors = Record<string, string>;

const isEmpty = (value: string | undefined) => (value ?? '').trim() === '';

const isFor = (field: Field, user: User): boolean => (
  user.readsResult === true
    || ((!field.labUsersOnly || user.isLabUser) && (!field.resultOnly || (user.isLabUser && user.entersResults === true)))
);

export function isShown(field: Field, values: Values, user: User): boolean {
  return isFor(field, user) && (field.shown?.(values, user) ?? true);
}

/** The sections that have something for this user. */
export const sectionsFor = (form: Form, user: User): Section[] => (
  form.sections.filter(section => section.fields.some(field => isFor(field, user)))
);

export function isRequired(field: Field, values: Values, user: User, lists?: Lists): boolean {
  return field.required === true || (field.required?.(values, user, lists) ?? false);
}

export function choicesOf(field: Field, values: Values, lists: Lists): Choice[] {
  const choices = typeof field.choices === 'string' ? lists[field.choices] ?? [] : field.choices ?? [];
  return field.parent ? choices.filter(choice => choice.within === values[field.parent!]) : choices;
}

/** What an empty list says. A list can wait for an answer above it, such as the county of a clinic. */
export function emptyListText(form: Form, field: Field, values: Values): string {
  const parent = field.parent && isEmpty(values[field.parent])
    ? form.sections.flatMap(section => section.fields).find(one => one.key === field.parent) : undefined;
  return parent ? `Choose ${parent.label} first.` : 'This list is empty. Ask your InteLIS administrator.';
}

/** Gives the answers after the user changed one: rules between fields run, and fields that go away are cleared. */
export function change(
  form: Form, before: Values, key: string, value: string, user: User, today: string, chosen?: Choice
): Values {
  const fields = form.sections.flatMap(section => section.fields);
  let after: Values = { ...before, [key]: value };
  const clearChildren = (parent: string) => {
    for (const child of fields.filter(field => field.parent === parent)) {
      after[child.key] = '';
      clearChildren(child.key);
    }
  };
  if ((before[key] ?? '') !== value) {
    clearChildren(key);
  }
  for (const effect of form.effects) {
    after = { ...after, ...effect(key, after, user, chosen, today) };
  }
  for (const field of fields) {
    if (!isEmpty(after[field.key]) && field.shown && field.shown(before, user) && !field.shown(after, user)) {
      after[field.key] = '';
    }
  }
  return after;
}

/** The problem of each answer in one section. No problem gives an empty object. `now` is 2026-12-05 14:30. */
export function check(form: Form, section: Section, values: Values, user: User, now: string, lists?: Lists): Errors {
  const errors: Errors = {};
  const fields = form.sections.flatMap(one => one.fields);
  for (const field of section.fields.filter(one => isShown(one, values, user))) {
    const problem = problemOf(field, fields, values, user, now, lists);
    if (problem) {
      errors[field.key] = problem;
    }
  }
  return errors;
}

function problemOf(field: Field, fields: Field[], values: Values, user: User, now: string, lists?: Lists): string | null {
  const value = (values[field.key] ?? '').trim();
  if (value === '') {
    return isRequired(field, values, user, lists) ? 'This answer is needed.' : null;
  }
  if (field.type === 'phone' && !/^\+?[\d ()-]{6,20}$/.test(value)) {
    return 'This is not a valid phone number.';
  }
  if (field.type === 'number' && !/^\d+$/.test(value)) {
    return 'Use digits only.';
  }
  if (field.type !== 'date' && field.type !== 'datetime') {
    return field.check?.(value) ?? null;
  }
  if (value > now.slice(0, value.length)) {
    return 'The date is in the future.';
  }
  const earliest = earliestFor(field, fields, values);
  return earliest && isBefore(value, earliest.date) ? `The date is before ${earliest.label}.` : null;
}

export interface Earliest { date: string; label: string }

/**
 * The first date that a date field takes, and the field it comes from. If the field before it has no answer yet, the
 * one before that counts: without a collection date, a dispatch is still not before the date of birth.
 */
export function earliestFor(field: Field, fields: Field[], values: Values): Earliest | undefined {
  let day = false;
  for (let rule = field.notBefore; rule;) {
    const { key } = rule;
    day ||= rule.day === true;
    const other = fields.find(one => one.key === key);
    const date = values[key] ?? '';
    if (date) {
      return { date: day ? date.slice(0, 10) : date, label: other?.label ?? 'the earlier date' };
    }
    rule = other?.notBefore;
  }
  return undefined;
}

/** A date without a time counts for its whole day. */
export function isBefore(value: string, earliest: string): boolean {
  const length = Math.min(value.length, earliest.length);
  return value.slice(0, length) < earliest.slice(0, length);
}
