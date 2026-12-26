import { useCallback } from "react";
import { deletePersonAPI, updatePersonAPI } from "../api";
import { notify } from "../../../shared/utils/toast";
import { isBirthDateInFuture, personFormError } from "../utils/tree-editor/personFormRules";
import { validateTreeData } from "../utils/treeValidation";
import { fullName } from "../utils/tree-editor/treePersonUtils.js";
import { applyUpdatedPerson, buildUpdatePersonPayload, clearSelectedIfDeleted, removePersonById } from "../utils/tree-editor/treeEditorOps.js";
import { historicalPayloadFromForm } from "../utils/tree-editor/historicalDates";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { passwordPolicyIssue, passwordPolicyMessage } from "../../../shared/utils/passwordPolicy";
import { shouldSuppressInlineRelationError } from "../utils/tree-editor/treeDialogError.js";

function useCardActions(editor, scene) {
  const {
    onReload, t, confirm, setPeople, canEditAll, canEditPerson, setSelectedId, setSelectedType,
    setSelectedCoupleId, setCouplePersonAction, setStatus, setSaving,
  } = editor;
  const { treeRealtime } = scene;
  const openPersonEditor = useCallback((person) => {
    if (!person) return;
    if (canEditPerson(person.id)) treeRealtime.startEditing(person.id);
    setCouplePersonAction(null);
    setSelectedType("person");
    setSelectedCoupleId(null);
    setSelectedId(person.id);
  }, [canEditPerson, setCouplePersonAction, setSelectedCoupleId, setSelectedId, setSelectedType, treeRealtime]);

  const handleDeletePersonByCard = useCallback(async (person) => {
    if (!person || !canEditAll) {
      setStatus(t("tree.messages.noPermissionAction"));
      return;
    }
    const ok = await confirm({ message: t("tree.messages.deleteConfirm", { name: fullName(person) }), tone: "danger" });
    if (!ok) return;
    setSaving(true);
    setStatus("");
    try {
      const res = await deletePersonAPI(person.id);
      setPeople((current) => removePersonById(current, person.id));
      setSelectedId((current) => clearSelectedIfDeleted(current, person.id));
      setStatus(res?.message || t("tree.messages.deleteSuccess"));
      await onReload?.();
    } catch (error) {
      setStatus(friendlyErrorMessage(error, t));
    } finally {
      setSaving(false);
    }
  }, [canEditAll, confirm, t, setSaving, setStatus, setPeople, setSelectedId, onReload]);

  return { openPersonEditor, handleDeletePersonByCard };
}

async function savePerson(editor, scene, audit, form) {
  const {
    onReload, t, setPeople, canonicalTree, canEditAll, canEditPerson, setSelectedId, selectedPerson,
    setStatus, setConstraintNotice, setSaving,
  } = editor;
  const { treeRealtime } = scene;
  const { validationErrors, setValidationErrors } = audit;
  if (!selectedPerson || !canEditPerson(selectedPerson.id)) {
    setStatus(t("tree.messages.noPermissionAction"));
    return;
  }
  if (isBirthDateInFuture(form.birth_date)) {
    setConstraintNotice(t("tree.ageConstraint.futureBirth"));
    return;
  }
  const saveFormError = personFormError(form, t);
  if (saveFormError) {
    setConstraintNotice(saveFormError);
    return;
  }

  setSaving(true);
  setStatus("");
  try {
    // Ngày theo độ chính xác (đủ ngày / chỉ năm / ước lượng / không rõ), âm hoặc dương lịch, ngày giỗ, nguồn.
    const historical = historicalPayloadFromForm(form);
    if (historical.error) {
      setConstraintNotice(t(`tree.historical.errors.${historical.error}`));
      return;
    }
    const wantsCreateAccount = canEditAll && !selectedPerson.account_id && form.role_id === "3";
    const accountEmail = String(form.account_email || "").trim();
    const accountPassword = String(form.account_password || "");

    if (wantsCreateAccount && form.is_living !== "1") {
      setConstraintNotice(t("tree.createModal.fields.incompleteAccountHint"));
      return;
    }

    if (wantsCreateAccount && (!accountEmail || passwordPolicyIssue(accountPassword, { email: accountEmail }))) {
      setConstraintNotice(accountEmail ? passwordPolicyMessage(t, accountPassword, { email: accountEmail }) : t("tree.createModal.fields.incompleteAccountHint"));
      return;
    }

    const payload = buildUpdatePersonPayload({
      form, historicalPayload: historical.payload, selectedPerson, canEditAll, wantsCreateAccount, accountEmail, accountPassword,
    });
    const result = await updatePersonAPI(selectedPerson.id, payload);
    if (result.person) {
      let nextPeopleForValidation = null;
      let clearedAllValidationErrors = false;
      setPeople((current) =>
        {
          nextPeopleForValidation = applyUpdatedPerson(current, selectedPerson.id, result.person);
          return nextPeopleForValidation;
        },
      );
      if (validationErrors.size && nextPeopleForValidation) {
        const errors = validateTreeData(nextPeopleForValidation, canonicalTree.families, canonicalTree.childRows);
        setValidationErrors(errors);
        clearedAllValidationErrors = !errors.size;
        if (clearedAllValidationErrors) setStatus(t("tree.messages.validationFixed"));
      }
      if (!clearedAllValidationErrors) setStatus(t("tree.messages.saveSuccess"));
    } else {
      setStatus(t("tree.messages.saveSuccess"));
    }
    // Lưu xong thì đóng hồ sơ; toast nổi trên mọi lớp nên không bị modal che.
    notify(t("tree.messages.saveSuccess"), "success");
    setSelectedId(null);
    await onReload?.();
  } catch (error) {
    if (!shouldSuppressInlineRelationError(error)) setConstraintNotice(friendlyErrorMessage(error, t));
  } finally {
    treeRealtime.stopEditing(selectedPerson.id);
    setSaving(false);
  }
}

export function useTreePersonActions(editor, scene, audit) {
  const {
    onReload, t, confirm, setPeople, canEditAll, canEditLimited, canEditPerson, setSelectedId,
    selectedPerson, setStatus, setSaving,
  } = editor;
  const handleDeletePerson = async () => {
    if (!selectedPerson || !canEditAll) {
      setStatus(t("tree.messages.noPermissionAction"));
      return;
    }
    const ok = await confirm({ message: t("tree.messages.deleteConfirm", { name: fullName(selectedPerson) }), tone: "danger" });
    if (!ok) return;
    setSaving(true);
    setStatus("");
    try {
      const res = await deletePersonAPI(selectedPerson.id);
      setPeople((current) => removePersonById(current, selectedPerson.id));
      setSelectedId(null);
      setStatus(res?.message || t("tree.messages.deleteSuccess"));
      await onReload?.();
    } catch (error) {
      setStatus(friendlyErrorMessage(error, t));
    } finally {
      setSaving(false);
    }
  };

  const selectedCanEdit = selectedPerson ? canEditPerson(selectedPerson.id) : false;
  const selectedNotice = selectedPerson
    ? canEditAll
      ? ""
      : selectedCanEdit
        ? t("tree.inspector.limitedNote")
        : canEditLimited
          ? t("tree.toolbar.limitedEdit")
          : t("tree.inspector.readOnlyNote")
    : "";

  const { openPersonEditor, handleDeletePersonByCard } = useCardActions(editor, scene);
  const handleSavePerson = (form) => savePerson(editor, scene, audit, form);

  return {
    openPersonEditor, handleDeletePersonByCard, handleSavePerson, handleDeletePerson, selectedCanEdit,
    selectedNotice,
  };
}
