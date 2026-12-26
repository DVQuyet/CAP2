import test from "node:test";
import assert from "node:assert/strict";

import { acquireMediaStream } from "../src/shared/utils/mediaStream.js";

function fakeStream() {
  const tracks = [{ live: true }, { live: true }].map((track) => ({ ...track, stop() { this.live = false; } }));
  return { getTracks: () => tracks };
}

test("rời trang khi đang chờ cấp quyền thì mọi track bị dừng", async () => {
  const stream = fakeStream();
  let active = true;
  const pending = acquireMediaStream([{ audio: true }], () => active, async () => stream);
  active = false;
  assert.equal(await pending, null);
  assert.ok(stream.getTracks().every((track) => !track.live));
});

test("còn ở trang thì trả stream đang bật; ràng buộc đầu lỗi thì thử cái sau", async () => {
  const stream = fakeStream();
  const tried = [];
  const result = await acquireMediaStream([{ a: 1 }, { b: 1 }], () => true, async (constraints) => {
    tried.push(constraints);
    if (constraints.a) throw new Error("không hỗ trợ");
    return stream;
  });
  assert.equal(result, stream);
  assert.equal(tried.length, 2);
  assert.ok(stream.getTracks().every((track) => track.live));
});

test("đã hủy thì không xin quyền lần nữa; hết ràng buộc thì ném lỗi cuối", async () => {
  let calls = 0;
  const deny = async () => { calls += 1; throw new Error("từ chối"); };
  assert.equal(await acquireMediaStream([{}, {}], () => false, deny), null);
  assert.equal(calls, 1);
  await assert.rejects(acquireMediaStream([{}, {}], () => true, deny), /từ chối/);
});
