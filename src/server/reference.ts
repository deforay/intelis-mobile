import { readSetting, saveSetting } from '../db/settings.ts';
import type { Db } from '../db/types.ts';
import type { Choice, Lists } from '../forms/shared/types.ts';
import type { Answer } from './client.ts';

const NAME = 'reference';

export interface Reference {
  url: string; fetchedAt: number; lists: Lists; userNames: Record<string, string>;
  /** The lab that the user works for. Empty for a clinic, for a user of all labs, and from an older InteLIS. */
  ownLabId?: string;
  /** InteLIS sends no lists when it still has this version. An older InteLIS gives none. */
  version?: string;
  /** Another version of the app can read more from the same lists. */
  appVersion?: string;
}

/** What `toLists` reads. InteLIS sends only these. */
export const LISTS_USED = [
  'facilitiesList', 'testingLabsList', 'userList', 'labTechniciansList', 'implementingPartnerList', 'fundingSourceList', 'vl', 'eid',
];

/** The lists of this server, or null. */
export async function readReference(db: Db, url: string): Promise<Reference | null> {
  const saved = await readSetting<Reference>(db, NAME);
  return saved?.url === url ? saved : null;
}

/** Keeps the lists that the forms use. An older InteLIS sends much more. */
export async function saveReference(db: Db, url: string, data: Answer, now: number, appVersion?: string): Promise<Reference> {
  const reference = {
    url, fetchedAt: now, ownLabId: data.ownLabId ? String(data.ownLabId) : '', version: data.listsVersion, appVersion, ...toLists(data),
  };
  await saveSetting(db, NAME, reference);
  return reference;
}

/**
 * The lists for one form. A user of a lab gets samples for that lab only, as on the web. The lab that a sample has
 * already stays in the list. If the lab does not do this test, all labs stay: an empty list would stop the user.
 */
export function listsFor({ lists, ownLabId }: Pick<Reference, 'lists' | 'ownLabId'>, savedLabId = ''): Lists {
  const own = (labs: Choice[]) => (
    labs.some(lab => lab.value === ownLabId) ? labs.filter(lab => [ownLabId, savedLabId].includes(lab.value)) : labs
  );
  return { ...lists, vlLabs: own(lists.vlLabs), eidLabs: own(lists.eidLabs) };
}

/** The saved lists are still those of InteLIS. */
export const keepReference = (db: Db, reference: Reference, now: number): Promise<void> => (
  saveSetting(db, NAME, { ...reference, fetchedAt: now })
);

const choice = (value: unknown, label: unknown, more: Partial<Choice> = {}): Choice => (
  { value: String(value), label: String(label ?? '').trim(), ...more }
);

/** Each item once, by name. */
function sorted(choices: Choice[]): Choice[] {
  const byValue = new Map(choices.filter(one => one.label !== '').map(one => [`${one.within ?? ''}|${one.value}`, one]));
  return [...byValue.values()].sort((a, b) => a.label.localeCompare(b.label));
}

const list = (value: unknown): Answer[] => Array.isArray(value) ? value : Object.values(value ?? {});

/** InteLIS groups the reasons by kind, such as clerical or sample quality. */
const rejectionReasons = (groups: unknown): Choice[] => list(groups).flatMap(group => (
  list(group.reasons).map(one => choice(one.value, one.show, { group: String(group.show ?? '') }))
));

function toLists(data: Answer): Pick<Reference, 'lists' | 'userNames'> {
  const pairs = (items: unknown): Choice[] => list(items).map(item => choice(item.value, item.show));
  const facilities: Answer[] = (data.facilitiesList ?? []).filter((one: Answer) => (
    one.status === 'active' && one.facility_state_id && one.facility_district_id
  ));
  const labs = (test: string) => sorted(pairs((data.testingLabsList ?? []).filter((lab: Answer) => lab.test_type === test)));
  const users: Answer[] = data.userList ?? [];
  return {
    lists: {
      provinces: sorted(facilities.map(one => choice(one.facility_state_id, one.facility_state))),
      districts: sorted(facilities.map(one => (
        choice(one.facility_district_id, one.facility_district, { within: String(one.facility_state_id) })
      ))),
      facilities: sorted(facilities.map(one => (
        choice(one.facility_id, one.facility_name, { within: String(one.facility_district_id) })
      ))),
      vlLabs: labs('vl'),
      eidLabs: labs('eid'),
      partners: sorted(pairs(data.implementingPartnerList)),
      funders: sorted(pairs(data.fundingSourceList)),
      // InteLIS stores the name of the clinician, not an id.
      clinicians: sorted(users.map(one => (
        choice(one.user_name, one.user_name, one.phone_number ? { phone: String(one.phone_number) } : {})
      ))),
      vlSpecimenTypes: pairs(data.vl?.specimenTypeList),
      vlRegimens: pairs(data.vl?.currentRegimenList),
      vlAdherence: pairs(data.vl?.arvAdherence),
      vlPlatforms: sorted(pairs(data.vl?.testPlatformList)),
      vlRejectionReasons: rejectionReasons(data.vl?.rejectedReasonList),
      vlFailureReasons: list(data.vl?.reasonForFailure).map(one => choice(one.failure_id, one.failure_reason)),
      eidSpecimenTypes: pairs(data.eid?.specimenTypeList),
      eidPcrReasons: pairs(data.eid?.pcrTestReason),
      eidResults: pairs(data.eid?.resultsList),
      eidPlatforms: sorted(pairs(data.eid?.testPlatformList)),
      eidRejectionReasons: rejectionReasons(data.eid?.rejectedReasonList),
      labStaff: sorted(pairs(data.labTechniciansList)),
    },
    userNames: Object.fromEntries(users.map(one => [String(one.user_id), String(one.user_name)])),
  };
}
