// Bản tiếng Anh không được lẫn chữ tiếng Việt: quét mọi giá trị trong en.json, thấy chữ có dấu (hoặc đ) là báo.
// Chỗ cố ý giữ tiếng Việt phải khai ở ALLOWED kèm lý do; mục khai mà không còn chữ có dấu cũng báo để danh sách không cũ đi.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const en = JSON.parse(readFileSync(new URL("../src/i18n/locales/en.json", import.meta.url), "utf8"));

const ALLOWED = new Map([
  ["uiPreview.confirmTitle", "tên người mẫu (Nguyễn Văn Hòa) ở trang xem thử giao diện"],
  ["tree.relationOptions.childTypes.heir", "chú thích thuật ngữ gốc \"thừa tự\" cạnh bản dịch"],
  ["tree.relationOptions.parentTypes.heir", "chú thích thuật ngữ gốc \"thừa tự\" cạnh bản dịch"],
]);

// Tách dấu (NFD) rồi tìm dấu thanh/dấu mũ; đ và ₫ không tách được nên kiểm riêng.
const hasVietnameseMarks = (text) => /[\u0300-\u036f]|[đĐ₫]/u.test(String(text).normalize("NFD"));

function collect(node, path, out) {
  for (const [key, value] of Object.entries(node)) {
    const next = path ? `${path}.${key}` : key;
    if (typeof value === "string") { if (hasVietnameseMarks(value)) out.push([next, value]); }
    else if (value && typeof value === "object") collect(value, next, out);
  }
  return out;
}

test("bộ dò nhận ra chữ tiếng Việt và bỏ qua chữ tiếng Anh thường", () => {
  for (const text of ["Miễn phí", "0đ", "Đợt thu mới", "kỷ niệm", "me\u0323", "50.000 ₫"]) assert.equal(hasVietnameseMarks(text), true, text);
  for (const text of ["Free", "The {{plan}} plan allows up to {{limit}} people", "Don't — wait… (ok) 100%", ""]) assert.equal(hasVietnameseMarks(text), false, text);
});

test("en.json không còn giá trị lẫn chữ tiếng Việt ngoài danh sách ngoại lệ", () => {
  const found = collect(en, "", []);
  const unexpected = found.filter(([key]) => !ALLOWED.has(key)).map(([key, value]) => `${key} = ${value}`);
  assert.deepEqual(unexpected, [], "dịch lại các giá trị này hoặc khai vào ALLOWED kèm lý do");
});

test("mỗi ngoại lệ đều có lý do và vẫn còn chữ tiếng Việt trong en.json", () => {
  const foundKeys = new Set(collect(en, "", []).map(([key]) => key));
  for (const [key, reason] of ALLOWED) {
    assert.ok(reason.trim().length >= 10, `${key}: thiếu lý do`);
    assert.ok(foundKeys.has(key), `${key}: không còn chữ tiếng Việt, bỏ khỏi ALLOWED`);
  }
  assert.ok(ALLOWED.size <= 10, "danh sách ngoại lệ phải nhỏ");
});
