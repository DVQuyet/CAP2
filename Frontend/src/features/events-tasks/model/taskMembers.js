// Hàm thuần lọc thành viên được giao việc.
import { isKnownDeceased, livingFlag, saysDeceased } from "../../../shared/utils/livingStatus.js";

export function asArray(value) {
  return Array.isArray(value) ? value : [];
}

// Người đã mất không được giao việc; chưa rõ thì không coi là đã mất (shared/utils/livingStatus.js).
// Dữ liệu cũ dùng nhiều tên trường, gom về is_living + death_date rồi hỏi quy tắc chung.
function isLivingMember(member) {
  if (!member) return false;
  const statusSaysDeceased = saysDeceased(member.life_status || member.lifeStatus || member.member_status);
  return !isKnownDeceased({
    is_living: statusSaysDeceased ? 0 : livingFlag(member.is_living ?? member.isLiving ?? member.living),
    death_date: member.death_date || member.deathDate || member.date_of_death,
  });
}

export function isAssignableMember(member) {
  return (
    Number(member?.account_id) > 0 &&
    Number(member?.role_id) === 3 &&
    (member?.status || member?.account_status || "active") === "active" &&
    isLivingMember(member)
  );
}
