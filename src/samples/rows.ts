import type { Row } from '../db/types.ts';
import { fromOldDate } from '../forms/shared/dates.ts';
import type { FieldKind, Names, Values } from '../forms/shared/types.ts';
import type { Answer } from '../server/client.ts';

/** What a sample holds: the answers, their readable names, and what the form has no field for. */
export interface Answers { values: Values; names: Names; extra: Record<string, unknown> }

export const text = (value: unknown) => value === null || value === undefined ? '' : String(value);
export const date = (value: unknown) => fromOldDate(text(value));

/** Reads a row of the old app. The columns are by the name that InteLIS reads. */
export function readOldRow(row: Row, columns: Record<string, string>, names: Record<string, string>): Omit<Answers, 'extra'> {
  const values: Values = {};
  for (const [key, column] of Object.entries(columns)) {
    const value = text(row[column]);
    if (value !== '') {
      values[key] = /(_date|_datetime|_dob|_on|_date_\w+)$|^date_/.test(column) ? fromOldDate(value) : value;
    }
  }
  return {
    values,
    names: Object.fromEntries(
      Object.entries(names).map(([key, column]) => [key, text(row[column])]).filter(([, name]) => name !== '')
    ),
  };
}

/**
 * Is Sample Rejected? of a row. InteLIS before 5.9.41 gave every new sample a "no" that nobody chose, so a "no" counts
 * only with a result or a testing date. A result without an answer means "no": the form shows it only then.
 */
export const rejection = (raw: unknown, result: string, testedOn: string): string => (
  text(raw) === 'yes' ? 'yes' : result || testedOn ? 'no' : ''
);

/** The answers of the form in a row of get-request.php. `renamed` has the ones that go by another name there. */
export function readRequest(row: Answer, kinds: Record<string, FieldKind>, renamed: Record<string, string> = {}): Values {
  const values: Values = {};
  for (const [key, { type }] of Object.entries(kinds)) {
    const value = row[renamed[key] ?? key];
    if (text(value) !== '') {
      values[key] = type === 'date' ? date(value).slice(0, 10) : type === 'datetime' ? date(value) : text(value);
    }
  }
  return values;
}

export const requestNames = (row: Answer): Names => ({
  provinceId: text(row.provinceName), districtId: text(row.district), facilityId: text(row.facilityName),
  implementingPartner: text(row.implementingPartnerName), fundingSource: text(row.fundingSourceName),
});

/** The answers of a row under these names, without the empty ones. */
export const pick = (row: Answer, keys: string[]): Record<string, unknown> => (
  Object.fromEntries(keys.filter(key => text(row[key]) !== '').map(key => [key, row[key]]))
);

/** Puts the reasons for changes that InteLIS has in the place of the ones on the tablet. */
export function withReasons(extra: Record<string, unknown>, raw: unknown): Record<string, unknown> {
  const { reasonForResultChanges: _old, ...others } = extra;
  const reasons = resultChanges(raw);
  return reasons ? { ...others, reasonForResultChanges: reasons } : others;
}

/** The old app writes {reason, change_datetime, changed_by}. A row from the server has {msg, dtime, usr}. */
export function resultChanges(raw: unknown): object[] | undefined {
  let list: unknown;
  try {
    list = JSON.parse(text(raw));
  } catch {
    return undefined;
  }
  const reasons = (Array.isArray(list) ? list : []).filter(one => one && typeof one === 'object').map(one => ({
    reason: one.reason ?? one.msg ?? '',
    change_datetime: one.change_datetime ?? one.dtime ?? '',
    changed_by: one.changed_by ?? one.usr ?? '',
  })).filter(one => text(one.reason).trim() !== '');
  return reasons.length > 0 ? reasons : undefined;
}
