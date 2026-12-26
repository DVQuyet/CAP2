import { buildFamilyIndexes, getAncestorIds, getDescendantIds } from "../utils/treeFilter.js";
import { asArray, toInt } from "./geometry.js";
import { createLineageLookup } from "./lineageLookup.js";

// Hai danh sách chỉ khác vị trí thẻ (vừa kéo xong): quan hệ, đời, trực hệ không đổi nên không phải tính lại.
export function sameLineage(before, after) {
  return before === after || (before.length === after.length
    && before.every((person, index) => person.id === after[index].id && person.generation === after[index].generation));
}

export function relatedPersonIds(people, families, childRows, pathHighlight, selectedId, selectedType, selectedCoupleNode) {
  // Đang tô sáng đường quan hệ và chưa chọn gì: chỉ giữ người trên đường đi, mờ phần còn lại.
  if (pathHighlight && selectedId == null && !selectedCoupleNode) return pathHighlight.nodeIds;
  const id = Number(selectedId);
  if (selectedType === "couple" && selectedCoupleNode) {
    const ids = new Set(selectedCoupleNode.personIds.map(Number));
    selectedCoupleNode.children.forEach((child) => ids.add(Number(child.id)));
    return ids;
  }
  if (!Number.isFinite(id) || id <= 0) return new Set();
  const indexes = buildFamilyIndexes(people, families, childRows);
  const ids = new Set([id]);
  getAncestorIds(id, indexes).forEach((ancestorId) => ids.add(Number(ancestorId)));
  getDescendantIds(id, indexes).forEach((descendantId) => ids.add(Number(descendantId)));
  Array.from(ids).forEach((personId) => {
    const spouses = indexes.spousesByPersonId.get(Number(personId)) || new Set();
    spouses.forEach((spouseId) => ids.add(Number(spouseId)));
  });
  return ids;
}

export function countChildren(families, childRows) {
  const counts = new Map();
  const familyById = new Map(asArray(families).map((family) => [Number(family.id), family]));
  asArray(childRows).forEach((row) => {
    const family = familyById.get(Number(row.family_id));
    if (!family) return;
    [family.father_id, family.mother_id].filter(Boolean).forEach((parentId) => {
      counts.set(Number(parentId), (counts.get(Number(parentId)) || 0) + 1);
    });
  });
  return counts;
}

export function directLineageIds(people, families, childRows) {
  const peopleById = new Map(people.map((person) => [Number(person.id), person]));
  const familyById = new Map(asArray(families).map((family) => [Number(family.id), family]));
  const result = new Set();

  asArray(childRows).forEach((row) => {
    const child = peopleById.get(Number(row.person_id));
    const family = familyById.get(Number(row.family_id));
    if (!child || !family) return;

    const childGeneration = toInt(child.generation, 1);
    const hasUpperParent = [family.father_id, family.mother_id].some((parentId) => {
      const parent = peopleById.get(Number(parentId));
      return parent && toInt(parent.generation, 1) < childGeneration;
    });
    if (hasUpperParent) result.add(Number(child.id));
  });

  return result;
}

export function lineageControls(people, families, childRows) {
  return createLineageLookup(buildFamilyIndexes(people, families, childRows));
}

export function bloodLineIds(families, directLineagePersonIds, founderIds) {
  const result = new Set(directLineagePersonIds);
  const wivesOfFounders = new Set();
  asArray(families).forEach((family) => {
    const motherId = Number(family.mother_id);
    if (!Number.isNaN(motherId) && founderIds.has(Number(family.father_id))) wivesOfFounders.add(motherId);
  });
  founderIds.forEach((id) => {
    if (!wivesOfFounders.has(Number(id))) result.add(Number(id));
  });
  return result;
}
