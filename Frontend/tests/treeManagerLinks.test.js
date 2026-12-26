// Hai việc nhỏ ở trang cây của quản lý: nút sang trang người trùng mang dòng họ admin đang xem,
// và nhập GEDCOM có câu riêng khi dòng họ chạm giới hạn số người của gói.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { duplicatesPath } from "../src/features/tree/model/managerLinks.js";
import { classifyImportError } from "../src/features/tree/model/gedcomImport.js";

test("admin đang xem một dòng họ thì nút người trùng mang ?clan_id=", () => {
  assert.equal(duplicatesPath({ id: 7 }, { role_name: "admin" }), "/manager/duplicates?clan_id=7");
  assert.equal(duplicatesPath({ clan_id: "9" }, { role_id: 1 }), "/manager/duplicates?clan_id=9");
  assert.equal(duplicatesPath({ id: 7 }, { role_name: "manager", role_id: 2 }), "/manager/duplicates");
  for (const clan of [null, {}, { id: "abc" }, { id: 0 }, { id: -3 }]) {
    assert.equal(duplicatesPath(clan, { role_name: "admin" }), "/manager/duplicates");
  }
  assert.equal(duplicatesPath({ id: 7 }, null), "/manager/duplicates");
});

test("nhập GEDCOM chạm giới hạn số người của gói: câu riêng, kèm số khi máy chủ trả", () => {
  assert.deepEqual(classifyImportError({ status: 409, code: "PERSON_LIMIT_REACHED" }, "commit"), { key: "planLimit", recovery: "edit" });
  assert.deepEqual(classifyImportError({ status: 409, data: { code: "PERSON_LIMIT_REACHED" } }, "commit"), { key: "planLimit", recovery: "edit" });
  assert.deepEqual(classifyImportError({ status: 403, code: "PERSON_LIMIT_REACHED" }, "commit"), { key: "planLimit", recovery: "edit" });
  const billing = { plan_name: "Cơ bản", person_limit: "100", current_people: 98 };
  const counted = { key: "planLimitCount", values: { limit: 100, current: 98 }, recovery: "edit" };
  assert.deepEqual(classifyImportError({ status: 409, code: "PERSON_LIMIT_REACHED", billing }, "commit"), counted);
  assert.deepEqual(classifyImportError({ status: 409, code: "PERSON_LIMIT_REACHED", data: { billing } }, "commit"), counted);
  assert.deepEqual(classifyImportError({ status: 409, code: "PERSON_LIMIT_REACHED", data: billing }, "commit"), counted);
  assert.equal(classifyImportError({ status: 409, code: "PERSON_LIMIT_REACHED", data: { person_limit: 100 } }, "commit").key, "planLimit");
  assert.equal(classifyImportError({ status: 413, code: "PEOPLE_LIMIT" }, "preview").key, "peopleLimit");
  assert.equal(classifyImportError({ status: 403 }, "commit").key, "forbidden");
});

test("câu giới hạn gói có ở cả vi và en, câu kèm số dùng cùng biến", () => {
  for (const lang of ["vi", "en"]) {
    const errors = JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), "utf8")).tree.gedcomImport.errors;
    assert.ok(errors.planLimit, lang);
    assert.match(errors.planLimitCount, /\{\{limit\}\}.*\{\{current\}\}/, lang);
  }
});
