import { LIVING_STATUS, livingFlag, livingStatus } from "../../../../shared/utils/livingStatus.js";
import { asArray, fullName } from "./treePersonUtils.js";

const AI_RELATION_TYPES = ["parent_child", "spouse"];
export const AI_RELATION_TYPE_OPTIONS = [
  { value: "parent_child", labelKey: "tree.genealogyAi.relationshipOptions.parentChild" },
  { value: "spouse", labelKey: "tree.genealogyAi.relationshipOptions.spouse" },
];

export const aiRelationshipTypeLabel = (type, t) => {
  const option = AI_RELATION_TYPE_OPTIONS.find((item) => item.value === type);
  return option ? t(option.labelKey) : type;
};

const toAiDraftGender = (gender) => {
  if (gender === "male" || Number(gender) === 1) return "male";
  if (gender === "female" || Number(gender) === 2) return "female";
  return "";
};

export const aiGenderToPersonGender = (gender) => {
  if (gender === "male") return 1;
  if (gender === "female") return 2;
  return null;
};

const aiGenderToParentRole = (gender) => {
  if (gender === "female") return "mother";
  return "father";
};

const normalizeAiYear = (value) => {
  const year = Number(value);
  return Number.isFinite(year) && year > 0 ? String(Math.round(year)) : "";
};

const normalizeAiDate = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || "").trim()) ? String(value).trim() : "");

// "1" còn sống, "0" đã mất, "" chưa rõ. AI nói rõ còn sống thì tin câu đó (ngày mất kèm theo bị bỏ);
// không nói mà có ngày/năm mất là đã mất; không có gì thì CHƯA RÕ, không suy ra đã mất.
const normalizeAiLivingStatus = (member = {}) => {
  const flag = livingFlag(member?.is_living ?? member?.living_status ?? member?.life_status ?? member?.status);
  const death = flag === 1 ? "" : normalizeAiDate(member?.death_date) || normalizeAiYear(member?.death_year);
  const status = livingStatus({ is_living: flag, death_date: death });
  if (status === LIVING_STATUS.UNKNOWN) return "";
  return status === LIVING_STATUS.DECEASED ? "0" : "1";
};

export const normalizeAiNameKey = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

export const buildExistingPeopleByName = (people = [], t) => {
  const map = new Map();
  asArray(people).forEach((person) => {
    const key = normalizeAiNameKey(fullName(person, t("tree.card.fallbackName")));
    if (!key) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(person);
  });
  return map;
};

export const existingPersonOptionLabel = (person, t) => {
  const parts = [
    fullName(person, t("tree.card.fallbackName")),
    person?.generation ? t("tree.card.generation", { count: person.generation }) : null,
    person?.birth_date ? person.birth_date : null,
    person?.id ? `ID ${person.id}` : null,
  ].filter(Boolean);
  return parts.join(" - ");
};

const normalizeAiGeneration = (value) => {
  const generation = Number(value);
  return Number.isFinite(generation) && generation > 0 ? Math.max(1, Math.round(generation)) : null;
};

const resolveAiExistingPerson = (member, existingPeopleByAiName, people = []) => {
  const selectedExistingId = Number(member?.existing_person_id);
  if (Number.isFinite(selectedExistingId) && selectedExistingId > 0) {
    return asArray(people).find((person) => Number(person.id) === selectedExistingId) || null;
  }

  return null;
};

export const computeAiDraftGenerationMap = (members = [], relationships = [], existingPeopleByAiName, people = []) => {
  const memberIds = new Set(members.map((member) => member.temporary_id));
  const generations = new Map();
  const locked = new Set();

  members.forEach((member) => {
    const existing = resolveAiExistingPerson(member, existingPeopleByAiName, people);
    const generation = normalizeAiGeneration(existing?.generation);
    if (!generation) return;
    generations.set(member.temporary_id, generation);
    locked.add(member.temporary_id);
  });

  const setGeneration = (temporaryId, nextGeneration) => {
    if (!memberIds.has(temporaryId) || locked.has(temporaryId)) return false;
    const generation = normalizeAiGeneration(nextGeneration);
    if (!generation || generations.get(temporaryId) === generation) return false;
    generations.set(temporaryId, generation);
    return true;
  };

  for (let pass = 0; pass < Math.max(4, members.length + relationships.length); pass += 1) {
    let changed = false;

    for (const relation of relationships) {
      if (relation.type === "spouse") {
        const left = relation.from;
        const right = relation.to;
        if (!memberIds.has(left) || !memberIds.has(right)) continue;

        const leftGeneration = generations.get(left);
        const rightGeneration = generations.get(right);
        if (leftGeneration) changed = setGeneration(right, leftGeneration) || changed;
        else if (rightGeneration) changed = setGeneration(left, rightGeneration) || changed;
        else {
          changed = setGeneration(left, 1) || changed;
          changed = setGeneration(right, 1) || changed;
        }
      }

      if (relation.type === "parent_child") {
        const parent = relation.parent;
        const child = relation.child;
        if (!memberIds.has(parent) || !memberIds.has(child)) continue;

        const parentGeneration = generations.get(parent);
        const childGeneration = generations.get(child);
        if (parentGeneration) changed = setGeneration(child, parentGeneration + 1) || changed;
        else if (childGeneration) changed = setGeneration(parent, Math.max(1, childGeneration - 1)) || changed;
        else {
          changed = setGeneration(parent, 1) || changed;
          changed = setGeneration(child, 2) || changed;
        }
      }
    }

    if (!changed) break;
  }

  members.forEach((member) => {
    if (!generations.has(member.temporary_id)) generations.set(member.temporary_id, 1);
  });

  return generations;
};

export const normalizeAiDraftMembers = (members = []) =>
  asArray(members).map((member, index) => {
    const temporaryId = String(member?.temporary_id || `p${index + 1}`).trim() || `p${index + 1}`;
    const isLiving = normalizeAiLivingStatus(member);
    return {
      temporary_id: temporaryId,
      full_name: String(member?.full_name || "").trim(),
      gender: toAiDraftGender(member?.gender),
      birth_year: normalizeAiYear(member?.birth_year),
      death_year: isLiving === "1" ? "" : normalizeAiYear(member?.death_year),
      birth_date: normalizeAiDate(member?.birth_date),
      death_date: isLiving === "1" ? "" : normalizeAiDate(member?.death_date),
      is_living: isLiving,
      phone: String(member?.phone || "").trim(),
      address: String(member?.address || "").trim(),
      account_email: String(member?.account_email || member?.email || "").trim(),
      account_password: "",
      notes: String(member?.notes || "").trim(),
      confidence: member?.confidence ?? "",
      existing_person_id: "",
    };
  });

export const normalizeAiDraftRelationships = (relationships = [], members = []) => {
  const memberIds = new Set(members.map((member) => member.temporary_id));
  const memberById = new Map(members.map((member) => [member.temporary_id, member]));

  return asArray(relationships).map((relation, index) => {
    const type = AI_RELATION_TYPES.includes(relation?.type) ? relation.type : "parent_child";
    const parent = String(relation?.parent || "").trim();
    const child = String(relation?.child || "").trim();
    const from = String(relation?.from || "").trim();
    const to = String(relation?.to || "").trim();
    const normalized = {
      draft_id: `r${index + 1}`,
      type,
      parent: memberIds.has(parent) ? parent : "",
      child: memberIds.has(child) ? child : "",
      from: memberIds.has(from) ? from : "",
      to: memberIds.has(to) ? to : "",
      parent_role: aiGenderToParentRole(memberById.get(parent)?.gender),
      evidence: String(relation?.evidence || "").trim(),
      confidence: relation?.confidence ?? "",
    };

    if (type !== "parent_child") {
      normalized.from = normalized.from || normalized.parent;
      normalized.to = normalized.to || normalized.child;
    }

    return normalized;
  });
};
