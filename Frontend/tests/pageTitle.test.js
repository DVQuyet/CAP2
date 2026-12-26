import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ADMIN_MENU, MANAGER_MENU, MEMBER_MENU } from "../src/layouts/portalMenus.js";
import { buildDocumentTitle, pageTitleKey } from "../src/layouts/pageTitle.js";

const allItems = (menu) => menu.flatMap((group) => group.items);
const itemAt = (menu, path) => allItems(menu).find((item) => item.path === path);

test("mục Tổng quan (end: true) chỉ khớp đúng đường dẫn, không nuốt trang con", () => {
  const overview = itemAt(ADMIN_MENU, "/dashboard");
  const genealogy = itemAt(ADMIN_MENU, "/dashboard/genealogy");
  assert.equal(overview.end, true);
  assert.equal(pageTitleKey(ADMIN_MENU, "/dashboard"), overview.labelKey);
  assert.equal(pageTitleKey(ADMIN_MENU, "/dashboard/"), overview.labelKey);
  assert.equal(pageTitleKey(ADMIN_MENU, "/dashboard/genealogy"), genealogy.labelKey);
  assert.notEqual(genealogy.labelKey, overview.labelKey);

  const managerOverview = itemAt(MANAGER_MENU, "/manager/dashboard");
  assert.equal(pageTitleKey(MANAGER_MENU, "/manager/dashboard"), managerOverview.labelKey);
  assert.equal(pageTitleKey(MANAGER_MENU, "/manager/dashboard/khac"), null);
});

test("trang con sâu hơn vẫn lấy nhãn của mục cha", () => {
  assert.equal(pageTitleKey(ADMIN_MENU, "/dashboard/genealogy/abc"), itemAt(ADMIN_MENU, "/dashboard/genealogy").labelKey);
  assert.equal(pageTitleKey(ADMIN_MENU, "/dashboard/tasks/clan/7"), itemAt(ADMIN_MENU, "/dashboard/tasks").labelKey);
  assert.equal(pageTitleKey(MANAGER_MENU, "/manager/tasks/12"), itemAt(MANAGER_MENU, "/manager/tasks").labelKey);
  assert.equal(pageTitleKey(MEMBER_MENU, "/user/family-tree"), itemAt(MEMBER_MENU, "/user/family-tree").labelKey);
});

test("mọi mục của ba menu đều ra đúng nhãn của chính nó", () => {
  for (const menu of [ADMIN_MENU, MANAGER_MENU, MEMBER_MENU]) {
    for (const item of allItems(menu)) assert.equal(pageTitleKey(menu, item.path), item.labelKey, item.path);
  }
});

test("đường dẫn lạ, đường dẫn chỉ trùng tiền tố chữ, hoặc thiếu dữ liệu thì trả null", () => {
  assert.equal(pageTitleKey(ADMIN_MENU, "/khong-co"), null);
  assert.equal(pageTitleKey(ADMIN_MENU, "/dashboard/genealogy-khac"), null);
  assert.equal(pageTitleKey(MEMBER_MENU, "/user/dashboard"), null);
  assert.equal(pageTitleKey(MEMBER_MENU, "/"), null);
  assert.equal(pageTitleKey(null, "/dashboard"), null);
  assert.equal(pageTitleKey(ADMIN_MENU, undefined), null);
});

test("nhiều mục cùng khớp thì lấy đường dẫn dài nhất", () => {
  const menu = [{ items: [{ labelKey: "a", path: "/x" }, { labelKey: "b", path: "/x/y" }] }];
  assert.equal(pageTitleKey(menu, "/x/y/z"), "b");
  assert.equal(pageTitleKey(menu, "/x/k"), "a");
});

test("buildDocumentTitle ghép tên trang với tên ứng dụng, thiếu tên trang thì chỉ còn tên ứng dụng", () => {
  assert.equal(buildDocumentTitle("Sự kiện", "Gia Phả Việt"), "Sự kiện – Gia Phả Việt");
  assert.equal(buildDocumentTitle("", "Gia Phả Việt"), "Gia Phả Việt");
  assert.equal(buildDocumentTitle(null, "Gia Phả Việt"), "Gia Phả Việt");
  assert.equal(buildDocumentTitle("  ", "Gia Phả Việt"), "Gia Phả Việt");
});

test("nhãn menu và tên ứng dụng dùng cho tiêu đề đều có ở cả hai bản ngôn ngữ", () => {
  const read = (lang) => JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), "utf8"));
  const lookup = (bundle, key) => key.split(".").reduce((node, part) => node?.[part], bundle);
  const keys = new Set(["layout.brand", ...[ADMIN_MENU, MANAGER_MENU, MEMBER_MENU].flatMap(allItems).map((item) => item.labelKey)]);
  for (const bundle of [read("vi"), read("en")]) {
    for (const key of keys) assert.equal(typeof lookup(bundle, key), "string", key);
  }
});

test("ba layout gọi useDocumentTitle với đúng menu của mình", () => {
  const read = (name) => readFileSync(new URL(`../src/layouts/${name}`, import.meta.url), "utf8");
  assert.match(read("AdminLayout.jsx"), /useDocumentTitle\(ADMIN_MENU\)/);
  assert.match(read("ManagerLayout.jsx"), /useDocumentTitle\(MANAGER_MENU\)/);
  assert.match(read("MemberLayout.jsx"), /useDocumentTitle\(MEMBER_MENU\)/);
});
