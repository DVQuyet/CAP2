import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import i18n from "i18next";
import { classifyImportError } from "../src/features/tree/model/gedcomImport.js";

const billing = { plan_code: "FREE", person_limit: 10, current_people: 9 };
const code = "PERSON_LIMIT_REACHED";
const issueFor = (data) => classifyImportError({ status: 409, code, data }, "commit");
const resources = Object.fromEntries(["vi", "en"].map((lang) => [
  lang,
  { translation: JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), "utf8")) },
]));
await i18n.init({ lng: "vi", resources });

test("GEDCOM limit details include the localized plan and all three counts", () => {
  const issue = issueFor({ billing, over_by: 3 });
  assert.equal(issue.key, "planLimitDetail");
  assert.deepEqual(issue.values, { plan: resources.vi.translation.billingPayment.planCatalog.free.name, limit: 10, current: 9, overBy: 3 });
  assert.equal(issue.recovery, "edit");
});

test("older server without billing gets the generic message", () => {
  assert.deepEqual(issueFor({ over_by: 3 }), { key: "planLimit", recovery: "edit" });
});

test("missing or zero overage retains the existing count message", () => {
  for (const over_by of [0, null, undefined]) {
    assert.deepEqual(issueFor({ billing, over_by }), { key: "planLimitCount", values: { limit: 10, current: 9 }, recovery: "edit" });
  }
});

test("English details render the English plan name and counts", async () => {
  await i18n.changeLanguage("en");
  const issue = issueFor({ billing, over_by: 3 });
  const text = i18n.t(`tree.gedcomImport.errors.${issue.key}`, issue.values);
  assert.match(text, /The Free plan allows up to 10 people.*currently has 9 people.*limit by 3/i);
});
