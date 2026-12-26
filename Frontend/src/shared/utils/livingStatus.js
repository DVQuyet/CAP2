// Một nơi duy nhất trả lời "còn sống, đã mất hay chưa rõ" cho mọi phần của cây. Cùng quy tắc với máy chủ (core/dates.js lifeStatus):
// có ngày mất là đã mất; is_living = 0 là đã mất; bỏ trống là CHƯA RÕ (không suy ra đã mất); còn lại là còn sống.
export const LIVING_STATUS = { LIVING: "living", DECEASED: "deceased", UNKNOWN: "unknown" };

export function livingStatus(person) {
  if (person?.death_date) return LIVING_STATUS.DECEASED;
  const value = person?.is_living;
  if (value === null || value === undefined || value === "") return LIVING_STATUS.UNKNOWN;
  return Number(value) === 0 ? LIVING_STATUS.DECEASED : LIVING_STATUS.LIVING;
}

export const isKnownDeceased = (person) => livingStatus(person) === LIVING_STATUS.DECEASED;

// Dữ liệu cũ và bản nháp AI có nơi ghi tình trạng bằng chữ. saysDeceased/saysLiving chỉ nhận đúng các chữ dưới đây.
const DECEASED_WORDS = ["dead", "deceased", "lost", "passed", "passed away", "mất", "mat", "đã mất", "da mat"];
const LIVING_WORDS = ["living", "alive", "sống", "song", "còn sống", "con song"];
const wordOf = (value) => String(value ?? "").normalize("NFC").trim().toLowerCase();
export const saysDeceased = (value) => DECEASED_WORDS.includes(wordOf(value));
export const saysLiving = (value) => LIVING_WORDS.includes(wordOf(value));

// Đưa một giá trị "còn sống" viết lỏng (1/0, true/false, chữ) về cờ is_living: 1, 0, hoặc null khi không đọc ra.
export function livingFlag(value) {
  const text = wordOf(value);
  if (text === "0" || text === "false" || saysDeceased(text)) return 0;
  if (text === "1" || text === "true" || saysLiving(text)) return 1;
  return null;
}
