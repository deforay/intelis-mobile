// How version 2.2.0 of the old app builds the VL body for save-request.php. Copied from its code. Do not change it.
const yesOrNo = value => ['yes', 'true', 'tru', '1'].includes(String(value ?? '').toLowerCase()) ? 'yes' : 'no';

function formField(value) {
  return value === null || value === undefined || String(value).trim() === '' ? undefined : value;
}

// reason_for_changing holds a JSON list of changes: the app writes {reason, change_datetime,
// changed_by}, a pulled request carries the server's {msg, dtime, usr}. The server reads the whole
// list back as reasonForResultChanges and overwrites what it has, so send every entry.
function resultChangeReasons(raw) {
  let list;
  try {
    list = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (e) {
    return undefined;
  }
  if (!Array.isArray(list)) {
    return undefined;
  }
  const reasons = list
    .filter(row => row && typeof row === 'object')
    .map(row => ({
      reason: row.reason ?? row.msg ?? '',
      change_datetime: row.change_datetime ?? row.dtime ?? '',
      changed_by: row.changed_by ?? row.usr ?? '',
    }))
    .filter(row => String(row.reason).trim() !== '');
  return reasons.length ? reasons : undefined;
}

export const oldVlBody = item => {
      return {
        "vl_sample_id": item.vl_sample_id,
        "uniqueId":item.unique_id,
        "appSampleCode": item.app_sample_code,
        "resultVersion": item.result_version || undefined,
        "sampleCode": item.sample_code,
        "remoteSampleCode": item.remote_sample_code,
        "createdOn": item.request_created_datetime,
        "updatedOn": item.last_modified_datetime,
        "isSynced": item.is_synced, //
        "authToken": item.api_token, //
        "formId": item.vlsm_country_id, //

        "sampleReordered": yesOrNo(item.sample_reordered),
        "communitySample": item.community_sample,
        "provinceId": item.province_id,
        "provinceName":item.province_name,
        "district": item.district,
        "district_id": item.facility_district_id,
        "facilityId": item.facility_id,
        "facilityName": item.facility_name, //
        "implementingPartner": item.implementing_partner,
        "implementingPartnerName":item.implementing_partner_name,
        "fundingSource": item.funding_source,
        "labId": item.lab_id,

        "patientArtNo": item.patient_art_no,
        "externalSampleCode": item.external_sample_code, //
        "patientFirstName": item.patient_first_name,
        "patientLastName": item.patient_last_name,
        "patientDob": item.patient_dob,
        "ageInYears": item.patient_age_in_years,
        "ageInMonths": item.patient_age_in_months,
        "patientGender": item.patient_gender,
        "patientPhoneNumber": item.patient_mobile_number,
        "receiveSms": item.consent_to_receive_sms,

        "sampleCollectionDate": item.sample_collection_date,
        "sampleDispatchedOn": item.sample_dispatched_datetime,
        "specimenType": item.sample_type,
        "reasonForFailure": item.reason_for_failure,
        "locationOfSampleCollection": formField(item.location_of_sample_collection),

        "dateOfArtInitiation": item.treatment_initiated_date,
        "artRegimen": item.current_regimen,
        "regimenInitiatedOn": item.date_of_initiation_of_current_regimen,
        "arvAdherence": item.arv_adherance_percentage,
        "patientPregnant": item.is_patient_pregnant,
        "breastfeeding": item.is_patient_breastfeeding,
        "trimester": item.pregnancy_trimester,

        "rmTestingLastVLDate": item.last_vl_date_routine,
        "rmTestingVlValue": item.last_vl_result_routine,
        "repeatTestingLastVLDate": item.last_vl_date_failure_ac,
        "repeatTestingVlValue": item.last_vl_result_failure_ac,
        "suspendTreatmentLastVLDate": item.last_vl_date_failure,
        "suspendTreatmentVlValue": item.last_vl_result_failure,
        "reqClinician": item.request_clinician_name,
        "reqClinicianPhoneNumber": item.request_clinician_phone_number,
        "requestDate": item.test_requested_on,

        "labName": item.lab_name,
        "vlFocalPerson": item.vl_focal_person,
        "vlFocalPersonPhoneNumber": item.vl_focal_person_phone_number,
        "sampleReceivedAtHubOn": item.sample_received_at_hub_datetime,
        "sampleReceivedDate": item.sample_received_at_vl_lab_datetime,
        // "sampleTestingDateAtLab": item.sample_testing_date,
        "testingPlatform": item.vl_test_platform,
        "isSampleRejected": item.is_sample_rejected,
        "rejectionDate": item.rejection_on,
        "rejectionReason": item.sample_rejection_id,
        "rejectionReasonId": item.reason_for_sample_rejection,
        "reasonForVlResultChanges": item.reason_for_changing,
        "reasonForResultChanges": resultChangeReasons(item.reason_for_changing),
        "vlResult": item.result_value_absolute,
        "vlResultAbsoluteDecimal": item.result_value_log,
        "result": item.result,
        "vlLog": item.result_value_log,
        "resultDispatchedOn": item.result_dispatched_datetime,
        "testedBy": item.tested_by,
        "approvedBy": item.result_approved_by,
        "approvedOnDateTime": item.result_approved_datetime,
        "labComments": item.facility_comments,

        "serialNo": item.serial_no,
        "dateOfDemand": item.date_test_ordered_by_physician,
        "isPatientNew": item.is_patient_new,
        "hasChangedRegimen": item.has_patient_changed_regimen,
        "reasonForArvRegimenChange": item.reason_for_regimen_change,
        "dateOfArvRegimenChange": item.regimen_change_date,
        "vlTestReason": item.reason_for_vl_testing,
        "viralLoadNo": item.vl_test_number,
        "lastViralLoadResult": item.last_viral_load_result,
        "lastViralLoadTestDate": item.last_viral_load_date,
        "dateDispatchedFromClinicToLab": item.date_dispatched_from_clinic_to_lab,
        "status": item.result_status,
        "sampleTestingDateAtLab": item.sample_tested_datetime,
        "reviewedBy": item.result_reviewed_by,
        "reviewedOn": item.result_reviewed_datetime,
        "hivDetection": item.result_value_hiv_detection

      }
};
