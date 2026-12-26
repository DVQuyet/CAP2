import test from "node:test";
import assert from "node:assert/strict";
import { stubModule } from "./helpers.reactHarness.js";

const api = "https://api.example.test";
stubModule("services/api.js", { API_BASE_URL: api });
stubModule("shared/utils/auth.js", { getMediaToken: () => "test-token" });
const { normalizeMediaId, mediaUrlFromId, resolveImageUrl, withMediaAccess } = await import("../src/shared/utils/media.js");

test("id phải là số nguyên dương, id sai không tạo URL", () => {
  assert.equal(normalizeMediaId("007"), 7);
  for (const id of [undefined, null, "", 0, -1, "1.2", Infinity, "abc"]) {
    assert.equal(normalizeMediaId(id), null);
    assert.equal(mediaUrlFromId(id), "");
  }
});

test("hai tên trường id đều tạo URL có token tại API", () => {
  const url = api + "/api/media/7?token=test-token";
  assert.equal(resolveImageUrl({ media_id: "7" }), url);
  assert.equal(resolveImageUrl({ mediaId: 7, media_id: 8 }), url);
});

test("URL có sẵn ưu tiên hơn id, giữ khóa truy cập và vị trí ảnh", () => {
  const image = { avatar_url: "/api/media/3?k=abc#photo", image_url: "/api/media/4", mediaId: 9 };
  assert.equal(resolveImageUrl(image), api + "/api/media/3?k=abc&token=test-token#photo");
});

test("ảnh ngoài không nhận token, id lỗi mới dùng ảnh dự phòng", () => {
  const external = "https://cdn.example.test/photo.png";
  assert.equal(withMediaAccess(external), external);
  assert.equal(resolveImageUrl({ url: external, mediaId: 5 }), external);
  assert.equal(resolveImageUrl({ mediaId: -1, fallback: external }), external);
  assert.equal(resolveImageUrl(), "");
});
