import test from "node:test";
import assert from "node:assert/strict";
import { clanTreePath, completenessRows, generationRows, hometownRows, largest, monthRows, percent, pyramidRows } from "../src/features/stats/model/statsView.js";

const group = (from, male, female, unknown = 0) => ({ from, to: from + 9, male, female, unknown_gender: unknown });

test("percent không chia cho 0", () => {
  assert.equal(percent(1, 3), 33);
  assert.equal(percent(0, 0), 0);
});

test("theo đời: đời đông nhất dài 100%, chỉ vẽ phần có người", () => {
  const rows = generationRows([
    { generation: 1, total: 1, male: 1, female: 0, unknown_gender: 0, living: 0 },
    { generation: 2, total: 4, male: 1, female: 2, unknown_gender: 1, living: 3 },
  ]);
  assert.deepEqual(rows.map((row) => row.size), [25, 100]);
  assert.deepEqual(rows[0].parts, [{ key: "male", value: 1 }]);
  assert.deepEqual(rows[1].parts.map((part) => part.key), ["male", "female", "unknown_gender"]);
});

test("tháp tuổi: tuổi cao ở trên, bỏ nhóm trống phía trên, giữ nhóm trống ở giữa", () => {
  const rows = pyramidRows([group(0, 2, 1), group(10, 0, 0), group(20, 1, 0), group(30, 0, 0)]);
  assert.deepEqual(rows.map((row) => row.from), [20, 10, 0]);
  assert.deepEqual([rows[2].maleSize, rows[2].femaleSize, rows[1].maleSize], [100, 50, 0]);
  assert.deepEqual(pyramidRows([group(0, 0, 0)]), []);
});

test("tháng: giá trị rất nhỏ vẫn thấy được thanh", () => {
  const rows = monthRows([1000, 1, 0]);
  assert.deepEqual(rows.map((row) => row.size), [100, 1.5, 0]);
  assert.equal(largest(rows, "count").month, 1);
  assert.equal(largest(monthRows([0, 0]), "count"), null);
});

test("quê quán: gom các cách viết cùng tỉnh, ghi chú tỉnh đã sáp nhập, không đoán chữ lạ", () => {
  const { top, other, rest } = hometownRows({
    places: [{ name: "Quảng Nam", count: 3 }, { name: "tỉnh Quảng Nam", count: 1 }, { name: "Đà Nẵng", count: 2 }, { name: "Điện Bàn", count: 5 }],
    unrecognized: 1,
    missing: 2,
  });
  assert.deepEqual(top.map(({ name, count, nowIn }) => [name, count, nowIn]), [["Quảng Nam", 4, "Thành phố Đà Nẵng"], ["Đà Nẵng", 2, null]]);
  assert.deepEqual({ ...other, size: undefined }, { count: 8, unrecognized: 6, missing: 2, size: undefined });
  assert.equal(rest, null);
});

test("quê quán: quá giới hạn thì gộp phần đuôi, bảng số liệu vẫn đủ", () => {
  const places = ["Huế", "Hà Nội", "Cà Mau"].map((name, index) => ({ name, count: 3 - index }));
  const view = hometownRows({ places }, 1);
  assert.deepEqual([view.top.length, view.all.length, view.rest.provinces, view.rest.count], [1, 3, 2, 3]);
});

test("độ đầy đủ: chưa có người đã mất thì bỏ dòng ngày mất", () => {
  const rows = completenessRows({ birth_date: { have: 1, total: 4 }, death_date: { have: 0, total: 0 } });
  assert.deepEqual(rows, [{ key: "birth_date", have: 1, total: 4, percent: 25 }]);
});

test("admin bấm bổ sung hồ sơ thì mở đúng dòng họ đang xem, không phải dòng họ đầu danh sách", () => {
  const url = new URL(clanTreePath("/dashboard/genealogy", 17), "https://example.org");
  assert.equal(`${url.pathname} ${url.searchParams.get("clan")}`, "/dashboard/genealogy 17");
  assert.equal(clanTreePath("/manager/genealogy"), "/manager/genealogy");
});
