import { age } from './dates.ts';
import type { Effect, Values } from './types.ts';

/** A date of birth gives the age. A typed age means that the date of birth is not known. */
export const ageFromBirth: Effect = (key, values, _user, _chosen, today): Values => {
  if (key === 'patientDob' && values.patientDob) {
    const { years, months } = age(values.patientDob, today);
    if (months < 0) {
      return { ageInYears: '', ageInMonths: '' };
    }
    return years >= 1 ? { ageInYears: String(years), ageInMonths: '' } : { ageInYears: '', ageInMonths: String(months) };
  }
  return (key === 'ageInYears' || key === 'ageInMonths') && values[key] ? { patientDob: '' } : {};
};

/** The age of an infant on the day of the collection, in full months. An age without a date of birth stays as typed. */
export const ageInMonthsFromBirth: Effect = (key, values, _user, _chosen, today): Values => {
  if (key === 'childDob' && !values.childDob) {
    return { childAge: '' };
  }
  if ((key !== 'childDob' && key !== 'sampleCollectionDate') || !values.childDob) {
    return {};
  }
  const { months } = age(values.childDob, values.sampleCollectionDate || today);
  return { childAge: months < 0 ? '' : String(months) };
};

/** A sample that is taken at the testing lab does not travel, so the empty dates take the collection date. */
export const labIsClinic: Effect = (key, values, user): Values => {
  if (!['labId', 'facilityId', 'sampleCollectionDate'].includes(key)
    || !values.labId || values.labId !== values.facilityId || !values.sampleCollectionDate) {
    return {};
  }
  return {
    ...(values.sampleDispatchedOn ? {} : { sampleDispatchedOn: values.sampleCollectionDate }),
    ...(values.sampleReceivedDate || !user.isLabUser ? {} : { sampleReceivedDate: values.sampleCollectionDate }),
  };
};

/** Community sample and place of collection say the same thing, so they follow each other. */
export const communityAndPlace: Effect = (key, values): Values => {
  if (key === 'communitySample') {
    if (values.communitySample === 'yes') {
      return { locationOfSampleCollection: 'community' };
    }
    return values.locationOfSampleCollection === 'community' ? { locationOfSampleCollection: '' } : {};
  }
  if (key === 'locationOfSampleCollection') {
    if (values.locationOfSampleCollection === 'community') {
      return { communitySample: 'yes' };
    }
    return values.communitySample === 'yes' ? { communitySample: '' } : {};
  }
  return {};
};

/** Only a clinician from the list brings a phone number. A typed name leaves the number alone. */
export const clinicianPhone: Effect = (key, _values, _user, chosen): Values => (
  key === 'reqClinician' && chosen ? { reqClinicianPhoneNumber: chosen.phone ?? '' } : {}
);
