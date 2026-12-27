import type { Row } from '../db/types.ts';
import { toDate } from '../forms/shared/dates.ts';
import type { Lists, Values } from '../forms/shared/types.ts';
import { eidKinds, eidLocalKeys } from '../forms/eid/base.ts';
import type { Answer } from '../server/client.ts';
import { date, pick, readOldRow, readRequest, rejection, requestNames, resultChanges, text, withReasons, type Answers } from './rows.ts';
import type { Sample } from './samples.ts';

/** The name that InteLIS reads, and the column of the old app. */
const COLUMNS: Record<string, string> = {
  provinceId: 'province_id',
  districtId: 'facility_district_id',
  facilityId: 'facility_id',
  implementingPartner: 'implementing_partner',
  fundingSource: 'funding_source',
  labId: 'lab_id',
  clinicianName: 'clinician_name',
  childId: 'child_id',
  childName: 'child_name',
  childDob: 'child_dob',
  childAge: 'child_age',
  childGender: 'child_gender',
  mothersId: 'mother_id',
  caretakerPhoneNumber: 'caretaker_phone_number',
  caretakerAddress: 'caretaker_address',
  mothersHIVStatus: 'mother_hiv_status',
  motherTreatment: 'mother_treatment',
  rapidTestPerformed: 'rapid_test_performed',
  rapidtestDate: 'rapid_test_date',
  rapidTestResult: 'rapid_test_result',
  hasInfantStoppedBreastfeeding: 'has_infant_stopped_breastfeeding',
  ageBreastfeedingStopped: 'age_breastfeeding_stopped_in_months',
  pcrTestPerformedBefore: 'pcr_test_performed_before',
  prePcrTestResult: 'previous_pcr_result',
  previousPCRTestDate: 'last_pcr_date',
  pcrTestReason: 'reason_for_pcr',
  reasonForRepeatPcrOther: 'reason_for_repeat_pcr_other',
  sampleCollectionDate: 'sample_collection_date',
  sampleDispatchedOn: 'sample_dispatched_datetime',
  specimenType: 'specimen_type',
  locationOfSampleCollection: 'location_of_sample_collection',
  sampleRequestorName: 'sample_requestor_name',
  sampleRequestorPhone: 'sample_requestor_phone',
  sampleReceivedDate: 'sample_received_at_vl_lab_datetime',
  eidPlatform: 'eid_test_platform',
  machineName: 'import_machine_name',
  isSampleRejected: 'is_sample_rejected',
  sampleRejectionReason: 'sample_rejection_id',
  rejectionDate: 'rejection_on',
  sampleTestedDateTime: 'sample_tested_datetime',
  result: 'result',
  testedBy: 'tested_by',
  reviewedBy: 'result_reviewed_by',
  reviewedOn: 'result_reviewed_datetime',
  approvedBy: 'result_approved_by',
  approvedOn: 'result_approved_datetime',
  childTreatment: 'child_treatment',
  choiceOfFeeding: 'choice_of_feeding',
  isCotrimoxazoleBeingAdministered: 'is_cotrimoxazole_being_administered_to_the_infant',
  motherTreatmentOther: 'mother_treatment_other',
  motherViralLoadText: 'mother_vl_result',
  mothercd4: 'mother_cd4',
  mothersDob: 'mother_dob',
  mothersMaritalStatus: 'mother_marital_status',
  mothersName: 'mother_name',
};

const NAMES = { provinceId: 'province_name', districtId: 'district', facilityId: 'facility_name', sampleRejectionReason: 'reason_for_sample_rejection' };

/** The form has one box for the name and the surname. */
const fullName = (...parts: unknown[]) => parts.map(part => text(part).trim()).filter(Boolean).join(' ');

/** Turns an EID sample of the old app into the answers of the new one. */
export function fromOldEid(row: Row): Answers {
  const { values, names } = readOldRow(row, COLUMNS, NAMES);
  values.childName = fullName(row.child_name, row.child_surname);
  const reasons = resultChanges(row.reason_for_changing);
  return { values, names, extra: reasons ? { reasonForResultChanges: reasons } : {} };
}

/** Of the lab, but not on the form. */
const LAB_NOT_ON_FORM = ['labReceptionPerson', 'resultDispatchedOn', 'approverComments', 'revisedBy', 'revisedOn'];

/** Saved with the request, but not on the form. An edit sends them back, or InteLIS clears them. */
const NOT_ON_FORM = [
  'caretakerConsentForContact', 'mothersName', 'mothersDob', 'mothersMaritalStatus', 'motherTreatmentOther',
  'motherTreatmentInitiationDate', 'healthInsuranceCode', 'childTreatment', 'childTreatmentOther', 'mothercd4',
  'choiceOfFeeding', 'isCotrimoxazoleBeingAdministered',
];

/** Puts what the lab decided, as fetch-results.php gives it, into the sample. The request itself stays as it is. */
export function eidWithResult(sample: Answers, row: Answer): Answers {
  const result = text(row.result);
  const values: Values = {
    ...sample.values,
    labId: text(row.labId) || sample.values.labId,
    sampleReceivedDate: date(row.sampleReceivedDate),
    eidPlatform: text(row.eidPlatform),
    machineName: text(row.machineName),
    isSampleRejected: rejection(row.isSampleRejected, result, text(row.sampleTestedDateTime)),
    sampleRejectionReason: text(row.sampleRejectionReason),
    rejectionDate: date(row.rejectionDate),
    sampleTestedDateTime: date(row.sampleTestedDateTime),
    result,
    testedBy: text(row.testedBy),
    reviewedBy: text(row.reviewedBy),
    reviewedOn: date(row.reviewedOn),
    approvedBy: text(row.approvedBy),
    approvedOn: date(row.approvedOn),
  };
  const names = {
    ...sample.names,
    labId: text(row.labName) || sample.names.labId,
    sampleRejectionReason: text(row.rejectionReason),
    testedBy: text(row.testedByName),
    reviewedBy: text(row.reviewedByName),
    approvedBy: text(row.approvedByName),
  };
  const others = Object.fromEntries(Object.entries(sample.extra).filter(([key]) => !LAB_NOT_ON_FORM.includes(key)));
  return { values, names, extra: withReasons({ ...others, ...pick(row, LAB_NOT_ON_FORM) }, row.reasonForEidResultChanges) };
}

/** Turns a request that get-request.php gives into the answers of a sample. */
export function eidFromServer(row: Answer): Answers {
  const values = readRequest(row, eidKinds);
  values.childName = fullName(row.childName, row.childSurName);
  const extra = { ...pick(row, NOT_ON_FORM), ...(text(row.motherVlResult) && { motherViralLoadText: row.motherVlResult }) };
  return eidWithResult({ values, names: requestNames(row), extra }, row);
}

/** InteLIS also keeps the age in days and weeks. They change with the date of birth. */
function smallAges({ childDob, sampleCollectionDate }: Values): Record<string, number> {
  if (!childDob || !sampleCollectionDate) {
    return {};
  }
  const days = Math.round((toDate(sampleCollectionDate.slice(0, 10)).getTime() - toDate(childDob).getTime()) / 86_400_000);
  return { childAgeInDays: days, childAgeInWeeks: Math.floor(days / 7) };
}

/** What save-request.php gets for one EID sample. */
export function eidBody(sample: Sample, lists?: Lists): Record<string, unknown> {
  const values = Object.fromEntries(Object.entries(sample.values).filter(([key]) => !eidLocalKeys.includes(key)));
  const isRejected = values.isSampleRejected === 'yes';
  // The first versions of the old app stored the name of the specimen type. InteLIS stores the id.
  const specimen = lists?.eidSpecimenTypes?.find(one => one.label === values.specimenType);
  return {
    ...sample.extra,
    ...smallAges(values),
    ...values,
    specimenType: specimen?.value ?? values.specimenType,
    result: isRejected ? '' : values.result ?? '',
    sampleRejectionReason: isRejected ? values.sampleRejectionReason ?? '' : '',
    appSampleCode: sample.appSampleCode,
    createdOn: sample.createdOn,
    updatedOn: sample.updatedOn,
    ...(sample.resultVersion ? { resultVersion: sample.resultVersion } : {}),
  };
}
