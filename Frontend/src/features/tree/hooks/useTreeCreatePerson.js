import { createPersonAPI } from "../api";
import { isBirthDateInFuture, personFormError } from "../utils/tree-editor/personFormRules";
import { extractCreatedPersonId, normalizePerson } from "../utils/tree-editor/treePersonUtils.js";
import { newPersonPosition } from "../model/layout/newPersonPosition.js";
import { applyCreatedPerson, buildCreatePersonBody } from "../utils/tree-editor/treeEditorOps.js";
import { blankCreateForm } from "../utils/tree-editor/blankCreateForm.js";
import { relationLinkedIds } from "../utils/tree-editor/relationCandidates.js";
import { buildCreateRelationFields, defaultRelationOptions, findSpouse } from "../utils/tree-editor/treeRelations";
import { historicalPayloadFromForm } from "../utils/tree-editor/historicalDates";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { passwordPolicyIssue, passwordPolicyMessage } from "../../../shared/utils/passwordPolicy";
import { shouldSuppressInlineRelationError } from "../utils/tree-editor/treeDialogError.js";

function useQuickCreate(editor, view, dialogs) {
  const {
    t, people, canonicalTree, canEditAll, setSelectedId, setSelectedCoupleId, setCouplePersonAction,
    setStatus, setBillingWarning,
  } = editor;
  const { setMobileTreePanel } = view;
  const { setDialog, setQuickCreateDialog, quickCreateSourcePerson } = dialogs;
  const openQuickCreateDialog = (person) => {
    setBillingWarning(null);
    setMobileTreePanel(null);

    if (!canEditAll) {
      setStatus(t("tree.inspector.limitedNote"));
      return;
    }

    if (!person?.id) {
      setStatus(t("tree.messages.linkSourceNotFound"));
      return;
    }

    // Khi bấm icon thêm liên kết, chỉ mở bảng chọn loại liên kết.
    // Không chọn/mở panel thông tin thành viên phía sau.
    setSelectedId(null);
    setQuickCreateDialog({ sourcePersonId: person.id });
  };

  const openCreateDialogFromQuickRelation = (relation) => {
    const sourcePerson = quickCreateSourcePerson;

    if (!sourcePerson) {
      setStatus(t("tree.messages.linkSourceNotFound"));
      setQuickCreateDialog(null);
      return;
    }

    const spouse = findSpouse(sourcePerson, canonicalTree.families, people);

    setDialog({
      relation,
      sourcePersonId: sourcePerson.id,
      form: blankCreateForm(relation, sourcePerson, spouse),
      relationOptions: defaultRelationOptions(relation, sourcePerson, canonicalTree.families, people),
    });

    setQuickCreateDialog(null);
  };

  const openCreateDialogForPerson = (person, relation) => {
    if (!person?.id) {
      setStatus(t("tree.messages.linkSourceNotFound"));
      return;
    }
    if (!canEditAll) {
      setStatus(t("tree.inspector.limitedNote"));
      return;
    }

    const spouse = findSpouse(person, canonicalTree.families, people);
    setDialog({
      relation,
      sourcePersonId: person.id,
      form: blankCreateForm(relation, person, spouse),
      relationOptions: defaultRelationOptions(relation, person, canonicalTree.families, people),
    });
    setCouplePersonAction(null);
    setSelectedCoupleId(null);
    setSelectedId(null);
  };

  return { openQuickCreateDialog, openCreateDialogFromQuickRelation, openCreateDialogForPerson };
}

function validateCreateForm(editor, dialogs, form, relation, sourcePersonId) {
  const { t, setStatus, setConstraintNotice } = editor;
  const { dialog } = dialogs;
  const display = String(form.display_name || "").trim();
  const parts = [form.surname, form.middle_name, form.first_name].filter(Boolean).join(" ").trim();

  if (!display && !parts) {
    setConstraintNotice(t("tree.formErrors.nameRequired"));
    return false;
  }
  const createFormError = personFormError(form, t);
  if (createFormError) {
    setConstraintNotice(createFormError);
    return false;
  }

  if (form.is_living === "1") {
    const email = String(form.account_email || "").trim();
    const password = String(form.account_password || "");

    if (password && (!email || passwordPolicyIssue(password, { email }))) { setStatus(email ? passwordPolicyMessage(t, password, { email }) : t("tree.createModal.fields.incompleteAccountHint")); return false; }
  }

  if (isBirthDateInFuture(form.birth_date)) {
    setConstraintNotice(t("tree.ageConstraint.futureBirth"));
    return false;
  }

  if (relation === "child" && sourcePersonId && !dialog.relationOptions?.unionKey) {
    setConstraintNotice(t("tree.relationOptions.chooseUnionHint"));
    return false;
  }
  return true;
}

function showCreateError(editor, error) {
  const { t, setStatus, setConstraintNotice, setBillingWarning } = editor;
  const errorCode = error?.code || error?.data?.code;
  const billing = error?.billing || error?.data?.billing;

  if (errorCode === "PERSON_LIMIT_REACHED") {
    const currentPeople = billing?.current_people;
    const personLimit = billing?.person_limit;
    const planName = billing?.plan_name || t("common.currentPlan");
    const message =
      currentPeople != null && personLimit != null
        ? t("tree.messages.personLimitReached", { current: currentPeople, limit: personLimit, plan: planName })
        : t("tree.messages.personLimitReached", { current: currentPeople, limit: "?", plan: planName });

    setBillingWarning({ message });
    setStatus(message);
    return;
  }

  if (errorCode === "SUBSCRIPTION_EXPIRED") {
    const message = t("tree.messages.subscriptionExpired");
    setBillingWarning({ message });
    setStatus(message);
    return;
  }

  if (!shouldSuppressInlineRelationError(error)) setConstraintNotice(friendlyErrorMessage(error, t));
}

async function submitCreateDialog(editor, dialogs) {
  const { clan, onReload, t, people, setPeople, canonicalTree, autoLayout, canEditAll, setStatus, setConstraintNotice } = editor;
  const { dialog, setDialog, setDialogSaving } = dialogs;
  if (!canEditAll || !dialog) return;

  const form = dialog.form;
  const relation = dialog.relation;
  const sourcePersonId = dialog?.sourcePersonId ? Number(dialog.sourcePersonId) : null;
  if (!validateCreateForm(editor, dialogs, form, relation, sourcePersonId)) return;

  setDialogSaving(true);
  setStatus("");

  try {
    const historical = historicalPayloadFromForm(form);
    if (historical.error) {
      setConstraintNotice(t(`tree.historical.errors.${historical.error}`));
      return;
    }
    const accountEmail = String(form.account_email || "").trim();
    const accountPassword = String(form.account_password || "");
    const shouldCreateAccount = form.is_living === "1" && Boolean(accountEmail && !passwordPolicyIssue(accountPassword, { email: accountEmail }));
    const createBody = buildCreatePersonBody({
      form, historicalPayload: historical.payload, clanId: clan?.id, accountEmail, accountPassword, shouldCreateAccount,
    });
    Object.assign(createBody, newPersonPosition({
      wanted: form, sourceId: sourcePersonId, savedPeople: canonicalTree.people, people, autoPeople: autoLayout.people,
    }));
    const relationSource = sourcePersonId ? people.find((person) => Number(person.id) === Number(sourcePersonId)) : null;
    if (relationSource && relation !== "person") {
      Object.assign(createBody, buildCreateRelationFields(
        relation,
        relationSource,
        dialog.relationOptions || defaultRelationOptions(relation, relationSource, canonicalTree.families, people),
        canonicalTree.families,
        canonicalTree.childRows,
      ));
    }
    const createdResponse = await createPersonAPI(createBody);

    const newPersonId = extractCreatedPersonId(createdResponse);
    if (createdResponse?.person?.id) {
      // Chờ cây tải lại thì vẽ tạm cạnh người nguồn, không để thẻ nháy ở góc (0, 0).
      const createdPerson = normalizePerson({ ...createdResponse.person, tree_x: createBody.tree_x || form.tree_x, tree_y: createBody.tree_y || form.tree_y });
      setPeople((current) => applyCreatedPerson(current, createdPerson));
    }

    if (sourcePersonId && relation !== "person" && !newPersonId) {
      throw new Error(t("tree.messages.linkError"));
    }

    setDialog(null);
    setStatus(t("tree.messages.saveSuccess"));
    await onReload?.();
  } catch (error) {
    showCreateError(editor, error);
  } finally {
    setDialogSaving(false);
  }
}

export function useTreeCreatePerson(editor, view, dialogs) {
  const { t, people, canonicalTree, canEditAll, selectedPerson, selectedSpouse, setStatus, setBillingWarning } = editor;
  const { setMobileTreePanel } = view;
  const { setDialog, setRelationDialog, setTreeRelationPicker } = dialogs;
  const openCreateDialog = (relation) => {
    setBillingWarning(null);
    setMobileTreePanel(null);
    if (!canEditAll) {
      setStatus(t("tree.inspector.limitedNote"));
      return;
    }
    if (relation !== "person" && !selectedPerson) {
      setStatus(t("tree.messages.linkSourceNotFound"));
      return;
    }
    if (relation !== "person") {
      const currentIds = relationLinkedIds(relation, selectedPerson, canonicalTree.families, canonicalTree.childRows);
      setRelationDialog({
        relation,
        personId: [...currentIds][0] || "",
        options: defaultRelationOptions(relation, selectedPerson, canonicalTree.families, people),
      });
      setTreeRelationPicker(null);
      return;
    }
    setDialog({
      relation,
      form: blankCreateForm(relation, selectedPerson, selectedSpouse),
    });
  };

  const quick = useQuickCreate(editor, view, dialogs);
  return { ...quick, openCreateDialog, submitCreateDialog: () => submitCreateDialog(editor, dialogs) };
}
