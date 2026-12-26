import { useId } from "react";
import { useTranslation } from "react-i18next";
import useNumber from "./useNumber.js";

// Khung chung của một biểu đồ: tiêu đề, một câu giải thích, hình vẽ và bảng số liệu tương đương.
// table: { head: [chữ], rows: [[ô, ...]] } — ô đầu của mỗi dòng là tên dòng.
export default function ChartCard({ title, hint, table, className = "", children }) {
  const { t } = useTranslation();
  const format = useNumber();
  const headingId = useId();
  return (
    <section className={`cst-card ${className}`.trim()} aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      {hint ? <p className="cst-hint">{hint}</p> : null}
      {children}
      {table?.rows.length ? (
        <details className="cst-data">
          <summary>{t("clanStats.showTable")}</summary>
          <div className="cst-tableWrap">
            <table>
              <caption className="state-sr-only">{title}</caption>
              <thead>
                <tr>{table.head.map((label) => <th key={label} scope="col">{label}</th>)}</tr>
              </thead>
              <tbody>
                {table.rows.map(([name, ...cells]) => (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    {cells.map((cell, index) => <td key={table.head[index + 1]}>{typeof cell === "number" ? format(cell) : cell}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}
    </section>
  );
}

// Chú giải màu nam / nữ / chưa rõ; chỉ hiện "chưa rõ" khi có người như vậy.
export function GenderLegend({ withUnknown = false }) {
  const { t } = useTranslation();
  return (
    <ul className="cst-legend">
      {["male", "female", ...(withUnknown ? ["unknown_gender"] : [])].map((key) => (
        <li key={key}><i className={`is-${key}`} aria-hidden="true" />{t(`clanStats.gender.${key}`)}</li>
      ))}
    </ul>
  );
}

// Hộp số liệu hiện khi rê chuột (hoặc chạm) vào một dòng. Trình đọc màn hình dùng bảng số liệu.
export function Tip({ title, items }) {
  const format = useNumber();
  return (
    <span className="cst-tip" aria-hidden="true">
      <b>{title}</b>
      {items.map(({ key, label, value }) => (
        <span key={label}>{key ? <i className={`is-${key}`} /> : null}<strong>{format(value)}</strong> {label}</span>
      ))}
    </span>
  );
}
