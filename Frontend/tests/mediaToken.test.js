import test from "node:test";
import assert from "node:assert/strict";
import { appendMediaToken, safeMediaUrl } from "../src/shared/utils/mediaToken.js";

const URL_NO_KEY = "https://api.example.test/api/media/42";

test("gắn token media vào URL media chưa có khóa", () => {
  assert.equal(appendMediaToken(URL_NO_KEY, "abc.def"), `${URL_NO_KEY}?token=abc.def`);
  assert.equal(appendMediaToken(`${URL_NO_KEY}?v=1`, "abc.def"), `${URL_NO_KEY}?v=1&token=abc.def`);
});

test("mã hóa ký tự đặc biệt của token", () => {
  assert.equal(appendMediaToken(URL_NO_KEY, "a b&c"), `${URL_NO_KEY}?token=a%20b%26c`);
});

test("không có token media thì giữ nguyên URL (không bao giờ tự lấy JWT đăng nhập)", () => {
  assert.equal(appendMediaToken(URL_NO_KEY, null), URL_NO_KEY);
  assert.equal(appendMediaToken(URL_NO_KEY, ""), URL_NO_KEY);
  assert.equal(appendMediaToken(URL_NO_KEY, undefined), URL_NO_KEY);
});

test("URL có khóa vẫn cần token người xem, thay token cũ", () => {
  assert.equal(appendMediaToken(`${URL_NO_KEY}?k=abc`, "tok"), `${URL_NO_KEY}?k=abc&token=tok`);
  assert.equal(appendMediaToken(`${URL_NO_KEY}?x=1&k=abc`, "tok"), `${URL_NO_KEY}?x=1&k=abc&token=tok`);
  assert.equal(appendMediaToken(`${URL_NO_KEY}?token=old`, "tok"), `${URL_NO_KEY}?token=tok`);
});

test("URL không phải media hoặc không phải chuỗi thì giữ nguyên", () => {
  assert.equal(appendMediaToken("https://cdn.example.test/a.png", "tok"), "https://cdn.example.test/a.png");
  assert.equal(appendMediaToken(null, "tok"), null);
  assert.equal(appendMediaToken(undefined, "tok"), undefined);
});

test("URL ảnh/tệp có giao thức lạ thành chuỗi rỗng, giao thức thường dùng giữ nguyên", () => {
  for (const url of ["https://a.test/a.png", "/api/media/1", "uploads/a.png", "blob:https://a.test/1", "data:image/png;base64,AA", "", null, undefined]) {
    assert.equal(safeMediaUrl(url), url);
  }
  for (const url of ["javascript:x", " JavaScript:x", "java\tscript:x", "data:text/html,x", "vbscript:x"]) {
    assert.equal(safeMediaUrl(url), "", url);
  }
});
