import { fullName } from "../utils/managerData.js";

export const emptyRelationForm = {
  parent_father_id: "",
  parent_mother_id: "",
  family_id: "",
  spouse_id: "",
  children_ids: "",
};

const idText = (value) => (value == null || value === "" ? "" : String(value));

export function personOptionsFor(members, t) {
  return members
    .filter((member) => member.person_id != null)
    .map((member) => ({
      accountId: member.account_id == null ? "" : String(member.account_id),
      personId: String(member.person_id),
      label: `${fullName(member)}${member.generation ? ` (${t("manager.accounts.form.placeholderGeneration")} ${member.generation})` : ""}${member.account_id ? "" : t("manager.accounts.status.noAccountSuffix")}`,
    }));
}

export function relationOptionsFor(personOptions, selectedRelationMember) {
  const selectedPersonId =
    selectedRelationMember?.person_id == null
      ? ""
      : String(selectedRelationMember.person_id);

  return personOptions.filter((member) => member.personId !== selectedPersonId);
}

export function toRelationForm(data) {
  const families = Array.isArray(data?.marriage?.families) ? data.marriage.families : [];
  const defaultFamilyId =
    families.length === 1
      ? families[0].family_id || families[0].id
      : data?.marriage?.family_id;

  return {
    parent_father_id: idText(data?.bloodline?.parent_father_id),
    parent_mother_id: idText(data?.bloodline?.parent_mother_id),
    family_id: idText(defaultFamilyId),
    spouse_id: idText(data?.marriage?.spouse_id),
    children_ids: Array.isArray(data?.marriage?.children_ids)
      ? data.marriage.children_ids.join(", ")
      : "",
  };
}

export function selectFamily(prev, family, value) {
  return {
    ...prev,
    family_id: value,
    spouse_id: idText(family?.spouse_id ?? prev.spouse_id),
    children_ids: Array.isArray(family?.children_ids)
      ? family.children_ids.join(", ")
      : prev.children_ids,
  };
}

export function selectedChildren(relationForm) {
  return relationForm.children_ids
    ? relationForm.children_ids
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
    : [];
}

export function validateRelations(relationAccountId, relationForm, relationDetails, t) {
  if (!relationAccountId) {
    return { message: t("manager.accounts.messages.linkPrompt") };
  }

  const hasBloodline =
    relationForm.parent_father_id || relationForm.parent_mother_id;

  const shouldSaveMarriage =
    relationForm.spouse_id ||
    relationForm.children_ids.trim() ||
    relationDetails?.marriage?.family_id ||
    relationDetails?.marriage?.spouse_id ||
    (Array.isArray(relationDetails?.marriage?.children_ids) &&
      relationDetails.marriage.children_ids.length > 0);

  if (!hasBloodline && !shouldSaveMarriage) {
    return { message: t("manager.accounts.messages.noRelationData") };
  }

  if (relationForm.children_ids.trim() && !relationForm.family_id) {
    return { message: t("manager.accounts.messages.selectFamilyPrompt") };
  }

  return { hasBloodline, shouldSaveMarriage };
}
