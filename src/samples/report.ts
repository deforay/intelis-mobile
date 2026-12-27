import { ServerError } from '../server/client.ts';
import type { Sample } from './samples.ts';
import { call, signedIn, type Tablet } from './sync.ts';

/**
 * Gets the report of a sample, as a PDF in Base64. It shows patient details: keep it in memory, for the page that shows it.
 * InteLIS records who opened which report.
 */
export async function fetchReport(tablet: Tablet, sample: Pick<Sample, 'test' | 'serverId'>, signal?: AbortSignal): Promise<string> {
  let answer;
  try {
    const asked = { testType: sample.test, uniqueId: sample.serverId };
    answer = await call(tablet, await signedIn(tablet.db), '/api/v1.1/result-pdf.php', asked, signal);
  } catch (error) {
    if (error instanceof ServerError && error.status === 404) {
      throw new ServerError('refused', 'This InteLIS cannot show reports in the app yet. It needs an update.', 404);
    }
    throw error;
  }
  if (answer.status !== 'success' || typeof answer.data?.pdf !== 'string') {
    throw new ServerError('refused', typeof answer.error === 'string' ? answer.error : 'InteLIS did not send the report. Try again later.');
  }
  return answer.data.pdf;
}
