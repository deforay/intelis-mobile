/** The answers of one sample, by the name that InteLIS uses for each field. Dates are 2026-12-05 or 2026-12-05 14:30. */
export type Values = Record<string, string>;

/** What the user saw for a chosen item. It stays readable when the item leaves the list of the server. */
export type Names = Record<string, string>;

export interface User {
  isLabUser: boolean;
  /** InteLIS lets this lab user enter results. */
  entersResults?: boolean;
  /** The user opened the form to enter the result, not to record or correct the request. */
  onResultPage?: boolean;
  /** The user reads a sample that has a result. A clinic also sees what the lab entered, but never changes it. */
  readsResult?: boolean;
}

export type Rule = (values: Values, user: User, lists?: Lists) => boolean;

export interface Choice {
  value: string;
  label: string;
  /** The heading above it in a long list. */
  group?: string;
  /** The item of the parent list that it belongs to, such as the county of a clinic. */
  within?: string;
  phone?: string;
}

/** The lists that the server sent, by name. */
export type Lists = Record<string, Choice[]>;

export interface FieldKind {
  /** `choices` takes more than one answer. They are kept as InteLIS keeps them, with a comma between them. */
  type: 'text' | 'phone' | 'number' | 'decimal' | 'date' | 'datetime' | 'choice' | 'choices' | 'tick';
  /** Kept on the tablet only. InteLIS does not read it. */
  local?: true;
}

export interface Field extends FieldKind {
  key: string;
  label: string;
  /** Fixed choices, or the name of a list from the server. */
  choices?: Choice[] | string;
  /** The field whose answer limits the choices. A change of that answer clears this one. */
  parent?: string;
  /** The user can also type an answer that is not in the list. */
  canType?: true;
  required?: true | Rule;
  /** The answer is cleared when the field goes away. */
  shown?: Rule;
  labUsersOnly?: true;
  /** Part of the result. The web form also hides it from a lab user who may not enter results. */
  resultOnly?: true;
  /** An earlier date field. With `day`, the time of day does not count. */
  notBefore?: { key: string; day?: true };
  /** A rule of its own for the answer. Gives the problem, or null. */
  check?: (value: string) => string | null;
  /** Shown behind the box, such as copies/mL. */
  unit?: string;
}

export interface Section { title: string; fields: Field[] }

/** Fills or clears other answers after the user changed one. */
export type Effect = (key: string, values: Values, user: User, chosen: Choice | undefined, today: string) => Values;

export interface Form { sections: Section[]; effects: Effect[] }

export const is = (key: string, ...answers: string[]): Rule => values => answers.includes(values[key] ?? '');
