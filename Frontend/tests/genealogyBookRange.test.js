// Sổ gia phả: hai ô "Từ đời / Đến đời" áp cho bản xem trước và cho yêu cầu tải PDF, cùng quy tắc với máy chủ.
import test from "node:test";
import assert from "node:assert/strict";
import { MAX_GENERATION, parseGenerationRange } from "../src/features/genealogy-book/bookFilters.js";
import { buildBook } from "../src/features/genealogy-book/bookModel.js";
import { buildBookPdfRequest } from "../src/features/genealogy-book/bookPdfRequest.js";

const people = [1, 2, 3, 4, 5].map((generation) => ({ id: generation, display_name: `Đời ${generation}`, generation, is_living: generation > 3 ? 1 : 0 }));
const generationsOf = (options) => buildBook({ people, families: [], children: [] }, options).generations.map((group) => group.generation);

test("khoảng đời: để trống là không giới hạn, số hợp lệ thì nhận", () => {
  assert.deepEqual(parseGenerationRange("", ""), { from: null, to: null, error: "" });
  assert.deepEqual(parseGenerationRange(undefined, null), { from: null, to: null, error: "" });
  assert.deepEqual(parseGenerationRange("2", ""), { from: 2, to: null, error: "" });
  assert.deepEqual(parseGenerationRange("", " 4 "), { from: null, to: 4, error: "" });
  assert.deepEqual(parseGenerationRange("3", "3"), { from: 3, to: 3, error: "" });
  assert.deepEqual(parseGenerationRange("1", String(MAX_GENERATION)), { from: 1, to: MAX_GENERATION, error: "" });
});

test("khoảng đời: số sai hoặc ngược thứ tự thì báo lỗi và không lọc", () => {
  for (const bad of ["0", "-1", "1.5", "abc", "2a", "1e2", String(MAX_GENERATION + 1), "0012"]) {
    assert.deepEqual(parseGenerationRange(bad, ""), { from: null, to: null, error: "invalid" }, bad);
    assert.deepEqual(parseGenerationRange("", bad), { from: null, to: null, error: "invalid" }, bad);
  }
  assert.deepEqual(parseGenerationRange("5", "2"), { from: null, to: null, error: "order" });
  assert.deepEqual(parseGenerationRange("5", "x"), { from: null, to: null, error: "invalid" });
});

test("bản xem trước lọc theo khoảng đời, thống kê tính trên phần đã lọc", () => {
  assert.deepEqual(generationsOf({}), [1, 2, 3, 4, 5]);
  assert.deepEqual(generationsOf({ generationFrom: 2, generationTo: 4 }), [2, 3, 4]);
  assert.deepEqual(generationsOf({ generationFrom: 4 }), [4, 5]);
  assert.deepEqual(generationsOf({ generationTo: 1 }), [1]);
  assert.deepEqual(generationsOf({ generationFrom: 2, generationTo: 4, livingOnly: true }), [4]);
  assert.deepEqual(generationsOf({ generationFrom: 9 }), []);
  const book = buildBook({ people, families: [], children: [] }, { generationFrom: 3, generationTo: 4 });
  assert.deepEqual(book.stats, { people: 2, generations: 2, living: 1, deceased: 1 });
  assert.deepEqual(book.index.map((entry) => entry.id), [3, 4]);
  const invalid = parseGenerationRange("5", "2");
  assert.deepEqual(generationsOf({ generationFrom: invalid.from, generationTo: invalid.to }), [1, 2, 3, 4, 5]);
});

test("yêu cầu tải PDF mang generation_from, generation_to đúng tên tham số của máy chủ", () => {
  assert.equal(
    buildBookPdfRequest("manager", { rootId: "12", livingOnly: true, generationFrom: 2, generationTo: 4, lang: "en" }),
    "/api/manager/tree/genealogy-book.pdf?root_id=12&living_only=1&generation_from=2&generation_to=4&lang=en",
  );
  assert.equal(buildBookPdfRequest("member", { generationFrom: 3 }), "/api/member/genealogy-book.pdf?generation_from=3&lang=vi");
  assert.equal(buildBookPdfRequest("member", { generationTo: 3 }), "/api/member/genealogy-book.pdf?generation_to=3&lang=vi");
  assert.equal(buildBookPdfRequest("member", { generationFrom: null, generationTo: null }), "/api/member/genealogy-book.pdf?lang=vi");
});
