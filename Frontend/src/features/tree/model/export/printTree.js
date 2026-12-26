// Cây gia phả dạng lồng nhau cho hai bố cục in gọn (gập theo nhánh, danh sách phả hệ). Hàm thuần.
// Mỗi người có đúng một chỗ chính: người neo kèm vợ/chồng ở cùng một mục (node). Nơi khác nhắc tới họ
// (con nuôi ở nhà cha mẹ đẻ, con gái lấy chồng trong họ…) là mục tham chiếu (ref).
import { asArray } from "../geometry.js";
import { normalizePerson, personSort, sortChildrenForFamily, steadySort } from "../personOrder.js";
import { buildUnionModel, isAdoptiveChildType, isEndedUnion, isStepChildType } from "../unions.js";

const lineVariant = (childType) => (isAdoptiveChildType(childType) ? "adoptive" : isStepChildType(childType) ? "step" : null);

// Vợ/chồng theo thứ tự hôn nhân của người neo, rồi tới vợ/chồng của những người đó.
function spouseEntries(model, cluster) {
  const entries = [];
  const seen = new Set([cluster.anchorId]);
  const queue = [cluster.anchorId];
  while (queue.length) {
    const ofId = queue.shift();
    const unions = asArray(model.unionsByPerson.get(ofId)).filter((family) => family.father_id && family.mother_id);
    unions.forEach((family, index) => {
      const id = family.father_id === ofId ? family.mother_id : family.father_id;
      if (seen.has(id)) return;
      seen.add(id);
      queue.push(id);
      entries.push({
        person: model.peopleById.get(id),
        rank: unions.length > 1 ? index + 1 : null,
        ended: isEndedUnion(family),
        concubine: family.union_type === "concubine",
        // Chồng/vợ khác của người vợ/chồng: phải ghi rõ là của ai.
        of: ofId === cluster.anchorId ? null : model.peopleById.get(ofId),
      });
    });
  }
  return entries;
}

function familyParents(model, family, anchorId) {
  const parents = [family.father_id, family.mother_id].filter(Boolean);
  return { withAnchor: parents.includes(anchorId), others: parents.filter((id) => id !== anchorId).map((id) => model.peopleById.get(id)) };
}

// { roots: [node] }. node: { id, person, childType, variant, spouses, groups }; groups: [{ withAnchor, others, items }],
// items: node hoặc { ref: true, person, childType, variant }. named: phải ghi con của cuộc hôn nhân nào.
export function buildPrintTree({ people = [], families = [], childRows = [] }) {
  const model = buildUnionModel(asArray(people).map(normalizePerson), families, childRows);
  const visited = new Set();

  const nodeOf = (cluster, childType = null) => {
    visited.add(cluster.id);
    const spouses = spouseEntries(model, cluster);
    const order = new Map([cluster.anchorId, ...spouses.map(({ person }) => person.id)]
      .flatMap((id) => asArray(model.unionsByPerson.get(id)).map((family) => family.id))
      .map((id, index, all) => [id, all.indexOf(id)]));
    const groups = [...cluster.familyIds].sort((a, b) => order.get(a) - order.get(b)).map((familyId) => {
      const links = asArray(model.linksByFamily.get(familyId)).map((link) => ({ ...link, person: model.peopleById.get(link.personId) }));
      const items = sortChildrenForFamily(links)
        // Dữ liệu sai: con trùng với chính cha mẹ trong mục này thì bỏ, không vẽ vòng.
        .filter((link) => !cluster.memberIds.includes(link.personId))
        .map((link) => {
          const child = model.clusterByPersonId.get(link.personId);
          if (model.isHomeLink(familyId, link.personId) && !visited.has(child.id)) return nodeOf(child, link.childType);
          return { ref: true, person: link.person, childType: link.childType, variant: lineVariant(link.childType) };
        });
      return { ...familyParents(model, model.familiesById.get(familyId), cluster.anchorId), items };
    }).filter((group) => group.items.length);
    return {
      id: cluster.anchorId, person: model.peopleById.get(cluster.anchorId), childType, variant: lineVariant(childType),
      spouses, groups, named: groups.length > 1 || (groups.length > 0 && spouses.length > 1),
    };
  };

  const topGeneration = (cluster) => Math.min(...cluster.memberIds.map((id) => model.peopleById.get(id).generation));
  const ordered = steadySort(model.clusters, (a, b) => topGeneration(a) - topGeneration(b)
    || personSort(model.peopleById.get(a.anchorId), model.peopleById.get(b.anchorId)), (cluster) => cluster.anchorId);
  const roots = [];
  const place = (cluster) => { if (!visited.has(cluster.id)) roots.push(nodeOf(cluster)); };
  ordered.filter((cluster) => !cluster.homeFamilyId).forEach(place);
  // Còn lại là dữ liệu vòng (cha là con của con mình…): bắt đầu từ đời nhỏ nhất.
  ordered.forEach(place);
  return { roots };
}

export const childNodes = (node) => node.groups.flatMap((group) => group.items);

// Duyệt mọi mục theo thứ tự đọc: trên xuống, con trưởng trước.
export function walkPrintTree(roots, visit, depth = 0) {
  roots.forEach((node) => {
    visit(node, depth);
    if (!node.ref) walkPrintTree(childNodes(node), visit, depth + 1);
  });
}
