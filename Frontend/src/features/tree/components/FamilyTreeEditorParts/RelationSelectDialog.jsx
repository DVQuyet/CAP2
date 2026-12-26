import { withMediaAccess } from "../../../../shared/utils/media";
import { useEffect, useMemo, useState } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { fullName } from "../../utils/tree-editor/treePersonUtils";
import { relationCandidates, relationLinkedIds } from "../../utils/tree-editor/relationCandidates.js";
import RelationOptionsFields from "./RelationOptionsFields";
import RelationPreview from "./RelationPreview";
import { normalizeSearchText } from "../../../../shared/utils/searchText.js";
export default function RelationSelectDialog({
  relation,
  selectedPerson,
  people,
  families,
  childRows,
  value,
  onChange,
  onCancel,
  onSubmit,
  onUnlink,
  onPickOnTree,
  saving,
  relationOptions = {},
  onRelationOptionsChange,
  requestPreview,
}) {
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [previewState, setPreviewState] = useState(null); // { key, result }: kết quả gắn với lần kiểm tra
  const peopleById = useMemo(() => new Map((people || []).map((person) => [Number(person.id), person])), [people]);
  const optionsKey = JSON.stringify(relationOptions || {});
  const needsUnion = relation === "child" && !relationOptions?.unionKey;
  const previewKey = value && requestPreview && !needsUnion ? `${relation}|${value}|${optionsKey}` : null;
  const preview = previewKey && previewState?.key === previewKey ? previewState.result : null;
  const previewLoading = Boolean(previewKey) && previewState?.key !== previewKey;

  // Kiểm tra trước trên máy chủ mỗi khi đổi người hoặc tùy chọn (không ghi gì).
  useEffect(() => {
    let cancelled = false;
    if (!previewKey) return undefined;
    const timer = setTimeout(() => {
      requestPreview(value, relationOptions)
        .then((result) => { if (!cancelled) setPreviewState({ key: previewKey, result }); })
        .catch(() => { if (!cancelled) setPreviewState({ key: previewKey, result: null }); });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [previewKey, requestPreview]); // eslint-disable-line react-hooks/exhaustive-deps

  const linkedIds = relationLinkedIds(relation, selectedPerson, families, childRows);
  const candidates = relationCandidates(relation, selectedPerson, people, linkedIds, families);
  const normalizedQuery = normalizeSearchText(query);
  const filtered = candidates.filter((person) => {
    if (!normalizedQuery) return true;
    return normalizeSearchText(`${fullName(person)} ${person.email || ""} ${person.phone || ""}`).includes(normalizedQuery);
  });
  const title = t(`tree.relationModal.titles.${relation}`) || t("tree.relationModal.titles.generic");
  const selectedLinked = linkedIds.has(Number(value));
  const canUnlink = linkedIds.size > 0 && (relation !== "child" || selectedLinked);

  const selectPerson = (personId) => {
    onChange(personId);
  };

  if (!relation || !selectedPerson) return null;

  return (
    <div className="fte-modalOverlay" role="presentation" onMouseDown={onCancel}>
      <div className="fte-modal fte-relationModal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <div className="fte-modalHeader">
          <div>
            <span>{fullName(selectedPerson, t("tree.card.fallbackName"))}</span>
            <h3>{title}</h3>
          </div>
          <button type="button" className="fte-iconButton" onClick={onCancel} title={t("common.close")} aria-label={t("common.close")}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="fte-relationPicker">
          <button type="button" className="fte-pickOnTreeButton" disabled={saving} onClick={onPickOnTree}>
            <span className="material-symbols-outlined">account_tree</span>
            {t("tree.relationModal.pickOnTree")}
          </button>
          <div className="fte-relationDivider"><span>{t("tree.relationModal.divider")}</span></div>
          <label>
            {t("tree.relationModal.searchLabel")}
            <input
              autoFocus
              value={query}
              placeholder={t("tree.relationModal.searchPlaceholder")}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <RelationOptionsFields
            relation={relation}
            sourcePerson={selectedPerson}
            families={families}
            people={people}
            value={relationOptions}
            onChange={onRelationOptionsChange}
            disabled={saving}
          />
          <div className="fte-relationList">
            {filtered.length ? (
              filtered.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  className={`fte-relationOption ${Number(value) === Number(person.id) ? "is-selected" : ""} ${
                    linkedIds.has(Number(person.id)) ? "is-linked" : ""
                  }`}
                  onClick={() => selectPerson(person.id)}
                >
                  <span className="fte-relationAvatar">
                    {person.avatar_url ? <img src={withMediaAccess(person.avatar_url)} alt={fullName(person)} /> : fullName(person).charAt(0).toUpperCase()}
                  </span>
                  <span>
                    <strong>{fullName(person, t("tree.card.fallbackName"))}</strong>
                    <small>
                      {t("tree.card.generation", { count: person.generation || "?" })}
                      {person.gender ? ` · ${Number(person.gender) === 1 ? t("tree.inspector.fields.genderOptions.male") : t("tree.inspector.fields.genderOptions.female")}` : ""}
                    </small>
                  </span>
                  {linkedIds.has(Number(person.id)) ? <em>{t("tree.relationModal.isLinked")}</em> : null}
                </button>
              ))
            ) : (
              <div className="fte-relationEmpty">{t("tree.relationModal.noResults")}</div>
            )}
          </div>
        </div>

        <RelationPreview preview={preview} loading={previewLoading} peopleById={peopleById} />

        <div className="fte-modalFooter">
          <button type="button" className="fte-dangerButton" disabled={saving || !canUnlink} onClick={onUnlink}>
            <span className="material-symbols-outlined">link_off</span>
            {t("tree.relationModal.actions.unlink")}
          </button>
          <button
            type="button"
            className="fte-primaryButton"
            disabled={saving || !value || (onRelationOptionsChange && relation === "child" && !relationOptions?.unionKey) || (preview && preview.can_save === false)}
            onClick={() => onSubmit()}
          >
            <span className="material-symbols-outlined">link</span>
            {saving ? t("tree.relationModal.actions.linking") : t("tree.relationModal.actions.link")}
          </button>
          <button type="button" className="fte-ghostButton" disabled={saving} onClick={onCancel}>
            {t("common.cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
