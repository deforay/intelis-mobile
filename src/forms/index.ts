import type { Test } from '../samples/tests.ts';
import { EID_LAB, EID_RESULT } from './eid/base.ts';
import { eidSouthSudan } from './eid/south-sudan.ts';
import type { Form, Values } from './shared/types.ts';
import { finalResult, hasNoCopies, HIV_NOT_DETECTED, isDecided, VL_LAB, VL_RESULT, wholeCopies } from './vl/result.ts';
import { vlSouthSudan } from './vl/south-sudan.ts';

/** What the pages need to know about a test. */
export interface TestPages {
  /** Short, for titles. */
  name: string;
  fullName: string;
  icon: 'viralLoad' | 'infant';
  /** By the number of the country form that InteLIS names at sign-in. */
  forms: Record<number, Form>;
  patientName: string;
  patientId: string;
  patientIdLabel: string;
  search: string;
  rejectionReason: string;
  /** The answers that make up the result. A change of a saved one needs a reason. */
  resultKeys: string[];
  /** The answers of the lab. One of them makes the whole laboratory section needed. */
  labKeys: string[];
  /** Whether the sample has a result, or was rejected. */
  isDecided(values: Values): boolean;
  /** For a card, or empty. */
  resultText(values: Values): string;
  beforeSave(values: Values): Values;
}

const vlResultText = (values: Values): string => {
  const result = hasNoCopies(values) ? HIV_NOT_DETECTED : finalResult(values);
  return /^\d+$/.test(result) ? `${result} copies/mL` : result;
};

export const pagesOf: Record<Test, TestPages> = {
  vl: {
    name: 'VL', fullName: 'Viral Load', icon: 'viralLoad', forms: { 1: vlSouthSudan },
    patientName: 'patientFirstName', patientId: 'patientArtNo', patientIdLabel: 'ART No.', search: 'Search by code, ART number or name',
    rejectionReason: 'rejectionReason', resultKeys: VL_RESULT, labKeys: VL_LAB, isDecided, resultText: vlResultText, beforeSave: wholeCopies,
  },
  eid: {
    name: 'EID', fullName: 'Early Infant Diagnosis', icon: 'infant', forms: { 1: eidSouthSudan },
    patientName: 'childName', patientId: 'childId', patientIdLabel: 'Infant Code', search: 'Search by code, infant code or name',
    rejectionReason: 'sampleRejectionReason', resultKeys: EID_RESULT, labKeys: EID_LAB,
    isDecided: values => values.isSampleRejected === 'yes' || !!values.result,
    // InteLIS keeps the results in small letters.
    resultText: ({ result = '' }) => result.charAt(0).toUpperCase() + result.slice(1),
    beforeSave: values => values,
  },
};
