import { test } from 'node:test';
import assert from 'node:assert/strict';
import { age, fromOldDate, monthGrid, readable } from '../src/forms/shared/dates.ts';
import { change, check, choicesOf, earliestFor, emptyListText, isShown, sectionsFor } from '../src/forms/shared/engine.ts';
import { pagesOf } from '../src/forms/index.ts';
import { entersResults } from '../src/session/may.ts';
import { search, searchable } from '../src/forms/shared/search.ts';
import { closeResult, openResult } from '../src/forms/shared/saved-result.ts';
import { finalResult, readResult, VL_LAB, VL_RESULT, wholeCopies } from '../src/forms/vl/result.ts';

const form = pagesOf.vl.forms[1];
const clinic = { isLabUser: false };
const lab = { isLabUser: true, entersResults: true };
const TODAY = '2026-12-26';
const NOW = '2026-12-26 10:00';
const fields = form.sections.flatMap(section => section.fields);
const field = key => fields.find(one => one.key === key);
const set = (values, key, value, user = clinic, chosen) => change(form, values, key, value, user, TODAY, chosen);
const problems = (values, user = clinic) => Object.assign({}, ...form.sections.map(one => check(form, one, values, user, NOW)));

const complete = {
  provinceId: '1', districtId: '2', facilityId: '11', labId: '10', patientArtNo: 'A1', patientFirstName: 'Test Patient',
  patientGender: 'male', sampleCollectionDate: '2026-12-20 09:30', sampleDispatchedOn: '2026-12-20 12:00',
  specimenType: '2', vlTestReason: '1',
};

test('an empty form asks for exactly the required answers', () => {
  assert.deepEqual(Object.keys(problems({})), [
    'provinceId', 'districtId', 'facilityId', 'labId', 'patientArtNo', 'patientFirstName', 'patientGender',
    'sampleCollectionDate', 'sampleDispatchedOn', 'specimenType', 'vlTestReason',
  ]);
});

test('a clinic user can save without the lab dates, and a lab user needs the receipt date', () => {
  assert.deepEqual(problems(complete), {});
  assert.deepEqual(Object.keys(problems(complete, lab)), ['sampleReceivedDate']);
  assert.equal(isShown(field('sampleReceivedAtHubOn'), complete, clinic), false);
});

test('consent to SMS makes the phone number required', () => {
  assert.deepEqual(Object.keys(problems({ ...complete, receiveSms: 'yes' })), ['patientPhoneNumber']);
  assert.deepEqual(problems({ ...complete, receiveSms: 'yes', patientPhoneNumber: '+211 912 345 678' }), {});
  assert.deepEqual(Object.keys(problems({ ...complete, patientPhoneNumber: 'none' })), ['patientPhoneNumber']);
});

test('dates cannot be in the future or before the date they follow', () => {
  const problem = values => problems({ ...complete, ...values }, clinic);
  assert.match(problem({ sampleDispatchedOn: '2026-12-20 09:29' }).sampleDispatchedOn, /before Date of Sample Collection/);
  assert.deepEqual(problem({ sampleDispatchedOn: '2026-12-20 09:30' }), {});
  assert.match(problem({ sampleDispatchedOn: '2026-12-26 10:01' }).sampleDispatchedOn, /future/);
  assert.match(problem({ requestDate: '2026-12-27' }).requestDate, /future/);
  assert.deepEqual(problem({ requestDate: '2026-12-26' }), {});
  assert.match(problem({ patientDob: '2026-12-21' }).sampleCollectionDate, /before Date of Birth/);
  // The hub date counts by day only.
  assert.deepEqual(problems({ ...complete, sampleReceivedDate: '2026-12-21 08:00', sampleReceivedAtHubOn: '2026-12-20 08:00' }, lab), {});
});

test('a new state clears the county and the clinic, and the lists follow the parent', () => {
  const lists = { districts: [{ value: '2', label: 'A', within: '1' }, { value: '3', label: 'B', within: '9' }] };
  assert.deepEqual(choicesOf(field('districtId'), complete, lists).map(one => one.value), ['2']);
  const after = set(complete, 'provinceId', '9');
  assert.deepEqual([after.districtId, after.facilityId, after.labId], ['', '', '10']);
  assert.equal(set(complete, 'provinceId', '1').facilityId, '11');
});

test('an empty list says which answer it waits for', () => {
  assert.equal(emptyListText(form, field('facilityId'), { ...complete, districtId: '' }), `Choose ${field('districtId').label} first.`);
  assert.match(emptyListText(form, field('facilityId'), complete), /administrator/);
  assert.match(emptyListText(form, field('labId'), {}), /administrator/);
});

test('questions that go away lose their answer', () => {
  const woman = { ...complete, patientGender: 'female', patientPregnant: 'yes', breastfeeding: 'no' };
  const man = set(woman, 'patientGender', 'male');
  assert.deepEqual([man.patientPregnant, man.breastfeeding], ['', '']);
  const routine = { ...complete, rmTestingLastVLDate: '2026-01-05', rmTestingVlValue: '900' };
  const suspect = set(routine, 'vlTestReason', '11');
  assert.deepEqual([suspect.rmTestingLastVLDate, suspect.rmTestingVlValue], ['', '']);
});

test('answers of the lab stay when a clinic user edits the request', () => {
  const loaded = { ...complete, sampleReceivedDate: '2026-12-21 08:00', vlResult: '400', trimester: '2' };
  const after = set(loaded, 'patientFirstName', 'Other Name');
  assert.deepEqual([after.sampleReceivedDate, after.vlResult, after.trimester], ['2026-12-21 08:00', '400', '2']);
});

test('the date of birth gives the age, and a typed age removes the date of birth', () => {
  assert.deepEqual(age('2000-12-27', TODAY), { years: 25, months: 311 });
  assert.deepEqual(age('2000-12-26', TODAY), { years: 26, months: 312 });
  const adult = set({ ageInMonths: '3' }, 'patientDob', '1990-05-01');
  assert.deepEqual([adult.ageInYears, adult.ageInMonths], ['36', '']);
  const child = set({ ageInYears: '3' }, 'patientDob', '2026-07-27');
  assert.deepEqual([child.ageInYears, child.ageInMonths], ['', '4']);
  assert.equal(set(adult, 'ageInYears', '40').patientDob, '');
});

test('when the lab is the clinic, empty dates take the collection date', () => {
  const same = { labId: '10', facilityId: '10' };
  const filled = set(same, 'sampleCollectionDate', '2026-12-20 09:30', lab);
  assert.deepEqual([filled.sampleDispatchedOn, filled.sampleReceivedDate], ['2026-12-20 09:30', '2026-12-20 09:30']);
  assert.equal(set(same, 'sampleCollectionDate', '2026-12-20 09:30', clinic).sampleReceivedDate, undefined);
  const typed = set({ ...same, sampleDispatchedOn: '2026-12-21 08:00' }, 'sampleCollectionDate', '2026-12-20 09:30');
  assert.equal(typed.sampleDispatchedOn, '2026-12-21 08:00');
  assert.equal(set({ labId: '10', facilityId: '11' }, 'sampleCollectionDate', '2026-12-20 09:30').sampleDispatchedOn, undefined);
});

test('community sample and place of collection follow each other', () => {
  const yes = set({}, 'communitySample', 'yes');
  assert.equal(yes.locationOfSampleCollection, 'community');
  assert.equal(set(yes, 'communitySample', 'no').locationOfSampleCollection, '');
  assert.equal(set(yes, 'locationOfSampleCollection', 'facility').communitySample, '');
  assert.equal(set({}, 'locationOfSampleCollection', 'community').communitySample, 'yes');
  assert.equal(set({ communitySample: 'no' }, 'locationOfSampleCollection', 'facility').communitySample, 'no');
});

test('a clinician from the list brings the phone number, a typed name does not touch it', () => {
  const typed = { reqClinicianPhoneNumber: '0912' };
  assert.equal(set(typed, 'reqClinician', 'Dr A', clinic, { value: 'Dr A', label: 'Dr A', phone: '0999' }).reqClinicianPhoneNumber, '0999');
  assert.equal(set(typed, 'reqClinician', 'Dr B').reqClinicianPhoneNumber, '0912');
});

test('dates of the old app and of the server are read, and shown in one way', () => {
  assert.equal(fromOldDate('05-Dec-2026 14:30:00'), '2026-12-05 14:30');
  assert.equal(fromOldDate('05-Dec-2026'), '2026-12-05');
  assert.equal(fromOldDate('2026-12-05 14:30:00'), '2026-12-05 14:30');
  assert.equal(fromOldDate('2026-12-05'), '2026-12-05');
  assert.equal(readable('2026-12-05 14:30'), '05-Dec-2026 14:30');
});

const received = { ...complete, sampleReceivedDate: '2026-12-21 08:00' };
const signed = { testingPlatform: 'Abbott', testedBy: 'u1', reviewedBy: 'u1', reviewedOn: '2026-12-22 11:00', approvedBy: 'u1', approvedOnDateTime: '2026-12-22 12:00' };
const steps = (values, ...pairs) => pairs.reduce((now, [key, value]) => set(now, key, value, lab), values);

test('only lab users who may enter results have the laboratory section', () => {
  const noResults = { isLabUser: true, entersResults: false };
  assert.equal(sectionsFor(form, noResults).length, 5);
  assert.ok(isShown(field('sampleReceivedDate'), complete, noResults));
  assert.ok(!isShown(field('vlResult'), { ...complete, isSampleRejected: 'no' }, noResults));
  assert.deepEqual(problems({ ...complete, sampleReceivedDate: '2026-12-21 08:00', isSampleRejected: 'no' }, noResults), {});
  assert.equal(sectionsFor(form, clinic).length, 5);
  assert.equal(sectionsFor(form, lab).at(-1).title, 'Laboratory Information');
});

test('a tested sample needs its testing date and signatures, a rejected one its reason', () => {
  assert.deepEqual(problems(received, lab), {});
  assert.deepEqual(Object.keys(problems({ ...received, isSampleRejected: 'no' }, lab)),
    ['testingPlatform', 'sampleTestingDateAtLab', 'vlResult', 'testedBy', 'reviewedBy', 'reviewedOn', 'approvedBy', 'approvedOnDateTime']);
  assert.deepEqual(Object.keys(problems({ ...received, ...signed, isSampleRejected: 'yes' }, lab)), ['rejectionReason', 'rejectionDate']);
  const early = { ...received, ...signed, isSampleRejected: 'no', vlResult: '500', sampleTestingDateAtLab: '2026-12-20 23:00' };
  const tested = { ...early, sampleTestingDateAtLab: '2026-12-22 10:00', vlResult: '' };
  assert.deepEqual(problems({ ...tested, belowDetection: 'yes' }, lab), {});
  assert.deepEqual(problems({ ...tested, testingPlatform: 'GeneXpert', hivDetection: 'HIV-1 Not Detected' }, lab), {});
  assert.deepEqual(problems(early, lab), { sampleTestingDateAtLab: 'The date is before Date Sample Received at Testing Lab.' });
});

test('the result and the log give each other', () => {
  let values = steps(received, ['isSampleRejected', 'no'], ['vlResult', '4000']);
  assert.equal(values.vlLog, '3.6');
  values = steps(values, ['vlLog', '2']);
  assert.equal(values.vlResult, '100');
  values = steps(values, ['belowDetection', 'yes']);
  assert.deepEqual([values.vlResult, values.vlLog, finalResult(values)], ['', '', 'Below Detection Level']);
  values = steps(values, ['vlResult', '< 20']);
  assert.deepEqual([values.vlLog, values.belowDetection, finalResult(values)], ['', '', '< 20']);
  assert.ok(problems({ ...values, vlLog: '20' }, lab).vlLog);
});

test('a rejection, and HIV-1 Not Detected, clear the result', () => {
  const tested = steps(received, ['isSampleRejected', 'no'], ['testingPlatform', 'GeneXpert'], ['vlResult', '500']);
  assert.equal(steps(tested, ['hivDetection', 'HIV-1 Not Detected']).vlResult, '');
  const rejected = steps(tested, ['isSampleRejected', 'yes'], ['rejectionReason', '1']);
  assert.deepEqual([rejected.vlResult, finalResult(rejected)], ['', '']);
  assert.equal(steps(rejected, ['isSampleRejected', 'no']).rejectionReason, '');
});

test('a changed result needs a reason, which joins the list', () => {
  const saved = { ...received, ...signed, isSampleRejected: 'no', sampleTestingDateAtLab: '2026-12-22 10:00', vlResult: '500', vlLog: '2.7' };
  const opened = openResult(saved, VL_RESULT, VL_LAB);
  assert.deepEqual(problems(opened, lab), {});
  const changed = steps(opened, ['belowDetection', 'yes']);
  assert.deepEqual(Object.keys(problems(changed, lab)), ['reasonForChanging']);
  const back = steps(changed, ['reasonForChanging', 'Typing error'], ['vlResult', '500']);
  assert.equal(back.reasonForChanging, '');
  const first = { reason: 'Old', change_datetime: 'x', changed_by: 'u2' };
  const closed = closeResult(wholeCopies(steps(changed, ['reasonForChanging', ' Typing error '])), { reasonForResultChanges: [first] }, 'u1', NOW);
  assert.deepEqual(closed.extra.reasonForResultChanges, [first, { reason: 'Typing error', change_datetime: NOW, changed_by: 'u1' }]);
  assert.ok(!('savedLab' in closed.values) && !('savedResult' in closed.values) && !('reasonForChanging' in closed.values));
});

test('the stored result splits into the answers of the form', () => {
  assert.deepEqual(readResult('HIV-1 Not Detected'), { hivDetection: 'HIV-1 Not Detected', vlResult: '', belowDetection: '' });
  assert.deepEqual(readResult('Below Detection Level'), { hivDetection: '', vlResult: '', belowDetection: 'yes' });
  assert.deepEqual(readResult('< 20'), { hivDetection: '', vlResult: '< 20', belowDetection: '' });
});

test('a failed result asks why, when the server has reasons', () => {
  const failed = { ...received, ...signed, isSampleRejected: 'no', sampleTestingDateAtLab: '2026-12-22 10:00', vlResult: 'Failed' };
  const labSection = sectionsFor(form, lab).at(-1);
  assert.deepEqual(check(form, labSection, failed, lab, NOW, { vlFailureReasons: [] }), {});
  assert.deepEqual(Object.keys(check(form, labSection, failed, lab, NOW, { vlFailureReasons: [{ value: '1', label: 'x' }] })), ['reasonForFailure']);
});

const eid = pagesOf.eid.forms[1];
const eidSet = (values, key, value, user = clinic) => change(eid, values, key, value, user, TODAY);
const eidProblems = (values, user = clinic) => Object.assign({}, ...eid.sections.map(one => check(eid, one, values, user, NOW)));
const infant = {
  provinceId: '1', districtId: '2', facilityId: '11', labId: '10', childId: 'I1', childAge: '4', childGender: 'male',
  sampleCollectionDate: '2026-12-20 09:30', sampleDispatchedOn: '2026-12-20 12:00', specimenType: '1',
};

test('EID: an empty form asks for exactly the required answers', () => {
  assert.deepEqual(Object.keys(eidProblems({})), Object.keys(infant));
  assert.deepEqual(eidProblems(infant), {});
  assert.deepEqual(eidProblems({ ...infant, childAge: '4.5' }), {});
  assert.ok(eidProblems({ ...infant, childAge: 'four' }).childAge);
});

test('EID: the age is counted in full months, up to the collection', () => {
  let values = eidSet({}, 'childDob', '2026-08-27');
  assert.equal(values.childAge, '3');
  values = eidSet(values, 'sampleCollectionDate', '2026-10-28 09:00');
  assert.equal(values.childAge, '2');
  assert.equal(eidSet(values, 'childDob', '').childAge, '');
  assert.equal(eidSet({ childAge: '9' }, 'sampleCollectionDate', '2026-10-28 09:00').childAge, '9');
});

test('EID: an answer that opens other questions clears them when it changes', () => {
  let values = { ...infant, pcrTestPerformedBefore: 'yes', pcrTestReason: 'Other', rapidTestPerformed: 'yes', rapidTestResult: 'positive' };
  assert.deepEqual(Object.keys(eidProblems(values)), ['reasonForRepeatPcrOther']);
  values = eidSet(eidSet({ ...values, reasonForRepeatPcrOther: 'Doubt' }, 'pcrTestPerformedBefore', 'no'), 'rapidTestPerformed', 'no');
  assert.deepEqual([values.pcrTestReason, values.reasonForRepeatPcrOther, values.rapidTestResult], ['', '', '']);
});

test('EID: the laboratory section needs its answers only after a decision, and is for lab users with the right', () => {
  assert.equal(sectionsFor(eid, clinic).length, 4);
  assert.equal(sectionsFor(eid, { isLabUser: true }).length, 4);
  assert.deepEqual(Object.keys(eidProblems(infant, lab)), ['sampleReceivedDate']);
  assert.deepEqual(Object.keys(eidProblems({ ...infant, isSampleRejected: 'no' }, lab)), ['sampleReceivedDate', 'eidPlatform', 'sampleTestedDateTime', 'result', 'testedBy', 'reviewedBy', 'reviewedOn', 'approvedBy', 'approvedOn']);
  assert.deepEqual(Object.keys(eidProblems({ ...infant, isSampleRejected: 'yes' }, lab)), ['sampleReceivedDate', 'sampleRejectionReason', 'rejectionDate', 'reviewedBy', 'reviewedOn', 'approvedBy', 'approvedOn']);
});

const wholeSection = {
  vl: ['testingPlatform', 'isSampleRejected', 'testedBy', 'reviewedBy', 'reviewedOn', 'approvedBy', 'approvedOnDateTime'],
  eid: ['eidPlatform', 'isSampleRejected', 'testedBy', 'reviewedBy', 'reviewedOn', 'approvedBy', 'approvedOn'],
};
for (const [name, find, request] of [['vl', problems, received], ['eid', eidProblems, { ...infant, sampleReceivedDate: '2026-12-21 08:00' }]]) {
  const { resultKeys, labKeys, forms } = pagesOf[name];
  const open = values => openResult(values, resultKeys, labKeys);
  const needed = (values, user = lab) => Object.keys(find(values, user));

  test(`${name}: one answer of the lab in a request makes the whole laboratory section needed`, () => {
    assert.deepEqual(needed(open(request)), []);
    for (const key of labKeys.filter(one => one !== 'isSampleRejected')) {
      const sample = { ...open(request), [key]: key.endsWith('On') || key.endsWith('Time') ? '2026-12-22 10:00' : key.includes('Phone') ? '0912345678' : 'x' };
      assert.deepEqual(needed(sample), wholeSection[name].filter(one => one !== key), key);
      assert.deepEqual(needed({ ...sample, [key]: '' }), [], `${key} taken back`);
    }
  });

  test(`${name}: an answer that InteLIS filled itself does not make the section needed, a change of it does`, () => {
    const sample = open({ ...request, testedBy: 'u1' });
    assert.deepEqual(needed(sample), []);
    assert.deepEqual(needed({ ...sample, testedBy: 'u2' }), wholeSection[name].filter(one => one !== 'testedBy'));
    assert.deepEqual(needed({ ...sample, testedBy: '' }), []);
  });

  test(`${name}: the result page needs the whole laboratory section at once`, () => {
    assert.deepEqual(needed(open(request), { ...lab, onResultPage: true }), wholeSection[name]);
  });

  test(`${name}: the answers that wake the section are those of the lab that are open before a decision`, () => {
    const shown = sectionsFor(forms[1], lab).at(-1).fields.filter(one => isShown(one, open(request), lab)).map(one => one.key);
    assert.deepEqual(shown.filter(key => key !== 'sampleReceivedDate'), labKeys);
  });
}

test('EID: a changed result needs a reason', () => {
  const opened = openResult({
    ...infant, testedBy: 'u1', reviewedBy: 'u1', reviewedOn: '2026-12-22 11:00', approvedBy: 'u1', approvedOn: '2026-12-22 12:00',
    isSampleRejected: 'no', result: 'positive', sampleReceivedDate: '2026-12-21 08:00', eidPlatform: 'M', sampleTestedDateTime: '2026-12-22 10:00' }, pagesOf.eid.resultKeys, pagesOf.eid.labKeys);
  assert.deepEqual(eidProblems(opened, lab), {});
  assert.deepEqual(Object.keys(eidProblems(eidSet(opened, 'result', 'negative', lab), lab)), ['reasonForChanging']);
});

test('a search in a list puts the best match first', () => {
  const names = labels => searchable(labels.map(label => ({ value: label, label })));
  const find = (labels, typed) => search(names(labels), typed).map(choice => choice.label);
  const staff = ['Adamary Lee', 'John Marko', 'Mary Deng', 'Peter Mary', 'Zed'];
  assert.deepEqual(find(staff, 'mar'), ['Mary Deng', 'John Marko', 'Peter Mary', 'Adamary Lee']);
  assert.deepEqual(find(staff, ' DENG  ma '), ['Mary Deng']);
  assert.deepEqual(find(['André Å'], 'andre a'), ['André Å']);
  assert.deepEqual(find(staff, ' '), staff);
  assert.deepEqual(find(staff, 'x'), []);
  const grouped = searchable([{ value: '1', label: 'Old blood', group: 'A' }, { value: '2', label: 'Blood clot', group: 'B' }]);
  assert.deepEqual(search(grouped, 'blood').map(choice => choice.value), ['1', '2']);
});

test('a clinic reads what the lab entered, and nobody of a clinic enters a result', () => {
  for (const one of [form, eid]) {
    assert.ok(!sectionsFor(one, clinic).some(section => section.title === 'Laboratory Information'));
    assert.ok(sectionsFor(one, { ...clinic, readsResult: true }).some(section => section.title === 'Laboratory Information'));
  }
  const privileges = { eid: { 'eid-results': ['enter-result-manually'] }, vl: { 'vl-results': ['enter-result-manually'] } };
  for (const name of ['vl', 'eid']) {
    assert.equal(entersResults({ isLabUser: false, privileges }, name), false);
    assert.equal(entersResults({ isLabUser: true, privileges }, name), true);
    assert.equal(entersResults({ isLabUser: true, privileges: {} }, name), false);
  }
});

test('the calendar has every day of a month below its weekday', () => {
  const december = monthGrid(2026, 11);
  assert.deepEqual(december[0], [null, null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  assert.deepEqual(december.at(-1), ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null]);
  assert.equal(monthGrid(2026, 1).length, 4);
  assert.equal(monthGrid(2026, 7).length, 6);
  assert.equal(monthGrid(2024, 1).flat().filter(Boolean).at(-1), '2024-02-29');
});

test('a date field starts at the earlier date that has an answer', () => {
  const first = (key, values) => earliestFor(field(key), fields, values);
  const birth = { patientDob: '1990-03-14' };
  const all = { ...birth, sampleCollectionDate: '2026-12-20 09:30', sampleDispatchedOn: '2026-12-20 11:00' };
  assert.deepEqual(first('sampleCollectionDate', all), { date: '1990-03-14', label: 'Date of Birth' });
  assert.deepEqual(first('sampleDispatchedOn', all), { date: '2026-12-20 09:30', label: 'Date of Sample Collection' });
  assert.deepEqual(first('sampleReceivedAtHubOn', all), { date: '2026-12-20', label: 'Sample Dispatched On' });
  assert.deepEqual(first('sampleReceivedAtHubOn', birth), { date: '1990-03-14', label: 'Date of Birth' });
  assert.equal(first('sampleDispatchedOn', {}), undefined);
  assert.equal(first('patientDob', all), undefined);
});

test('the lab dates follow each other by day', () => {
  const tested = {
    ...received, ...signed, isSampleRejected: 'no', vlResult: '500', sampleTestingDateAtLab: '2026-12-22 14:00',
    resultDispatchedOn: '2026-12-22 08:00',
  };
  assert.deepEqual(problems(tested, lab), {}, 'the time of day does not count');
  const wrong = { sampleTestingDateAtLab: '2026-12-20 10:00', reviewedOn: '2026-12-21 10:00', approvedOnDateTime: '2026-12-21 10:00', resultDispatchedOn: '2026-12-21 10:00' };
  const messages = Object.keys(wrong).map(key => problems({ ...tested, [key]: wrong[key] }, lab)[key]);
  assert.deepEqual(messages, [
    'The date is before Date Sample Received at Testing Lab.', 'The date is before Sample Testing Date.',
    'The date is before Reviewed On.', 'The date is before Approved On.',
  ]);
  const rejected = { ...received, ...signed, isSampleRejected: 'yes', rejectionReason: '1', rejectionDate: '2026-12-20' };
  assert.deepEqual(problems(rejected, lab), { rejectionDate: 'The date is before Date Sample Received at Testing Lab.' });
});
