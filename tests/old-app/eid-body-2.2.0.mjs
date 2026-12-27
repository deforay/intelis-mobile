// How version 2.2.0 of the old app builds the EID body for save-request.php. Copied from its code. Do not change it.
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

export const oldEidBody = item => {
      return {
        "user_id": item.user_id,
        "uniqueId":item.unique_id,
        "appSampleCode": item.app_sample_code,
        "resultVersion": item.result_version || undefined,
        "eid_id": item.eid_id,
        "sampleCode": item.sample_code,
        "remoteSampleCode": item.remote_sample_code,
        "createdOn": item.request_created_datetime,
        "updatedOn": item.last_modified_datetime,
        "isSynced": item.is_synced,
        "authToken": item.api_token,
        "formId": item.vlsm_country_id,

        "provinceId": item.province_id,
        "provinceName":item.province_name,
        "district": item.district,
        "district_id": item.facility_district_id,
        "facilityId": item.facility_id,
        "facilityName": item.facility_name, //
        "implementingPartner": item.implementing_partner,
        "fundingSource": item.funding_source,
        "labId": item.lab_id,

        "childTreatment": item.child_treatment,
        "choiceOfFeeding": item.choice_of_feeding,
        "isCotrimoxazoleBeingAdministered": item.is_cotrimoxazole_being_administered_to_the_infant,
        "motherTreatmentOther": item.mother_treatment_other,
        "motherViralLoadText": item.mother_vl_result,
        "motherViralLoadCopiesPerMl": item.mother_vl_result,
        "mothercd4": item.mother_cd4,
        "mothersDob": item.mother_dob,
        "mothersMaritalStatus": item.mother_marital_status,
        "mothersName": item.mother_name,
        "reviewedBy": item.result_reviewed_by,
        "reviewedOn": item.result_reviewed_datetime,

        "childId": item.child_id,
        "childName": item.child_name,
        "childSurName": item.child_surname,
        "childDob": item.child_dob,
        "childAge": item.child_age,
        "childGender": item.child_gender,
        "mothersId": item.mother_id,
        "caretakerPhoneNumber": item.caretaker_phone_number,
        "caretakerAddress": item.caretaker_address,

        "mothersHIVStatus": item.mother_hiv_status,
        "motherTreatment": item.mother_treatment,
        "rapidTestPerformed": item.rapid_test_performed,
        "rapidtestDate": item.rapid_test_date,
        "rapidTestResult": item.rapid_test_result,
        "hasInfantStoppedBreastfeeding": item.has_infant_stopped_breastfeeding,
        "ageBreastfeedingStopped": item.age_breastfeeding_stopped_in_months,
        "pcrTestPerformedBefore": item.pcr_test_performed_before,
        "prePcrTestResult": item.previous_pcr_result,
        "previousPCRTestDate": item.last_pcr_date,
        "pcrTestReason": item.reason_for_pcr,


        "sampleCollectionDate": item.sample_collection_date,
        "specimenType": item.specimen_type,
        "sampleDispatchedOn": item.sample_dispatched_datetime,
        "clinicianName": formField(item.clinician_name),
        "locationOfSampleCollection": formField(item.location_of_sample_collection),
        "reasonForRepeatPcrOther": formField(item.reason_for_repeat_pcr_other),
        "sampleRequestorName": item.sample_requestor_name,
        "sampleRequestorPhone": item.sample_requestor_phone,


        "sampleReceivedDate": item.sample_received_at_vl_lab_datetime,
        "eidPlatform": item.eid_test_platform,
        "isSampleRejected": item.is_sample_rejected,
        "sampleRejectionReason": item.sample_rejection_id,
        "rejectionReasonId": item.sample_rejection_id,
        "reasonForEidResultChanges": item.reason_for_changing,
        "reasonForResultChanges": resultChangeReasons(item.reason_for_changing),
        "rejectionDate": item.rejection_on,
        "machineName": item.import_machine_name,
        "sampleTestedDateTime": item.sample_tested_datetime,
        "result": item.result,
        "testedBy": item.tested_by,
        "approvedBy": item.result_approved_by,
        "approvedOn": item.result_approved_datetime,
      };
};
