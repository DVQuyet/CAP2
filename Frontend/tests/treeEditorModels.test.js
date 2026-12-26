import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Một số import tương đối trong trình sửa cây thiếu đuôi .js. Chỉ bổ sung khi nạp các module này.
async function loadEditorModels() {
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      const missingExtension = specifier.startsWith(".") && !specifier.endsWith(".js");
      return nextResolve(missingExtension ? specifier + ".js" : specifier, context);
    },
  });
  try {
    return await Promise.all([
      import("../src/features/tree/utils/tree-editor/treeRelations.js"),
      import("../src/features/tree/utils/tree-editor/treeNormalize.js"),
      import("../src/features/tree/utils/tree-editor/genealogyAiDraft.js"),
      import("../src/features/tree/utils/tree-editor/historicalDates.js"),
      import("../src/features/tree/utils/tree-editor/treeStorage.js"),
      import("../src/features/tree/utils/tree-editor/treeStyle.js"),
    ]);
  } finally {
    hook.deregister();
  }
}

const [relations, normalize, draft, dates, storage, style] = await loadEditorModels();
const people = [
  { id: 1, gender: 1 },
  { id: 2, gender: 2, display_name: "Hòa" },
  { id: 3, gender: 2, display_name: "Hòa" },
];
const families = [
  { id: 10, father_id: 1, mother_id: 2, wife_rank: 2 },
  { id: 11, father_id: 1, mother_id: 3, wife_rank: 1 },
];

test("hai người vợ trùng tên phải chọn gia đình, luôn có lựa chọn chưa rõ người còn lại", () => {
  const options = relations.getUnionOptionsForPerson(1, families, people);
  assert.deepEqual(options.map((option) => option.spouseId), [3, 2, null]);
  assert.equal(relations.defaultUnionKey(options), "");
  assert.deepEqual(relations.buildChildRelationPayload(1, 4, families, [], people), { error: "multipleFamilies" });
  assert.equal(relations.defaultUnionKey(relations.getUnionOptionsForPerson(2, families, people)), "family:10");
  assert.deepEqual(relations.parentsForUnionChoice(people[1], "unknown", families), {
    fatherId: null, motherId: 2, familyId: null,
  });
});

test("tạo mới và liên kết con có sẵn đều nối đúng mẹ, tăng con thứ trong riêng gia đình đã chọn", () => {
  const children = [{ family_id: 10, person_id: 4, sort_order: 8 }, { family_id: 11, person_id: 5, sort_order: 3 }];
  const options = { unionKey: "family:11", childType: "adopted" };
  const expected = { parent_father_id: 1, parent_mother_id: 3, parent_child_type: "adopted", sort_order: 4 };
  assert.deepEqual(relations.buildCreateRelationFields("child", people[0], options, families, children), expected);
  assert.deepEqual(relations.buildLinkPayload("child", people[0], 6, options, families, children), {
    person_id: 6, ...expected,
  });
  assert.equal(relations.otherParentForChildChoice(people[0], options.unionKey, families, people), people[2]);
});

test("thay cha nuôi giữ mẹ nuôi, không lấy nhầm mẹ ruột", () => {
  const rows = [{ family_id: 10, person_id: 4 }, { family_id: 11, person_id: 4, child_type: "adopted" }];
  const payload = relations.buildLinkPayload("father", { id: 4 }, 5, { parentType: "adopted" }, families, rows);
  assert.equal(payload.mother_person_id, 3);
  assert.equal(payload.father_person_id, 5);
  assert.equal(payload.parent_child_type, "adopted");
  assert.equal(relations.findParentFamilyForChild(4, families, rows.toReversed()).id, 10);
});

test("gộp cùng tài khoản ưu tiên thẻ đã kéo, giữ riêng hai người chỉ trùng tên", () => {
  const source = [
    { id: 1, account_id: 7 }, { id: 4, account_id: "7", tree_x: 120 }, people[1], people[2],
  ];
  const unique = normalize.dedupePeopleByAccount(source);
  assert.deepEqual(new Set(unique.people.map((person) => person.id)), new Set([2, 3, 4]));
  assert.equal(unique.idMap.get(1), 4);
  const remapped = normalize.remapFamiliesByPeople([
    families[0], { id: 12, father_id: 4, mother_id: 2 }, { id: 13, father_id: 99 },
  ], unique.idMap, unique.people);
  assert.deepEqual(remapped.families.map((family) => family.father_id), [4]);
  assert.equal(remapped.familyIdMap.get(12), 10);
  const rows = [{ family_id: 10, person_id: 3 }, { family_id: 12, person_id: 3 }, { family_id: 13, person_id: 3 }];
  const children = normalize.remapChildrenByPeople(rows, unique.idMap, remapped.familyIdMap, remapped.families, unique.people);
  assert.deepEqual(children, [rows[0]]);
});

test("bản nháp giữ mọi ứng viên tên gần nhau, chỉ khóa đời của người đã chọn bằng id", () => {
  const existing = [{ id: 2, display_name: "Đinh Hòa", generation: 3 }, { id: 3, display_name: "Đinh Hóa", generation: 5 }];
  const names = draft.buildExistingPeopleByName(existing, (key) => key);
  assert.deepEqual(names.get(draft.normalizeAiNameKey("  ĐINH   HOÀ ".normalize("NFD"))), existing);
  const members = [
    { temporary_id: "p1", full_name: "Đinh Hòa", existing_person_id: "3" },
    { temporary_id: "p2" }, { temporary_id: "p3" }, { temporary_id: "p4", full_name: "Đinh Hòa" },
  ];
  const links = [{ type: "parent_child", parent: "p1", child: "p2" }, { type: "spouse", from: "p2", to: "p3" }];
  const generations = draft.computeAiDraftGenerationMap(members, links, names, existing);
  assert.deepEqual(members.map((member) => generations.get(member.temporary_id)), [5, 6, 6, 1]);
});

test("bản nháp người còn sống bỏ ngày mất, bỏ id liên kết không có trong bản nháp", () => {
  const members = draft.normalizeAiDraftMembers([{ gender: 2, is_living: "CÒN SỐNG", death_year: 2025, death_date: "2025-07-04" }]);
  assert.deepEqual([members[0].death_date, members[0].death_year], ["", ""]);
  const [link] = draft.normalizeAiDraftRelationships([{ type: "parent_child", parent: "p1", child: "p2" }], members);
  assert.deepEqual([link.parent_role, link.parent, link.child], ["mother", "p1", ""]);
});

test("đổi ngày mất âm qua biểu mẫu giữ ngày dương và giỗ gốc, kể cả tháng thiếu", () => {
  // Cặp ngày lấy từ Backend/tests/calendar.lunarAnniversary.test.js.
  const form = dates.historicalFieldsFromPerson({
    id: 1, is_living: 0, death_date: "2026-02-16", death_calendar: "lunar", death_anniversary_lunar: "12-30",
  });
  assert.equal(form.death_date, "29/12/2025");
  assert.equal(form.death_anniversary_lunar, "30/12");
  assert.equal(dates.suggestedAnniversary("2026-02-16"), "29/12");
  const { payload, error } = dates.historicalPayloadFromForm(form);
  assert.equal(error, null);
  assert.equal(payload.death_date, "2026-02-16");
  assert.equal(payload.death_anniversary_lunar, "12-30");
});

test("hồ sơ chưa rõ tình trạng giữ null, đổi thành còn sống thì xóa ngày mất và ngày giỗ", () => {
  const form = dates.historicalFieldsFromPerson({ id: 1, is_living: null });
  assert.equal(dates.historicalPayloadFromForm(form).payload.is_living, null);
  const { payload, error } = dates.historicalPayloadFromForm({
    ...form, is_living: "1", death_date: "30/02/2026", death_anniversary_lunar: "30/12",
  });
  assert.equal(error, null);
  assert.equal(payload.death_date, null);
  assert.equal(payload.death_anniversary_lunar, null);
});

test("năm ước lượng không lấy ngày cũ, độ chính xác chưa rõ không gửi ngày giả", () => {
  const form = { birth_year: "1900", birth_date: "15/06/1900", birth_date_precision: "approximate" };
  assert.deepEqual(dates.isoFromDateField(form, "birth"), { iso: "1900-01-01", precision: "approximate" });
  assert.equal(dates.isoFromDateField({ ...form, birth_date_precision: "unknown" }, "birth").iso, null);
  assert.equal(dates.anniversaryFromForm("31/12"), null);
});

test("bố cục cũ nhận tên trường camelCase, bỏ mảng hoặc dữ liệu không phải đối tượng", () => {
  const routes = { 10: { axis: "vertical" } };
  const sizes = { 3: { width: 240, height: 100 } };
  const layout = storage.normalizeLayoutSettings({ lineRoutes: routes, cardSizes: sizes, treeStyle: [] });
  assert.deepEqual(layout, { line_routes: routes, card_sizes: sizes, tree_style: {} });
  assert.deepEqual(storage.normalizeLayoutObject("invalid"), {});
  assert.notEqual(storage.getLineRouteStorageKey(1), storage.getLineRouteStorageKey(2));
  assert.notEqual(storage.getLineRouteStorageKey(1), storage.getCardSizeStorageKey(1));
});

test("tiêu đề ngoài khung được đưa về vùng an toàn, chỉ bật nhãn đời với giá trị boolean", () => {
  const settings = style.normalizeTreeStyle({
    font_size: 99, title_label: { x: -20, y: 900, font_size: 10 }, show_generations: "false",
  });
  assert.equal(settings.fontSize, 28);
  assert.equal(settings.showGenerations, false);
  assert.equal(style.normalizeTreeStyle({ show_generations: true }).showGenerations, true);
  const { x, y, fontSize } = settings.titleLabel;
  assert.deepEqual([x, y, fontSize], [16, 520, 18]);
  assert.deepEqual(style.normalizeTreeTitleLabel(settings.titleLabel), settings.titleLabel);
});

// Cặp ngày lấy từ lunarCalendarDisplay.test.js.
test("nhập ngày âm có đánh dấu tháng nhuận ở năm không có tháng đó thì báo lỗi, bỏ dấu thì lưu được", () => {
  const form = { birth_date: "01/01/2026", birth_calendar: "lunar", birth_date_precision: "exact", birth_lunar_leap: "1" };
  assert.deepEqual(dates.isoFromDateField(form, "birth"), { iso: null, precision: "exact", error: "invalidLeapMonth" });
  assert.equal(dates.isoFromDateField({ ...form, birth_lunar_leap: "0" }, "birth").iso, "2026-02-17");
});
