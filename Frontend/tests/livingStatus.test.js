import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { isKnownDeceased, livingStatus } from "../src/features/tree/model/livingStatus.js";
import { isDeceased } from "../src/features/tree/model/missingInfo.js";
import { personAge } from "../src/features/tree/model/personFacts.js";
import { cardExtraInfo, lifeYears } from "../src/features/tree/utils/tree-editor/treeCardInfo.js";
import { getPersonHighlightState } from "../src/features/tree/utils/treeHighlight.js";
import { peopleWithoutAccount } from "../src/features/tree/utils/treeValidation.js";

const CASES = [
  [{ is_living: 1 }, "living"], [{ is_living: "1" }, "living"], [{ is_living: true }, "living"],
  [{ is_living: 0 }, "deceased"], [{ is_living: "0" }, "deceased"], [{ is_living: false }, "deceased"],
  [{ is_living: null }, "unknown"], [{ is_living: "" }, "unknown"], [{}, "unknown"], [null, "unknown"],
  [{ is_living: null, death_date: "1990-01-01" }, "deceased"], [{ is_living: 1, death_date: "1990-01-01" }, "deceased"],
];

test("còn sống, đã mất, chưa rõ: bỏ trống không bị suy ra là đã mất", () => {
  for (const [person, expected] of CASES) {
    assert.equal(livingStatus(person), expected, JSON.stringify(person));
    assert.equal(isKnownDeceased(person), expected === "deceased");
  }
});

test("thẻ, tô sáng, hồ sơ cần bổ sung và tính tuổi cùng một kết luận", () => {
  const t = (key) => key;
  for (const [person, expected] of CASES.filter(([item]) => item)) {
    const deceased = expected === "deceased";
    assert.equal(getPersonHighlightState(person).deceased, deceased);
    assert.equal(isDeceased(person, "2026-12-26"), deceased);
    assert.equal(cardExtraInfo(person, t).includes("tree.card.deceased"), deceased);
    assert.equal(cardExtraInfo(person, t).includes("tree.card.livingUnknown"), expected === "unknown");
    const age = personAge({ birth_date: "1950-01-01", ...person }, "2026-12-26");
    if (expected === "unknown") assert.equal(age, null);
    else if (age) assert.equal(age.deceased, deceased);
  }
  assert.equal(lifeYears({ birth_date: "1920-01-01", death_date: "1990-01-01", is_living: null }), "1920 – 1990");
});

test("chỉ gợi ý tạo tài khoản cho người chắc chắn còn sống", () => {
  const people = [{ id: 1, is_living: 1 }, { id: 2, is_living: null }, { id: 3 }, { id: 4, is_living: 0 }, { id: 5, is_living: 1, account_id: 9 }];
  assert.deepEqual(peopleWithoutAccount(people).map((person) => person.id), [1]);
});

test("không nơi nào ở phần cây tự so sánh is_living với 0", () => {
  const root = new URL("../src/features/tree/", import.meta.url);
  // treeExportCards.js (xuất ảnh) đã tự xét trường hợp bỏ trống trước khi so sánh.
  const files = readdirSync(root, { recursive: true }).map((name) => name.replaceAll("\\", "/"))
    .filter((name) => /\.jsx?$/.test(name) && !name.endsWith("treeExportCards.js"));
  const own = files.filter((name) => /Number\([^)]*is_living\)\s*[!=]==?\s*[01]/.test(readFileSync(new URL(name, root), "utf8")));
  assert.deepEqual(own, []);
});
