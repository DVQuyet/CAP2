import test from "node:test";
import assert from "node:assert/strict";
import { CANVAS_PADDING, CARD_WIDTH, LEVEL_HEIGHT, SIBLING_GAP } from "../src/features/tree/model/config.js";
import "./helpers.reactHarness.js";

const { blankCreateForm } = await import("../src/features/tree/utils/tree-editor/blankCreateForm.js");
const source = {
  gender: 1, generation: "3", tree_x: "250", tree_y: 600,
  surname: "Đặng", branch: 0, hometown: "Hà Nội", account_email: "a@example.test",
};

test("thêm con xuống một đời, kế thừa họ, chi và quê nhưng không sao chép tài khoản", () => {
  const form = blankCreateForm("child", source, { surname: "Lê" });
  assert.deepEqual([form.generation, form.tree_x, form.tree_y], ["4", "250", String(600 + LEVEL_HEIGHT)]);
  assert.deepEqual([form.surname, form.branch, form.hometown], ["Đặng", "0", "Hà Nội"]);
  assert.deepEqual([form.account_email, form.account_password], ["", ""]);
});

test("cha mẹ không vượt mép trên và không lùi về đời không", () => {
  const first = { ...source, generation: 1, tree_y: 20 };
  const father = blankCreateForm("father", first);
  const mother = blankCreateForm("mother", first);
  assert.deepEqual([father.generation, father.tree_y, father.tree_x, father.gender], ["1", "80", "250", "1"]);
  assert.deepEqual([mother.generation, mother.tree_y, mother.gender], ["1", "80", "2"]);
  assert.equal(Number(mother.tree_x) - Number(father.tree_x), CARD_WIDTH + SIBLING_GAP);
});

test("người phối ngẫu ở cùng hàng, mặc định giới tính theo người nguồn", () => {
  const form = blankCreateForm("spouse", source);
  assert.deepEqual([form.gender, form.generation, form.tree_y], ["2", "3", "600"]);
  assert.equal(form.tree_x, String(250 + CARD_WIDTH + SIBLING_GAP));
  assert.equal(blankCreateForm("spouse", { ...source, gender: "2" }).gender, "1");
});

test("người độc lập lấy lề mặc định, con thiếu họ lấy từ người còn lại", () => {
  const form = blankCreateForm("person", null);
  assert.deepEqual([form.tree_x, form.tree_y], [String(CANVAS_PADDING), String(CANVAS_PADDING)]);
  assert.equal(blankCreateForm("child", {}, { surname: "Đỗ" }).surname, "Đỗ");
});
