import test from "node:test";
import assert from "node:assert/strict";
import { buildDrawerForms } from "../src/shared/utils/profileDrawerForms.js";

test("thiếu tên hiển thị thì ghép họ tên, thiếu tên đệm không để thừa khoảng trắng", () => {
  const profile = Object.freeze({ surname: "Đinh", first_name: "Hòa", generation: 3 });
  const { basicForm } = buildDrawerForms(profile);
  assert.equal(basicForm.display_name, "Đinh Hòa");
  assert.equal(basicForm.generation, 3);
  assert.equal(buildDrawerForms({ ...profile, display_name: "Hòa" }).basicForm.display_name, "Hòa");
  assert.equal(buildDrawerForms().basicForm.display_name, "");
});

test("chờ duyệt từng trường độc lập, giá trị null giữ nội dung hiện tại", () => {
  const { contentForm } = buildDrawerForms({
    bio: "Đã duyệt", pending_bio: "Đang chờ", avatar_url: "old", avatar_media_id: 7, pending_avatar_url: null,
  });
  assert.deepEqual(contentForm, { bio: "Đang chờ", avatar_url: "old", avatar_media_id: 7 });
});

test("yêu cầu xóa đang chờ không tự khôi phục ảnh và tiểu sử cũ", () => {
  const { contentForm } = buildDrawerForms({
    bio: "Đã duyệt", avatar_url: "old", avatar_media_id: 7,
    pending_bio: "", pending_avatar_url: "", pending_avatar_media_id: "",
  });
  assert.deepEqual(contentForm, { bio: "", avatar_url: "", avatar_media_id: null });
});
