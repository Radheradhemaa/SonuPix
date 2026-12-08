let mediaPipeInitQueue: Promise<unknown> = Promise.resolve();

/**
 * Serializes MediaPipe Tasks Vision initialization calls because
 * @mediapipe/tasks-vision uses global self.ModuleFactory / self.Module during WASM setup.
 */
export function enqueueMediaPipeInit<T>(task: () => Promise<T>): Promise<T> {
  const run = mediaPipeInitQueue.then(task, task);
  mediaPipeInitQueue = run.catch(() => undefined);
  return run;
}
