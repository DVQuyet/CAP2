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
