import test from "node:test";
import assert from "node:assert/strict";
import { stubModule, translate } from "./helpers.reactHarness.js";

stubModule("i18n/i18n.js", { default: { t: translate } });
const transport = { send() {}, confirm() {} };
stubModule("services/api.js", { apiRequest: (...args) => transport.send(...args) });
stubModule("api/manager/notice.js", { showCenteredGenealogyNotice: options => transport.confirm(options) });
const { requestWithHistoricalConfirmation: save } = await import("../src/api/manager/request.js");

function arrange(t, answer, extra = {}) {
  const data = { level: "warning", requiresConfirmation: true, message: "Cần xác nhận", ...extra };
  const confirm = t.mock.method(transport, "confirm", async () => answer);
  const send = t.mock.method(transport, "send", async () => ({ saved: true }));
  send.mock.mockImplementationOnce(async () => { throw { response: { data, status: 409 } }; });
  return { send, confirm, data };
}

test("xác nhận có nguồn gửi lại đúng một lần, giữ phương thức và dữ liệu ban đầu", async (t) => {
  const answer = { ok: true, reason: "Đã đối chiếu", sourceType: "document", sourceNote: "Bản giấy" };
  const { send, confirm } = arrange(t, answer, { reasonRequired: true });
  const options = { method: "PUT", body: JSON.stringify({ name: "Ánh" }) };
  assert.deepEqual(await save("/relations", options), { saved: true });
  assert.equal(confirm.mock.calls[0].arguments[0].withReason, true);
  assert.equal(send.mock.callCount(), 2);
  const [url, retry] = send.mock.calls[1].arguments;
  assert.equal(url, "/api/manager/relations");
  assert.equal(retry.method, "PUT");
  assert.deepEqual(JSON.parse(retry.body), {
    name: "Ánh", forceSaveHistoricalRelation: true, historicalOverrideReason: answer.reason,
    override_source_type: "document", override_source_note: "Bản giấy",
  });
  assert.deepEqual(JSON.parse(options.body), { name: "Ánh" });
});

test("hủy hoặc thiếu lý do thì dừng, đánh dấu đã hiển thị và giữ dữ liệu cảnh báo", async (t) => {
  const { send, data } = arrange(t, { ok: true, reason: "" }, { reasonRequired: true });
  await assert.rejects(save("/relations"), {
    status: 409, code: "HISTORICAL_RELATION_CONFIRMATION_CANCELLED", data, __centeredNoticeShown: true,
  });
  assert.equal(send.mock.callCount(), 1);
});

test("lỗi không phải cảnh báo không bật hộp xác nhận dù có cờ yêu cầu", async (t) => {
  const { send, confirm } = arrange(t, true, { level: "error", code: "STOP" });
  await assert.rejects(save("/relations"), { status: 409, code: "STOP" });
  assert.equal(send.mock.callCount(), 1);
  assert.equal(confirm.mock.callCount(), 0);
});

test("cảnh báo lặp ở lần ghi thứ hai không gây vòng thử lại", async (t) => {
  const { send, confirm, data } = arrange(t, true);
  send.mock.mockImplementationOnce(async () => { throw { status: 409, data }; }, 1);
  await assert.rejects(save("/relations", { body: { id: 2 } }), { status: 409, data });
  assert.equal(send.mock.callCount(), 2);
  assert.equal(confirm.mock.callCount(), 1);
  assert.deepEqual(JSON.parse(send.mock.calls[1].arguments[1].body), { id: 2, forceSaveHistoricalRelation: true });
});
