// Quản trị trang chủ: lưu mục này xong không được đóng ô sửa của mục khác vừa mở.
import test from "node:test";
import assert from "node:assert/strict";
import { createContext } from "react";
import { deferred, find, findAll, mount, settle, stubModule } from "./helpers.reactHarness.js";
const { ITEM_FIELDS } = await import("../src/features/admin/pages/landingAdminConfig.js");
const { LANDING_GROUPS } = await import("../src/features/public/landing/landingContent.js");

const group = LANDING_GROUPS.find((item) => ITEM_FIELDS[item.keys[0]]);
const sections = LANDING_GROUPS.flatMap((item) => item.keys).map((key, index) => ({
  id: index + 1, section_key: key, is_visible: true, sort_order: index, items_custom: true,
  items: [{ id: 101, is_visible: true }, { id: 102, is_visible: true }],
}));
let saving;
const idle = async () => ({});
stubModule("api/landingService.js", {
  getAdminLanding: async () => ({ sections }), updateLandingItem: () => { saving = deferred(); return saving.promise; },
  updateLandingSection: idle, reorderLandingSections: idle, resetLandingSection: idle, createLandingItem: idle,
  deleteLandingItem: idle, reorderLandingItems: idle, seedLanding: idle, fetchPublicLanding: idle,
});
stubModule("shared/components/confirmContext.js", { useConfirm: () => async () => true });
stubModule("shared/components/ui/toastContext.js", { useToast: () => ({ success() {}, error() {} }), ToastContext: createContext(null) });
const { default: LandingManagement } = await import("../src/features/admin/pages/LandingManagement.jsx");

test("đang lưu mục 101 mà mở sửa mục 102 thì ô sửa 102 còn nguyên", async () => {
  const page = mount(() => LandingManagement());
  await settle();
  find(page.result, (node) => node.props.id === `landing-group-${group.id}`).props.onClick();
  const editor = () => find(page.result, (node) => node.type?.name === "ItemEditor");
  const edit = (index) => findAll(page.result, (node) => "aria-expanded" in node.props)[index].props.onClick();
  edit(0);
  editor().props.onSave({});
  edit(1);
  saving.resolve({});
  await settle();
  assert.equal(editor()?.props.initial.id, 102);
  editor().props.onSave({});
  saving.resolve({});
  await settle();
  assert.equal(editor(), undefined, "không mở mục khác thì lưu xong đóng ô sửa");
});
