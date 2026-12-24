import { ImportError } from "./model.ts";
import type { ParseJob, ParseReply, ParseResult } from "./parse.ts";

export type ImportParser = <Job extends ParseJob>(
  job: Job,
  signal: AbortSignal,
) => Promise<ParseResult<Job>>;

/**
 * One worker per job. Cancelling ends the worker, so a large file stops
 * costing anything at once and a late answer has nowhere to arrive.
 */
export function createWorkerParser(spawn: () => Worker): ImportParser {
  return <Job extends ParseJob>(job: Job, signal: AbortSignal) =>
    new Promise<ParseResult<Job>>((resolve, reject) => {
      signal.throwIfAborted();
      const worker = spawn();
      const finish = (settle: () => void) => {
        signal.removeEventListener("abort", cancel);
        worker.terminate();
        settle();
      };
      const cancel = () => finish(() => reject(signal.reason));
      signal.addEventListener("abort", cancel);
      worker.onmessage = ({ data }: MessageEvent<ParseReply>) =>
        finish(() =>
          data.ok
            ? resolve(data.value as ParseResult<Job>)
            : reject(new ImportError(data.code, data.line)),
        );
      worker.onerror = (event) => {
        // The default would print the message to the console.
        event.preventDefault();
        finish(() => reject(new ImportError("PARSER")));
      };
      worker.postMessage(job);
    });
}
