// Each store owns its queue. Operations on different profiles can run in
// parallel. A failed operation rejects its caller without blocking the next.
export default function createKeyedQueue() {
  const tails = new Map();

  return function enqueue(key, operation) {
    const run = (tails.get(key) ?? Promise.resolve()).then(operation);
    const release = () => {
      if (tails.get(key) === settled) tails.delete(key);
    };
    const settled = run.then(release, release);
    tails.set(key, settled);
    return run;
  };
}
