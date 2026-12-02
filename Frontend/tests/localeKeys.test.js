import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function localeKeys(value, prefix = "") {
  return Object.entries(value).flatMap(([key, entry]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return entry && typeof entry === "object" ? [path, ...localeKeys(entry, path)] : [path];
  });
}

test("Vietnamese and English locales have the same translation keys", () => {
  const [vi, en] = ["vi", "en"].map((lang) =>
    JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), "utf8")),
  );

  assert.deepEqual(localeKeys(en).sort(), localeKeys(vi).sort());
});
