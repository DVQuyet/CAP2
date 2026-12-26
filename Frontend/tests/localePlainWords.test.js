import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Bản tiếng Việt dành cho bà con trong họ: không lộ thuật ngữ kỹ thuật,
// thống nhất viết "dòng họ" và "kỉ niệm". Chỉ xét giá trị chuỗi, không xét tên khóa.
const BANNED = [
  /database/i,
  /transcript/i,
  /layout/i,
  /dòng tộc/i,
  /Dòng tộc/,
  /DÒNG TỘC/,
  /kỷ niệm/i,
  /Kỷ niệm/,
  /KỶ NIỆM/,
];

function stringValues(lang) {
  const url = new URL("../src/i18n/locales/" + lang + ".json", import.meta.url);
  const result = [];
  function walk(value, path) {
    if (typeof value === "string") {
      result.push({ path: path.join("."), value: value.normalize("NFC") });
    } else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) walk(child, [...path, key]);
    }
  }
  walk(JSON.parse(readFileSync(url, "utf8")), []);
  return result;
}

const vi = stringValues("vi");

test("vi.json đọc được và có giá trị chuỗi để soát", () => {
  assert.ok(vi.length > 1000, "số giá trị chuỗi: " + vi.length);
});

test("giá trị trong vi.json không còn database, transcript, layout, dòng tộc, kỷ niệm", () => {
  const found = vi
    .filter(({ value }) => BANNED.some(pattern => pattern.test(value)))
    .map(({ path, value }) => path + " = " + value);
  assert.deepEqual(found, []);
});

test("bộ lọc bắt được cả chữ hoa lẫn chữ thường có dấu", () => {
  for (const text of ["Lưu vào Database", "Transcript giọng nói", "layout local", "Dòng tộc Việt", "ngày kỷ niệm", "Kỷ niệm chung"]) {
    assert.equal(BANNED.some(pattern => pattern.test(text)), true, text);
  }
  for (const text of ["Lưu bố cục", "dòng họ", "Kỉ niệm", "Văn bản từ giọng nói"]) {
    assert.equal(BANNED.some(pattern => pattern.test(text)), false, text);
  }
});
