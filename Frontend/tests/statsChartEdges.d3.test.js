import test from "node:test";
import assert from "node:assert/strict";
import { hometownRows, pyramidRows, completenessRows, largest } from "../src/features/stats/model/statsView.js";

// Tên tỉnh lấy từ tests/clanStatsView.test.js.
const places = ["Huế", "Hà Nội", "Cà Mau"].map(name => ({ name, count: 2 }));

test("nhóm ngoài top lớn nhất quyết định tỉ lệ thanh và thứ tự đồng hạng", () => {
  const view = hometownRows({ places }, 1);
  assert.deepEqual(view.all.map(p => p.name), ["Cà Mau", "Hà Nội", "Huế"]);
  assert.equal(view.top[0].size, 50);
  assert.deepEqual(view.rest, { count: 4, size: 100, provinces: 2 });
  assert.equal(largest(view.all, "count"), view.top[0]);
});

test("giới hạn bằng 0 vẫn giữ bảng đầy đủ, không lẫn quê trống với phần còn lại", () => {
  const view = hometownRows({ places, missing: 8, unrecognized: 4 }, 0);
  assert.deepEqual(view.top, []);
  assert.equal(view.all.length, 3);
  assert.deepEqual(view.rest, { count: 6, size: 50, provinces: 3 });
  assert.deepEqual(view.other, { count: 12, size: 100, missing: 8, unrecognized: 4 });
});

test("nhóm tuổi cao nhất chỉ có người chưa rõ giới tính vẫn xuất hiện", () => {
  const empty = { male: 0, female: 0, unknown_gender: 0 };
  const rows = pyramidRows([empty, { ...empty, unknown_gender: 3 }, empty]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].unknown_gender, 3);
  assert.deepEqual(rows.map(r => [r.maleSize, r.femaleSize]), [[0, 0], [0, 0]]);
});

test("độ đầy đủ dùng mẫu số riêng, giữ mục chưa có dữ liệu và bỏ nhóm ngoài danh sách", () => {
  const rows = completenessRows({
    death_date: { total: 3, have: 2 },
    email: { total: 9, have: 4 },
    photo: { total: 9, have: 0 },
    birth_date: null,
  });
  assert.deepEqual(rows.map(r => [r.key, r.percent]), [["photo", 0], ["death_date", 67]]);
});
