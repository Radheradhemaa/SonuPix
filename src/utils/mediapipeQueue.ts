let mediapipeInitQueue: Promise<unknown> = Promise.resolve();

/**
 * Serializes @mediapipe/tasks-vision WASM initialization across FaceLandmarker
 * and ImageSegmenter so concurrent cold startups never race on the global Emscripten ModuleFactory.
 */
export function enqueueMediaPipeInit<T>(task: () => Promise<T>): Promise<T> {
  const run = mediapipeInitQueue.then(task, task);
  mediapipeInitQueue = run.catch(() => undefined);
  return run;
}
