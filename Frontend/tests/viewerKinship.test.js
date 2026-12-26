import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createKinshipLookup, kinshipGloss, readKinship } from "../src/features/tree/model/viewerKinship.js";

const locale = (lang) => {
  const data = JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), "utf8"));
  return (key, values = {}) => {
    const text = key.split(".").reduce((node, part) => node?.[part], data);
    assert.equal(typeof text, "string", key);
    return text.replace(/\{\{(\w+)\}\}/g, (_, name) => values[name]);
  };
};
const answer = (relationshipLabel, relationshipPath) => ({ relationship: { relationshipLabel, relationshipPath } });
const failure = (status) => Object.assign(new Error("lỗi"), { status });

test("giải thích cách gọi bằng đường quan hệ, bỏ khi không thêm gì", () => {
  const vi = locale("vi");
  const en = locale("en");
  const uncle = { label: "bác", path: ["father", "older_brother"] };
  assert.equal(kinshipGloss(uncle, 1, vi), "anh trai của cha");
  assert.equal(kinshipGloss(uncle, 1, en), "father's older brother");
  assert.equal(kinshipGloss({ label: "thím", path: ["father", "younger_brother", "spouse"] }, 2, vi), "vợ của em trai của cha");
  assert.equal(kinshipGloss({ label: "ông chú", path: ["father", "father", "younger_brother"] }, 1, vi), "em trai của ông nội");
  assert.equal(kinshipGloss({ label: "ông nội", path: ["father", "father"] }, 1, vi), "");
  assert.equal(kinshipGloss({ label: "cha", path: ["father"] }, 1, vi), "");
  assert.equal(kinshipGloss({ label: "cha", path: ["father"] }, 1, en), "father");
  assert.equal(kinshipGloss({ label: "ông kế (vợ sau của ông nội)", path: ["father", "father", "spouse"] }, 2, vi), "");
  assert.equal(kinshipGloss({ label: "họ hàng", path: ["father", "la_gi"] }, 1, vi), "");
  assert.equal(kinshipGloss({ label: "họ hàng", path: Array(6).fill("son") }, 1, vi), "");
});

test("đọc kết quả của máy chủ: chính mình, có cách gọi, không có cách gọi", () => {
  assert.deepEqual(readKinship(answer("chính bạn", [])), { status: "self" });
  assert.deepEqual(readKinship(answer("bác", ["father", "older_brother"])), { status: "found", label: "bác", path: ["father", "older_brother"] });
  assert.deepEqual(readKinship(answer("họ hàng qua đường cha -> con", ["father", "son"])), { status: "none" });
  assert.deepEqual(readKinship({}), { status: "none" });
});

test("mỗi người chỉ hỏi máy chủ một lần, 404 cũng được nhớ", async () => {
  const calls = [];
  const lookup = createKinshipLookup(async (id) => {
    calls.push(id);
    if (id === 2) throw failure(404);
    return answer("cha", ["father"]);
  });
  assert.equal(lookup.peek(1), null);
  await lookup.fetch(1);
  await lookup.fetch("1");
  assert.equal((await lookup.fetch(2)).status, "none");
  await lookup.fetch(2);
  assert.deepEqual(calls, [1, 2]);
  assert.equal(lookup.peek(1).label, "cha");
});

test("429 có retryAfterSec thì nghỉ đúng số giây máy chủ báo", async () => {
  let clock = 0;
  let calls = 0;
  const lookup = createKinshipLookup(async () => {
    calls += 1;
    if (calls === 1) throw Object.assign(failure(429), { data: { retryAfterSec: 7 } });
    return answer("cha", ["father"]);
  }, () => clock);
  assert.equal((await lookup.fetch(1)).status, "hidden");
  clock = 6999;
  assert.equal((await lookup.fetch(1)).status, "hidden");
  assert.equal(calls, 1);
  clock = 7000;
  assert.equal((await lookup.fetch(1)).status, "found");
  assert.equal(calls, 2);
});

test("429 không báo số giây thì ẩn và nghỉ một phút; lỗi mạng thì ẩn nhưng cho thử lại", async () => {
  let clock = 0;
  let calls = 0;
  let status = 429;
  const lookup = createKinshipLookup(async () => {
    calls += 1;
    if (status) throw failure(status);
    return answer("cha", ["father"]);
  }, () => clock);
  assert.equal((await lookup.fetch(1)).status, "hidden");
  assert.equal((await lookup.fetch(3)).status, "hidden");
  assert.equal(calls, 1);
  clock = 60001;
  status = 500;
  assert.equal((await lookup.fetch(1)).status, "hidden");
  assert.equal(lookup.peek(1), null);
  status = 0;
  assert.equal((await lookup.fetch(1)).status, "found");
});

test("tài khoản chưa gắn hồ sơ thì thôi hỏi; yêu cầu bị hủy không ghi nhớ gì", async () => {
  let calls = 0;
  const noProfile = createKinshipLookup(async () => { calls += 1; throw failure(400); });
  await noProfile.fetch(1);
  assert.equal(noProfile.peek(2).status, "hidden");
  await noProfile.fetch(2);
  assert.equal(calls, 1);

  const controller = new AbortController();
  const aborted = createKinshipLookup(async () => { controller.abort(); throw new DOMException("hủy", "AbortError"); });
  assert.equal((await aborted.fetch(1, controller.signal)).status, "hidden");
  assert.equal(aborted.peek(1), null);
});
