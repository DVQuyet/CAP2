import test from "node:test";
import assert from "node:assert/strict";
import { getPersonHighlightState, highlightClassNames } from "../src/features/tree/utils/treeHighlight.js";

test("thẻ có thể vừa được chọn, thuộc đường quan hệ, khớp tìm kiếm và có lỗi", () => {
  const state = getPersonHighlightState({ id: "3", is_living: "1" }, {
    onlinePersonIds: new Set([3]),
    editingPersonIds: new Set([3]),
    searchPersonIds: new Set([3, 4]),
    pathPersonIds: new Set([3]),
    validationErrors: new Map([[3, ["SELF_PARENT"]]]),
    selectedPersonId: 3,
    selfPersonId: "3",
  });
  assert.deepEqual(state.errors, ["SELF_PARENT"]);
  assert.deepEqual(new Set(highlightClassNames(state).split(" ")), new Set([
    "is-online", "is-editing", "is-searchMatch", "is-onPath", "is-invalid", "is-selected", "is-self",
  ]));
});

test("thẻ khác không nhận lỗi hoặc trạng thái của người trùng tên", () => {
  const state = getPersonHighlightState({ id: 4, display_name: "Hòa", is_living: "0" }, {
    validationErrors: new Map([[3, ["SELF_PARENT"]]]),
    searchPersonId: "3",
    selectedPersonId: 3,
  });
  assert.equal(state.deceased, true);
  assert.deepEqual(state.errors, []);
  assert.equal(highlightClassNames(state), "");
});

test("trạng thái chưa rõ không được đánh dấu đã mất", () => {
  assert.equal(getPersonHighlightState({ id: 1, is_living: null }).deceased, false);
  assert.equal(getPersonHighlightState({ id: 1, is_living: "" }).deceased, false);
  assert.equal(getPersonHighlightState({ id: 1, is_living: null, death_date: "1900-01-01" }).deceased, true, "có ngày mất là đã mất");
});
