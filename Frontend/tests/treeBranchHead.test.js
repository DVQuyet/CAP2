import test from "node:test";
import assert from "node:assert/strict";
import { branchHeadOf } from "../src/features/tree/model/branchHead.js";

const couple = { husband: { id: 1 }, wife: { id: 2 } };

test("xuất nhánh của cặp vợ chồng lấy người trong họ, không lấy dâu rể", () => {
  assert.equal(branchHeadOf(couple, [{ person_id: "2" }]).id, 2);
  assert.equal(branchHeadOf(couple, [{ person_id: 1 }]).id, 1);
  assert.equal(branchHeadOf(couple, [{ person_id: 1 }, { person_id: 2 }]).id, 1);
  assert.equal(branchHeadOf(couple, []).id, 1);
  assert.equal(branchHeadOf({ husband: null, wife: { id: 2 } }).id, 2);
});
