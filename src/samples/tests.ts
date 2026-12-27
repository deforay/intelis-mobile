import type { Row } from '../db/types.ts';
import type { Lists } from '../forms/shared/types.ts';
import type { Answer } from '../server/client.ts';
import { eidBody, eidFromServer, eidWithResult, fromOldEid } from './eid.ts';
import { fromOldVl } from './old-vl.ts';
import { text, type Answers } from './rows.ts';
import type { Sample } from './samples.ts';
import { vlBody, vlFromServer, vlWithResult } from './vl.ts';

/** The tests of this app, as InteLIS names them in its addresses and privileges. */
export const TESTS = ['vl', 'eid'] as const;
export type Test = typeof TESTS[number];

/** How the samples of one test come from the old app and from InteLIS, and go to InteLIS. */
interface SamplesOfTest {
  fromOldApp(row: Row): Answers;
  fromServer(row: Answer): Answers;
  withResult(sample: Answers, row: Answer): Answers;
  /** The status in InteLIS, such as 7 for accepted. */
  statusOf(row: Answer): string;
  body(sample: Sample, lists?: Lists): Record<string, unknown>;
  /** Answers that an older InteLIS stores but does not give back. The tablet keeps its own. */
  notReturned: string[];
}

export const samplesOf: Record<Test, SamplesOfTest> = {
  vl: {
    fromOldApp: fromOldVl, fromServer: vlFromServer, withResult: vlWithResult, statusOf: row => text(row.resultStatus), body: vlBody, notReturned: ['sampleReordered'],
  },
  eid: {
    fromOldApp: fromOldEid, fromServer: eidFromServer, withResult: eidWithResult, statusOf: row => text(row.status), body: eidBody,
    notReturned: ['clinicianName', 'reasonForRepeatPcrOther'],
  },
};
