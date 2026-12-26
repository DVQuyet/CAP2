// Số liệu tóm tắt của một người trên cây: tuổi hiện tại hoặc tuổi lúc mất, số con, số con cháu. Hàm thuần.
import { LIVING_STATUS, livingStatus } from "./livingStatus.js";
import { buildFamilyIndexes, getDescendantIds } from "../utils/treeFilter.js";

const MAX_AGE = 150; // cùng ngưỡng với trợ lý (chatbotFormat.ageOf): quá mức này là dữ liệu thiếu hoặc sai

const dateParts = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ""));
  return match ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) } : null;
};

// Tuổi theo dương lịch: { age, approximate, deceased } hoặc null khi gia phả chưa ghi đủ để tính.
export function personAge(person, todayIso) {
  const birthPrecision = person?.birth_date_precision || "exact";
  const birth = birthPrecision === "unknown" ? null : dateParts(person?.birth_date);
  if (!birth) return null;
  const status = livingStatus(person);
  if (status === LIVING_STATUS.UNKNOWN) return null;
  const deceased = status === LIVING_STATUS.DECEASED;
  const deathPrecision = person.death_date_precision || "exact";
  const end = deceased ? (deathPrecision === "unknown" ? null : dateParts(person.death_date)) : dateParts(todayIso);
  if (!end) return null;
  const exact = birthPrecision === "exact" && (!deceased || deathPrecision === "exact");
  const beforeBirthday = end.month < birth.month || (end.month === birth.month && end.day < birth.day);
  const age = end.year - birth.year - (exact && beforeBirthday ? 1 : 0);
  return age >= 0 && age < MAX_AGE ? { age, approximate: !exact, deceased } : null;
}

// Số con và tổng số con cháu (gồm cả con) đang có trên cây.
export function familyCounts(personId, people, families, childRows) {
  const indexes = buildFamilyIndexes(people, families, childRows);
  return {
    children: [...(indexes.childrenByParentId.get(Number(personId)) || [])].filter((id) => id !== Number(personId)).length,
    descendants: [...getDescendantIds(personId, indexes)].filter((id) => id !== Number(personId)).length,
  };
}
