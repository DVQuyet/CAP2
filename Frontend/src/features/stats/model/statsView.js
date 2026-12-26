// Đổi số liệu từ API thành dữ liệu để vẽ biểu đồ. Hàm thuần, không đụng DOM hay bản dịch.
import { provinceOf } from "../../../shared/utils/hometown.js";

export const percent = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0);

// Độ dài thanh theo phần trăm của giá trị lớn nhất; giá trị khác 0 luôn thấy được.
const barSize = (value, max) => (value > 0 && max > 0 ? Math.max(1.5, (value / max) * 100) : 0);

const GENDERS = ["male", "female", "unknown_gender"];

export function generationRows(generations = []) {
  const max = Math.max(0, ...generations.map((row) => row.total));
  return generations.map((row) => ({
    ...row,
    size: barSize(row.total, max),
    parts: GENDERS.filter((key) => row[key] > 0).map((key) => ({ key, value: row[key] })),
  }));
}

// Tuổi cao ở trên. Bỏ các nhóm trống phía trên người cao tuổi nhất để tháp không có khoảng trắng vô nghĩa.
export function pyramidRows(groups = []) {
  const counted = groups.map((group) => group.male + group.female + group.unknown_gender);
  const last = counted.reduce((found, count, index) => (count > 0 ? index : found), -1);
  const used = groups.slice(0, last + 1);
  const max = Math.max(0, ...used.flatMap((group) => [group.male, group.female]));
  return used
    .map((group) => ({ ...group, maleSize: barSize(group.male, max), femaleSize: barSize(group.female, max) }))
    .reverse();
}

export const monthRows = (counts = []) => {
  const max = Math.max(0, ...counts);
  return counts.map((count, index) => ({ month: index + 1, count, size: barSize(count, max) }));
};

// Gom quê theo tên tỉnh người dùng đã ghi (kể cả tên cũ, kèm đơn vị hiện nay). Không nhận ra tỉnh thì vào nhóm "Khác / chưa rõ".
export function hometownRows({ places = [], unrecognized = 0, missing = 0 } = {}, limit = 10) {
  const byName = new Map();
  let unknown = unrecognized;
  for (const place of places) {
    const province = provinceOf(place.name);
    if (!province) {
      unknown += place.count;
      continue;
    }
    const row = byName.get(province.name)
      || { name: province.name, count: 0, nowIn: province.current ? null : province.unit, renamed: Boolean(province.renamed) };
    row.count += place.count;
    byName.set(province.name, row);
  }
  const all = [...byName.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "vi"));
  const restCount = all.slice(limit).reduce((sum, row) => sum + row.count, 0);
  const max = Math.max(0, unknown + missing, restCount, ...all.map((row) => row.count));
  const sized = all.map((row) => ({ ...row, size: barSize(row.count, max) }));
  return {
    all: sized,
    top: sized.slice(0, limit),
    rest: restCount ? { provinces: all.length - limit, count: restCount, size: barSize(restCount, max) } : null,
    other: { count: unknown + missing, unrecognized: unknown, missing, size: barSize(unknown + missing, max) },
  };
}

// Đường dẫn mở cây gia phả kèm danh sách "Hồ sơ cần bổ sung" lọc sẵn một mục. Admin xem được nhiều dòng họ nên kèm clan.
export const clanTreePath = (treePath, clanId = null) => (clanId ? `${treePath}?clan=${clanId}` : treePath);
const MISSING_PARAM = { birth_date: "birth", photo: "photo", hometown: "hometown", death_date: "death" };
export const missingListPath = (treePath, key, clanId = null) =>
  `${treePath}?${new URLSearchParams({ ...(clanId ? { clan: String(clanId) } : {}), missing: MISSING_PARAM[key] || "all" })}`;

export const completenessRows = (completeness = {}) =>
  ["birth_date", "photo", "hometown", "death_date"]
    .filter((key) => completeness[key]?.total > 0)
    .map((key) => ({ key, ...completeness[key], percent: percent(completeness[key].have, completeness[key].total) }));

// Giá trị lớn nhất để đọc thành câu mô tả biểu đồ; trống thì null.
export const largest = (rows, field) =>
  rows.reduce((best, row) => (row[field] > 0 && (!best || row[field] > best[field]) ? row : best), null);
