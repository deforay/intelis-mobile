import type { Field, FieldKind } from '../shared/types.ts';

/** The VL fields that every country shares, by the name that InteLIS reads. Labels and rules belong to the country. */
const kinds = {
  sampleReordered: { type: 'tick' },
  communitySample: { type: 'choice' },
  provinceId: { type: 'choice' },
  districtId: { type: 'choice', local: true },
  facilityId: { type: 'choice' },
  implementingPartner: { type: 'choice' },
  fundingSource: { type: 'choice' },
  labId: { type: 'choice' },
  patientArtNo: { type: 'text' },
  patientDob: { type: 'date' },
  ageInYears: { type: 'number' },
  ageInMonths: { type: 'number' },
  patientFirstName: { type: 'text' },
  patientGender: { type: 'choice' },
  patientPregnant: { type: 'choice' },
  breastfeeding: { type: 'choice' },
  receiveSms: { type: 'choice' },
  patientPhoneNumber: { type: 'phone' },
  sampleCollectionDate: { type: 'datetime' },
  sampleDispatchedOn: { type: 'datetime' },
  locationOfSampleCollection: { type: 'choice' },
  sampleReceivedAtHubOn: { type: 'datetime' },
  sampleReceivedDate: { type: 'datetime' },
  specimenType: { type: 'choice' },
  dateOfArtInitiation: { type: 'date' },
  artRegimen: { type: 'choice' },
  regimenInitiatedOn: { type: 'date' },
  arvAdherence: { type: 'choice' },
  vlTestReason: { type: 'choice' },
  rmTestingLastVLDate: { type: 'date' },
  rmTestingVlValue: { type: 'text' },
  repeatTestingLastVLDate: { type: 'date' },
  repeatTestingVlValue: { type: 'text' },
  suspendTreatmentLastVLDate: { type: 'date' },
  suspendTreatmentVlValue: { type: 'text' },
  reqClinician: { type: 'choice' },
  reqClinicianPhoneNumber: { type: 'phone' },
  requestDate: { type: 'date' },
  vlFocalPerson: { type: 'text' },
  vlFocalPersonPhoneNumber: { type: 'text' },
  testingPlatform: { type: 'choice' },
  isSampleRejected: { type: 'choice' },
  rejectionReason: { type: 'choice' },
  rejectionDate: { type: 'date' },
  sampleTestingDateAtLab: { type: 'datetime' },
  hivDetection: { type: 'choice' },
  vlResult: { type: 'text' },
  belowDetection: { type: 'tick', local: true },
  vlLog: { type: 'decimal' },
  reasonForFailure: { type: 'choice' },
  reasonForChanging: { type: 'text', local: true },
  resultDispatchedOn: { type: 'datetime' },
  testedBy: { type: 'choice' },
  reviewedBy: { type: 'choice' },
  reviewedOn: { type: 'datetime' },
  approvedBy: { type: 'choice' },
  approvedOnDateTime: { type: 'datetime' },
  labComments: { type: 'text' },
} satisfies Record<string, FieldKind>;

export const vlField = (key: keyof typeof kinds, label: string, rules: Omit<Field, 'key' | 'label' | 'type' | 'local'> = {}): Field => (
  { key, label, ...kinds[key], ...rules }
);

/** Every VL answer with its kind. */
export const vlKinds: Record<string, FieldKind> = kinds;

export const vlLocalKeys = Object.entries(kinds).filter(([, kind]) => 'local' in kind).map(([key]) => key);
