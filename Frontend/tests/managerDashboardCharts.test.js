import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFamilyQuarterData, buildGenderData, buildQuarterFinanceData, formatMoney, formatShortMoney,
  genderPercent, getQuarterFromDate, localizeQuarters, totalGenderCount,
} from "../src/features/manager/model/dashboardCharts.js";

const currentQuarter = () => getQuarterFromDate("2025-07-10");

test("gộp các cách ghi giới tính theo thứ tự gặp, tính cả nhóm chưa rõ", () => {
  const members = [" NỮ ", null, "1", "female", "Nam", "nu", 2, "male"].map((gender) => ({ gender }));
  const data = buildGenderData(members);
  assert.deepEqual(data, [
    { name: "female", value: 4 }, { name: "unknown", value: 1 }, { name: "male", value: 3 },
  ]);
  assert.equal(totalGenderCount(data), 8);
  assert.equal(genderPercent(4, 8), "50.0");
  assert.equal(genderPercent(1, 3), "33.3");
  assert.equal(genderPercent(0, 0), 0);
});

test("đếm gia đình theo quý, ưu tiên ngày tạo và phân biệt ngày thiếu với ngày sai", () => {
  const data = buildFamilyQuarterData([
    { father_id: 1, mother_id: 2, created_at: "2024-04-02", marriage_date: "2022-01-10" },
    { fatherId: 1, motherId: 3, marriageDate: "2024-06-15" },
    { father_id: 1, mother_id: 4 },
    { father_id: 9, mother_id: 5, date: "invalid" },
    { father_id: 2, mother_id: 3 },
    { father_id: 1 },
  ], [{ id: "1", gender: 1 }, { id: 2, gender: "female" }], currentQuarter);
  assert.deepEqual(data, [
    { year: 0, quarterNumber: 0, total: 1 },
    { year: 2024, quarterNumber: 2, total: 2 },
    { year: 2025, quarterNumber: 3, total: 1 },
  ]);
});

test("khi thiếu danh sách gia đình, chỉ đếm mỗi cặp một lần và ưu tiên ngày kết hôn", () => {
  const members = [
    { id: "1", gender: "nam", wifeId: 2, marriage_date: "2023-12-01", created_at: "2025-05-01" },
    { id: 1, gender: 1, spouse_id: "2" },
    { id: 3, gender: 2, husband_id: 4 },
    { id: 5, gender: "male", spouseId: 6 },
  ];
  assert.deepEqual(buildFamilyQuarterData([], members, currentQuarter), [
    { year: 2023, quarterNumber: 4, total: 1 }, { year: 2025, quarterNumber: 3, total: 1 },
  ]);
  assert.deepEqual(buildFamilyQuarterData([{}], members, currentQuarter), []);
});

test("thu chi theo quý cộng số dạng chuỗi, giữ số dư âm và sắp theo năm rồi quý", () => {
  const data = buildQuarterFinanceData([
    { date: "2024-10-15", type: "income", amount: "10" },
    { date: "2023-12-15", type: "expense", amount: 20 },
    { created_at: "2024-11-15", type: "expense", amount: 2 },
    { date: "2024-11-10", type: "income", amount: 5 },
    { date: "2024-03-15", type: "expense", amount: 8 },
    { type: "income", amount: 7 },
  ]);
  assert.deepEqual(data, [
    { year: 0, quarterNumber: 0, income: 7, expense: 0, balance: 7 },
    { year: 2023, quarterNumber: 4, income: 0, expense: 20, balance: -20 },
    { year: 2024, quarterNumber: 1, income: 0, expense: 8, balance: -8 },
    { year: 2024, quarterNumber: 4, income: 15, expense: 2, balance: 13 },
  ]);
  const localized = localizeQuarters(data, (key, args) => args ? [args.quarter, args.year] : key);
  assert.equal(localized[0].quarterLabel, "manager.dashboard.charts.unknownQuarter");
  assert.deepEqual(localized[2].quarterLabel, [1, 2024]);
  assert.equal("quarterLabel" in data[2], false);
});

test("nhãn tiền dùng đúng ngưỡng nghìn, triệu và định dạng VND theo ngôn ngữ", () => {
  const t = (key) => key.split(".").at(-1);
  assert.equal(formatShortMoney(999, t), "999");
  assert.equal(formatShortMoney(1500, t), "2thousandShort");
  assert.equal(formatShortMoney(1000000, t), "1millionShort");
  assert.equal(formatShortMoney(1250000, t), "1.3millionShort");
  for (const locale of ["vi-VN", "en-US"]) {
    const expected = new Intl.NumberFormat(locale, { style: "currency", currency: "VND", maximumFractionDigits: 0 });
    assert.equal(formatMoney(12345, locale), expected.format(12345));
  }
});
