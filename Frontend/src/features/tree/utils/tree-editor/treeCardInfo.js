// Thông tin hiển thị trên thẻ của cây gia phả (hàm thuần, dùng chung cho thẻ một người và thẻ vợ chồng).
import { LIVING_STATUS, livingStatus } from "../../model/livingStatus.js";
import { formatDateVN } from "../../../../shared/utils/dateFormat.js";

export function yearOf(value) {
  const match = String(value || "").match(/\d{4}/);
  return match ? match[0] : "";
}

// Ngày sinh dd/mm/yyyy; hồ sơ chỉ biết tháng hoặc năm thì không ghi ngày 01/01 giả.
export function birthDateText(person) {
  const precision = person?.birth_date_precision || "exact";
  if (!person?.birth_date || precision === "unknown") return "";
  const text = formatDateVN(person.birth_date);
  if (precision === "month") return text.slice(3);
  return precision === "exact" ? text : yearOf(person.birth_date);
}

export function lifeYears(person) {
  const birth = yearOf(person?.birth_date);
  const death = yearOf(person?.death_date);
  if (birth && death) return `${birth} – ${death}`;
  if (death) return `? – ${death}`;
  return birth;
}

// Chữ cái đầu của tên gọi (từ cuối trong họ tên tiếng Việt). Bỏ phần chú thích trong ngoặc như "(Cả)", "(Út)".
export function initialsOf(name) {
  const full = String(name || "").normalize("NFC");
  const bare = full.replace(/\([^)]*\)?/g, " ");
  const words = (/\p{L}/u.test(bare) ? bare : full).split(/\s+/).filter((word) => /\p{L}/u.test(word));
  const letter = words[words.length - 1]?.match(/\p{L}/u)[0];
  return letter ? letter.toUpperCase() : "?";
}

export function genderKey(person) {
  const gender = Number(person?.gender);
  if (gender === 1) return "male";
  if (gender === 2) return "female";
  return "unknown";
}

// Dòng phụ của thẻ: "năm sinh – năm mất · Đời N". Con thứ và chi nằm ở bảng chi tiết và tooltip.
export function cardMeta(person, t) {
  return [
    lifeYears(person),
    person?.generation ? t("tree.card.generation", { count: person.generation }) : "",
  ].filter(Boolean).join(" · ");
}

// Thông tin không hiện trên thẻ nhưng vẫn cần cho tooltip và trình đọc màn hình.
export function cardExtraInfo(person, t) {
  const status = livingStatus(person);
  const childOrder = Number(person?.child_order || person?.child_sort_order);
  return [
    Number.isFinite(childOrder) && childOrder > 0 ? t("tree.card.childOrder", { count: childOrder }) : "",
    person?.branch ? t("tree.card.branch", { name: person.branch }) : "",
    status === LIVING_STATUS.DECEASED ? t("tree.card.deceased") : "",
    status === LIVING_STATUS.UNKNOWN ? t("tree.card.livingUnknown") : "",
  ].filter(Boolean);
}
