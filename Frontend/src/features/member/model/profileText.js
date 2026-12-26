// Chữ hiện ở trang hồ sơ thành viên.
export function personName(person, t) {
  return (
    person?.display_name ||
    [person?.surname, person?.middle_name, person?.first_name].filter(Boolean).join(" ").trim() ||
    t("posts.modal.detail.member")
  );
}

export function profileStatusText(status, t) {
  if (status === "pending") return t("member.profile.status.pending");
  if (status === "approved") return t("member.profile.status.approved");
  if (status === "rejected") return t("member.profile.status.rejected");
  return t("member.profile.status.none");
}
