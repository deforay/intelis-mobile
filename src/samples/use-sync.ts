import { useCallback, useState } from 'react';
import { ServerError } from '../server/client';
import { countUnsent, readSession } from '../session/session';
import { useSession } from '../session/session-provider';
import { useMessages } from '../ui/messages';
import { tabletOf } from './tablet';
import { sync, type Synced } from './sync';

const SIGN_OUT_WAIT_MS = 45_000;

const samples = (total: number) => `${total} ${total === 1 ? 'sample' : 'samples'}`;

/** Runs one job with the server at a time, and turns its outcome into a message. */
export function useServerJob() {
  const { signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  const run = useCallback(async <T,>(job: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setProblem(undefined);
    try {
      return await job();
    } catch (error) {
      if (error instanceof ServerError && error.kind === 'expired') {
        await signOut(error.message);
        return undefined;
      }
      setProblem(error instanceof ServerError ? error.message : 'Something went wrong. Try again.');
      return undefined;
    } finally {
      setBusy(false);
    }
  }, [signOut]);

  return { busy, problem, run };
}

export function describe({ sent, refused, results }: Synced): string {
  const lines = sent > 0 ? [`${samples(sent)} sent.`] : [];
  if (refused.length > 0) {
    lines.push(`InteLIS did not accept ${samples(refused.length)}. Open the request to see why.`);
  }
  if (results > 0) {
    lines.push(`${results} new ${results === 1 ? 'result' : 'results'}.`);
  }
  return lines.join(' ');
}

/** Sends what is unsent, then signs out. When samples stay behind, the user decides. */
export function useSignOut() {
  const { state, signOut } = useSession();
  const messages = useMessages();
  const [busy, setBusy] = useState(false);

  const leave = async () => {
    if (!('session' in state) || busy) {
      return;
    }
    const { db, session } = state;
    if (await countUnsent(db, session.userId) === 0) {
      return signOut();
    }
    setBusy(true);
    await Promise.race([
      sync(tabletOf(db), { results: false }).catch(() => undefined),
      new Promise(done => setTimeout(done, SIGN_OUT_WAIT_MS)),
    ]);
    setBusy(false);
    // A block can sign the user out in the meantime.
    if ((await readSession(db))?.userId !== session.userId) {
      return undefined;
    }
    const left = await countUnsent(db, session.userId);
    if (left === 0) {
      return signOut();
    }
    const [it, stays] = left === 1 ? ['it', 'it stays'] : ['them', 'they stay'];
    const goes = await messages.ask({
      icon: 'warning', danger: true, action: 'Log Out',
      title: `${samples(left)} not sent`,
      text: `InteLIS does not have ${it} yet. If you log out now, ${stays} on this tablet. The next user who signs in here can send ${it}.`,
    });
    if (goes) {
      await signOut();
    }
  };

  const ask = async (title: string, text: string, action: string) => {
    if (await messages.ask({ icon: 'signOut', title, text, action })) {
      await leave();
    }
  };
  return { busy, ask };
}
