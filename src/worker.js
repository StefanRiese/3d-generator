// Calls into a web worker and back, so slow geometry leaves the page responsive.

/** Page side: returns call({ type, ... }) → Promise of the worker's result. */
export function connectWorker(worker) {
  let nextId = 1;
  const pending = new Map();
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id);
    if (!p) return;
    pending.delete(data.id);
    data.ok ? p.resolve(data.result) : p.reject(new Error(data.error));
  };
  // the worker script itself failed (load or syntax error): nothing will answer any more
  worker.onerror = (e) => {
    for (const p of pending.values()) p.reject(new Error(e.message || "the worker could not be loaded"));
    pending.clear();
  };
  return (msg) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, ...msg });
  });
}

/** Worker side: handlers = { type: (message) => result }, called once `ready` is done. */
export function serveWorker(handlers, ready) {
  self.onmessage = async ({ data }) => {
    const { id, type } = data;
    try {
      await ready;
      if (!Object.hasOwn(handlers, type)) throw new Error(`unknown request ${type}`);
      self.postMessage({ id, ok: true, result: await handlers[type](data) });
    } catch (e) {
      self.postMessage({ id, ok: false, error: String(e?.message ?? e) });
    }
  };
}
