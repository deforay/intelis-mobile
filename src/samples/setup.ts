import { pagesOf } from '../forms/index.ts';
import type { Session } from '../session/sign-in.ts';
import { uses } from '../session/may.ts';
import { TESTS, type Test } from './tests.ts';

/** What the app gets after a sign-in, in this order. */
export type SetupStep = 'lists' | Test | 'results';

/** Told when a step starts, and again with the count when it is done. */
export type TellStep = (step: SetupStep, count?: number) => void;

export interface StepRow { step: SetupStep; label: string; state: 'waiting' | 'running' | 'done' | 'failed'; detail?: string }

const plural = (total: number, one: string) => `${total.toLocaleString('en')} ${total === 1 ? one : `${one}s`}`;

export function setupRows(session: Session): StepRow[] {
  const steps: SetupStep[] = ['lists', ...TESTS.filter(test => uses(session, test)), 'results'];
  return steps.map(step => ({
    step, state: 'waiting',
    label: step === 'lists' ? 'Clinics and other lists' : step === 'results' ? 'Results' : `${pagesOf[step].fullName} samples`,
  }));
}

export const tellRow = (rows: StepRow[], step: SetupStep, count?: number): StepRow[] => rows.map(row => {
  if (row.step !== step) {
    return row;
  }
  return count === undefined
    ? { ...row, state: 'running', detail: undefined }
    : { ...row, state: 'done', detail: plural(count, step === 'lists' ? 'clinic' : step === 'results' ? 'result' : 'sample') };
});

/** A second try skips what the tablet has already. */
export const doneRows = (rows: StepRow[]): StepRow[] => rows.map(row => ({ ...row, state: 'done' }));

export const failRows = (rows: StepRow[]): StepRow[] => rows.map(row => row.state === 'running' ? { ...row, state: 'failed' } : row);
