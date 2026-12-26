import test from "node:test";
import assert from "node:assert/strict";
import { appendMediaToken } from "../src/shared/utils/mediaToken.js";

test("chỉ gắn token vào đúng origin và đường dẫn media", () => {
  const api = "https://api.example.test";
  const sign = url => appendMediaToken(url, "secret", { api });
  for (const url of ["//evil.test/api/media/2", "https://evil.test/api/media/2",
    api + ".evil.test/api/media/2", api + "/redirect?path=/api/media/2", api + "/api/media/2/../other"]) {
    assert.equal(sign(url), url);
  }
  assert.equal(sign("/api/media/2?k=a#p"), api + "/api/media/2?k=a&token=secret#p");
  assert.equal(sign("/uploads/a.png"), api + "/uploads/a.png?token=secret");
  assert.equal(sign("/uploads/a+b.png"), api + "/uploads/a+b.png?token=secret");
});

test("form lưu hồ sơ không chép token của người xem vào URL ảnh", async () => {
  const { buildProfileForms } = await import("../src/features/member/model/profileForms.js");
  const avatar_url = "/api/media/2?k=abc";
  assert.equal(buildProfileForms({ avatar_url }).contentForm.avatar_url, avatar_url);
});
