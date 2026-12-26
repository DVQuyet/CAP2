import { asArray, personSort, steadySort, toInt } from "./treePersonUtils.js";
import { findParentFamilyForChild, getFamiliesForPerson, hasDifferentSpouse, spouseIdsForPerson } from "./treeRelations.js";

export const relationLabels = {
  spouse: "tree.relations.spouse",
  child: "tree.relations.child",
  father: "tree.relations.father",
  mother: "tree.relations.mother",
};

export function relationCandidates(relation, selectedPerson, people, linkedIds = new Set(), families = []) {
  const selectedGeneration = toInt(selectedPerson?.generation, 1) || 1;
  const selectedId = Number(selectedPerson?.id);
  const candidates = asArray(people)
    .filter((person) => Number(person.id) !== selectedId)
    .filter((person) => {
      const personId = Number(person.id);
      if (linkedIds.has(personId)) return true;
      if (relation === "father") return Number(person.gender) !== 2;
      if (relation === "mother") return Number(person.gender) !== 1;
      if (relation === "spouse") {
        // Khác đời, đang có vợ/chồng... không bị loại ở đây: máy chủ kiểm tra theo luật và dữ liệu lịch sử
        // (ví dụ vợ lẽ trong gia phả xưa) rồi yêu cầu xác nhận khi cần.
        return !selectedPerson?.gender || !person.gender || Number(person.gender) !== Number(selectedPerson.gender);
      }
      return true;
    });
  // steadySort: phép so có thể không bắc cầu khi thiếu ngày sinh, sort thường cho thứ tự tùy trình duyệt.
  return steadySort(candidates, (a, b) => {
      const linkedDiff = Number(linkedIds.has(Number(b.id))) - Number(linkedIds.has(Number(a.id)));
      if (linkedDiff) return linkedDiff;
      if (relation === "spouse") {
        const genDiff = Math.abs(toInt(a.generation, 1) - selectedGeneration) - Math.abs(toInt(b.generation, 1) - selectedGeneration);
        if (genDiff) return genDiff;
        const busyDiff = Number(hasDifferentSpouse(Number(a.id), selectedId, families, people))
          - Number(hasDifferentSpouse(Number(b.id), selectedId, families, people));
        if (busyDiff) return busyDiff;
      }
      if (relation === "father" || relation === "mother") {
        const genDiff = Math.abs(toInt(a.generation, 1) - Math.max(1, selectedGeneration - 1)) -
          Math.abs(toInt(b.generation, 1) - Math.max(1, selectedGeneration - 1));
        if (genDiff) return genDiff;
      }
      if (relation === "child") {
        const genDiff = Math.abs(toInt(a.generation, 1) - (selectedGeneration + 1)) -
          Math.abs(toInt(b.generation, 1) - (selectedGeneration + 1));
        if (genDiff) return genDiff;
      }
      return personSort(a, b);
  });
}

export function relationLinkedIds(relation, selectedPerson, families, childRows) {
  if (!selectedPerson) return new Set();
  const selectedId = Number(selectedPerson.id);

  if (relation === "father" || relation === "mother") {
    const family = findParentFamilyForChild(selectedId, families, childRows);
    const id = relation === "father" ? Number(family?.father_id) : Number(family?.mother_id);
    return Number.isFinite(id) && id > 0 ? new Set([id]) : new Set();
  }

  if (relation === "spouse") {
    return new Set(spouseIdsForPerson(selectedId, families));
  }

  if (relation === "child") {
    const familyIds = new Set(getFamiliesForPerson(selectedId, families).map((family) => Number(family.id)));
    if (!familyIds.size) return new Set();
    return new Set(
      asArray(childRows)
        .filter((row) => familyIds.has(Number(row.family_id)))
        .map((row) => Number(row.person_id))
        .filter((id) => Number.isFinite(id) && id > 0),
    );
  }

  return new Set();
}
