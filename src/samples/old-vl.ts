import type { Row } from '../db/types.ts';
import type { Names, Values } from '../forms/shared/types.ts';
import { readResult } from '../forms/vl/result.ts';
import { readOldRow, resultChanges } from './rows.ts';

/** The name that InteLIS reads, and the column of the old app. */
const COLUMNS: Record<string, string> = {
  sampleReordered: 'sample_reordered',
  communitySample: 'community_sample',
  provinceId: 'province_id',
  districtId: 'facility_district_id',
  facilityId: 'facility_id',
  implementingPartner: 'implementing_partner',
  fundingSource: 'funding_source',
  labId: 'lab_id',
  patientArtNo: 'patient_art_no',
  patientFirstName: 'patient_first_name',
  patientLastName: 'patient_last_name',
  patientDob: 'patient_dob',
  ageInYears: 'patient_age_in_years',
  ageInMonths: 'patient_age_in_months',
  patientGender: 'patient_gender',
  patientPhoneNumber: 'patient_mobile_number',
  receiveSms: 'consent_to_receive_sms',
  sampleCollectionDate: 'sample_collection_date',
  sampleDispatchedOn: 'sample_dispatched_datetime',
  specimenType: 'sample_type',
  reasonForFailure: 'reason_for_failure',
  locationOfSampleCollection: 'location_of_sample_collection',
  dateOfArtInitiation: 'treatment_initiated_date',
  artRegimen: 'current_regimen',
  regimenInitiatedOn: 'date_of_initiation_of_current_regimen',
  arvAdherence: 'arv_adherance_percentage',
  patientPregnant: 'is_patient_pregnant',
  breastfeeding: 'is_patient_breastfeeding',
  trimester: 'pregnancy_trimester',
  rmTestingLastVLDate: 'last_vl_date_routine',
  rmTestingVlValue: 'last_vl_result_routine',
  repeatTestingLastVLDate: 'last_vl_date_failure_ac',
  repeatTestingVlValue: 'last_vl_result_failure_ac',
  suspendTreatmentLastVLDate: 'last_vl_date_failure',
  suspendTreatmentVlValue: 'last_vl_result_failure',
  reqClinician: 'request_clinician_name',
  reqClinicianPhoneNumber: 'request_clinician_phone_number',
  requestDate: 'test_requested_on',
  vlFocalPerson: 'vl_focal_person',
  vlFocalPersonPhoneNumber: 'vl_focal_person_phone_number',
  sampleReceivedAtHubOn: 'sample_received_at_hub_datetime',
  sampleReceivedDate: 'sample_received_at_vl_lab_datetime',
  testingPlatform: 'vl_test_platform',
  isSampleRejected: 'is_sample_rejected',
  rejectionDate: 'rejection_on',
  rejectionReason: 'sample_rejection_id',
  vlResult: 'result_value_absolute',
  result: 'result',
  vlLog: 'result_value_log',
  resultDispatchedOn: 'result_dispatched_datetime',
  testedBy: 'tested_by',
  approvedBy: 'result_approved_by',
  approvedOnDateTime: 'result_approved_datetime',
  labComments: 'facility_comments',
  dateOfDemand: 'date_test_ordered_by_physician',
  isPatientNew: 'is_patient_new',
  hasChangedRegimen: 'has_patient_changed_regimen',
  reasonForArvRegimenChange: 'reason_for_regimen_change',
  dateOfArvRegimenChange: 'regimen_change_date',
  vlTestReason: 'reason_for_vl_testing',
  viralLoadNo: 'vl_test_number',
  lastViralLoadResult: 'last_viral_load_result',
  lastViralLoadTestDate: 'last_viral_load_date',
  dateDispatchedFromClinicToLab: 'date_dispatched_from_clinic_to_lab',
  sampleTestingDateAtLab: 'sample_tested_datetime',
  reviewedBy: 'result_reviewed_by',
  reviewedOn: 'result_reviewed_datetime',
  hivDetection: 'result_value_hiv_detection',
};

const NAMES: Record<string, string> = {
  provinceId: 'province_name',
  districtId: 'district',
  facilityId: 'facility_name',
  labId: 'lab_name',
  implementingPartner: 'implementing_partner_name',
};

/** The old app and the web form each had their own word for it. */
export const sexOf = (value: string | undefined) => value === 'notrecorded' || value === 'not_record' ? 'unreported' : value ?? '';

/** Turns a VL sample of the old app into the answers of the new one. */
export function fromOldVl(row: Row): { values: Values; names: Names; extra: Record<string, unknown> } {
  const { values, names } = readOldRow(row, COLUMNS, NAMES);
  if (values.patientGender) {
    values.patientGender = sexOf(values.patientGender);
  }
  const { result = '', ...others } = values;
  if (result && !others.vlResult) {
    Object.assign(values, readResult(result), others.hivDetection ? { hivDetection: others.hivDetection } : {});
  }
  delete values.result;
  if (values.sampleReordered) {
    values.sampleReordered = ['yes', 'true', 'tru', '1'].includes(values.sampleReordered.toLowerCase()) ? 'yes' : 'no';
  }
  const reasons = resultChanges(row.reason_for_changing);
  return { values, names, extra: reasons ? { reasonForResultChanges: reasons } : {} };
}
