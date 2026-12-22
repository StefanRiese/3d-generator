import test from "node:test";
import assert from "node:assert/strict";
import { connectWorker, serveWorker } from "../src/worker.js";

test("results and errors find their way back", async () => {
  // both ends in one process: the fake worker passes messages on directly
  globalThis.self = { postMessage: (data) => worker.onmessage({ data }) };
  const worker = { postMessage: (data) => self.onmessage({ data }) };
  const call = connectWorker(worker);
  serveWorker({ add: ({ a, b }) => a + b, bad: () => { throw new Error("no"); } }, Promise.resolve());
  assert.deepEqual(await Promise.all([call({ type: "add", a: 1, b: 2 }), call({ type: "add", a: 3, b: 4 })]), [3, 7]);
  await assert.rejects(call({ type: "bad" }), /no/);
  await assert.rejects(call({ type: "other" }), /unknown request/);
});
