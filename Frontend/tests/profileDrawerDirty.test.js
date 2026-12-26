import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildDrawerForms } from "../src/shared/utils/profileDrawerForms.js";
import { isProfileDrawerDirty } from "../src/shared/utils/profileDrawerDirty.js";

const profile = Object.freeze({
  display_name: "Đinh Hòa", email: "hoa@example.org", surname: "Đinh", first_name: "Hòa",
  hometown: "Đà Nẵng", generation: 3, bio: "Con trưởng", avatar_url: "old", avatar_media_id: 7,
});
const emptyPassword = Object.freeze({ current_password: "", new_password: "", confirm_password: "" });
const saved = () => buildDrawerForms(profile);
const opened = () => ({ ...buildDrawerForms(profile), passwordForm: { ...emptyPassword } });

test("form y nguyên như lúc mở thì không tính là gõ dở", () => {
  assert.equal(isProfileDrawerDirty(saved(), opened()), false);
  assert.equal(isProfileDrawerDirty(buildDrawerForms(), { ...buildDrawerForms(), passwordForm: { ...emptyPassword } }), false);
  assert.equal(isProfileDrawerDirty(null, undefined), false);
});

test("thêm khoảng trắng hai đầu, số so với chữ số, null so với chuỗi rỗng đều không tính", () => {
  const forms = opened();
  forms.basicForm = { ...forms.basicForm, hometown: "Đà Nẵng  ", generation: " 3", middle_name: null, current_password: "" };
  forms.contentForm = { ...forms.contentForm, bio: " Con trưởng\n" };
  assert.equal(isProfileDrawerDirty(saved(), forms), false);
  assert.equal(isProfileDrawerDirty({ basicForm: { hometown: null } }, { basicForm: { hometown: "" } }), false);
  assert.equal(isProfileDrawerDirty({ basicForm: { hometown: undefined } }, { basicForm: {} }), false);
});

test("đổi một ô bất kỳ ở thông tin cơ bản hoặc phần chờ duyệt là gõ dở", () => {
  for (const name of Object.keys(saved().basicForm)) {
    const forms = opened();
    forms.basicForm = { ...forms.basicForm, [name]: `${forms.basicForm[name]}x` };
    assert.equal(isProfileDrawerDirty(saved(), forms), true, name);
  }
  const forms = opened();
  forms.contentForm = { ...forms.contentForm, bio: "" };
  assert.equal(isProfileDrawerDirty(saved(), forms), true);
  const avatarChanged = opened();
  avatarChanged.contentForm = { ...avatarChanged.contentForm, avatar_media_id: null };
  assert.equal(isProfileDrawerDirty(saved(), avatarChanged), true);
});

test("ô mật khẩu có chữ (kể cả chỉ khoảng trắng) là gõ dở", () => {
  for (const name of Object.keys(emptyPassword)) {
    const forms = opened();
    forms.passwordForm = { ...emptyPassword, [name]: "a" };
    assert.equal(isProfileDrawerDirty(saved(), forms), true, name);
  }
  const spaces = opened();
  spaces.passwordForm = { ...emptyPassword, new_password: " " };
  assert.equal(isProfileDrawerDirty(saved(), spaces), true);
  const emailPassword = opened();
  emailPassword.basicForm = { ...emailPassword.basicForm, current_password: "mat-khau" };
  assert.equal(isProfileDrawerDirty(saved(), emailPassword), true);
});

test("lưu xong (hồ sơ đã lưu khớp form) thì phần đó hết tính là gõ dở", () => {
  const forms = opened();
  forms.basicForm = { ...forms.basicForm, hometown: "Huế" };
  assert.equal(isProfileDrawerDirty(saved(), forms), true);
  assert.equal(isProfileDrawerDirty(buildDrawerForms({ ...profile, hometown: "Huế" }), forms), false);
});

test("nền, nút X và Esc của ngăn hồ sơ đều đi qua requestClose, không gọi thẳng onClose", () => {
  const read = (path) => readFileSync(new URL(`../src/shared/components/${path}`, import.meta.url), "utf8");
  const drawer = read("ProfileDrawer.jsx");
  assert.doesNotMatch(drawer, /onMouseDown=\{onClose\}/);
  assert.doesNotMatch(drawer, /onClose=\{onClose\}/);
  assert.match(drawer, /onMouseDown=\{requestClose\}/);
  assert.match(drawer, /onClose=\{requestClose\}/);
  assert.doesNotMatch(read("profile-drawer/useProfileDrawer.js"), /Escape/);
  const close = read("profile-drawer/useProfileDrawerClose.js");
  assert.match(close, /"Escape" && !event\.defaultPrevented\) requestClose\(\)/);
  assert.doesNotMatch(close, /window\.confirm/);
});
