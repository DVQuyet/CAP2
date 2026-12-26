// Hộp xuất cây gửi nhánh đang chọn sang trang Sổ gia phả; trang Sổ chỉ nhận gốc nhánh là người có con.
import test from "node:test";
import assert from "node:assert/strict";
import { bookLinkFor } from "../src/features/tree/model/export/bookLink.js";
import { EXPORT_SCOPE } from "../src/features/tree/model/export/scope.js";
import { rootIdFromSearch } from "../src/features/genealogy-book/bookFilters.js";
import { branchRootOptions, buildBook } from "../src/features/genealogy-book/bookModel.js";

const people = [
  { id: 1, display_name: "Ông Tổ", generation: 1 }, { id: 2, display_name: "Bà Tổ", generation: 1 },
  { id: 3, display_name: "Con Cả", generation: 2 }, { id: 4, display_name: "Con Út", generation: 2 },
  { id: 5, display_name: "Cháu", generation: 3 }, { id: 6, display_name: "Dâu", generation: 2 },
];
const families = [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 3, mother_id: 6 }];
const children = [{ family_id: 10, person_id: 3 }, { family_id: 10, person_id: 4 }, { family_id: 11, person_id: 5 }];
const roots = branchRootOptions(people, families, children);

test("liên kết sang Sổ mang root_id khi phạm vi xuất có con cháu của người đang chọn", () => {
  assert.equal(bookLinkFor("member", { scope: EXPORT_SCOPE.DESCENDANTS, personId: 3 }), "/user/genealogy-book?root_id=3");
  assert.equal(bookLinkFor("manager", { scope: EXPORT_SCOPE.BOTH, personId: "3" }), "/manager/genealogy-book?root_id=3");
});

test("liên kết sang Sổ không mang root_id khi không có nhánh, và không có liên kết cho vai trò lạ", () => {
  assert.equal(bookLinkFor("member", { scope: EXPORT_SCOPE.ALL, personId: 3 }), "/user/genealogy-book");
  assert.equal(bookLinkFor("member", { scope: EXPORT_SCOPE.VIEW }), "/user/genealogy-book");
  assert.equal(bookLinkFor("manager", { scope: EXPORT_SCOPE.ANCESTORS, personId: 3 }), "/manager/genealogy-book");
  assert.equal(bookLinkFor("manager", { scope: EXPORT_SCOPE.DESCENDANTS, personId: "abc" }), "/manager/genealogy-book");
  assert.equal(bookLinkFor("manager", { scope: EXPORT_SCOPE.DESCENDANTS, personId: 0 }), "/manager/genealogy-book");
  assert.equal(bookLinkFor("manager"), "/manager/genealogy-book");
  assert.equal(bookLinkFor("admin", { scope: EXPORT_SCOPE.DESCENDANTS, personId: 3 }), undefined);
  assert.equal(bookLinkFor("constructor", { scope: EXPORT_SCOPE.DESCENDANTS, personId: 3 }), undefined);
  assert.equal(bookLinkFor(undefined), undefined);
});

test("trang Sổ chọn sẵn nhánh theo ?root_id= khi người đó có con", () => {
  assert.deepEqual(roots.map((option) => option.id).sort(), [1, 2, 3, 6]);
  assert.equal(rootIdFromSearch("?root_id=3", roots), "3");
  assert.equal(rootIdFromSearch(new URLSearchParams("root_id=1&x=2"), roots), "1");
  const book = buildBook({ people, families, children }, { rootId: rootIdFromSearch("?root_id=3", roots) });
  assert.deepEqual(book.index.map((entry) => entry.id).sort(), [3, 5, 6]);
});

test("root_id không hợp lệ thì bỏ qua êm: xem toàn bộ dòng họ", () => {
  for (const search of ["", "?root_id=", "?root_id=5", "?root_id=4", "?root_id=999", "?root_id=abc", "?root_id=3.5", "?root_id=-3",
    "?root_id=3%20OR%201", "?root_id=1e0", "?other=3", "?root_id=9999999999999999999"]) {
    assert.equal(rootIdFromSearch(search, roots), "", search);
  }
  assert.equal(rootIdFromSearch("?root_id=3", []), "");
  assert.equal(rootIdFromSearch("?root_id=3", null), "");
  assert.equal(rootIdFromSearch(null, roots), "");
  assert.equal(buildBook({ people, families, children }, { rootId: rootIdFromSearch("?root_id=5", roots) }).stats.people, 6);
});
