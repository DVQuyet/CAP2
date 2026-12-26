import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import EmptyState from "./EmptyState";

// Thay cho nội dung trang khi isAdminWithoutClan(loadError). clanListPath: trang quản trị cho chọn dòng họ, nếu có.
export default function AdminClanNotice({ clanListPath }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <EmptyState
      icon="account_tree"
      title={t("shared.adminClan.title")}
      hint={t(clanListPath ? "shared.adminClan.chooseHint" : "shared.adminClan.managerHint")}
      actionLabel={t(clanListPath ? "shared.adminClan.choose" : "shared.adminClan.backToAdmin")}
      onAction={() => navigate(clanListPath || "/dashboard")}
    />
  );
}
