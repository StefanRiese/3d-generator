import test from "node:test";
import assert from "node:assert/strict";
import { writeSTL } from "../src/stl.js";

const flat = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
const indexed = { vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0], triangles: [0, 1, 2] };

test("size, triangle count and normal", () => {
  const dv = new DataView(writeSTL("two", [flat, indexed]));
  assert.equal(dv.byteLength, 84 + 2 * 50);
  assert.equal(dv.getUint32(80, true), 2);
  assert.deepEqual([84, 88, 92].map((o) => dv.getFloat32(o, true)), [0, 0, 1]);
});

test("flat and indexed meshes give the same file", () => {
  assert.deepEqual(new Uint8Array(writeSTL("x", [flat])), new Uint8Array(writeSTL("x", [indexed])));
});
