/** Runs subtitle jobs on the main thread (small files) or in a Web Worker (large files, batches). */
import { processFile, type FileResult, type Operation } from '../lib/subtitle/pipeline';
import { WORKER_THRESHOLD } from '../lib/subtitle/files';

export interface RunOptions {
  /** Called as each file finishes. */
  onProgress?: (index: number, result: FileResult) => void;
  /** Abort to cancel the remaining files. */
  signal?: AbortSignal;
  /** Force the worker (batches). */
  worker?: boolean;
}

async function readAll(files: File[]) {
  return Promise.all(
    files.map(async (f) => {
      try {
        return { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) };
      } catch {
        return { name: f.name, bytes: null as Uint8Array | null };
      }
    }),
  );
}

function readError(name: string): FileResult {
  return { name, ok: false, error: { code: 'err.read' }, warnings: [], notes: [], cueCount: 0 };
}

export async function runFiles(files: File[], op: Operation, opts: RunOptions = {}): Promise<(FileResult | null)[]> {
  const inputs = await readAll(files);
  const results: (FileResult | null)[] = files.map(() => null);
  const useWorker = (opts.worker || files.some((f) => f.size > WORKER_THRESHOLD)) && typeof Worker !== 'undefined';

  const finish = (i: number, r: FileResult) => {
    results[i] = r;
    opts.onProgress?.(i, r);
  };

  // Read failures are settled up front.
  const todo: number[] = [];
  inputs.forEach((inp, i) => {
    if (!inp.bytes) finish(i, readError(inp.name));
    else todo.push(i);
  });

  if (useWorker) {
    let worker: Worker;
    try {
      worker = new Worker(new URL('../lib/subtitle/worker.ts', import.meta.url), { type: 'module' });
    } catch {
      return runMain(inputs, todo, op, opts, finish, results);
    }
    return new Promise((resolve) => {
      const id = Date.now();
      const done = () => {
        worker.terminate();
        resolve(results);
      };
      opts.signal?.addEventListener('abort', done, { once: true });
      worker.onmessage = (e) => {
        const m = e.data;
        if (m.id !== id) return;
        if (m.type === 'progress') finish(todo[m.index], m.result);
        else if (m.type === 'done') done();
      };
      worker.onerror = (ev) => {
        ev.preventDefault();
        worker.terminate();
        // Fall back to the main thread for anything not yet processed.
        const rest = todo.filter((i) => results[i] === null);
        runMain(inputs, rest, op, opts, finish, results).then(resolve);
      };
      worker.postMessage({ id, op, files: todo.map((i) => ({ name: inputs[i].name, bytes: inputs[i].bytes })) });
    });
  }
  return runMain(inputs, todo, op, opts, finish, results);
}

async function runMain(
  inputs: { name: string; bytes: Uint8Array | null }[],
  todo: number[],
  op: Operation,
  opts: RunOptions,
  finish: (i: number, r: FileResult) => void,
  results: (FileResult | null)[],
) {
  for (const i of todo) {
    if (opts.signal?.aborted) break;
    await new Promise((r) => window.setTimeout(r, 0));
    let r: FileResult;
    try {
      r = processFile({ name: inputs[i].name, bytes: inputs[i].bytes! }, op);
    } catch {
      r = { name: inputs[i].name, ok: false, error: { code: 'err.internal' }, warnings: [], notes: [], cueCount: 0 };
    }
    finish(i, r);
  }
  return results;
}
