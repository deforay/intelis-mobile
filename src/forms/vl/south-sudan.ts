import { ageFromBirth, clinicianPhone, communityAndPlace, labIsClinic } from '../shared/effects.ts';
import { labIsNeeded, resultChanged } from '../shared/saved-result.ts';
import { is, type Choice, type Field, type Form, type Rule } from '../shared/types.ts';
import { vlField as field } from './base.ts';
import { checkLog, hasNoCopies, HIV_DETECTED, HIV_NOT_DETECTED, resultAndLog, VL_LAB, VL_RESULT } from './result.ts';

const YES_NO: Choice[] = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }];

const isFemale = is('patientGender', 'female');

/** The ids of the three reasons in InteLIS. */
const ROUTINE = '1';
const REPEAT = '10';
const SUSPECT = '11';

const isRejected = is('isSampleRejected', 'yes');
const isTested = is('isSampleRejected', 'no');
const isNeeded = labIsNeeded(VL_LAB);
const isNeededForTest: Rule = (values, user) => isNeeded(values, user) && !isRejected(values, user);
const hasCopies: Rule = (values, user) => isTested(values, user) && !hasNoCopies(values);

const labField = (key: Parameters<typeof field>[0], label: string, rules: Parameters<typeof field>[2] = {}): Field => (
  field(key, label, { resultOnly: true, ...rules })
);

export const vlSouthSudan: Form = {
  sections: [
    {
      title: 'Clinic Information',
      fields: [
        field('sampleReordered', 'Sample Reordered'),
        field('communitySample', 'Community Sample', { choices: YES_NO }),
        field('provinceId', 'State/Province', { choices: 'provinces', required: true }),
        field('districtId', 'District/County', { choices: 'districts', parent: 'provinceId', required: true }),
        field('facilityId', 'Clinic/Health Center', { choices: 'facilities', parent: 'districtId', required: true }),
        field('implementingPartner', 'Implementing Partner', { choices: 'partners' }),
        field('fundingSource', 'Funding Source', { choices: 'funders' }),
        field('labId', 'Testing Lab', { choices: 'vlLabs', required: true }),
      ],
    },
    {
      title: 'Patient Information',
      fields: [
        field('patientArtNo', 'ART (TRACNET) No.', { required: true }),
        field('patientDob', 'Date of Birth'),
        field('ageInYears', 'If DOB unknown, Age in Years'),
        field('ageInMonths', 'If Age < 1, Age in Months'),
        field('patientFirstName', 'Patient Name (First Name, Last Name)', { required: true }),
        field('patientGender', 'Sex', {
          required: true,
          choices: [
            { value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }, { value: 'unreported', label: 'Unreported' },
          ],
        }),
        field('patientPregnant', 'Is Patient Pregnant?', { choices: YES_NO, shown: isFemale }),
        field('breastfeeding', 'Is Patient Breastfeeding?', { choices: YES_NO, shown: isFemale }),
        field('receiveSms', 'Patient consent to receive SMS?', { choices: YES_NO }),
        field('patientPhoneNumber', 'Phone Number', { required: is('receiveSms', 'yes') }),
      ],
    },
    {
      title: 'Sample Information',
      fields: [
        field('sampleCollectionDate', 'Date of Sample Collection', { required: true, notBefore: { key: 'patientDob' } }),
        field('sampleDispatchedOn', 'Sample Dispatched On', { required: true, notBefore: { key: 'sampleCollectionDate' } }),
        field('locationOfSampleCollection', 'Location of Sample Collection', {
          choices: [
            { value: 'facility', label: 'Facility' }, { value: 'community', label: 'Community' },
            { value: 'unreported', label: 'Unreported' },
          ],
        }),
        field('sampleReceivedAtHubOn', 'Date Sample Received at Hub (PHL)', {
          labUsersOnly: true, notBefore: { key: 'sampleDispatchedOn', day: true },
        }),
        field('sampleReceivedDate', 'Date Sample Received at Testing Lab', {
          labUsersOnly: true, required: true, notBefore: { key: 'sampleCollectionDate' },
        }),
        field('specimenType', 'Sample Type', { choices: 'vlSpecimenTypes', required: true }),
      ],
    },
    {
      title: 'Treatment Information',
      fields: [
        field('dateOfArtInitiation', 'Date of Treatment Initiation', { notBefore: { key: 'patientDob' } }),
        field('artRegimen', 'Current Regimen', { choices: 'vlRegimens' }),
        field('regimenInitiatedOn', 'Date of Initiation of Current Regimen', { notBefore: { key: 'patientDob' } }),
        field('arvAdherence', 'ARV Adherence', { choices: 'vlAdherence' }),
      ],
    },
    {
      title: 'Reason for Viral Load Testing',
      fields: [
        field('vlTestReason', 'Reason for Viral Load Testing', {
          required: true,
          choices: [
            { value: ROUTINE, label: 'Routine Monitoring' },
            { value: REPEAT, label: 'Repeat VL test after suspected treatment failure adherence counselling' },
            { value: SUSPECT, label: 'Suspect Treatment Failure' },
          ],
        }),
        field('rmTestingLastVLDate', 'Date of last viral load test', {
          shown: is('vlTestReason', ROUTINE), notBefore: { key: 'patientDob' },
        }),
        field('rmTestingVlValue', 'VL Value', { shown: is('vlTestReason', ROUTINE), unit: 'copies/mL' }),
        field('repeatTestingLastVLDate', 'Date of last viral load test', {
          shown: is('vlTestReason', REPEAT), notBefore: { key: 'patientDob' },
        }),
        field('repeatTestingVlValue', 'VL Value', { shown: is('vlTestReason', REPEAT), unit: 'copies/mL' }),
        field('suspendTreatmentLastVLDate', 'Date of last viral load test', {
          shown: is('vlTestReason', SUSPECT), notBefore: { key: 'patientDob' },
        }),
        field('suspendTreatmentVlValue', 'VL Value', { shown: is('vlTestReason', SUSPECT), unit: 'copies/mL' }),
        field('reqClinician', 'Request Clinician', { choices: 'clinicians', canType: true }),
        field('reqClinicianPhoneNumber', 'Phone Number'),
        field('requestDate', 'Request Date', { notBefore: { key: 'patientDob' } }),
      ],
    },
    {
      title: 'Laboratory Information',
      fields: [
        labField('vlFocalPerson', 'VL Focal Person'),
        labField('vlFocalPersonPhoneNumber', 'VL Focal Person Phone Number'),
        labField('testingPlatform', 'VL Testing Platform', { choices: 'vlPlatforms', required: isNeededForTest }),
        labField('isSampleRejected', 'Is Sample Rejected?', { choices: YES_NO, required: isNeeded }),
        labField('rejectionReason', 'Rejection Reason', { choices: 'vlRejectionReasons', required: true, shown: isRejected }),
        labField('rejectionDate', 'Rejection Date', {
          required: true, shown: isRejected, notBefore: { key: 'sampleReceivedDate', day: true },
        }),
        labField('sampleTestingDateAtLab', 'Sample Testing Date', {
          required: true, shown: isTested, notBefore: { key: 'sampleReceivedDate', day: true },
        }),
        labField('hivDetection', 'HIV Detection', {
          choices: [{ value: HIV_DETECTED, label: HIV_DETECTED }, { value: HIV_NOT_DETECTED, label: HIV_NOT_DETECTED }],
          required: true, shown: (values, user) => isTested(values, user) && values.testingPlatform === 'GeneXpert',
        }),
        labField('vlResult', 'Viral Load Result', {
          required: values => values.belowDetection !== 'yes', shown: hasCopies, unit: 'copies/mL',
        }),
        labField('belowDetection', 'Below Detection Level', { shown: hasCopies }),
        labField('vlLog', 'Viral Load Log', { shown: hasCopies, check: checkLog }),
        labField('reasonForFailure', 'Reason for Failure', {
          choices: 'vlFailureReasons', required: (_values, _user, lists) => (lists?.vlFailureReasons ?? []).length > 0,
          shown: (values, user) => hasCopies(values, user) && (values.vlResult ?? '').trim().toLowerCase() === 'failed',
        }),
        labField('reasonForChanging', 'Reason for Changing', { required: true, shown: resultChanged(VL_RESULT) }),
        labField('testedBy', 'Tested By', { choices: 'labStaff', required: isNeededForTest }),
        labField('resultDispatchedOn', 'Date Results Dispatched', { notBefore: { key: 'approvedOnDateTime', day: true } }),
        labField('reviewedBy', 'Reviewed By', { choices: 'labStaff', required: isNeeded }),
        labField('reviewedOn', 'Reviewed On', { required: isNeeded, notBefore: { key: 'sampleTestingDateAtLab', day: true } }),
        labField('approvedBy', 'Approved By', { choices: 'labStaff', required: isNeeded }),
        labField('approvedOnDateTime', 'Approved On', { required: isNeeded, notBefore: { key: 'reviewedOn', day: true } }),
        labField('labComments', 'Lab Tech. Comments'),
      ],
    },
  ],
  effects: [ageFromBirth, labIsClinic, communityAndPlace, clinicianPhone, resultAndLog],
};
