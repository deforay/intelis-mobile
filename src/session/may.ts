import { isFinal, type Sample } from '../samples/samples.ts';
import type { Test } from '../samples/tests.ts';
import type { Session } from './sign-in.ts';

/**
 * Whether this user may enter results, as for the laboratory section of the web form. The role needs the access type
 * testing-lab. A user of a collection site only reads results, even with the privilege to enter them.
 */
export const entersResults = (session: Session, test: Test): boolean => (
  session.isLabUser && may(session, test, `${test}-results`, 'enter-result-manually')
);

/** Whether this user may read what the lab decided. A collection site gets it when it is final, as InteLIS prints it. */
export const readsResultOf = (session: Pick<Session, 'isLabUser'>, sample: Pick<Sample, 'resultStatus'>): boolean => (
  session.isLabUser || isFinal(sample)
);

/** Whether InteLIS gives this user the report of the sample. The privilege has another name in each test. */
export const opensReportOf = (session: Session, sample: Pick<Sample, 'test' | 'resultStatus' | 'serverId' | 'unsent'>): boolean => (
  isFinal(sample) && !sample.unsent && sample.serverId !== ''
  && ['print-result-pdf', 'print-results'].some(privilege => may(session, sample.test, `${sample.test}-results`, privilege))
);

/** Whether this user works with the test at all. */
export const uses = (session: Session, test: Test): boolean => (
  ['add', 'edit', 'view'].some(privilege => may(session, test, `${test}-requests`, privilege)) || entersResults(session, test)
);

/** Whether InteLIS gave this user the privilege, such as may(session, 'vl', 'vl-requests', 'add'). */
export function may(session: Session, module: string, resource: string, privilege: string): boolean {
  const found = (session.privileges as Record<string, Record<string, string[]>> | null)?.[module]?.[resource];
  return Array.isArray(found) && found.includes(privilege);
}
