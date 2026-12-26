import test from "node:test";
import assert from "node:assert/strict";

import { describeChatError } from "../src/features/ai-chat/model/chatError.js";

const t = (key) => key;

test("describeChatError: mất mạng, hỏi quá nhanh, máy chủ lỗi đều có câu thân thiện", (context) => {
  context.mock.method(console, "error", () => {});
  assert.deepEqual(describeChatError(new TypeError("Failed to fetch"), { t }), { kind: "offline", text: "aiChat.offlineErrorMessage" });
  assert.deepEqual(describeChatError(null, { isOnline: false, t }), { kind: "offline", text: "aiChat.offlineErrorMessage" });
  assert.deepEqual(describeChatError({ status: 429, message: "x" }, { t }), { kind: "limited", text: "common.states.error.rateLimited" });
  assert.deepEqual(describeChatError({ status: 500, message: "ER_BAD_FIELD" }, { t }), { kind: "server", text: "common.states.error.server" });
});
