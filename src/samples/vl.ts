import type { Values } from '../forms/shared/types.ts';
import { vlKinds, vlLocalKeys } from '../forms/vl/base.ts';
import { finalResult, readResult } from '../forms/vl/result.ts';
import type { Answer } from '../server/client.ts';
import { sexOf } from './old-vl.ts';
import { date, pick, readRequest, rejection, requestNames, text, withReasons, type Answers } from './rows.ts';
import type { Sample } from './samples.ts';

/** Puts what the lab decided, as fetch-results.php gives it, into the sample. The request itself stays as it is. */
export function vlWithResult(sample: Answers, row: Answer): Answers {
  const result = text(row.result);
  const isSampleRejected = rejection(row.isSampleRejected, result, text(row.sampleTestingDateAtLab));
  const values: Values = {
    ...sample.values,
    sampleReceivedAtHubOn: date(row.sampleReceivedAtHubOn),
    sampleReceivedDate: date(row.sampleReceivedDate),
    labId: text(row.labId) || sample.values.labId,
    vlFocalPerson: text(row.vlFocalPerson),
    vlFocalPersonPhoneNumber: text(row.vlFocalPersonPhoneNumber),
    testingPlatform: text(row.testingPlatform),
    isSampleRejected,
    rejectionReason: text(row.rejectionReasonId),
    rejectionDate: date(row.rejectionDate),
    sampleTestingDateAtLab: date(row.sampleTestingDateAtLab),
    ...readResult(result),
    vlLog: text(row.vlLog),
    testedBy: text(row.testedBy),
    reviewedBy: text(row.reviewedBy),
    reviewedOn: date(row.reviewedOn),
    approvedBy: text(row.approvedBy),
    approvedOnDateTime: date(row.approvedOn),
    // InteLIS fills this date when the app fetches a sample, also when there is no result to dispatch yet.
    resultDispatchedOn: result || isSampleRejected ? date(row.resultDispatchedOn) : '',
    labComments: text(row.labComments),
  };
  const names = {
    ...sample.names,
    labId: text(row.labName) || sample.names.labId,
    rejectionReason: text(row.rejectionReason),
    testedBy: text(row.testedByName),
    reviewedBy: text(row.reviewedByName),
    approvedBy: text(row.approvedByName),
  };
  return { values, names, extra: withReasons(sample.extra, row.reasonForVlResultChanges) };
}

/** Answers with another name in get-request.php than in save-request.php. */
const RENAMED: Record<string, string> = { vlTestReason: 'reasonForVLTesting' };

/** Saved with the request, but not on the form. An edit sends them back, or InteLIS clears them. */
const NOT_ON_FORM = [
  'patientLastName', 'healthInsuranceCode', 'noOfBreastfeedingWeeks', 'trimester', 'dateOfArvRegimenChange',
  'reasonForArvRegimenChange', 'lineOfTreatment', 'isPatientNew', 'hasChangedRegimen', 'viralLoadNo', 'lastViralLoadResult',
  'lastViralLoadTestDate', 'dateOfDemand', 'revisedBy', 'revisedOn', 'reasonForVLTestingOther',
];

/** Turns a request that get-request.php gives into the answers of a sample. */
export function vlFromServer(row: Answer): Answers {
  const values = readRequest(row, vlKinds, RENAMED);
  values.patientGender = sexOf(values.patientGender);
  return vlWithResult({ values, names: requestNames(row), extra: pick(row, NOT_ON_FORM) }, row);
}

/** What save-request.php gets for one VL sample. */
export function vlBody(sample: Sample): Record<string, unknown> {
  const values = Object.fromEntries(Object.entries(sample.values).filter(([key]) => !vlLocalKeys.includes(key)));
  return {
    ...sample.extra,
    ...values,
    sampleReordered: values.sampleReordered === 'yes' ? 'yes' : 'no',
    vlResult: sample.values.isSampleRejected === 'yes' ? '' : sample.values.vlResult ?? '',
    result: finalResult(sample.values),
    appSampleCode: sample.appSampleCode,
    createdOn: sample.createdOn,
    updatedOn: sample.updatedOn,
    ...(sample.resultVersion ? { resultVersion: sample.resultVersion } : {}),
  };
}
