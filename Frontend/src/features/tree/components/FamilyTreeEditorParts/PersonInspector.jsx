import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { fullName, personToForm } from "../../utils/tree-editor/treePersonUtils";
import ImageUpload from "../../../../shared/components/ImageUpload";
import HometownInput from "../../../../shared/components/HometownInput";
import { isKnownDeceased } from "../../model/livingStatus.js";
import HistoricalPersonFields from "./HistoricalPersonFields";
import BiographyDraftDialog from "../../../../shared/components/BiographyDraftDialog";
import { PASSWORD_MIN_LENGTH } from "../../../../shared/utils/passwordPolicy";

// Ô nhập thật trong nhóm đang thiếu: bỏ ô chọn tệp ẩn và ô đánh dấu.
const MISSING_INPUT_SELECTOR = "input:not([type='file']):not([type='checkbox']):not([hidden]):not([disabled])";

export default function PersonInspector({
  person,
  spouse,
  onClose,
  onSave,
  onDelete,
  onCreateRelation,
  saving,
  canEdit = false,
  canEditRole = false,
  canEditRelations = false,
  canDelete = false,
  notice = "",
  facts = null,
  focusField = null,
}) {
  const { t } = useLanguage();
  const [form, setForm] = useState(() => personToForm(person));
  const [biographyOpen, setBiographyOpen] = useState(false);
  const hasParentFamily = Number(person?.child_family_id) > 0;

  // Đổi người được chọn thì nạp lại form (điều chỉnh state lúc render thay cho effect).
  // Vừa được quyền sửa khi hồ sơ đang mở (khóa sửa tạm) cũng nạp lại: bản chỉ đọc thiếu liên hệ, lưu sẽ xóa mất.
  const [formSource, setFormSource] = useState({ personId: person?.id, canEdit });
  if (formSource.personId !== person?.id || formSource.canEdit !== canEdit) {
    setFormSource({ personId: person?.id, canEdit });
    if (formSource.personId !== person?.id || canEdit) setForm(personToForm(person));
  }

  // Mở từ "Hồ sơ cần bổ sung": đưa tiêu điểm tới ô còn thiếu, mỗi người một lần (gõ chữ hay lưu xong không giật lại).
  // Chờ một nhịp vì hộp thoại danh sách vừa đóng có thể trả tiêu điểm về nút đã mở nó.
  const panelRef = useRef(null);
  const focusedForRef = useRef(null);
  const personId = person?.id ?? null;
  useEffect(() => {
    if (personId === null) focusedForRef.current = null;
    if (personId === null || !focusField || focusedForRef.current === personId) return undefined;
    focusedForRef.current = personId;
    const timer = window.setTimeout(() => {
      const holder = panelRef.current?.querySelector("[data-missing-field='true']");
      const target = holder?.querySelector(MISSING_INPUT_SELECTOR) || holder?.querySelector("select:not([disabled])");
      (target || holder)?.scrollIntoView({ block: "nearest" });
      target?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [focusField, personId]);

  if (!person) {
    return null;
  }
  const markMissing = (field) => (focusField === field ? "true" : undefined);

  const setField = (field, value) =>
    setForm((current) => {
      if (field === "is_living" && value === "1") {
        return { ...current, is_living: value, death_date: "" };
      }
      if (field === "is_living" && (value === "0" || value === "unknown")) {
        return { ...current, is_living: value, account_email: "", account_password: "" };
      }
      if (field === "role_id" && !person.account_id && value !== "3") {
        return { ...current, role_id: value, account_email: "", account_password: "" };
      }
      return { ...current, [field]: value };
    });

  const handleFullNameChange = (e) => {
    const fullNameValue = e.target.value;
    const parts = fullNameValue.trim().split(/\s+/);

    let surname = "";
    let middle_name = "";
    let first_name = "";

    if (parts.length === 1 && parts[0] !== "") {
      first_name = parts[0];
    } else if (parts.length === 2) {
      surname = parts[0];
      first_name = parts[1];
    } else if (parts.length >= 3) {
      surname = parts[0];
      first_name = parts[parts.length - 1];
      middle_name = parts.slice(1, parts.length - 1).join(" ");
    }

    setForm((current) => ({
      ...current,
      display_name: fullNameValue,
      surname,
      middle_name,
      first_name,
    }));
  };

  return (
    <div className="fte-modalOverlay fte-inspectorOverlay" role="presentation" onMouseDown={onClose}>
      <aside ref={panelRef} className="fte-inspector" role="dialog" aria-modal="true" aria-labelledby="fte-inspector-name" onMouseDown={(event) => event.stopPropagation()}>
        <div className="fte-inspectorHeader">
          <div>
            <span>{t("tree.inspector.title")}</span>
            <h3 id="fte-inspector-name">{fullName(person, t("tree.card.fallbackName"))}</h3>
            <p>{spouse ? t("tree.inspector.spouseLabel", { name: fullName(spouse) }) : t("tree.inspector.fallbackSubtitle")}</p>
          </div>
          <button type="button" className="fte-iconButton" onClick={onClose} title={t("tree.inspector.closePanel")} aria-label={t("tree.inspector.closePanel")}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {canEditRelations ? (
          <div className="fte-inspectorActions">
            <button type="button" onClick={() => onCreateRelation("spouse")}>
              <span className="material-symbols-outlined">favorite</span>
              {t("tree.inspector.actions.addSpouse")}
            </button>
            <button type="button" onClick={() => onCreateRelation("child")}>
              <span className="material-symbols-outlined">person_add</span>
              {t("tree.inspector.actions.addChild")}
            </button>
            <button type="button" onClick={() => onCreateRelation("father")}>
              <span className="material-symbols-outlined">man</span>
              {t("tree.inspector.actions.addFather")}
            </button>
            <button type="button" onClick={() => onCreateRelation("mother")}>
              <span className="material-symbols-outlined">woman</span>
              {t("tree.inspector.actions.addMother")}
            </button>
          </div>
        ) : null}

        {notice ? <div className="fte-readOnlyNote">{notice}</div> : null}
        {facts}

        <div className="fte-formGrid">
          <label>
            {t("tree.inspector.fields.displayName")}
            <input value={form.display_name} onChange={handleFullNameChange} disabled={!canEdit} />
          </label>

          <label>
            {t("tree.inspector.fields.surname")}
            <input value={form.surname} onChange={(event) => setField("surname", event.target.value)} disabled={!canEdit} />
          </label>

          <label>
            {t("tree.inspector.fields.middleName")}
            <input value={form.middle_name} onChange={(event) => setField("middle_name", event.target.value)} disabled={!canEdit} />
          </label>

          <label>
            {t("tree.inspector.fields.firstName")}
            <input value={form.first_name} onChange={(event) => setField("first_name", event.target.value)} disabled={!canEdit} />
          </label>

          <label data-missing-field={markMissing("gender")}>
            {t("tree.inspector.fields.gender")}
            <select value={form.gender} onChange={(event) => setField("gender", event.target.value)} disabled={!canEdit}>
              <option value="">{t("tree.inspector.fields.genderOptions.unknown")}</option>
              <option value="1">{t("tree.inspector.fields.genderOptions.male")}</option>
              <option value="2">{t("tree.inspector.fields.genderOptions.female")}</option>
            </select>
          </label>

          <label>
            {t("tree.inspector.fields.role")}
            <select
              value={form.role_id}
              onChange={(event) => setField("role_id", event.target.value)}
              disabled={!canEditRole}
            >
              <option value="">{t("tree.inspector.fields.roleOptions.noAccount")}</option>
              <option value="2" disabled={!person.account_id}>{t("tree.inspector.fields.roleOptions.chief")}</option>
              <option value="3">{t("tree.inspector.fields.roleOptions.member")}</option>
            </select>
          </label>

          <HistoricalPersonFields form={form} setField={setField} disabled={!canEdit} missingField={focusField} />

          <label>
            {t("tree.inspector.fields.generation")}
            <input
              type="number"
              min="1"
              value={form.generation}
              onChange={(event) => setField("generation", event.target.value)}
              disabled={!canEdit}
            />
          </label>

          {hasParentFamily ? (
            <label>
              {t("tree.inspector.fields.childOrder")}
              <input
                type="number"
                min="0"
                value={form.child_order}
                onChange={(event) => setField("child_order", event.target.value)}
                disabled={!canEditRelations}
              />
            </label>
          ) : null}

          <label>
            {t("tree.inspector.fields.branch")}
            <input value={form.branch} onChange={(event) => setField("branch", event.target.value)} disabled={!canEdit} />
          </label>

          <label className="is-wide" data-missing-field={markMissing("hometown")}>
            {t("tree.inspector.fields.hometown")}
            <HometownInput value={form.hometown} onChange={(event) => setField("hometown", event.target.value)} disabled={!canEdit} />
          </label>

          <label className="is-wide">
            {t("tree.inspector.fields.address")}
            <input value={form.address} onChange={(event) => setField("address", event.target.value)} disabled={!canEdit} />
          </label>

          <label>
            {t("tree.inspector.fields.phone")}
            <input value={form.phone} maxLength={20} onChange={(event) => setField("phone", event.target.value)} disabled={!canEdit} />
          </label>

          <label>
            {t("tree.inspector.fields.email")}
            <input type="email" value={form.email} onChange={(event) => setField("email", event.target.value)} disabled={!canEdit} />
          </label>

          {!person.account_id && form.role_id === "3" && form.is_living === "1" ? (
            <div className="fte-accountCreateBox is-wide">
              <div className="fte-accountCreateTitle">
                <span className="material-symbols-outlined">manage_accounts</span>
                {t("tree.createModal.fields.accountBoxTitle")}
              </div>

              <label>
                {t("tree.createModal.fields.accountEmail")}
                <input
                  type="email"
                  value={form.account_email || ""}
                  onChange={(event) => setField("account_email", event.target.value)}
                  placeholder="example@gmail.com"
                  autoComplete="new-email"
                  disabled={!canEdit}
                />
              </label>

              <label>
                {t("tree.createModal.fields.accountPassword")}
                <input
                  type="password"
                  value={form.account_password || ""}
                  onChange={(event) => setField("account_password", event.target.value)}
                  placeholder={t("tree.createModal.fields.passwordHint")}
                  autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH}
                  disabled={!canEdit}
                />
              </label>
            </div>
          ) : null}

          {canEdit ? (
            <div className="fte-fieldGroup is-wide" data-missing-field={markMissing("avatar_url")}>
              <span className="fte-fieldLabel">{t("tree.inspector.fields.avatarUrl")}</span>
              <ImageUpload value={form.avatar_url} onUploadSuccess={(url) => setField("avatar_url", url)} usageType="avatar" />
            </div>
          ) : null}

          <label className="is-wide">
            {t("tree.inspector.fields.bio")}
            <textarea rows={3} value={form.bio} onChange={(event) => setField("bio", event.target.value)} disabled={!canEdit} />
            {canEdit && person?.id ? (
              <button type="button" className="bio-draft-trigger" onClick={() => setBiographyOpen(true)}>
                <span className="material-symbols-outlined" aria-hidden="true">auto_awesome</span>
                {t("biographyDraft.open")}
              </button>
            ) : null}
          </label>
          {biographyOpen ? (
            <BiographyDraftDialog
              personId={person.id}
              isDeceased={isKnownDeceased(person)}
              onClose={() => setBiographyOpen(false)}
              onUse={(draft) => {
                setField("bio", draft);
                setBiographyOpen(false);
              }}
            />
          ) : null}

          <label className="is-wide">
            {t("tree.inspector.fields.note")}
            <textarea rows={2} value={form.note} onChange={(event) => setField("note", event.target.value)} disabled={!canEdit} />
          </label>
        </div>

        {canEdit ? (
          <div className="fte-inspectorFooter">
            <button type="button" className="fte-primaryButton" disabled={saving} onClick={() => onSave(form)}>
              <span className="material-symbols-outlined">save</span>
              {saving ? t("tree.inspector.actions.saving") : t("tree.inspector.actions.save")}
            </button>

            {canDelete ? (
              <button type="button" className="fte-dangerButton" disabled={saving} onClick={onDelete}>
                <span className="material-symbols-outlined">delete</span>
                {t("tree.inspector.actions.delete")}
              </button>
            ) : null}
          </div>
        ) : null}
      </aside>
    </div>
  );
}
