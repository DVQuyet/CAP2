// Hàm thuần lọc thành viên được giao việc.
export function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function isLivingMember(member) {
  if (!member) return false;

  const livingValue = member.is_living ?? member.isLiving ?? member.living;
  if (livingValue !== undefined && livingValue !== null && livingValue !== "") {
    const normalized = String(livingValue).trim().toLowerCase();
    if (["0", "false", "dead", "deceased", "lost", "mất", "da mat", "đã mất"].includes(normalized)) {
      return false;
    }
  }

  if (member.death_date || member.deathDate || member.date_of_death) {
    return false;
  }

  const statusText = String(member.life_status || member.lifeStatus || member.member_status || "").trim().toLowerCase();
  if (statusText && ["dead", "deceased", "lost", "mất", "da mat", "đã mất"].includes(statusText)) {
    return false;
  }

  return true;
}

export function isAssignableMember(member) {
  return (
    Number(member?.account_id) > 0 &&
    Number(member?.role_id) === 3 &&
    (member?.status || member?.account_status || "active") === "active" &&
    isLivingMember(member)
  );
}
