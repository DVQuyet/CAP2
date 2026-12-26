import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const API_FILES = [
  ...readdirSync(new URL("../src/api/", import.meta.url), { recursive: true }).filter((name) => name.endsWith(".js")).map((name) => `../src/api/${name}`),
  "../src/services/api.js",
  "../src/features/genealogy-book/api.js",
];
const LOCALES = Object.fromEntries(["vi", "en"].map((lang) => [lang, JSON.parse(read(`../src/i18n/locales/${lang}.json`))]));
const VIETNAMESE_LETTER = /[À-ÃÈ-ÊÌÍÒ-ÕÙÚÝà-ãè-êìíò-õùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ]/;
const lookup = (locale, key) => key.split(".").reduce((node, part) => node?.[part], locale);

// Bỏ chú thích cả dòng, chú thích cuối dòng, console.* (chỉ dành cho người phát triển) và biểu thức nhận diện lỗi mã hóa.
const uiSource = (source) => source
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .split(/\r?\n/)
  .map((line) => line.replace(/(^|\s)\/\/.*$/, ""))
  .filter((line) => !/console\.(error|warn)\(|hasBrokenEncoding = \//.test(line))
  .join("\n");

function usedKeys(source) {
  const direct = [...source.matchAll(/i18n\.t\("([^"]+)"/g)].map((match) => match[1]);
  const tree = [...source.matchAll(/\bapiError\("([^"]+)"\)/g)].map((match) => `tree.apiErrors.${match[1]}`);
  return [...direct, ...tree];
}

function leafKeys(node, prefix) {
  return Object.entries(node).flatMap(([key, value]) =>
    (typeof value === "object" ? leafKeys(value, `${prefix}.${key}`) : [`${prefix}.${key}`]));
}

test("lớp API không viết cứng chuỗi tiếng Việt, kể cả dạng không dấu", () => {
  for (const file of API_FILES) {
    const offending = uiSource(read(file)).split("\n")
      .filter((line) => VIETNAMESE_LETTER.test(line) || /["'`]Khong /.test(line));
    assert.deepEqual(offending, [], file);
  }
});

test("mọi khóa i18n lớp API dùng đều có trong vi.json và en.json", () => {
  for (const file of API_FILES) {
    for (const key of usedKeys(read(file))) {
      for (const [lang, locale] of Object.entries(LOCALES)) {
        const value = lookup(locale, key);
        assert.ok(typeof value === "string" && value.trim(), `${file}: thiếu ${key} trong ${lang}.json`);
      }
    }
  }
});

test("khóa apiErrors và relationNotice đều được dùng, bản tiếng Anh đã dịch", () => {
  const used = new Set(API_FILES.flatMap((file) => usedKeys(read(file))));
  const keys = ["apiErrors", "relationNotice"].flatMap((root) => leafKeys(LOCALES.vi[root], root));
  assert.deepEqual(keys.filter((key) => !used.has(key)), []);
  assert.deepEqual(keys.filter((key) => VIETNAMESE_LETTER.test(lookup(LOCALES.en, key))), []);
});
