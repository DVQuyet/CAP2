import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

import { missingListPath } from "../src/features/stats/model/statsView.js";
import {
  ALL_MISSING, MISSING_FORM_FIELD, MISSING_KEYS, filterMissingRows, isDeceased, missingFieldFor, missingInfoReport, nextMissingRow,
  parseMissingParam,
} from "../src/features/tree/model/missingInfo.js";

const TODAY = "2026-12-26";
const full = (id, extra = {}) => ({
  id, generation: 2, gender: 1, is_living: 1, birth_date: "1980-05-06", birth_date_precision: "exact",
  hometown: "Quảng Nam", avatar_url: "/a.png", ...extra,
});
const missingOf = (report, id) => report.rows.find((row) => row.id === id)?.missing || [];
// Ông 1 + bà 2 -> con 3 (vợ 4); con 3 là cha của 5.
const families = [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 3, mother_id: 4 }];
const children = [{ family_id: 10, person_id: 3 }, { family_id: 11, person_id: 5 }];
const clan = () => [full(1, { generation: 1 }), full(2, { generation: 1, gender: 2 }), full(3), full(4, { gender: 2 }), full(5, { generation: 3 })];

test("dòng họ đủ hồ sơ: 100%, không có dòng nào; không đòi cha mẹ ở thủy tổ và con dâu", () => {
  const report = missingInfoReport(clan(), families, children, TODAY);
  assert.deepEqual([report.percent, report.complete, report.total, report.rows.length], [100, 5, 5, 0]);
});

test("ngày sinh: chưa ghi hoặc ghi 'không rõ' là thiếu; chỉ có năm, khoảng năm, tháng là chưa đủ", () => {
  const people = clan();
  Object.assign(people[0], { birth_date: null });
  Object.assign(people[1], { birth_date: "1950-01-01", birth_date_precision: "unknown" });
  Object.assign(people[2], { birth_date_precision: "year" });
  Object.assign(people[3], { birth_date_precision: "approximate" });
  Object.assign(people[4], { birth_date_precision: "month" });
  const report = missingInfoReport(people, families, children, TODAY);
  assert.deepEqual([report.counts.birth, report.counts.birthPartial], [2, 3]);
  assert.deepEqual(report.rows.map((row) => row.id), [1, 2, 3, 4, 5], "thiếu hẳn đứng trước thiếu một phần");
});

test("người đã mất: có ngày giỗ hoặc đủ ngày mất là đủ; chỉ năm mất thì chưa rõ ngày giỗ; người sống không bị hỏi", () => {
  const people = clan();
  Object.assign(people[0], { is_living: 0 });
  Object.assign(people[1], { is_living: 0, death_date: "1990-01-01", death_date_precision: "year" });
  Object.assign(people[2], { is_living: 0, death_anniversary_lunar: "03-10" });
  Object.assign(people[3], { is_living: 0, death_date: "2001-02-03", death_date_precision: null });
  const report = missingInfoReport(people, families, children, TODAY);
  assert.deepEqual([missingOf(report, 1), missingOf(report, 2)], [["death"], ["deathPartial"]]);
  assert.deepEqual(report.rows.map((row) => row.id), [1, 2]);
});

test("đã mất: sinh quá 120 năm thì tính là đã mất, chưa rõ còn sống thì không", () => {
  assert.equal(isDeceased({ is_living: 1, birth_date: "1906-12-25" }, TODAY), true);
  assert.equal(isDeceased({ is_living: 1, birth_date: "1906-12-27" }, TODAY), false);
  assert.equal(isDeceased({ is_living: 1, birth_date: "1906-01-01", birth_date_precision: "year" }, TODAY), false);
  assert.equal(isDeceased({ is_living: 1, birth_date: "1903-01-01", birth_date_precision: "approximate" }, TODAY), false);
  assert.equal(isDeceased({ is_living: null, birth_date: "1800-01-01" }, TODAY), false);
  assert.equal(isDeceased({ is_living: null, death_date: "1900-01-01" }, TODAY), true);
});

test("đã mất: chỉ biết tháng sinh thì tính tuổi từ cuối tháng, khớp với thống kê ở backend", () => {
  const { lifeStatus } = createRequire(import.meta.url)("../../Backend/src/modules/genealogy/core/dates.js");
  const born = (birth_date) => ({ is_living: 1, birth_date, birth_date_precision: "month" });
  const cases = [["1906-12-01", TODAY, false], ["1906-11-01", TODAY, true], ["1906-11-01", "2026-11-29", false]];
  for (const [birth, today, expected] of cases) {
    assert.equal(isDeceased(born(birth), today), expected, `${birth} xét ngày ${today}`);
    assert.equal(lifeStatus(born(birth), new Date(`${today}T05:00:00Z`)), expected ? "deceased" : "living", `backend: ${birth}`);
  }
});

test("ảnh, quê quán, giới tính: chỉ khoảng trắng hoặc dấu phẩy là chưa có; ảnh lưu theo mã cũng tính là có", () => {
  const people = clan();
  Object.assign(people[2], { avatar_url: " ", hometown: " , ", gender: null });
  Object.assign(people[4], { avatar_url: null, avatar_media_id: 7 });
  const report = missingInfoReport(people, families, children, TODAY);
  assert.deepEqual(report.rows.map((row) => [row.id, row.missing]), [[3, ["gender", "hometown", "photo"]]]);
});

test("cha mẹ: nhắc người chưa nối vào cây; cặp vợ chồng rời chỉ nhắc người chồng; con rể không bị nhắc", () => {
  const people = [...clan(), full(6, { generation: 3 }), full(7), full(8, { gender: 2 }), full(9, { generation: 4 }), full(12, { generation: 4, gender: 2 })];
  const more = [...families, { id: 12, father_id: 7, mother_id: 8 }, { id: 13, father_id: 9, mother_id: 12 }];
  const report = missingInfoReport(people, more, [...children, { family_id: 11, person_id: 12 }], TODAY);
  assert.deepEqual(report.rows.map((row) => [row.id, row.missing]), [[7, ["parents"]], [6, ["parents"]]]);
});

test("cha mẹ: liên kết tới gia đình không có trong dữ liệu đã tải coi như chưa có", () => {
  const report = missingInfoReport(clan(), families, [children[0], { family_id: 99, person_id: 5 }], TODAY);
  assert.deepEqual(missingOf(report, 5), ["parents"]);
});

test("phần trăm: thiếu một phần tính nửa điểm, làm tròn xuống nên chưa đủ thì không bao giờ là 100", () => {
  const people = Array.from({ length: 300 }, (_, index) => full(index + 1, { generation: 1 }));
  people[0].birth_date_precision = "year";
  assert.equal(missingInfoReport(people, [], [], TODAY).percent, 99);
  assert.equal(missingInfoReport([full(1, { generation: 1, birth_date_precision: "year" })], [], [], TODAY).percent, 87);
  assert.deepEqual([missingInfoReport([], [], [], TODAY).percent, missingInfoReport(null, null, null, TODAY).total], [0, 0]);
});

test("người tiếp theo: theo thứ tự lúc bắt đầu, bỏ người vừa điền xong, vòng lại đầu, hết thì null", () => {
  const rows = [1, 2, 4].map((id) => ({ id, missing: ["photo"] }));
  const queue = [1, 2, 3, 4];
  assert.equal(nextMissingRow(rows, queue, 2).id, 4);
  assert.equal(nextMissingRow(rows, queue, 4).id, 1);
  assert.equal(nextMissingRow(rows.slice(1), queue, 1).id, 2);
  assert.equal(nextMissingRow([rows[0]], queue, 1), null);
  assert.equal(nextMissingRow([{ id: 9, missing: [] }], queue, 1).id, 9, "người mới thiếu ngoài danh sách ban đầu");
  assert.equal(nextMissingRow([], queue, 1), null);
});

test("lọc theo mục và tham số ?missing=", () => {
  const rows = [{ id: 1, missing: ["birth", "photo"] }, { id: 2, missing: ["photo"] }];
  assert.deepEqual(filterMissingRows(rows, "birth").map((row) => row.id), [1]);
  assert.equal(filterMissingRows(rows, ALL_MISSING).length, 2);
  assert.equal(parseMissingParam("?missing=birth"), "birth");
  assert.equal(parseMissingParam("?missing=la"), ALL_MISSING);
  assert.equal(parseMissingParam("?focus=1"), null);
});

test("liên kết từ trang thống kê mở đúng bộ lọc trên cây", () => {
  const filterOf = (key) => parseMissingParam(missingListPath("/t", key).slice(2));
  assert.deepEqual(["birth_date", "photo", "hometown", "death_date"].map(filterOf), ["birth", "photo", "hometown", "death"]);
  assert.equal(missingListPath("/dashboard/genealogy", "photo", 5), "/dashboard/genealogy?clan=5&missing=photo");
});

// Tên trường lấy từ form sửa người (PersonInspector.jsx, HistoricalPersonFields.jsx): gender, hometown, avatar_url,
// birth_date, death_date.
test("ô cần điền: theo mục đang lọc nếu người đó thiếu đúng mục ấy, không thì mục thiếu đầu tiên có ô trong form", () => {
  assert.equal(missingFieldFor(["birth", "hometown"], "hometown"), "hometown");
  assert.equal(missingFieldFor(["death", "photo"], ALL_MISSING), "death_date");
  assert.equal(missingFieldFor(["photo", "death"]), "death_date");
  assert.equal(missingFieldFor(["gender", "photo"], "hometown"), "gender");
  assert.equal(missingFieldFor(["photo"], "photo"), "avatar_url");
  assert.equal(missingFieldFor(["parents"], ALL_MISSING), null);
  assert.equal(missingFieldFor(["parents", "gender"], "parents"), "gender");
  assert.equal(missingFieldFor(["birthPartial"], ALL_MISSING), missingFieldFor(["birth"], ALL_MISSING));
  assert.equal(missingFieldFor(["birthPartial"], "birthPartial"), "birth_date");
  assert.equal(missingFieldFor(["deathPartial"], ALL_MISSING), "death_date");
  assert.equal(missingFieldFor([], ALL_MISSING), null);
  assert.equal(missingFieldFor(undefined, "gender"), null);
});

test("ô cần điền: mọi mục thiếu trừ cha mẹ đều có ô, không có khóa lạ", () => {
  assert.deepEqual(MISSING_KEYS.filter((key) => !MISSING_FORM_FIELD[key]), ["parents"]);
  assert.deepEqual(Object.keys(MISSING_FORM_FIELD).filter((key) => !MISSING_KEYS.includes(key)), []);
});
