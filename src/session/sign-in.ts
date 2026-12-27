import { TabletBlocked, saysBlocked } from './blocked.ts';
import { callServer, ServerError, type Answer, type Device } from '../server/client.ts';

export interface Session {
  url: string;
  token: string;
  userId: string;
  userName: string;
  roleName: string;
  /** A user of a testing lab enters results. Other users only make requests. */
  isLabUser: boolean;
  /** The number of the country form. South Sudan is 1. */
  form: number;
  menuName: string;
  privileges: unknown;
}

export interface Entry {
  url: string;
  userName: string;
  password: string;
}

export type EntryErrors = Partial<Record<keyof Entry, string>>;

/** A message for the user. */
export class SignInError extends Error {}

/** Removes spaces and characters that a tablet keyboard can add, and adds https:// when no scheme is typed. */
export function cleanUrl(typed: string): string {
  const url = typed.replace(/[^\x21-\x7E]/g, '').replace(/\/+$/, '');
  if (url === '') {
    return '';
  }
  const scheme = /^(https?):\/\//i.exec(url);
  return scheme ? scheme[1].toLowerCase() + '://' + url.slice(scheme[0].length) : `https://${url}`;
}

export function checkEntry(entry: Entry, allowHttp: boolean): EntryErrors {
  const errors: EntryErrors = {};
  const url = cleanUrl(entry.url);
  if (url === '') {
    errors.url = 'Enter the server URL.';
  } else if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?(\/[^?#]*)?$/i.test(url)) {
    errors.url = 'This is not a valid server URL.';
  } else if (url.startsWith('http://') && !allowHttp) {
    errors.url = 'The server URL must start with https://.';
  }
  if (entry.userName.trim().length < 3) {
    errors.userName = entry.userName.trim() === '' ? 'Enter your username.' : 'Username must be at least 3 characters.';
  }
  if (entry.password.trim().length < 3) {
    errors.password = entry.password.trim() === '' ? 'Enter your password.' : 'Password must be at least 3 characters.';
  }
  return errors;
}

export async function signIn(entry: Entry, device: Device): Promise<Session> {
  const url = cleanUrl(entry.url);
  await checkServer(url, device);
  // The password goes exactly as typed. InteLIS checks it that way on the web too.
  const answer = await callServer(url, '/api/v1.1/user/login.php', device, {
    body: { userName: entry.userName.trim(), password: entry.password, appVersion: device.appVersion },
  });
  if (saysBlocked(answer)) {
    throw new TabletBlocked();
  }
  if (String(answer.status) !== '1') {
    throw new SignInError(refusal(answer));
  }
  const { user, access, api_token: token, form, appMenuName } = answer.data ?? {};
  if (!user?.user_id || !access || !token) {
    throw new SignInError('Could not sign in. ' + reference(answer));
  }
  return {
    url,
    token,
    userId: String(user.user_id),
    userName: user.user_name ?? '',
    roleName: user.role_name ?? '',
    isLabUser: user.testing_user === 'yes',
    form: Number(form),
    menuName: appMenuName ?? '',
    privileges: access.privileges ?? [],
  };
}

/** Older servers have no health page, so version.php is asked as well. */
async function checkServer(url: string, device: Device): Promise<void> {
  let health: Answer = {};
  try {
    health = await callServer(url, '/api/v1.1/health', device);
  } catch (error) {
    if (!(error instanceof ServerError) || error.kind === 'offline') {
      throw error;
    }
    if (error.status === 503 && error.answer.status === 'unavailable') {
      throw new SignInError('The InteLIS server answers, but its database is not available. Try again later.');
    }
  }
  if (health.status === 'ok') {
    if (health.minAppVersion && isOlder(device.appVersion, String(health.minAppVersion))) {
      throw new SignInError(`Your server needs a newer version of the app than ${device.appVersion}. Update the app from Google Play.`);
    }
    return;
  }
  const version = await callServer(url, '/api/v1.1/version.php', device).catch((error): Answer => {
    if (error instanceof ServerError && error.kind !== 'offline') {
      return {};
    }
    throw error;
  });
  if (!version.version) {
    throw new SignInError('This is not an InteLIS server. Check the server URL, or ask your InteLIS administrator.');
  }
}

export function isOlder(version: string, minimum: string): boolean {
  const numbers = (text: string) => text.replace(/^v/i, '').split('.').map(part => parseInt(part, 10) || 0);
  const [a, b] = [numbers(version), numbers(minimum)];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) {
      return (a[i] ?? 0) < (b[i] ?? 0);
    }
  }
  return false;
}

/** The server has translated its message, so the app shows it as sent. Status 2 is a refused sign-in. */
function refusal(answer: Answer): string {
  const message = typeof answer.message === 'string' && answer.message.trim() !== '' ? answer.message.trim() : 'Could not sign in.';
  return String(answer.status) === '2' ? message : `${message} ${reference(answer)}`.trim();
}

function reference(answer: Answer): string {
  return answer.transactionId ? `(Reference: ${answer.transactionId})` : 'Try again later.';
}
