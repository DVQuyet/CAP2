import test from "node:test";
import assert from "node:assert/strict";
import { isContentChanged, reviewOptions } from "../src/api/manager/reviewDecision.js";
import vi from "../src/i18n/locales/feedback/vi.json" with { type: "json" };
import en from "../src/i18n/locales/feedback/en.json" with { type: "json" };
import { mount, settle, stubModule, translate } from "./helpers.reactHarness.js";

test("chỉ coi 409 CONTENT_CHANGED là nội dung vừa sửa", () => {
  assert.equal(isContentChanged({ status: 409, code: "CONTENT_CHANGED" }), true);
  assert.equal(isContentChanged({ status: 409 }), false);
  assert.equal(isContentChanged({ status: 500, code: "CONTENT_CHANGED" }), false);
  assert.ok(vi.contentChanged && en.contentChanged);
});

test("từ chối vẫn gửi lý do rỗng nếu người duyệt xóa lý do gợi ý", () => {
  const version = "a".repeat(32);
  assert.deepEqual(JSON.parse(reviewOptions(version, "").body), { review_version: version, reason: "" });
});

// Các mục chờ duyệt tương ứng Backend/tests/moderation.reviewVersion.test.js.
const cases = [
  ["Post", "post", "post_id", 5],
  ["Profile", "profile", "person_id", 112],
  ["Memory", "memory", "id", 6],
];
const requests = [];
let loads = 0;
stubModule("i18n/i18n.js", { default: { t: translate } });
stubModule("services/socket.js", { onSocketEvent: () => () => {} });
stubModule("api/manager/request.js", {
  asArray: (items) => items,
  request: async (route, options) => {
    if (options.method === "POST") {
      requests.push({ route, body: JSON.parse(options.body) });
      throw Object.assign(new Error(), { status: 409, code: "CONTENT_CHANGED" });
    }
    if (route === "/pending") loads += 1;
    return [];
  },
});
stubModule("api/managerService.js", await import("../src/api/manager/approvals.js"));
const { default: usePendingApprovals } = await import("../src/features/manager/hooks/usePendingApprovals.js");

for (const [action, route, field, id] of cases) {
  test(`${route} gửi đúng phiên bản khi duyệt và từ chối, tải lại khi nội dung đổi`, async (ctx) => {
    const reason = "Nội dung chưa phù hợp";
    globalThis.window = { prompt: () => reason };
    ctx.after(() => { delete globalThis.window; });
    const view = mount(() => usePendingApprovals(translate));
    await settle();
    for (const verb of ["approve", "reject"]) {
      const before = loads;
      const review_version = (verb === "approve" ? "a" : "b").repeat(32);
      view.result[verb + action]({ [field]: id, review_version });
      await settle();
      assert.deepEqual(requests.splice(0), [{
        route: `/${verb}-${route}/${id}`,
        body: verb === "approve" ? { review_version } : { review_version, reason },
      }]);
      assert.equal(view.result.message, "feedback.contentChanged");
      assert.equal(loads, before + 1);
    }
    view.unmount();
  });
}
