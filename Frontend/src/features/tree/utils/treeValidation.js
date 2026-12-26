import { LIVING_STATUS, livingStatus } from "../model/livingStatus.js";

const asArray = (value) => (Array.isArray(value) ? value : []);

const MIN_PARENT_AGE = 16;

const toId = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const isoDateOnly = (value) => {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const text = String(value).trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
};

const addYearsToIsoDate = (value, years) => {
  const text = isoDateOnly(value);
  if (!text) return null;
  const [year, month, day] = text.split("-").map(Number);
  const target = new Date(Date.UTC(year + years, month - 1, day));
  return Number.isNaN(target.getTime()) ? null : target.toISOString().slice(0, 10);
};

const todayIsoDate = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

// Các hàm dưới trả khóa câu lỗi (i18n); dịch ở validateTreeData.
const futureBirthKey = (person) => {
  const birth = isoDateOnly(person?.birth_date);
  if (!birth) return null;
  return birth > todayIsoDate() ? "tree.ageConstraint.futureBirth" : null;
};

const parentChildAgeGapKey = (child, parent) => {
  const childBirth = isoDateOnly(child?.birth_date);
  const parentBirth = isoDateOnly(parent?.birth_date);
  if (!childBirth || !parentBirth) return null;

  if (childBirth === parentBirth) {
    return "tree.ageConstraint.sameBirth";
  }

  if (childBirth < parentBirth) {
    return "tree.ageConstraint.childOlder";
  }

  const minChildBirth = addYearsToIsoDate(parentBirth, MIN_PARENT_AGE);
  if (!minChildBirth || childBirth >= minChildBirth) return null;

  return "tree.ageConstraint.parentTooYoung";
};

function add(errors, personId, message) {
  const id = toId(personId);
  if (!id) return;
  if (!errors.has(id)) errors.set(id, []);
  errors.get(id).push(message);
}

// Người còn sống chưa có tài khoản: việc nên làm, không phải lỗi dữ liệu nên không tính vào số lỗi của cây.
export function peopleWithoutAccount(people = []) {
  return asArray(people).filter((person) => livingStatus(person) === LIVING_STATUS.LIVING && !toId(person.account_id));
}

// Nguồn số lỗi duy nhất của trang cây và hộp "Kiểm tra gia phả": lỗi hồ sơ tính tại chỗ cộng vấn đề máy chủ báo
// (bỏ mục đã xác nhận và mục gợi ý) và người lệch đời. Trả Map<id người, danh sách lỗi>.
export function mergeAuditErrors(errors, audit, generationMessage) {
  const merged = new Map([...errors].map(([id, messages]) => [id, [...messages]]));
  const addOnce = (personId, message) => {
    if (!merged.get(toId(personId))?.includes(message)) add(merged, personId, message);
  };
  asArray(audit?.issues)
    .filter((issue) => !issue.confirmed && issue.severity !== "notice")
    .forEach((issue) => asArray(issue.person_ids).forEach((id) => addOnce(id, issue.message)));
  asArray(audit?.generation_changes).forEach((change) => addOnce(change.person_id, generationMessage(change)));
  return merged;
}

// t: hàm dịch; câu lỗi theo ngôn ngữ lúc gọi (useTreeAudit tính lại khi đổi ngôn ngữ).
export function validateTreeData(people, families, childRows, t) {
  const errors = new Map();
  const report = (personId, key) => add(errors, personId, t(key, { years: MIN_PARENT_AGE }));
  const peopleById = new Map(asArray(people).map((person) => [Number(person.id), person]));
  const familyById = new Map(asArray(families).map((family) => [Number(family.id), family]));

  asArray(people).forEach((person) => {
    const name = person?.display_name || [person?.surname, person?.middle_name, person?.first_name].filter(Boolean).join(" ").trim();
    if (!String(name || "").trim()) report(person.id, "tree.treeIssues.missingName");
    if (![1, 2].includes(Number(person.gender))) report(person.id, "tree.treeIssues.gender");
    const futureBirth = futureBirthKey(person);
    if (futureBirth) report(person.id, futureBirth);
  });

  const childParentPairs = new Set();
  asArray(families).forEach((family) => {
    const father = peopleById.get(Number(family.father_id));
    const mother = peopleById.get(Number(family.mother_id));
    if (father && Number(father.gender) !== 1) report(father.id, "tree.treeIssues.fatherGender");
    if (mother && Number(mother.gender) !== 2) report(mother.id, "tree.treeIssues.motherGender");
  });

  asArray(childRows).forEach((row) => {
    const family = familyById.get(Number(row.family_id));
    const child = peopleById.get(Number(row.person_id));
    if (!family || !child) return;
    [family.father_id, family.mother_id].filter(Boolean).forEach((parentId) => {
      const parent = peopleById.get(Number(parentId));
      const key = `${Number(parentId)}:${Number(child.id)}`;
      if (childParentPairs.has(key)) report(child.id, "tree.treeIssues.duplicateParent");
      childParentPairs.add(key);
      const ageGap = parentChildAgeGapKey(child, parent);
      if (ageGap) report(child.id, ageGap);
    });
  });

  const graph = new Map();
  childParentPairs.forEach((pair) => {
    const [parentId, childId] = pair.split(":").map(Number);
    if (!graph.has(parentId)) graph.set(parentId, []);
    graph.get(parentId).push(childId);
  });
  const visiting = new Set();
  const visited = new Set();
  const dfs = (id, path = []) => {
    if (visiting.has(id)) {
      path.concat(id).forEach((nodeId) => report(nodeId, "tree.treeIssues.cycle"));
      return;
    }
    if (visited.has(id)) return;
    visiting.add(id);
    asArray(graph.get(id)).forEach((nextId) => dfs(nextId, path.concat(id)));
    visiting.delete(id);
    visited.add(id);
  };
  asArray(people).forEach((person) => dfs(Number(person.id)));

  return errors;
}
