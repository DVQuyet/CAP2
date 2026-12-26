// Admin chưa thuộc dòng họ nào: trang quỹ, bảng tin, kỉ niệm hiện hướng dẫn thay cho lỗi 400 thô và các nút không dùng được.
import test from "node:test";
import assert from "node:assert/strict";
import { find, memoryStorage, mount, stubModule } from "./helpers.reactHarness.js";

globalThis.localStorage = memoryStorage();
const visited = [];
stubModule("react-router-dom", { useNavigate: () => (path) => visited.push(path) });
const { default: AdminClanNotice } = await import("../src/shared/components/AdminClanNotice.jsx");
const { isAdminWithoutClan } = await import("../src/shared/utils/adminClan.js");

test("chỉ admin nhận lỗi 400 khi tải trang mới là thiếu dòng họ", () => {
  const missing = { status: 400, message: "Clan ID is required" };
  assert.equal(isAdminWithoutClan(missing, { role_id: 1 }), true);
  assert.equal(isAdminWithoutClan(missing, { role_name: "admin" }), true);
  assert.equal(isAdminWithoutClan(missing, { role_id: 2, role_name: "manager" }), false);
  assert.equal(isAdminWithoutClan({ status: 500 }, { role_id: 1 }), false);
  assert.equal(isAdminWithoutClan(null, { role_id: 1 }), false);
  assert.equal(isAdminWithoutClan(missing, null), false);
});

test("có trang quản trị theo dòng họ thì đưa tới đó để chọn; không có thì về khu quản trị", () => {
  const posts = mount(() => AdminClanNotice({ clanListPath: "/dashboard/posts" })).result;
  const box = find(posts, (node) => node.props.onAction);
  assert.equal(box.props.hint, "shared.adminClan.chooseHint");
  assert.equal(box.props.actionLabel, "shared.adminClan.choose");
  box.props.onAction();
  const fund = find(mount(() => AdminClanNotice({})).result, (node) => node.props.onAction);
  assert.equal(fund.props.hint, "shared.adminClan.managerHint");
  fund.props.onAction();
  assert.deepEqual(visited, ["/dashboard/posts", "/dashboard"]);
});
