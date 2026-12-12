/// <reference lib="webworker" />
import { processFile, type FileInput, type Operation } from './pipeline';

export interface WorkerRequest {
  id: number;
  files: FileInput[];
  op: Operation;
}
export type WorkerMessage =
  | { id: number; type: 'progress'; index: number; result: ReturnType<typeof processFile> }
  | { id: number; type: 'done' };

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { id, files, op } = e.data;
  files.forEach((f, index) => {
    let result;
    try {
      result = processFile(f, op);
    } catch {
      result = { name: f.name, ok: false, error: { code: 'err.internal' }, warnings: [], notes: [], cueCount: 0 };
    }
    (self as unknown as Worker).postMessage({ id, type: 'progress', index, result } satisfies WorkerMessage);
  });
  (self as unknown as Worker).postMessage({ id, type: 'done' } satisfies WorkerMessage);
};
