import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { steadyNow } from '../../modules/steady-clock';
import { openDatabase } from '../db/open';
import type { Db } from '../db/types';
import { onBlocked, TabletBlocked } from './blocked';
import { endSession, mustLock, readSession, resumeSession, savePin, startSession, tryPin } from './session';
import type { Session } from './sign-in';

type State =
  | { step: 'opening' }
  | { step: 'failed'; message: string }
  | { step: 'signedOut'; db: Db; reason?: string }
  | { step: 'newPin' | 'locked' | 'open'; db: Db; session: Session };

interface Actions {
  signedIn(session: Session, typedUserName: string): Promise<void>;
  choosePin(pin: string): Promise<void>;
  /** Gives the number of tries left, or null when the PIN is right. */
  unlock(pin: string): Promise<number | null>;
  signOut(reason?: string): Promise<void>;
}

const Context = createContext<(Actions & { state: State }) | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ step: 'opening' });
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    (async () => {
      const { db } = await openDatabase();
      const session = await resumeSession(db);
      setState(session === null ? { step: 'signedOut', db } : { step: 'locked', db, session });
    })().catch(error => setState({ step: 'failed', message: String(error?.message ?? error) }));
  }, []);

  useEffect(() => onBlocked(async () => {
    const now = latest.current;
    if ('db' in now && now.step !== 'signedOut' && await readSession(now.db) === null) {
      setState({ step: 'signedOut', db: now.db, reason: new TabletBlocked().message });
    }
  }), []);

  useEffect(() => {
    let since: number | null = null;
    const listener = AppState.addEventListener('change', next => {
      if (next !== 'active') {
        since ??= steadyNow();
        return;
      }
      const now = latest.current;
      if (mustLock(since, steadyNow())) {
        if (now.step === 'open') {
          setState({ ...now, step: 'locked' });
        } else if (now.step === 'newPin') {
          // Nobody chose a PIN in this time, so the next person may be someone else.
          endSession(now.db).finally(() => setState({ step: 'signedOut', db: now.db }));
        }
      }
      since = null;
    });
    return () => listener.remove();
  }, []);

  const value = useMemo(() => {
    const db = () => {
      const now = latest.current;
      if (!('db' in now)) {
        throw new Error('The database is not open.');
      }
      return now.db;
    };
    const session = () => {
      const now = latest.current;
      if (!('session' in now)) {
        throw new Error('Nobody is signed in.');
      }
      return now.session;
    };
    const actions: Actions = {
      async signedIn(newSession, typedUserName) {
        await startSession(db(), newSession, typedUserName);
        setState({ step: 'newPin', db: db(), session: newSession });
      },
      async choosePin(pin) {
        await savePin(db(), pin);
        setState({ step: 'open', db: db(), session: session() });
      },
      async unlock(pin) {
        const { ok, triesLeft } = await tryPin(db(), pin);
        if (ok) {
          setState({ step: 'open', db: db(), session: session() });
          return null;
        }
        if (triesLeft === 0) {
          setState({ step: 'signedOut', db: db(), reason: 'Too many wrong PINs. Sign in with your password.' });
        }
        return triesLeft;
      },
      async signOut(reason) {
        await endSession(db());
        setState({ step: 'signedOut', db: db(), reason });
      },
    };
    return { ...actions, state };
  }, [state]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSession() {
  const value = useContext(Context);
  if (value === null) {
    throw new Error('useSession needs a SessionProvider.');
  }
  return value;
}

/** For the screens behind the PIN. */
export function useOpenSession() {
  const { state, signOut } = useSession();
  if (state.step !== 'open') {
    throw new Error('This screen needs an open session.');
  }
  return { db: state.db, session: state.session, signOut };
}
