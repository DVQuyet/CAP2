import useAsyncData from "../../../shared/hooks/useAsyncData.js";
import { getPrivateMemoryUsage } from "../../../api/manager/approvals.js";
import { privateUsageRows } from "../model/privateMemoryUsage.js";

const EMPTY_USAGE = { members: [], limits: null };

// Quản lý không đọc được kỷ niệm riêng tư; ở đây chỉ hiện mỗi thành viên đã dùng bao nhiêu tệp và dung lượng.
export default function PrivateMemoryUsage({ t }) {
  const { data, loading, error } = useAsyncData(getPrivateMemoryUsage, { initialData: EMPTY_USAGE });
  if (loading || error) return null;
  const rows = privateUsageRows(data);

  return (
    <section className="pending-pro-content-card pending-pro-usage">
      <div className="pending-pro-content-head">
        <div>
          <h3>{t("manager.pending.privateUsage.title")}</h3>
          <p>{t("manager.pending.privateUsage.description")}</p>
        </div>
      </div>
      {rows.length ? (
        <ul className="pending-pro-usage-list">
          {rows.map((row) => (
            <li key={row.id} className={row.full ? "is-full" : ""}>
              <strong>{row.name || t("manager.pending.privateUsage.unnamed", { id: row.id })}</strong>
              <span>{t("manager.pending.privateUsage.row", row)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pending-pro-usage-none">{t("manager.pending.privateUsage.empty")}</p>
      )}
    </section>
  );
}
