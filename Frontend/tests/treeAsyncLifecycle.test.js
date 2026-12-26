import test from "node:test";
import assert from "node:assert/strict";
import { createAuditRequest } from "../src/features/tree/utils/tree-editor/auditRequest.js";
import { createLayoutWriter } from "../src/features/tree/utils/tree-editor/layoutWriter.js";
import {
  buildLayoutBatch, enqueueLayoutInto, restoreLayoutAfterFailure,
} from "../src/features/tree/utils/tree-editor/treeEditorOps.js";

function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

test("Tải lại kiểm tra cây hủy yêu cầu cũ, gỡ hộp thoại hủy cả yêu cầu mới", async () => {
  const calls = [];
  const request = createAuditRequest((signal) => {
    const call = { signal, ...deferred() };
    calls.push(call);
    return call.promise;
  });
  const detach = request.attach();
  const first = request.run();
  const second = request.run();
  assert.equal(calls[0].signal.aborted, true);
  calls[0].resolve("old");
  await first;
  assert.equal(calls[1].signal.aborted, false);
  detach();
  assert.equal(calls[1].signal.aborted, true);
  calls[1].resolve("late");
  await second;
  await request.run();
  assert.equal(calls.length, 2);
});

function layoutSession() {
  const calls = [];
  const errors = [];
  const timers = new Map();
  let id = 0;
  const writer = createLayoutWriter({
    enqueue: enqueueLayoutInto,
    build: (pending) => buildLayoutBatch(pending, 7, "client"),
    save(batch) {
      const call = { batch, ...deferred() };
      calls.push(call);
      return call.promise;
    },
    restore: restoreLayoutAfterFailure,
    onError: (error) => errors.push(error),
  }, {
    setTimeout(fn, delay) {
      assert.equal(delay, 10000);
      timers.set(id, fn);
      return id++;
    },
    clearTimeout(key) { timers.delete(key); },
  });
  const detach = writer.attach();
  const move = (x) => writer.enqueueLayoutChanges({ nodes: [{ person_id: 1, tree_x: x, tree_y: 0 }] });
  return { writer, calls, errors, timers, detach, move };
}

test("Lỗi lưu khi đang mở cây chỉ đặt một timer, lần thử lại giữ vị trí mới", async () => {
  const { writer, calls, errors, timers, detach, move } = layoutSession();
  move(40);
  const first = writer.flushLayoutChanges();
  move(80);
  calls[0].reject(new Error("offline"));
  assert.equal(await first, false);
  assert.equal(errors.length, 1);
  assert.equal(timers.size, 1);
  const retry = [...timers.values()][0]();
  assert.equal(calls[1].batch.nodes[0].tree_x, 80);
  calls[1].resolve();
  assert.equal(await retry, true);
  detach();
  assert.equal(timers.size, 0);
});

test("Rời cây trong lúc ghi vẫn gửi phần còn chờ, lỗi thì chỉ thử lại một lần", async () => {
  const { writer, calls, errors, timers, detach, move } = layoutSession();
  move(40);
  const first = writer.flushLayoutChanges();
  move(80);
  detach();
  assert.equal(timers.size, 0);
  assert.equal(calls.length, 1);
  calls[0].resolve();
  await first;
  assert.equal(calls[1].batch.nodes[0].tree_x, 80);
  const last = writer.flushLayoutChanges();
  calls[1].reject(new Error("offline"));
  await last;
  move(120);
  assert.equal(timers.size, 1);
  const retry = [...timers.values()][0]();
  assert.equal(calls[2].batch.nodes[0].tree_x, 80);
  calls[2].reject(new Error("offline"));
  await retry;
  assert.equal(errors.length, 0);
  assert.equal(timers.size, 0);
  assert.equal(calls.length, 3);
});

test("Lỗi trả về sau khi đặt lại bố cục không khôi phục dữ liệu đã bỏ", async () => {
  const { writer, calls, errors, timers, detach, move } = layoutSession();
  move(40);
  const first = writer.flushLayoutChanges();
  writer.resetPendingLayout();
  calls[0].reject(new Error("offline"));
  await first;
  detach();
  assert.equal(calls.length, 1);
  assert.equal(errors.length, 0);
  assert.equal(timers.size, 0);
});
