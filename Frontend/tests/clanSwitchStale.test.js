// Đổi dòng họ: không được để dữ liệu của họ trước hiện dưới tên họ mới.
import test from "node:test";
import assert from "node:assert/strict";
import { createContext } from "react";
import { find, findAll, mount, settle, stubModule } from "./helpers.reactHarness.js";

const pending = [];
const params = {};
const reply = (path) => new Promise((resolve, reject) => { pending.push({ path, resolve, reject }); });
const answer = async (match, outcome) => {
  const index = pending.findIndex((call) => call.path.includes(match));
  const [call] = pending.splice(index, 1);
  if (outcome instanceof Error) call.reject(outcome); else call.resolve(outcome);
  await settle();
};
stubModule("react-router-dom", { Link: () => null, useNavigate: () => () => {}, useParams: () => ({ ...params }) });
stubModule("api/adminService.js", {
  getAdminClans: async () => ({ clans: [{ id: 3, clan_name: "Họ Ba" }, { id: 7, clan_name: "Họ Bảy" }] }),
  getAdminPostsByClan: (clanId) => reply(`posts/${clanId}`), updateAdminPostStatus: async () => {}, deleteAdminPost: async () => {},
});
stubModule("services/api.js", { apiRequest: reply, API_BASE_URL: "", buildApiUrl: String });
stubModule("services/treeEditSession.js", { readTreeEditSession: () => null });
stubModule("shared/components/ui/toastContext.js", { useToast: () => ({ success() {}, error() {} }), ToastContext: createContext(null) });
const { default: PostsPage } = await import("../src/features/admin/pages/PostsPage.jsx");
const { default: ClanStatsPage } = await import("../src/features/stats/pages/ClanStatsPage.jsx");
const named = (view, name) => find(view.result, (node) => typeof node.type === "function" && node.type.name === name);

test("quản trị bài viết: tải bài của họ mới lỗi thì chỉ báo lỗi, không liệt kê bài của họ cũ", async () => {
  params.clanId = "3";
  const page = mount(() => PostsPage());
  const rows = () => findAll(page.result, (node) => node.type === "tr" && node.key).map((node) => node.key);
  await settle();
  await answer("posts/3", { posts: [{ id: 31, content: "Bài họ Ba", status: "pending" }] });
  assert.deepEqual(rows(), ["31"]);
  params.clanId = "7";
  page.rerender();
  await settle();
  await answer("posts/7", Object.assign(new Error("x"), { status: 500 }));
  assert.ok(named(page, "ErrorState"));
  assert.deepEqual(rows(), []);
});

test("thống kê dòng họ: đang tải họ mới thì hiện trạng thái tải, không hiện số liệu họ cũ", async () => {
  const stats = (id, name) => ({ clan: { id, name }, stats: { summary: { total: 5 } } });
  const page = mount(() => ClanStatsPage({ role: "admin" }));
  await settle();
  await answer("clan-stats", stats(3, "Họ Ba"));
  assert.equal(named(page, "StatsBody").props.clanId, 3);
  named(page, "ClanPicker").props.onChange(7);
  await settle();
  assert.equal(named(page, "StatsBody"), undefined);
  assert.ok(named(page, "LoadingState"));
  assert.doesNotMatch(JSON.stringify(page.result.props.children[0]), /Họ Ba/);
  assert.equal(named(page, "ClanPicker").props.value, 7);
  await answer("clan_id=7", stats(7, "Họ Bảy"));
  assert.equal(named(page, "StatsBody").props.clanId, 7);
});
