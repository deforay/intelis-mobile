export interface Device {
  appVersion: string;
  /** The Tablets page of InteLIS shows it. */
  deviceModel?: string;
  deviceId: string;
  osVersion: string;
}

export type Answer = Record<string, any>;

/** offline: no answer came. expired: the server does not accept the token. refused: the server answered with an error. */
export class ServerError extends Error {
  readonly kind: 'offline' | 'expired' | 'refused';
  readonly status: number;
  readonly answer: Answer;

  constructor(kind: ServerError['kind'], message: string, status = 0, answer: Answer = {}) {
    super(message);
    this.kind = kind;
    this.status = status;
    this.answer = answer;
  }
}

const TIMEOUT_MS = 30_000;

/** Sends one request to InteLIS. Posts when there is a body. */
export async function callServer(
  url: string,
  path: string,
  device: Device,
  options: { body?: unknown; token?: string; signal?: AbortSignal } = {}
): Promise<Answer> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  const stop = () => abort.abort();
  options.signal?.addEventListener('abort', stop);
  if (options.signal?.aborted) {
    stop();
  }
  let status: number;
  let text: string;
  try {
    const response = await fetch(url + path, {
      method: options.body === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...device,
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: abort.signal,
    });
    status = response.status;
    text = await response.text();
  } catch {
    throw new ServerError('offline', 'Could not reach InteLIS. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', stop);
  }

  const answer = parse(text);
  if (status === 401) {
    throw new ServerError('expired', 'Your sign-in has expired. Sign in again.', status, answer ?? {});
  }
  if (status >= 400 || answer === null) {
    throw new ServerError('refused', message(answer) ?? 'InteLIS could not answer. Try again later.', status, answer ?? {});
  }
  return answer;
}

function parse(text: string): Answer | null {
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

function message(answer: Answer | null): string | null {
  const found = answer?.error?.message ?? answer?.message ?? answer?.error;
  return typeof found === 'string' && found.trim() !== '' ? found : null;
}
