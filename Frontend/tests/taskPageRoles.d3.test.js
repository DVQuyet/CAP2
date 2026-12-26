import test from "node:test";
import assert from "node:assert/strict";
import { stubModule } from "./helpers.reactHarness.js";

const admin = { getAdminClans() {}, getAdminClanTasks() {}, getAdminMembers() {} };
const manager = { getTasksAPI() {}, getMembers() {}, getManagerEventsAPI() {} };
const member = { getMemberTasks() {}, getMemberEvents() {} };
stubModule("api/adminService.js", admin);
stubModule("api/managerService.js", manager);
stubModule("api/memberService.js", member);
const { loadTaskPageData } = await import("../src/features/events-tasks/model/taskPageData.js");

const getWindow = () => ({ count: 0 });
const active = { account_id: 12, role_id: "3", clan_id: 3 };

test("admin chưa chọn họ chỉ lấy danh sách họ, không tải việc hoặc sự kiện", async t => {
  const clans = [{ id: 3, name: "Họ Ba" }];
  t.mock.method(admin, "getAdminClans", async () => ({ clans }));
  const events = t.mock.method(manager, "getManagerEventsAPI", assert.fail);
  const page = await loadTaskPageData({ isAdmin: true });
  assert.deepEqual(page.clans, clans);
  assert.deepEqual(page.tasks, []);
  assert.equal(page.clan, null);
  assert.equal(events.mock.callCount(), 0);
});

test("admin chọn họ chỉ nhận thành viên có thể giao việc trong họ đang xem", async t => {
  const clan = { id: 3, name: "Họ Ba" };
  const tasks = t.mock.method(admin, "getAdminClanTasks", async () => ({ tasks: [{ id: 1 }], clan }));
  t.mock.method(admin, "getAdminMembers", async () => ({ members: [
    active, { ...active, clan_id: 7 }, { ...active, status: "pending" }, { ...active, is_living: 0 },
  ] }));
  const events = t.mock.method(manager, "getManagerEventsAPI", async () => ({ events: null }));
  const page = await loadTaskPageData({ isAdmin: true, clanId: "3", getWindow });
  assert.deepEqual(tasks.mock.calls[0].arguments, ["3"]);
  assert.deepEqual(events.mock.calls[0].arguments, [{ limit: 30, clan_id: "3" }]);
  assert.deepEqual(page.members, [active]);
  assert.deepEqual(page.clan, clan);
  assert.deepEqual(page.events, []);
});

test("thành viên không gửi clanId lên API sự kiện và không nhận danh sách giao việc", async t => {
  t.mock.method(member, "getMemberTasks", async () => ({ tasks: [{ title: "Đón khách" }] }));
  const events = t.mock.method(member, "getMemberEvents", async () => ({ events: [{ id: 4 }] }));
  const page = await loadTaskPageData({ isMember: true, clanId: 7, getWindow });
  assert.deepEqual(events.mock.calls[0].arguments, [{ limit: 30 }]);
  assert.deepEqual(page.members, []);
  assert.deepEqual(page.tasks, [{ title: "Đón khách" }]);
  assert.deepEqual(page.events, [{ id: 4 }]);
});

test("quản lý nhận mảng trực tiếp, bỏ mã họ truyền vào và bỏ người đã mất", async t => {
  t.mock.method(manager, "getTasksAPI", async () => [{ id: 5 }]);
  t.mock.method(manager, "getMembers", async () => [active, { ...active, life_status: "Đã mất" }]);
  const events = t.mock.method(manager, "getManagerEventsAPI", async () => ({}));
  const page = await loadTaskPageData({ clanId: 7, getWindow });
  assert.equal(events.mock.calls[0].arguments[0].clan_id, undefined);
  assert.deepEqual(page.members, [active]);
  assert.deepEqual(page.tasks, [{ id: 5 }]);
  assert.equal(page.eventsNextBeforeId, null);
});
