import type { Effect, Values } from '../shared/types.ts';

export const BELOW_DETECTION = 'Below Detection Level';
export const HIV_DETECTED = 'HIV-1 Detected';
export const HIV_NOT_DETECTED = 'HIV-1 Not Detected';

/** InteLIS does not work out a result from a higher log. */
const HIGHEST_LOG = 10;

const isNumber = (text: string | undefined): text is string => /^\d+(\.\d+)?$/.test(text ?? '') && Number(text) > 0;

export const hasNoCopies = (values: Values): boolean => values.hivDetection === HIV_NOT_DETECTED;

/** Whether the sample has a result, or was rejected. */
export const isDecided = (values: Values): boolean => (
  values.isSampleRejected === 'yes' || !!values.vlResult || values.belowDetection === 'yes' || values.hivDetection === HIV_NOT_DETECTED
);

export const checkLog = (value: string): string | null => {
  if (!isNumber(value)) {
    return 'Use a number, such as 3.6.';
  }
  return Number(value) > HIGHEST_LOG ? `The log cannot be more than ${HIGHEST_LOG}.` : null;
};

/** The copies and the log say the same thing, so each one gives the other. */
export const resultAndLog: Effect = (key, values): Values => {
  if (key === 'vlResult') {
    return { vlLog: isNumber(values.vlResult) ? String(Math.round(Math.log10(Number(values.vlResult)) * 100) / 100) : '', belowDetection: '' };
  }
  if (key === 'vlLog') {
    const copies = isNumber(values.vlLog) && Number(values.vlLog) <= HIGHEST_LOG ? (10 ** Number(values.vlLog)).toFixed() : '';
    return { vlResult: copies, belowDetection: '' };
  }
  return key === 'belowDetection' && values.belowDetection === 'yes' ? { vlResult: '', vlLog: '' } : {};
};

/** The answers that make up the result. */
export const VL_RESULT = ['isSampleRejected', 'vlResult', 'belowDetection', 'hivDetection'];

/** The answers of the lab that can be entered before a decision. */
export const VL_LAB = [
  'vlFocalPerson', 'vlFocalPersonPhoneNumber', 'testingPlatform', 'isSampleRejected', 'testedBy', 'resultDispatchedOn',
  'reviewedBy', 'reviewedOn', 'approvedBy', 'approvedOnDateTime', 'labComments',
];

/** InteLIS keeps whole copies. */
export const wholeCopies = (values: Values): Values => (
  isNumber(values.vlResult) ? { ...values, vlResult: Number(values.vlResult).toFixed() } : values
);

/** The one result that InteLIS stores can hold three answers of the form. */
export function readResult(result: string): Values {
  const [, hivDetection = '', rest = ''] = /^(HIV-1 (?:Not )?Detected)?\s*([\s\S]*)$/.exec(result.trim()) ?? [];
  return rest === BELOW_DETECTION
    ? { hivDetection, vlResult: '', belowDetection: 'yes' }
    : { hivDetection, vlResult: rest, belowDetection: '' };
}

export const finalResult = (values: Values): string => {
  if (values.isSampleRejected === 'yes') {
    return '';
  }
  return values.belowDetection === 'yes' ? BELOW_DETECTION : values.vlResult ?? '';
};
