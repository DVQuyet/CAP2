// "Hồ sơ cần bổ sung": từng người trên cây còn thiếu mục nào và cả dòng họ đã đầy đủ tới đâu. Hàm thuần, chỉ dùng dữ liệu
// trang cây đã tải nên không lộ thêm gì. Không xét SĐT/email/địa chỉ: thành viên thường không nhận các trường đó.
// Cách tính ngày sinh, ảnh, quê quán, ngày mất khớp với "Độ đầy đủ hồ sơ" của trang thống kê (Backend clanStats.model.js).
import { todayIsoDate } from "../../../shared/utils/dateFormat.js";
import { findFounderIds } from "./layout/generationRows.js";
import { asArray } from "./geometry.js";
import { LIVING_STATUS, livingStatus } from "./livingStatus.js";

export const ALL_MISSING = "all";
// birthPartial: có năm (hoặc tháng) sinh nhưng chưa đủ ngày. deathPartial: biết năm mất nhưng chưa rõ ngày giỗ.
export const MISSING_KEYS = ["birth", "birthPartial", "death", "deathPartial", "parents", "gender", "hometown", "photo"];
const PARTIAL_KEYS = new Set(["birthPartial", "deathPartial"]);
const LIVING_AGE_LIMIT_YEARS = 120;
const YEAR_ONLY = new Set(["year", "approximate"]);
const PRECISIONS = new Set(["exact", "month", "year", "approximate", "unknown"]);

const isBlank = (value) => !String(value ?? "").replace(/[,\s]/g, "");

// Mức biết về một ngày: "exact" | "month" | "year" | "approximate" | null (chưa ghi hoặc ghi "không rõ").
function knownPrecision(person, prefix) {
  if (isBlank(person?.[`${prefix}_date`])) return null;
  const text = String(person[`${prefix}_date_precision`] || "").toLowerCase();
  const precision = PRECISIONS.has(text) ? text : "exact";
  return precision === "unknown" ? null : precision;
}

// Đã mất: có ngày mất, được đánh dấu đã mất, hoặc sinh quá 120 năm (người nhập quên đánh dấu). Chưa rõ thì không tính.
export function isDeceased(person, today = todayIsoDate()) {
  const status = livingStatus(person);
  if (status !== LIVING_STATUS.LIVING) return status === LIVING_STATUS.DECEASED;
  const precision = knownPrecision(person, "birth");
  const birth = String(person.birth_date || "").match(/^(\d{4})(-\d{2})(-\d{2})/);
  if (!precision || !birth) return false;
  const slack = precision === "approximate" ? 5 : 0;
  const latestYear = Number(birth[1]) + LIVING_AGE_LIMIT_YEARS + slack;
  // Chỉ biết năm hoặc tháng: tính từ cuối năm, cuối tháng (so sánh chuỗi nên "-31" đúng cho cả tháng ngắn).
  const latestDay = YEAR_ONLY.has(precision) ? "-12-31" : birth[2] + (precision === "month" ? "-31" : birth[3]);
  return `${String(latestYear).padStart(4, "0")}${latestDay}` < today;
}

// Những người cần có cha mẹ trên cây. Không đòi ở thủy tổ (đời đầu) và dâu rể. Một cặp vợ chồng chưa nối vào nhánh nào
// thì chỉ nhắc ở người chồng, vì người vợ là dâu.
function parentRules(people, families, childRows) {
  const ids = new Set(people.map((person) => Number(person.id)));
  const familyById = new Map(asArray(families).map((family) => [Number(family.id), family]));
  const withParents = new Set();
  asArray(childRows).forEach((row) => {
    const family = familyById.get(Number(row.family_id));
    if (family && [family.father_id, family.mother_id].some((id) => ids.has(Number(id)))) withParents.add(Number(row.person_id));
  });
  const founders = findFounderIds(people, families, childRows);
  const rooted = (id) => withParents.has(id) || founders.has(id);
  const inLaws = new Set();
  asArray(families).forEach((family) => {
    const father = Number(family.father_id);
    const mother = Number(family.mother_id);
    if (!ids.has(father) || !ids.has(mother)) return;
    if (rooted(mother) && !rooted(father)) inLaws.add(father);
    else inLaws.add(mother);
  });
  return { needsParents: (id) => !founders.has(id) && (withParents.has(id) || !inLaws.has(id)), withParents };
}

// Các mục đang xét của một người; giá trị là mục thiếu (null = đã đủ).
function checksOf(person, today, { needsParents, withParents }) {
  const id = Number(person.id);
  const birth = knownPrecision(person, "birth");
  const checks = [
    birth === "exact" ? null : birth ? "birthPartial" : "birth",
    [1, 2].includes(Number(person.gender)) ? null : "gender",
    isBlank(person.hometown) ? "hometown" : null,
    isBlank(person.avatar_url) && !person.avatar_media_id ? "photo" : null,
  ];
  if (needsParents(id)) checks.push(withParents.has(id) ? null : "parents");
  if (isDeceased(person, today)) {
    const death = knownPrecision(person, "death");
    const known = death === "exact" || !isBlank(person.death_anniversary_lunar);
    checks.push(known ? null : death ? "deathPartial" : "death");
  }
  return checks;
}

const lossOf = (key) => (PARTIAL_KEYS.has(key) ? 0.5 : 1);

// Trả { total, complete, percent, counts, rows }. rows: người còn thiếu, thiếu nhiều nhất đứng trước, rồi theo đời.
// percent làm tròn xuống: chỉ là 100 khi không còn ai thiếu mục nào.
export function missingInfoReport(sourcePeople, families, childRows, today = todayIsoDate()) {
  const people = asArray(sourcePeople);
  const rules = parentRules(people, families, childRows);
  const counts = Object.fromEntries(MISSING_KEYS.map((key) => [key, 0]));
  let expected = 0;
  let lost = 0;
  const rows = [];
  people.forEach((person) => {
    const checks = checksOf(person, today, rules);
    const missing = MISSING_KEYS.filter((key) => checks.includes(key));
    const loss = missing.reduce((sum, key) => sum + lossOf(key), 0);
    expected += checks.length;
    lost += loss;
    missing.forEach((key) => { counts[key] += 1; });
    if (missing.length) rows.push({ id: Number(person.id), person, generation: Number(person.generation) || null, missing, loss });
  });
  rows.sort((a, b) => b.loss - a.loss || (a.generation ?? Infinity) - (b.generation ?? Infinity) || a.id - b.id);
  return {
    total: people.length,
    complete: people.length - rows.length,
    percent: expected ? Math.floor(((expected - lost) / expected) * 100) : 0,
    counts,
    rows,
  };
}

export const filterMissingRows = (rows, filter) => (filter === ALL_MISSING ? rows : rows.filter((row) => row.missing.includes(filter)));

// Mục thiếu -> tên trường trong form sửa người (PersonInspector). "parents" không có ô trong form nên không có ở đây.
export const MISSING_FORM_FIELD = Object.freeze({
  birth: "birth_date", birthPartial: "birth_date", death: "death_date", deathPartial: "death_date",
  gender: "gender", hometown: "hometown", photo: "avatar_url",
});

// Ô cần đưa tiêu điểm tới khi mở form từ danh sách: đang lọc theo một mục mà người này thiếu đúng mục đó thì lấy ô của
// mục đó; không thì ô của mục thiếu đầu tiên (theo MISSING_KEYS) có ô trong form. Không có ô nào: null.
export function missingFieldFor(missingKeys, filter = ALL_MISSING) {
  const keys = asArray(missingKeys);
  if (filter !== ALL_MISSING && keys.includes(filter) && MISSING_FORM_FIELD[filter]) return MISSING_FORM_FIELD[filter];
  const first = MISSING_KEYS.find((key) => keys.includes(key) && MISSING_FORM_FIELD[key]);
  return first ? MISSING_FORM_FIELD[first] : null;
}

// Người kế tiếp theo thứ tự danh sách lúc bắt đầu (queue), bỏ người đã bổ sung xong; hết danh sách thì vòng lại đầu.
export function nextMissingRow(rows, queue, currentId) {
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const at = queue.indexOf(currentId);
  const order = [...queue.slice(at + 1), ...queue.slice(0, Math.max(0, at))];
  const nextId = order.find((id) => id !== currentId && rowById.has(id));
  return rowById.get(nextId) || rows.find((row) => row.id !== currentId) || null;
}

// ?missing=birth|photo|... mở sẵn danh sách; giá trị lạ thì hiện tất cả. Không có tham số: null.
export function parseMissingParam(search = "") {
  const value = new URLSearchParams(String(search || "")).get("missing");
  if (value === null) return null;
  return MISSING_KEYS.includes(value) ? value : ALL_MISSING;
}
