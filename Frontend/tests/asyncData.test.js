import test from "node:test";
import assert from "node:assert/strict";
import {
  applyDataUpdate,
  initialAsyncState,
  isAsyncLoading,
  runAsyncRequest,
  settleAsyncState,
} from "../src/shared/utils/asyncData.js";

function harness(initial) {
  let state = initialAsyncState(initial);
  return { get: () => state, set: (fn) => { state = fn(state); } };
}

test("initial state is loading until the request settles", async () => {
  const h = harness([]);
  const request = { loader: async () => [1, 2], nonce: 0 };
  assert.equal(isAsyncLoading(h.get(), request), true);
  assert.deepEqual(h.get().data, []);
  await runAsyncRequest(request, h.set, () => true);
  assert.equal(isAsyncLoading(h.get(), request), false);
  assert.deepEqual(h.get().data, [1, 2]);
  assert.equal(h.get().error, null);
});

test("errors keep previous data and are cleared by the next success", async () => {
  const h = harness("old");
  const failing = { loader: async () => { throw new Error("boom"); }, nonce: 0 };
  await runAsyncRequest(failing, h.set, () => true);
  assert.equal(h.get().data, "old");
  assert.equal(h.get().error.message, "boom");
  const retry = { loader: failing.loader, nonce: 1 };
  assert.equal(isAsyncLoading(h.get(), retry), true, "reload counts as loading");
  const ok = { loader: () => "new", nonce: 1 };
  await runAsyncRequest(ok, h.set, () => true);
  assert.equal(h.get().data, "new");
  assert.equal(h.get().error, null);
});

test("stale requests are ignored", async () => {
  const h = harness(null);
  await runAsyncRequest({ loader: () => "stale", nonce: 0 }, h.set, () => false);
  assert.equal(h.get().data, null);
  assert.equal(h.get().request, null);
});

test("sync throw and nullish rejection still produce an error", async () => {
  const h = harness(null);
  await runAsyncRequest({ loader: () => { throw undefined; }, nonce: 0 }, h.set, () => true);
  assert.ok(h.get().error instanceof Error);
});

test("settle and applyDataUpdate are pure", () => {
  const s = initialAsyncState(1);
  const r = { loader: () => 0, nonce: 0 };
  assert.deepEqual(settleAsyncState(s, r, { data: 2 }), { data: 2, error: null, request: r });
  assert.equal(applyDataUpdate(s, (n) => n + 1).data, 2);
  assert.equal(applyDataUpdate(s, 5).data, 5);
  assert.equal(s.data, 1);
});
