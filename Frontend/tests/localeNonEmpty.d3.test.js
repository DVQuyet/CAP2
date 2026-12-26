import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// localeParity.test.js đã kiểm bộ khóa và tập biến. Duyệt cả phần tử trong mảng ở đây.
function entries(lang) {
  const url = new URL("../src/i18n/locales/" + lang + ".json", import.meta.url);
  const result = [];
  function walk(value, path) {
    if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        const full = [...path, key];
        result.push({ key, path: JSON.stringify(full), value: child });
        walk(child, full);
      }
    }
  }
  walk(JSON.parse(readFileSync(url, "utf8")), []);
  return result;
}

const vi = entries("vi");
const en = entries("en");

test("không có tên khóa rỗng hoặc nhánh trống trong hai ngôn ngữ", () => {
  for (const data of [vi, en]) {
    const empty = data.filter(({ key, value }) =>
      !key.trim() || (value && typeof value === "object" && !Object.keys(value).length));
    assert.deepEqual(empty.map(e => e.path), []);
  }
});

test("mọi lá đều có bản dịch, không nhận null hoặc toàn khoảng trắng", () => {
  for (const data of [vi, en]) {
    const blank = data.filter(({ value }) => value == null || (typeof value === "string" && !value.trim()));
    assert.deepEqual(blank.map(e => e.path), []);
  }
});

test("kiểu dữ liệu và biến chèn khớp tới từng phần tử danh sách", () => {
  function signature(data) {
    return new Map(data.map(({ path, value }) => {
      const variables = typeof value === "string"
        ? Array.from(value.matchAll(/\{\{([^{}]+)\}\}/g), match => match[1].trim()).sort()
        : [];
      return [path, [Array.isArray(value) ? "array" : typeof value, variables]];
    }));
  }
  const left = signature(vi);
  const right = signature(en);
  const paths = new Set([...left.keys(), ...right.keys()]);
  const different = [...paths].filter(path => JSON.stringify(left.get(path)) !== JSON.stringify(right.get(path)));
  assert.deepEqual(different, []);
});
