import { ServerError, type Answer } from '../server/client.ts';

/** An administrator blocked this tablet in InteLIS, such as after a loss. The server says so in any answer. */
export class TabletBlocked extends ServerError {
  constructor() {
    super('refused', 'This tablet is blocked in InteLIS. Ask your InteLIS administrator.');
  }
}

export const saysBlocked = (answer: Answer): boolean => answer.deviceBlocked === true;

const readers = new Set<() => void>();

/** The app can learn of the block in the background, so the pages wait for it here. */
export function onBlocked(read: () => void): () => void {
  readers.add(read);
  return () => { readers.delete(read); };
}

export const tellBlocked = () => readers.forEach(read => read());
