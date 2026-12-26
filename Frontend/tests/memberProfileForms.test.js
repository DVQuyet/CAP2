// Hồ sơ thành viên có nhiều form trên một trang: lưu form này không làm mất chữ chưa lưu ở form kia.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, memoryStorage, mount, settle, stubModule } from "./helpers.reactHarness.js";

globalThis.localStorage = memoryStorage();
let server;
let saving;
let reloads = 0;
let reloadGate = null;
stubModule("api/memberService.js", {
  getMemberDashboard: async () => { reloads += 1; await reloadGate?.promise; return { profile: { ...server }, treeMembers: [] }; },
  updateMemberProfile: (body) => { saving = Object.assign(deferred(), { body }); return saving.promise; },
  proposeProfileUpdate: (body) => { saving = Object.assign(deferred(), { body }); return saving.promise; },
  changeMemberPassword: () => { saving = deferred(); return saving.promise; },
});
const { default: useMemberProfile } = await import("../src/features/member/hooks/useMemberProfile.js");

const submit = { preventDefault() {} };
const edit = (setForm, patch) => setForm((form) => ({ ...form, ...patch }));

async function openPage() {
  server = { person_id: 5, surname: "Đinh", first_name: "An", bio: "Cũ", hometown: "Hà Nội" };
  reloadGate = null;
  localStorage.setItem("auth_token", "A");
  localStorage.setItem("auth_user", JSON.stringify({ name: "Đinh An" }));
  const page = mount(() => useMemberProfile());
  await settle();
  return page;
}
async function finish(changes) {
  Object.assign(server, changes);
  saving.resolve({ profile: { ...server, display_name: "Đinh Bình" } });
  await settle();
}

test("lưu thông tin cơ bản: tiểu sử đang gõ còn nguyên, form vừa lưu lấy giá trị máy chủ trả", async () => {
  const page = await openPage();
  edit(page.result.setContentForm, { bio: "Tiểu sử đang viết" });
  edit(page.result.setBasicForm, { first_name: " Bình " });
  page.result.saveBasicProfile(submit);
  await finish({ first_name: "Bình" });
  assert.equal(page.result.basicForm.first_name, "Bình");
  assert.equal(page.result.contentForm.bio, "Tiểu sử đang viết");
});

test("gửi tiểu sử: họ tên đang sửa còn nguyên; form không đụng tới thì cập nhật theo máy chủ", async () => {
  const page = await openPage();
  edit(page.result.setBasicForm, { surname: "Đặng" });
  edit(page.result.setContentForm, { bio: "Mới" });
  page.result.saveContentForReview(submit);
  await finish({ pending_bio: "Mới", spouse_id: 9 });
  assert.equal(page.result.basicForm.surname, "Đặng");
  assert.equal(page.result.contentForm.bio, "Mới");
  assert.equal(page.result.relationForm.spouse_id, 9);
});

test("gõ thêm vào chính form đang lưu thì phần gõ thêm còn nguyên, kể cả form mật khẩu", async () => {
  const page = await openPage();
  edit(page.result.setBasicForm, { first_name: "Bình" });
  page.result.saveBasicProfile(submit);
  edit(page.result.setBasicForm, { hometown: "Huế" });
  await finish({ first_name: "Bình" });
  assert.deepEqual([page.result.basicForm.first_name, page.result.basicForm.hometown], ["Bình", "Huế"]);
  page.result.setPasswordForm({ current: "matkhau111", next: "matkhau222", confirm: "matkhau222" });
  page.result.savePassword(submit);
  edit(page.result.setPasswordForm, { current: "gõ tiếp" });
  await finish({});
  assert.equal(page.result.passwordForm.current, "gõ tiếp");
});

test("tải lại sau khi lưu không thay trang bằng khung đang tải", async () => {
  const page = await openPage();
  const before = reloads;
  reloadGate = deferred();
  page.result.saveBasicProfile(submit);
  await finish({});
  assert.equal(reloads, before + 1);
  assert.equal(page.result.loading, false);
  reloadGate.resolve();
});

test("đăng nhập tài khoản khác khi đang lưu: không ghi tên người cũ vào phiên mới; cùng phiên thì ghi", async () => {
  const page = await openPage();
  page.result.saveBasicProfile(submit);
  page.unmount();
  localStorage.setItem("auth_token", "B");
  localStorage.setItem("auth_user", JSON.stringify({ name: "Người khác" }));
  await finish({});
  assert.equal(JSON.parse(localStorage.getItem("auth_user")).name, "Người khác");

  const again = await openPage();
  again.result.saveBasicProfile(submit);
  await finish({});
  assert.equal(JSON.parse(localStorage.getItem("auth_user")).name, "Đinh Bình");
});

test("số đời sai thì báo đúng câu, không báo lỗi mạng", async () => {
  const page = await openPage();
  edit(page.result.setBasicForm, { generation: "abc" });
  page.result.saveBasicProfile(submit);
  await settle();
  assert.equal(page.result.shownError, "member.profile.messages.generationInvalid");
  assert.equal(page.result.savingBasic, false);
});
