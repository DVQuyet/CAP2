import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findAll, stubModule } from "./helpers.reactHarness.js";

let locale;
const read = (key) => key.split(".").reduce((node, part) => node?.[part], locale);
const t = (key, values = {}) => String(read(key)).replace(/\{\{(\w+)\}\}/g, (_match, name) => values[name]);
stubModule("react-i18next", { useTranslation: () => ({ t }) });
const { default: LandingFamilyTree } = await import("../src/features/public/pages/LandingFamilyTree.jsx");

const names = (language) => {
  locale = JSON.parse(readFileSync(new URL(`../src/i18n/locales/${language}.json`, import.meta.url), "utf8"));
  return findAll(LandingFamilyTree({}), (node) => node.type === "h3").map((node) => node.props.children);
};

test("cây minh họa trang chủ: danh xưng theo ngôn ngữ, tên riêng giữ nguyên", () => {
  assert.deepEqual(names("vi"), ["THỦY TỔ NGUYỄN TRÍ", "NGUYỄN TRÍ CƯỜNG", "NGUYỄN TRÍ NAM"]);
  assert.deepEqual(names("en"), ["FOUNDING ANCESTOR NGUYỄN TRÍ", "NGUYỄN TRÍ CƯỜNG", "NGUYỄN TRÍ NAM"]);
});
