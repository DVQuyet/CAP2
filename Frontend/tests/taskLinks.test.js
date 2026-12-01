import test from "node:test";
import assert from "node:assert/strict";

import { memberTaskLink, normalizeLegacyTaskLink } from "../src/features/events-tasks/utils/taskLinks.js";

test("alias /member/tasks/:taskId giữ task id qua ?taskId=", () => {
  assert.equal(normalizeLegacyTaskLink("/member/tasks/123"), "/user/tasks?taskId=123");
  assert.equal(memberTaskLink(42), "/user/tasks?taskId=42");
});

test("link không có task id hoặc id lỗi về trang việc", () => {
  assert.equal(normalizeLegacyTaskLink("/member/tasks"), "/user/tasks");
  assert.equal(normalizeLegacyTaskLink("/member/tasks/%E0%A4%A"), "/user/tasks");
  assert.equal(memberTaskLink(""), "/user/tasks");
});

test("id được mã hóa, query/hash cũ bị bỏ, link khác giữ nguyên", () => {
  assert.equal(memberTaskLink("a b&c"), "/user/tasks?taskId=a%20b%26c");
  assert.equal(normalizeLegacyTaskLink("/member/tasks/7?x=1#top"), "/user/tasks?taskId=7");
  assert.equal(normalizeLegacyTaskLink("/user/tasks?taskId=9"), "/user/tasks?taskId=9");
  assert.equal(normalizeLegacyTaskLink("/member/tasksfoo"), "/member/tasksfoo");
});
