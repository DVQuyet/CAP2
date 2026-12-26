import { createPersonAPI, linkRelationsAPI } from "../../api";
import { parentChildAgeConstraintMessage } from "./personFormRules";
import { CANVAS_PADDING, CARD_WIDTH } from "../../model/config.js";
import { extractCreatedPersonId, normalizePerson } from "./treePersonUtils.js";
import { generationY } from "../../model/layout/generationRows.js";
import { AUTO_POSITION } from "../../model/layout/newPersonPosition.js";
import { friendlyErrorMessage } from "../../../../shared/utils/friendlyError";
import { passwordPolicyIssue } from "../../../../shared/utils/passwordPolicy";
import { shouldSuppressInlineRelationError } from "./treeDialogError.js";
import { aiGenderToPersonGender, computeAiDraftGenerationMap } from "./genealogyAiDraft.js";

const personBirthValue = (person) => person?.birth_date || person?.birthDate || person?.birth || "";

function validatedMembers(editor, draft) {
  const { t, people, setConstraintNotice } = editor;
  const { genealogyAiDraftMembers, genealogyAiDraftRelationships, setGenealogyAiError } = draft;
  const draftMembers = genealogyAiDraftMembers
    .map((member) => ({
      ...member,
      full_name: String(member.full_name || "").trim(),
      is_living: ["1", "0"].includes(member.is_living) ? member.is_living : "",
      account_email: String(member.account_email || "").trim(),
      account_password: String(member.account_password || ""),
    }))
    .filter((member) => member.full_name);

  if (!draftMembers.length) {
    setGenealogyAiError(t("tree.genealogyAi.errors.noMembersToSave"));
    return;
  }

  const memberIds = new Set(draftMembers.map((member) => member.temporary_id));
  const invalidRelation = genealogyAiDraftRelationships.find((relation) => {
    if (relation.type === "parent_child") {
      return !memberIds.has(relation.parent) || !memberIds.has(relation.child) || relation.parent === relation.child;
    }
    return !memberIds.has(relation.from) || !memberIds.has(relation.to) || relation.from === relation.to;
  });

  if (invalidRelation) {
    setGenealogyAiError(t("tree.genealogyAi.errors.invalidRelationship"));
    return;
  }

  const draftMemberByTemporaryId = new Map(draftMembers.map((member) => [member.temporary_id, member]));
  const getDraftOrExistingPerson = (temporaryId) => {
    const member = draftMemberByTemporaryId.get(temporaryId);
    if (!member) return null;
    const existingId = Number(member.existing_person_id);
    if (Number.isFinite(existingId) && existingId > 0) {
      return people.find((person) => Number(person.id) === existingId) || member;
    }
    return member;
  };
  const invalidAgeRelation = genealogyAiDraftRelationships.find((relation) => {
    if (relation.type !== "parent_child") return false;
    const parent = getDraftOrExistingPerson(relation.parent);
    const child = getDraftOrExistingPerson(relation.child);
    return parentChildAgeConstraintMessage(personBirthValue(child), personBirthValue(parent), t);
  });

  if (invalidAgeRelation) {
    const parent = getDraftOrExistingPerson(invalidAgeRelation.parent);
    const child = getDraftOrExistingPerson(invalidAgeRelation.child);
    const message = parentChildAgeConstraintMessage(personBirthValue(child), personBirthValue(parent), t);
    setGenealogyAiError(message);
    setConstraintNotice(message);
    return;
  }

  const incompleteAccount = draftMembers.find((member) => {
    if (member.is_living !== "1") return false;
    const selectedExistingId = Number(member.existing_person_id);
    if (Number.isFinite(selectedExistingId) && selectedExistingId > 0) return false;
    if (!member.account_password) return false;
    return !member.account_email || Boolean(passwordPolicyIssue(member.account_password, { email: member.account_email }));
  });

  if (incompleteAccount) {
    setGenealogyAiError(t("tree.genealogyAi.errors.incompleteAccount", { name: incompleteAccount.full_name }));
    return;
  }
  return draftMembers;
}

// 1 còn sống, 0 đã mất, null chưa rõ. Khi gửi lên, máy chủ nhận "unknown" là chưa rõ (treePerson.service parseLivingValue).
const livingValue = (member) => (member.is_living === "1" ? 1 : member.is_living === "0" ? 0 : null);

async function createDraftMember(member, index, baseX, generationByTemporaryId, clan, t) {
  const isLiving = member.is_living === "1";
  const shouldCreateAccount = isLiving && Boolean(member.account_email && !passwordPolicyIssue(member.account_password, { email: member.account_email }));
  const memberGeneration = generationByTemporaryId.get(member.temporary_id) || 1;
  const memberX = baseX + (index % 4) * (CARD_WIDTH + 70);
  const memberY = generationY(memberGeneration);
  const noteParts = [
    member.notes,
    member.birth_year && !member.birth_date ? `${t("tree.genealogyAi.birthYearNote")}: ${member.birth_year}` : null,
    !isLiving && member.death_year && !member.death_date ? `${t("tree.genealogyAi.deathYearNote")}: ${member.death_year}` : null,
    t("tree.genealogyAi.aiDraftNote"),
  ].filter(Boolean);

  const createdResponse = await createPersonAPI({
    clan_id: clan?.id,
    display_name: member.full_name,
    gender: aiGenderToPersonGender(member.gender),
    is_living: livingValue(member) ?? "unknown",
    generation: memberGeneration,
    birth_date: member.birth_date || null,
    death_date: isLiving ? null : member.death_date || null,
    phone: member.phone || null,
    email: member.account_email || null,
    account_email: shouldCreateAccount ? member.account_email : null,
    account_password: shouldCreateAccount ? member.account_password : null,
    address: member.address || null,
    note: noteParts.join("\n"),
    ...AUTO_POSITION, // lưới bên dưới chỉ để vẽ tạm; lưu xong cây tự xếp theo quan hệ
  });

  const newPersonId = extractCreatedPersonId(createdResponse);
  if (!newPersonId) throw new Error(t("tree.genealogyAi.errors.createdIdMissing"));
  const newAccountId = Number(
    createdResponse?.account_id ||
      createdResponse?.data?.account_id ||
      createdResponse?.account?.id ||
      createdResponse?.data?.account?.id ||
      0,
  );

  return normalizePerson({
    id: newPersonId,
    account_id: Number.isFinite(newAccountId) && newAccountId > 0 ? newAccountId : null,
    account_email: shouldCreateAccount ? member.account_email : null,
    account_status: shouldCreateAccount ? "active" : null,
    role_id: shouldCreateAccount ? 3 : null,
    display_name: member.full_name,
    gender: aiGenderToPersonGender(member.gender),
    is_living: livingValue(member),
    birth_date: member.birth_date || null,
    death_date: isLiving ? null : member.death_date || null,
    phone: member.phone || null,
    email: member.account_email || null,
    address: member.address || null,
    note: noteParts.join("\n"),
    tree_x: memberX,
    tree_y: memberY,
    generation: memberGeneration,
  });
}

async function createMembers(draftMembers, generationByTemporaryId, people, clan, t) {
  const idMap = new Map();
  const createdPeople = [];
  const baseX = CANVAS_PADDING + Math.max(0, people.length % 8) * 40;

  for (const [index, member] of draftMembers.entries()) {
    const selectedExistingId = Number(member.existing_person_id);
    if (Number.isFinite(selectedExistingId) && selectedExistingId > 0) {
      idMap.set(member.temporary_id, selectedExistingId);
      continue;
    }
    const person = await createDraftMember(member, index, baseX, generationByTemporaryId, clan, t);
    idMap.set(member.temporary_id, person.id);
    createdPeople.push(person);
  }

  return { idMap, createdPeople };
}

async function linkDraftRelations(genealogyAiDraftRelationships, idMap) {
  for (const relation of genealogyAiDraftRelationships) {
    if (relation.type === "spouse") {
      await linkRelationsAPI({
        person_id: idMap.get(relation.from),
        spouse_person_id: idMap.get(relation.to),
      });
    }
  }

  const parentAssignments = new Map();
  for (const relation of genealogyAiDraftRelationships) {
    if (relation.type !== "parent_child") continue;
    const childId = idMap.get(relation.child);
    const parentId = idMap.get(relation.parent);
    const current = parentAssignments.get(childId) || { father_person_id: null, mother_person_id: null };
    if (relation.parent_role === "mother") {
      current.mother_person_id = parentId;
    } else {
      current.father_person_id = parentId;
    }
    parentAssignments.set(childId, current);
  }

  for (const [childId, parents] of parentAssignments.entries()) {
    await linkRelationsAPI({
      person_id: childId,
      father_person_id: parents.father_person_id,
      mother_person_id: parents.mother_person_id,
    });
  }
}

export async function saveGenealogyAiDraft(editor, draft) {
  const { clan, onReload, t, confirm, people, setPeople, canEditAll, setStatus } = editor;
  const {
    setGenealogyAiOpen, setGenealogyAiResult, setGenealogyAiDraftMembers, genealogyAiDraftRelationships,
    setGenealogyAiDraftRelationships, setGenealogyAiError, genealogyAiSaving, setGenealogyAiSaving,
    existingPeopleByAiName,
  } = draft;
  if (!canEditAll || genealogyAiSaving) return;
  const draftMembers = validatedMembers(editor, draft);
  if (!draftMembers) return;

  const existingCount = draftMembers.filter((member) => {
    const selectedExistingId = Number(member.existing_person_id);
    return Number.isFinite(selectedExistingId) && selectedExistingId > 0;
  }).length;
  const createCount = draftMembers.length - existingCount;
  const generationByTemporaryId = computeAiDraftGenerationMap(
    draftMembers,
    genealogyAiDraftRelationships,
    existingPeopleByAiName,
    people,
  );

  const ok = await confirm({ message: t("tree.genealogyAi.confirmSave", { count: draftMembers.length, createCount, existingCount }) });
  if (!ok) return;

  setGenealogyAiSaving(true);
  setGenealogyAiError("");
  setStatus("");

  try {
    const { idMap, createdPeople } = await createMembers(draftMembers, generationByTemporaryId, people, clan, t);
    await linkDraftRelations(genealogyAiDraftRelationships, idMap);

    if (createdPeople.length) {
      setPeople((current) => [...current, ...createdPeople.filter((person) => !current.some((item) => Number(item.id) === Number(person.id)))]);
    }
    setStatus(t("tree.genealogyAi.saveSuccess", { count: createdPeople.length, existingCount }));
    setGenealogyAiOpen(false);
    setGenealogyAiResult(null);
    setGenealogyAiDraftMembers([]);
    setGenealogyAiDraftRelationships([]);
    await onReload?.();
  } catch (error) {
    if (!shouldSuppressInlineRelationError(error)) {
      setGenealogyAiError(friendlyErrorMessage(error, t));
    }
  } finally {
    setGenealogyAiSaving(false);
  }
}
