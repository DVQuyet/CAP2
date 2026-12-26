// Gợi ý và ghi chú cho ô "Quê quán" (chữ tự do, thường viết xã, huyện, tỉnh).
import { HISTORICAL_PROVINCES, MERGER_YEAR, PROVINCES } from "../data/vnProvinces.js";

const unitLabel = (province) => `${province.city ? "Thành phố" : "Tỉnh"} ${province.name}`;

// Mỗi tên tỉnh, thành người dùng có thể gõ -> đơn vị hiện nay. current: tên vẫn là một đơn vị cấp tỉnh.
const ENTRIES = [
  ...PROVINCES.map((province) => ({ name: province.name, current: true, unit: unitLabel(province) })),
  ...PROVINCES.flatMap((province) => province.mergedFrom.map((name) => ({
    name, current: false, unit: unitLabel(province), year: MERGER_YEAR,
  }))),
  ...HISTORICAL_PROVINCES.map((item) => ({
    name: item.name,
    current: false,
    unit: unitLabel(PROVINCES.find((province) => province.name === item.into)),
    year: item.year,
    renamed: Boolean(item.renamed),
  })),
];

// Gõ không dấu vẫn ra gợi ý: so khớp trên bản đã bỏ dấu, giá trị điền vào luôn là tên có dấu.
const fold = (text) => String(text || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/đ/g, "d")
  .replace(/Đ/g, "D")
  .toLowerCase()
  .replace(/[\s-]+/g, " ")
  .trim();

const FOLDED = ENTRIES.map((entry) => ({ entry, key: fold(entry.name) }));
const ADMIN_PREFIX = /^(?:tỉnh|thành phố|tp\.?)\s+/i;
const lastPart = (value) => {
  const text = String(value || "");
  const cut = text.lastIndexOf(",");
  return { head: cut < 0 ? "" : `${text.slice(0, cut).trimEnd()}, `, tail: text.slice(cut + 1).trim() };
};

// Gợi ý cho phần đang gõ sau dấu phẩy cuối: "Điện Bàn, Qu" -> "Điện Bàn, Quảng Nam", "Điện Bàn, Quảng Ngãi"...
export function hometownSuggestions(value, limit = 8) {
  const { head, tail } = lastPart(value);
  const bare = tail.replace(ADMIN_PREFIX, "").trim().toLowerCase();
  const typed = fold(bare);
  if (!typed) return [];
  const starts = FOLDED.filter(({ key }) => key.startsWith(typed));
  const wordStarts = FOLDED.filter(({ key }) => !key.startsWith(typed) && key.includes(` ${typed}`));
  return [...starts, ...wordStarts]
    .filter(({ entry }) => entry.name.toLowerCase() !== bare) // đã gõ xong đúng tên thì thôi gợi ý
    .slice(0, limit)
    .map(({ entry }) => ({ value: `${head}${entry.name}`, province: entry }));
}

// Quê ghi theo tỉnh đã sáp nhập hoặc đổi tên thì trả { name, unit, year, renamed } để hiện "nay thuộc...".
// So đúng dấu để không đoán nhầm; chỉ xét phần cuối sau dấu phẩy (nơi ghi tên tỉnh).
export function mergedProvinceNote(value) {
  const { tail } = lastPart(value);
  const name = tail.replace(ADMIN_PREFIX, "").replace(/\s*-\s*/g, " - ").replace(/\s+/g, " ").trim().toLowerCase();
  if (!name) return null;
  const match = ENTRIES.find((entry) => !entry.current && entry.name.toLowerCase() === name);
  return match ? { name: match.name, unit: match.unit, year: match.year, renamed: Boolean(match.renamed) } : null;
}
