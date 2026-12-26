import { useRef, useState } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { Button, Chip, Modal } from "../../../../shared/components/ui";
import { ALL_MISSING, MISSING_KEYS } from "../../model/missingInfo.js";
import { fullName } from "../../utils/tree-editor/treePersonUtils.js";
import "./MissingInfo.css";

const PAGE_SIZE = 40;

// Nút mở hộp thoại nằm trong menu đã đóng nên trả focus về nút menu (máy tính) hoặc nút tròn (điện thoại).
const focusTreeTools = () => window.setTimeout(() => {
  if (document.activeElement && document.activeElement !== document.body) return;
  document.querySelector(".fte2-fab, .fte2-toolbarActions .fte2-menuWrap:last-child > button")?.focus();
}, 30);

function MissingRow({ row, editable, onPick }) {
  const { t } = useLanguage();
  return (
    <li>
      <button type="button" className="fmi-row" onClick={() => onPick(row.id)}>
        <span className="fmi-who">
          <strong>{fullName(row.person, t("tree.card.fallbackName"))}</strong>
          {row.generation ? <small>{t("tree.card.generation", { count: row.generation })}</small> : null}
        </span>
        <span className="fmi-tags">
          <span className="state-sr-only">{t("tree.missing.lacks")}</span>
          {row.missing.map((key) => <span key={key} className="fmi-tag">{t(`tree.missing.tags.${key}`)}</span>)}
        </span>
        <span className="material-symbols-outlined fmi-go" aria-hidden="true">{editable ? "edit" : "my_location"}</span>
      </button>
    </li>
  );
}

// Dựng từng đợt PAGE_SIZE người; "Xem thêm" đưa focus tới người đầu tiên vừa hiện.
function MissingList({ rows, canEditPerson, onPick }) {
  const { t } = useLanguage();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const listRef = useRef(null);
  const showMore = () => {
    setLimit(limit + PAGE_SIZE);
    window.requestAnimationFrame(() => listRef.current?.children[limit]?.querySelector("button")?.focus());
  };
  return (
    <>
      <ul className="fmi-list" ref={listRef}>
        {rows.slice(0, limit).map((row) => <MissingRow key={row.id} row={row} editable={canEditPerson(row.id)} onPick={onPick} />)}
      </ul>
      {rows.length > limit ? (
        <Button size="lg" className="fmi-more" onClick={showMore}>{t("tree.missing.more", { count: rows.length - limit })}</Button>
      ) : null}
    </>
  );
}

function Completeness({ report }) {
  const { t } = useLanguage();
  const { percent, complete, total } = report;
  return (
    <div className="fmi-progress">
      <p>
        <span>{t("tree.missing.progress")}</span> <b>{percent}%</b>
        <small>{t("tree.missing.complete", { complete, total })}</small>
      </p>
      <div className="fmi-bar" role="progressbar" aria-label={t("tree.missing.progress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <i style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export function MissingInfoDialog({ missing }) {
  const { t } = useLanguage();
  const { open, filter, setFilter, report, rows, canEditPerson, pick, closeList } = missing;
  if (!open || !report) return null;
  const allDone = report.rows.length === 0;
  const keys = MISSING_KEYS.filter((key) => report.counts[key] > 0 || key === filter);
  const editsAny = report.rows.some((row) => canEditPerson(row.id));
  const close = () => {
    closeList();
    focusTreeTools();
  };
  return (
    <Modal open onClose={close} size="lg" title={t("tree.missing.title")} className="fmi-dialog"
      description={allDone ? undefined : t(editsAny ? "tree.missing.hintEdit" : "tree.missing.hintView")}>
      <Completeness report={report} />
      {allDone ? null : (
        <div className="fmi-filters" role="group" aria-label={t("tree.missing.filter")}>
          {[ALL_MISSING, ...keys].map((key) => (
            <Chip key={key} selected={filter === key} label={t(`tree.missing.filters.${key}`)}
              hint={key === ALL_MISSING ? report.rows.length : report.counts[key]} onClick={() => setFilter(key)} />
          ))}
        </div>
      )}
      <p className={rows.length ? "state-sr-only" : "fmi-done"} role="status">
        {rows.length ? t("tree.missing.count", { count: rows.length }) : t(allDone ? "tree.missing.allDone" : "tree.missing.filterDone")}
      </p>
      {rows.length ? <MissingList key={filter} rows={rows} canEditPerson={canEditPerson} onPick={pick} /> : null}
    </Modal>
  );
}
