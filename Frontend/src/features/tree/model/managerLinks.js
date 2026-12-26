// Liên kết từ trang cây của quản lý sang trang khác. Hàm thuần.
// Admin đang xem cây của dòng họ nào thì trang "người trùng" mở đúng dòng họ đó (?clan_id=).
// Quản lý chỉ phụ trách một dòng họ, máy chủ tự chọn nên không cần tham số.
export function duplicatesPath(clan, user) {
  const clanId = Number(clan?.id ?? clan?.clan_id);
  const isAdmin = Number(user?.role_id) === 1 || user?.role_name === "admin";
  return isAdmin && Number.isSafeInteger(clanId) && clanId > 0 ? `/manager/duplicates?clan_id=${clanId}` : "/manager/duplicates";
}
