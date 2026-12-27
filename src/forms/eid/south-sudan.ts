import { ageInMonthsFromBirth, labIsClinic } from '../shared/effects.ts';
import { labIsNeeded, resultChanged } from '../shared/saved-result.ts';
import { is, type Choice, type Field, type Form, type Rule } from '../shared/types.ts';
import { EID_LAB, EID_RESULT, eidField as field } from './base.ts';

const YES_NO: Choice[] = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }];
const YES_NO_UNKNOWN: Choice[] = [...YES_NO, { value: 'unknown', label: 'Unknown' }];

const same = (...labels: string[]): Choice[] => labels.map(label => ({ value: label, label }));

const isRejected = is('isSampleRejected', 'yes');
const isTested = is('isSampleRejected', 'no');
const isNeeded = labIsNeeded(EID_LAB);
const isNeededForTest: Rule = (values, user) => isNeeded(values, user) && !isRejected(values, user);
const hadRapidTest = is('rapidTestPerformed', 'yes');
const hadPcr = is('pcrTestPerformedBefore', 'yes');
const hasOtherReason: Rule = (values, user) => hadPcr(values, user) && values.pcrTestReason === 'Other';

const checkMonths = (value: string): string | null => /^\d{1,3}(\.\d)?$/.test(value) ? null : 'Use a number, such as 4 or 4.5.';

const labField = (key: Parameters<typeof field>[0], label: string, rules: Parameters<typeof field>[2] = {}): Field => (
  field(key, label, { resultOnly: true, ...rules })
);

export const eidSouthSudan: Form = {
  sections: [
    {
      title: 'Site Information',
      fields: [
        field('provinceId', 'Health Facility/POE State', { choices: 'provinces', required: true }),
        field('districtId', 'Health Facility/POE County', { choices: 'districts', parent: 'provinceId', required: true }),
        field('facilityId', 'Health Facility/POE', { choices: 'facilities', parent: 'districtId', required: true }),
        field('implementingPartner', 'Implementing Partner', { choices: 'partners' }),
        field('fundingSource', 'Funding Partner', { choices: 'funders' }),
        field('labId', 'Testing Laboratory', { choices: 'eidLabs', required: true }),
        field('clinicianName', 'Requesting Clinician Name'),
      ],
    },
    {
      title: 'Child and Mother Information',
      fields: [
        field('childId', 'Infant Code', { required: true }),
        field('childName', 'Infant Name'),
        field('childDob', 'Date of Birth'),
        field('childAge', 'Infant Age (Months)', { required: true, check: checkMonths }),
        field('childGender', 'Sex', {
          required: true, choices: [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }],
        }),
        field('mothersId', 'Mother ART Number'),
        field('caretakerPhoneNumber', 'Caretaker Phone Number'),
        field('caretakerAddress', 'Caretaker Address'),
      ],
    },
    {
      title: "Infant and Mother's Health Information",
      fields: [
        field('mothersHIVStatus', "Mother's HIV Status", {
          choices: [
            { value: 'positive', label: 'Positive' }, { value: 'negative', label: 'Negative' }, { value: 'unknown', label: 'Unknown' },
          ],
        }),
        field('motherTreatment', 'ART given to the Mother during', {
          choices: same('No ART given', 'Pregnancy', 'Labour/Delivery', 'Postnatal', 'Unknown'),
        }),
        field('rapidTestPerformed', 'Infant Rapid HIV Test Done', { choices: YES_NO_UNKNOWN }),
        field('rapidtestDate', 'If yes, test date', { shown: hadRapidTest, notBefore: { key: 'childDob' } }),
        field('rapidTestResult', 'Rapid Test Result', { choices: 'eidResults', shown: hadRapidTest }),
        field('hasInfantStoppedBreastfeeding', 'Infant still breastfeeding?', { choices: YES_NO_UNKNOWN }),
        field('ageBreastfeedingStopped', 'Age (months) breastfeeding stopped', {
          shown: is('hasInfantStoppedBreastfeeding', 'no'), check: checkMonths,
        }),
        field('pcrTestPerformedBefore', 'PCR test performed on child before', { choices: YES_NO }),
        field('prePcrTestResult', 'Previous PCR Test Result', { choices: 'eidResults', shown: hadPcr }),
        field('previousPCRTestDate', 'Previous PCR test date', { shown: hadPcr, notBefore: { key: 'childDob' } }),
        field('pcrTestReason', 'Reason for Repeat PCR', { choices: 'eidPcrReasons', shown: hadPcr }),
        field('reasonForRepeatPcrOther', 'Other Reason for Repeat PCR', { required: true, shown: hasOtherReason }),
      ],
    },
    {
      title: 'Sample Information',
      fields: [
        field('sampleCollectionDate', 'Sample Collection Date', { required: true, notBefore: { key: 'childDob' } }),
        field('sampleDispatchedOn', 'Sample Dispatched On', { required: true, notBefore: { key: 'sampleCollectionDate' } }),
        field('specimenType', 'Specimen Type', { choices: 'eidSpecimenTypes', required: true }),
        field('locationOfSampleCollection', 'Location of Sample Collection', {
          choices: [
            { value: 'facility', label: 'Facility' }, { value: 'community', label: 'Community' },
            { value: 'unreported', label: 'Unreported' },
          ],
        }),
        field('sampleRequestorName', 'Requesting Officer'),
        field('sampleRequestorPhone', 'Sample Requestor Phone'),
      ],
    },
    {
      title: 'Laboratory Information',
      fields: [
        labField('sampleReceivedDate', 'Sample Received Date', { required: true, notBefore: { key: 'sampleCollectionDate' } }),
        labField('eidPlatform', 'Testing Platform', { choices: 'eidPlatforms', required: isNeededForTest }),
        labField('machineName', 'Machine used to test', { choices: 'eidPlatforms' }),
        labField('isSampleRejected', 'Is Sample Rejected?', { choices: YES_NO, required: isNeeded }),
        labField('sampleRejectionReason', 'Reason for Rejection', { choices: 'eidRejectionReasons', required: true, shown: isRejected }),
        labField('rejectionDate', 'Rejection Date', {
          required: true, shown: isRejected, notBefore: { key: 'sampleReceivedDate', day: true },
        }),
        labField('sampleTestedDateTime', 'Sample Test Date', {
          required: true, shown: isTested, notBefore: { key: 'sampleReceivedDate', day: true },
        }),
        labField('result', 'Test Result', { choices: 'eidResults', required: true, shown: isTested }),
        labField('reasonForChanging', 'Reason for Changing', { required: true, shown: resultChanged(EID_RESULT) }),
        labField('testedBy', 'Tested By', { choices: 'labStaff', required: isNeededForTest }),
        labField('reviewedBy', 'Reviewed By', { choices: 'labStaff', required: isNeeded }),
        labField('reviewedOn', 'Reviewed On', { required: isNeeded, notBefore: { key: 'sampleTestedDateTime', day: true } }),
        labField('approvedBy', 'Approved By', { choices: 'labStaff', required: isNeeded }),
        labField('approvedOn', 'Approved On', { required: isNeeded, notBefore: { key: 'reviewedOn', day: true } }),
      ],
    },
  ],
  effects: [ageInMonthsFromBirth, labIsClinic],
};
