import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { NAP_AM } from "../src/shared/data/napAm.js";
import { canChiName, describeLunarYear, lunarBirthYear, napAmOf } from "../src/shared/utils/canChi.js";

test("bảng nạp âm khớp bản của trợ lý ở backend", () => {
  const backend = createRequire(import.meta.url)("../../Backend/src/modules/chatbot/napAmData.js");
  assert.equal(NAP_AM.length, 30);
  assert.deepEqual(NAP_AM, backend.NAP_AM);
  for (let year = 1000; year <= 2100; year += 1) assert.equal(napAmOf(year).napAm, backend.napAmOf(year).napAm, String(year));
});

test("can chi và mệnh của các năm đã biết", () => {
  const known = [[1984, "Giáp Tý", "Hải Trung Kim"], [1983, "Quý Hợi", "Đại Hải Thủy"], [1990, "Canh Ngọ", "Lộ Bàng Thổ"],
    [2024, "Giáp Thìn", "Phú Đăng Hỏa"], [2000, "Canh Thìn", "Bạch Lạp Kim"], [1930, "Canh Ngọ", "Lộ Bàng Thổ"]];
  for (const [year, name, napAm] of known) assert.deepEqual([canChiName(year), napAmOf(year).napAm], [name, napAm]);
  assert.deepEqual(describeLunarYear(1984), { year: 1984, name: "Giáp Tý", napAm: "Hải Trung Kim", hanh: "Kim" });
});

test("sinh trước Tết tính vào năm âm lịch trước", () => {
  assert.deepEqual(lunarBirthYear("1984-02-01"), { year: 1983, certain: true }); // mùng 1 Tết Giáp Tý là 02/02/1984
  assert.deepEqual(lunarBirthYear("1984-02-02"), { year: 1984, certain: true });
  assert.deepEqual(lunarBirthYear("1990-01-26"), { year: 1989, certain: true });
  assert.deepEqual(lunarBirthYear("1990-01-27"), { year: 1990, certain: true });
});

// Dữ kiện lấy từ Backend/tests/chatbot.lunarBirthYear.test.js.
test("chỉ biết tháng sinh: cả tháng nằm một bên Tết thì chắc chắn, tháng có Tết thì chưa", () => {
  const cases = [["1984-01-01", 1983], ["1984-02-01", null], ["1985-01-01", null], ["1985-02-01", 1985], ["1985-03-01", 1985], ["1985-12-01", 1985]];
  for (const [iso, year] of cases) {
    const expected = year ? { year, certain: true } : { year: Number(iso.slice(0, 4)), certain: false };
    assert.deepEqual(lunarBirthYear(iso, "month"), expected, iso);
  }
});

test("chỉ biết tháng sinh: kết luận khớp với trợ lý ở backend", () => {
  const require = createRequire(import.meta.url);
  const backend = require("../../Backend/src/modules/chatbot/lunarBirthYear.js");
  const { solarIsoToLunar } = require("../../Backend/src/modules/calendar/lunarConversion.js");
  for (let year = 1700; year <= 2100; year += 1) {
    for (const month of ["01", "02", "03"]) {
      const iso = `${year}-${month}-01`;
      const found = lunarBirthYear(iso, "month");
      const expected = backend.lunarBirthYear({ birth_date: iso, birth_date_precision: "month" }, solarIsoToLunar);
      assert.equal(found.certain ? found.year : null, expected, iso);
    }
  }
});

test("không đủ ngày sinh thì dùng năm ghi trong gia phả và không khẳng định", () => {
  assert.deepEqual(lunarBirthYear("1984-01-01", "year"), { year: 1984, certain: false });
  assert.deepEqual(lunarBirthYear("1984-01-01", "approximate"), { year: 1984, certain: false });
  assert.deepEqual(lunarBirthYear("1984-02-01", "month"), { year: 1984, certain: false });
  assert.deepEqual(lunarBirthYear("1984-03-01", "month"), { year: 1984, certain: true });
  assert.equal(lunarBirthYear("1984-01-01", "unknown"), null);
  assert.equal(lunarBirthYear("", "exact"), null);
});
