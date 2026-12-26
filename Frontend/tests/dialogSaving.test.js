// Lưu xong thì trang đóng hộp thoại và xóa form. Nếu đóng được trong lúc lưu rồi mở mục khác, phản hồi muộn xóa mất
// nội dung đang nhập cho mục đó; vì vậy hộp thoại không đóng khi đang lưu.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, find, mount, settle, stubModule } from "./helpers.reactHarness.js";

const saves = [];
const save = () => { const call = deferred(); saves.push(call); return call.promise; };
const account = (id) => ({ account_id: id, email: `tk${id}@example.org`, role_id: 3, status: "active", clan_id: 1, display_name: `Người ${id}` });
const ACCOUNTS = [account(1), account(2)];
stubModule("api/adminService.js", {
  getAdminAccounts: async () => ({ accounts: ACCOUNTS }), getAdminClans: async () => ({ clans: [] }),
  createAdminAccount: save, updateAdminAccountAccess: save, deleteAdminAccount: save,
});
stubModule("react-router-dom", { Link: () => null });
stubModule("shared/components/ui/toastContext.js", { useToast: () => ({ success() {}, error() {} }) });
stubModule("shared/components/confirmContext.js", { useConfirm: () => async () => true });
const { default: useEventForms } = await import("../src/features/events-tasks/hooks/useEventForms.js");
const { default: MembersPage } = await import("../src/features/admin/pages/MembersPage.jsx");

test("hộp thoại sự kiện và giao việc chỉ đóng được khi không lưu", () => {
  const event = { id: 3, title: "Giỗ tổ" };
  const forms = mount(() => useEventForms(event));
  const dialogs = [
    ["setShowCreateForm", "closeCreateForm", "showCreateForm"],
    ["setShowEditEventModal", "closeEditEventModal", "showEditEventModal"],
    ["setShowAssignTaskModal", "closeAssignTaskModal", "showAssignTaskModal"],
  ];
  for (const [open, close, shown] of dialogs) {
    forms.result[open](true);
    forms.result.setSaving(true);
    forms.result[close]();
    assert.equal(forms.result[shown], true, `${shown} đang lưu`);
    forms.result.setSaving(false);
    forms.result[close]();
    assert.equal(forms.result[shown], false, shown);
  }
});

test("quản trị tài khoản: đang lưu tài khoản này thì không đóng form để mở tài khoản khác", async () => {
  const page = mount(() => MembersPage());
  await settle();
  const button = (label) => find(page.result, (node) => node.type === "button" && node.props["aria-label"] === label);
  find(page.result, (node) => node.props.className === "clan-folder-card" && node.key === "all").props.onClick();
  const edit = () => find(page.result, (node) => node.type === "button" && node.props.onClick && node.props.title === "admin.accounts.actions.edit");
  edit().props.onClick();
  const form = () => find(page.result, (node) => node.type === "form");
  assert.ok(form(), "form đang mở");
  form().props.onSubmit({ preventDefault() {} });
  await button("common.close").props.onClick();
  await settle();
  assert.ok(form(), "vẫn mở khi đang lưu");
  saves[0].resolve({});
  await settle();
  assert.equal(form(), undefined, "lưu xong thì đóng");
});
