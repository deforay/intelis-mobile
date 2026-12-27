import type { Field, FieldKind } from '../shared/types.ts';

/** The EID fields that every country shares, by the name that InteLIS reads. Labels and rules belong to the country. */
const kinds = {
  provinceId: { type: 'choice' },
  districtId: { type: 'choice', local: true },
  facilityId: { type: 'choice' },
  implementingPartner: { type: 'choice' },
  fundingSource: { type: 'choice' },
  labId: { type: 'choice' },
  clinicianName: { type: 'text' },
  childId: { type: 'text' },
  childName: { type: 'text' },
  childDob: { type: 'date' },
  childAge: { type: 'decimal' },
  childGender: { type: 'choice' },
  mothersId: { type: 'text' },
  caretakerPhoneNumber: { type: 'phone' },
  caretakerAddress: { type: 'text' },
  mothersHIVStatus: { type: 'choice' },
  motherTreatment: { type: 'choices' },
  rapidTestPerformed: { type: 'choice' },
  rapidtestDate: { type: 'date' },
  rapidTestResult: { type: 'choice' },
  hasInfantStoppedBreastfeeding: { type: 'choice' },
  ageBreastfeedingStopped: { type: 'decimal' },
  pcrTestPerformedBefore: { type: 'choice' },
  prePcrTestResult: { type: 'choice' },
  previousPCRTestDate: { type: 'date' },
  pcrTestReason: { type: 'choice' },
  reasonForRepeatPcrOther: { type: 'text' },
  sampleCollectionDate: { type: 'datetime' },
  sampleDispatchedOn: { type: 'datetime' },
  specimenType: { type: 'choice' },
  locationOfSampleCollection: { type: 'choice' },
  sampleRequestorName: { type: 'text' },
  sampleRequestorPhone: { type: 'phone' },
  sampleReceivedDate: { type: 'datetime' },
  eidPlatform: { type: 'choice' },
  machineName: { type: 'choice' },
  isSampleRejected: { type: 'choice' },
  sampleRejectionReason: { type: 'choice' },
  rejectionDate: { type: 'date' },
  sampleTestedDateTime: { type: 'datetime' },
  result: { type: 'choice' },
  reasonForChanging: { type: 'text', local: true },
  testedBy: { type: 'choice' },
  reviewedBy: { type: 'choice' },
  reviewedOn: { type: 'datetime' },
  approvedBy: { type: 'choice' },
  approvedOn: { type: 'datetime' },
} satisfies Record<string, FieldKind>;

export const eidField = (key: keyof typeof kinds, label: string, rules: Omit<Field, 'key' | 'label' | 'type' | 'local'> = {}): Field => (
  { key, label, ...kinds[key], ...rules }
);

/** Every EID answer with its kind. */
export const eidKinds: Record<string, FieldKind> = kinds;

export const eidLocalKeys = Object.entries(kinds).filter(([, kind]) => 'local' in kind).map(([key]) => key);

/** The answers that make up the result. */
export const EID_RESULT = ['isSampleRejected', 'result'];

/** The answers of the lab that can be entered before a decision. A received sample is not tested yet, so its date is not here. */
export const EID_LAB = [
  'eidPlatform', 'machineName', 'isSampleRejected', 'testedBy', 'reviewedBy', 'reviewedOn', 'approvedBy', 'approvedOn',
];
