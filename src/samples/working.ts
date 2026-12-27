let running = 0;

/** Marks work with InteLIS, so that a new version of the app does not cut it off. */
export async function working<T>(work: () => Promise<T>): Promise<T> {
  running += 1;
  try {
    return await work();
  } finally {
    running -= 1;
  }
}

export const isWorking = (): boolean => running > 0;
