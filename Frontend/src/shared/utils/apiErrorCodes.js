// Câu theo ngôn ngữ giao diện cho các mã lỗi nghiệp vụ của máy chủ (error.code). Mã không có ở đây thì trả "",
// nơi gọi giữ câu của máy chủ. Khóa i18n: shared.apiErrorCodes.*
import { localizedPlanName } from "./planName.js";
import { formatBytes } from "./uploadLimits.js";

const pageLanguage = () => (typeof document === "undefined" ? "vi" : document.documentElement.lang || "vi");

function planLimit(name, limitField, currentField) {
  return (t, data) => {
    const billing = data.billing;
    if (billing?.[limitField] == null) return t(`shared.apiErrorCodes.${name}Plain`);
    // Tên trong DB không suy ra được khóa free khi phản hồi thiếu mã gói.
    const planInfo = !billing.plan_code && billing.plan_name === "Miễn phí"
      ? { ...billing, plan_code: "FREE" }
      : billing;
    const plan = localizedPlanName(planInfo, t);
    return t(`shared.apiErrorCodes.${name}`, { plan, limit: billing[limitField], current: billing[currentField] });
  };
}

const SENTENCES = new Map([
  ["PERSON_LIMIT_REACHED", planLimit("personLimit", "person_limit", "current_people")],
  ["ACCOUNT_LIMIT_REACHED", planLimit("accountLimit", "account_limit", "current_accounts")],
  ["NO_SUBSCRIPTION", (t) => t("shared.apiErrorCodes.noSubscription")],
  ["SUBSCRIPTION_EXPIRED", (t) => t("shared.apiErrorCodes.subscriptionExpired")],
  ["CLAN_MOVE_WITH_RELATIONS", (t) => t("shared.apiErrorCodes.clanMoveWithRelations")],
  ["ACCOUNT_IN_OTHER_CLAN", (t) => t("shared.apiErrorCodes.accountInOtherClan")],
  ["FILE_TOO_LARGE", (t, data) => (data.limit_bytes
    ? t("shared.apiErrorCodes.fileTooLarge", { limit: formatBytes(data.limit_bytes, { language: pageLanguage(), limit: true }) })
    : t("shared.apiErrorCodes.fileTooLargePlain"))],
]);

export function codedErrorMessage(error, t) {
  const sentence = SENTENCES.get(error?.code || error?.data?.code);
  return sentence ? sentence(t, { billing: error.billing, ...error.data }) : "";
}
