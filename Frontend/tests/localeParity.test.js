import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const load = (lang) =>
  JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), "utf8"));

function flatten(value, prefix = "", out = {}) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) flatten(child, prefix ? `${prefix}.${key}` : key, out);
  } else {
    out[prefix] = value;
  }
  return out;
}

const vi = flatten(load("vi"));
const en = flatten(load("en"));

test("vi and en locale files have the same key set", () => {
  const onlyVi = Object.keys(vi).filter((key) => !(key in en));
  const onlyEn = Object.keys(en).filter((key) => !(key in vi));
  assert.deepEqual({ onlyVi, onlyEn }, { onlyVi: [], onlyEn: [] });
});

test("vi and en use the same interpolation placeholders", () => {
  const placeholders = (value) =>
    [...new Set(String(JSON.stringify(value)).match(/\{\{\s*[\w.]+\s*\}\}/g) || [])].sort();
  const mismatched = Object.keys(vi)
    .filter((key) => key in en)
    .filter((key) => JSON.stringify(placeholders(vi[key])) !== JSON.stringify(placeholders(en[key])));
  assert.deepEqual(mismatched, []);
});

// Cụm tiếng Việt được phép nằm trong en.json. Chỉ thêm khi là tên riêng hoặc thuật ngữ
// gia phả không có từ tiếng Anh tương đương (và đã có giải nghĩa tiếng Anh đi kèm).
const ALLOWED_VIETNAMESE_IN_EN = {
  "uiPreview.confirmTitle": "Nguyễn Văn Hòa", // tên người mẫu
  "tree.relationOptions.childTypes.heir": "thừa tự", // con lo việc thờ cúng, tiếng Anh chỉ có "ritual heir"
  "tree.relationOptions.parentTypes.heir": "thừa tự", // như trên
};
const VIETNAMESE_LETTER = /[\u0300-\u036f\u0111]/; // dấu thanh, dấu mũ/móc (sau khi tách NFD) và chữ đ

const hasVietnamese = (text) => VIETNAMESE_LETTER.test(text.toLowerCase().normalize("NFD"));

test("en locale has no leftover Vietnamese text outside the allowlist", () => {
  const leftovers = Object.entries(en)
    .filter(([key, value]) => hasVietnamese(String(value).replace(ALLOWED_VIETNAMESE_IN_EN[key] ?? "", "")))
    .map(([key, value]) => `${key}: ${value}`);
  assert.deepEqual(leftovers, []);
});

test("every allowlisted Vietnamese phrase is still used in the en locale", () => {
  const stale = Object.entries(ALLOWED_VIETNAMESE_IN_EN)
    .filter(([key, phrase]) => !String(en[key]).includes(phrase))
    .map(([key]) => key);
  assert.deepEqual(stale, []);
});
