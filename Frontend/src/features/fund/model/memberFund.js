// Nhãn và định dạng dùng chung của trang quỹ cho thành viên.
export const paymentMethods = {
  transfer: "Chuyển khoản",
  cash: "Tiền mặt",
};

export const getMethodLabel = (method, t) => {
  if (method === paymentMethods.transfer) return t("fund.methods.transfer");
  if (method === paymentMethods.cash) return t("fund.methods.cash");
  return method || t("fund.methods.cash");
};

export const getContributionUnitLabel = (unit, t) =>
  unit === "males_only"
    ? t("fund.member.contributionUnits.malesOnly")
    : t("fund.member.contributionUnits.adultsAll");

export const formatMemberCurrency = (amount) => {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
};
