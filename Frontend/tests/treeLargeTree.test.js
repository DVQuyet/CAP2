import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { layoutPositions } from "../src/features/tree/utils/tree-editor/treeEditorOps.js";
import { createAutoFitGuard } from "../src/features/tree/utils/tree-editor/autoFitGuard.js";
import { anchorShift, focusPoint, visibleViewport } from "../src/features/tree/model/viewportFocus.js";
import { countChildren, sameLineage } from "../src/features/tree/model/editorLineage.js";
import { computeExpandForTarget } from "../src/features/tree/utils/tree-editor/treeCollapse.js";
import { getHiddenDescendantIds } from "../src/features/tree/utils/treeFilter.js";
import { initialRenderWindow } from "../src/features/tree/utils/tree-editor/treeViewport.js";
import { validateTreeData } from "../src/features/tree/utils/treeValidation.js";
import { normalizeSearchText } from "../src/shared/utils/searchText.js";

const locale = (lang) => JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), "utf8"));

test("lưu cả bố cục chỉ gửi vị trí; 20.000 người vẫn dưới giới hạn 2 MB của máy chủ", () => {
  const people = Array.from({ length: 20000 }, (_, index) => ({
    id: 900000 + index, tree_x: 1234560 + index, tree_y: 12340, display_order: index, display_name: "Nguyễn Văn Dài", bio: "x".repeat(500),
  }));
  const positions = layoutPositions(people);
  assert.deepEqual(Object.keys(positions[0]), ["id", "tree_x", "tree_y", "display_order"]);
  assert.ok(Buffer.byteLength(JSON.stringify({ positions })) < 1.7 * 1024 * 1024);
  const api = readFileSync(new URL("../src/features/tree/api.js", import.meta.url), "utf8");
  assert.match(api, /positions: layoutPositions\(people\)/);
  assert.doesNotMatch(api, /\bpeople,\n/);
});

test("tự canh cây nhường lệnh đưa tới người, kể cả khi nhánh vừa mở làm chữ ký đổi", () => {
  const guard = createAutoFitGuard();
  guard.track("a", 10);
  assert.equal(guard.needsFit(), true);
  guard.settle();
  assert.equal(guard.needsFit(), false);

  const replaced = guard.begin();
  assert.equal(replaced(), false);
  guard.hold();
  guard.track("mở nhánh", 40);
  assert.equal(guard.needsFit(), false);
  assert.equal(replaced(), true);
  guard.release();
  assert.equal(guard.needsFit(), false, "không canh lại sau khi đã đưa tới người");
  assert.equal(replaced(), true, "bước kiểm lại của lần canh cũ cũng phải bỏ");

  guard.track("thu nhánh", 12);
  assert.equal(guard.needsFit(), true, "thao tác sau đó của người dùng vẫn canh như cũ");
});

test("tải lại có thêm vài người thì không canh lại, cây lớn lên hẳn mới canh", () => {
  const guard = createAutoFitGuard();
  guard.track("a", 100);
  guard.settle();
  guard.track("a", 103);
  assert.equal(guard.needsFit(), false);
  guard.track("a", 900);
  assert.equal(guard.needsFit(), true);
});

test("căn giữa vào phần cây không bị khung trợ lý che", () => {
  const rect = { left: 20, top: 100, width: 1000, height: 600 };
  const chat = { left: 600, top: 120, width: 420, height: 600 };
  assert.deepEqual(visibleViewport(rect, chat), { x: 0, y: 0, width: 580, height: 600 });
  assert.deepEqual(visibleViewport(rect, null), { x: 0, y: 0, width: 1000, height: 600 });
  assert.deepEqual(visibleViewport(rect, { left: 1100, top: 0, width: 100, height: 900 }).width, 1000, "không giao nhau");
  assert.equal(visibleViewport(rect, { left: 0, top: 0, width: 1100, height: 900 }).width, 1000, "che kín thì dùng cả khung");
  assert.deepEqual(visibleViewport(rect, { left: 20, top: 100, width: 420, height: 600 }), { x: 420, y: 0, width: 580, height: 600 });
});

test("tới một người trong thẻ vợ chồng: thẻ rộng hơn khung thì căn vào nửa của người đó", () => {
  const couple = { x: 100, y: 0, width: 480, height: 100, husband: { id: 1 }, wife: { id: 2 } };
  assert.deepEqual(focusPoint(couple, 2, 800), { x: 340, y: 50 });
  assert.deepEqual(focusPoint(couple, 1, 300), { x: 220, y: 50 });
  assert.deepEqual(focusPoint(couple, 2, 300), { x: 460, y: 50 });
  assert.deepEqual(focusPoint({ x: 0, y: 0, width: 240, height: 100 }, 1, 100), { x: 120, y: 50 });
});

test("cây xếp lại sau khi tải: khung nhìn đi theo người đang chọn, không có thì thẻ gần tâm nhất còn tồn tại", () => {
  const at = (x) => ({ x, y: 0, width: 100, height: 50 });
  const before = new Map([[1, at(0)], [2, at(500)], [3, at(520)]]);
  const after = new Map([[1, at(0)], [2, at(900)]]);
  assert.deepEqual(anchorShift(before, after, { x: 570, y: 25 }, NaN), { dx: 400, dy: 0 });
  assert.deepEqual(anchorShift(before, after, { x: 570, y: 25 }, 1), { dx: 0, dy: 0 });
  assert.deepEqual(anchorShift(new Map(), after, { x: 0, y: 0 }, 1), { dx: 0, dy: 0 });
});

test("mở đúng nhánh chứa người cần tới, kể cả dâu rể của người bị ẩn", () => {
  const people = [1, 2, 3, 4, 5, 6].map((id) => ({ id }));
  const families = [{ id: 1, father_id: 1, mother_id: 2 }, { id: 2, father_id: 3, mother_id: 4 }, { id: 3, father_id: 5, mother_id: 6 }];
  const childRows = [{ family_id: 1, person_id: 3 }, { family_id: 2, person_id: 5 }];
  const collapsed = [1, 2, 3, 4];
  for (const id of [5, 6]) {
    assert.ok(getHiddenDescendantIds(collapsed, people, families, childRows).has(id));
    const { collapse } = computeExpandForTarget(id, people, families, childRows);
    assert.equal(getHiddenDescendantIds(collapsed.filter((item) => !collapse.has(item)), people, families, childRows).has(id), false);
  }
});

test("lần vẽ đầu đã có cửa sổ vẽ, không dựng cả cây", () => {
  assert.deepEqual(initialRenderWindow(0.5, { innerWidth: 1000, innerHeight: 800 }), { left: -2000, top: -1600, right: 4000, bottom: 3200 });
  assert.equal(initialRenderWindow(0.5, {}), null);
});

test("kéo thẻ không làm tính lại quan hệ; đổi đời, thêm bớt người thì tính lại", () => {
  const people = [{ id: 1, generation: 1, tree_x: 0 }, { id: 2, generation: 2, tree_x: 0 }];
  assert.equal(sameLineage(people, people.map((person) => ({ ...person, tree_x: 50 }))), true);
  assert.equal(sameLineage(people, [people[0], { ...people[1], generation: 3 }]), false);
  assert.equal(sameLineage(people, people.slice(0, 1)), false);
});

test("đếm con theo cha và mẹ", () => {
  const counts = countChildren([{ id: "7", father_id: 1, mother_id: 2 }], [{ family_id: 7, person_id: 3 }, { family_id: 7, person_id: 4 }, { family_id: 9, person_id: 5 }]);
  assert.deepEqual([...counts], [[1, 2], [2, 2]]);
});

test("kiểm tra cây: mọi câu lỗi lấy từ i18n, có đủ ở vi và en", () => {
  const used = new Set();
  const t = (key) => { used.add(key); return key; };
  validateTreeData(
    [
      { id: 1, gender: 2, display_name: "A", birth_date: "1990-01-01" }, { id: 2, gender: 1, display_name: "B", birth_date: "2000-01-01" },
      { id: 3, birth_date: "2999-01-01" }, { id: 4, gender: 1, display_name: "C", birth_date: "1990-01-01" },
      { id: 5, gender: 1, display_name: "D", birth_date: "1980-01-01" }, { id: 6, gender: 1, display_name: "E", birth_date: "2005-01-01" },
    ],
    [{ id: 1, father_id: 1, mother_id: 2 }, { id: 2, father_id: 4 }],
    [{ family_id: 1, person_id: 4 }, { family_id: 1, person_id: 4 }, { family_id: 1, person_id: 5 }, { family_id: 1, person_id: 6 }, { family_id: 2, person_id: 1 }],
    t,
  );
  assert.deepEqual([...used].sort(), [
    "tree.ageConstraint.childOlder", "tree.ageConstraint.futureBirth", "tree.ageConstraint.parentTooYoung", "tree.ageConstraint.sameBirth",
    "tree.treeIssues.cycle", "tree.treeIssues.duplicateParent", "tree.treeIssues.fatherGender", "tree.treeIssues.gender",
    "tree.treeIssues.missingName", "tree.treeIssues.motherGender",
  ]);
  for (const lang of ["vi", "en"]) {
    const messages = locale(lang);
    for (const key of used) assert.equal(typeof key.split(".").reduce((node, part) => node?.[part], messages), "string", `${lang}: ${key}`);
  }
});

test("tìm không dấu ra cả chữ Đ", () => {
  assert.ok(normalizeSearchText("Đinh Viết Đạt").includes(normalizeSearchText("dinh")));
  assert.equal(normalizeSearchText(" ĐỨC "), "duc");
});
