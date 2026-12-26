// Hàm thuần dựng chuỗi "Bạn → cha (Trần Văn A) → ông nội (Trần Văn B)" từ câu trả lời quan hệ.
// Chỉ sắp xếp lại dữ liệu máy chủ đã tính (relationshipPath, pathPeople, evidence, relationshipLabel, kinshipReason), không tự suy luận quan hệ.

const toId = (value) => {
  const id = Number(value?.id ?? value);
  return Number.isInteger(id) && id > 0 ? id : null;
};
const toText = (value) => String(value ?? "").trim();
const metaOf = (message) => message?.metadata || message || {};

// Ông bà nội/ngoại: hai bước cha/mẹ liên tiếp chỉ có đúng một cách gọi, nên đứng giữa đường vẫn gọi được tên.
const GRANDPARENT_KEYS = {
  "father,father": "aiChat.kinPaternalGrandfather",
  "father,mother": "aiChat.kinPaternalGrandmother",
  "mother,father": "aiChat.kinMaternalGrandfather",
  "mother,mother": "aiChat.kinMaternalGrandmother",
};

// Người trên đường theo đúng thứ tự: máy chủ gửi pathPeople đủ [{ id, name }] (người bị ẩn thì id rỗng).
// Tin trong lịch sử lưu trước khi có pathPeople thì ghép tên từ các trường cũ.
function peopleOnPath(meta, length) {
  if (Array.isArray(meta.pathPeople) && meta.pathPeople.length === length) {
    return meta.pathPeople.map((person) => ({ id: toId(person), name: toText(person?.name) }));
  }
  const nodes = Array.isArray(meta.pathNodes) ? meta.pathNodes.map(toId) : [];
  const ids = nodes.length === length ? nodes : Array.from({ length }, (_, index) => toId(index === 0 ? meta.sourcePerson : index === length - 1 ? meta.targetPerson : null));
  const names = namesFromOldFields(meta);
  const steps = meta.evidence?.steps || [];
  return ids.map((id, index) => {
    const step = index ? steps[index - 1] : null;
    return step?.restricted ? { id: null, name: toText(step.toName) } : { id, name: names.get(id) || "" };
  });
}

function namesFromOldFields(meta) {
  const names = new Map();
  const add = (id, name) => {
    if (toId(id) && toText(name) && !names.has(toId(id))) names.set(toId(id), toText(name));
  };
  [meta.sourcePerson, meta.targetPerson, ...(meta.people || [])]
    .forEach((person) => add(person?.id, person?.name));
  (meta.evidence?.steps || []).forEach((step) => {
    if (!step?.restricted) add(step?.toPersonId, step?.toName);
  });
  return names;
}

// Nhãn từng bước tính từ người đầu đường: bước 1 là "cha", bước cuối là quan hệ máy chủ kết luận,
// bước giữa là "em trai của ông nội" hoặc "con trai của <tên người liền trước>".
function buildStepLabels({ edges, edgeLabels, names, finalLabel, t }) {
  const labels = [];
  edges.forEach((edge, index) => {
    const label = edgeLabels[index];
    const previousSimple = labels[index - 1]?.simple;
    const grandparentKey = index === 1 ? GRANDPARENT_KEYS[`${edges[0]},${edge}`] : null;
    if (index === edges.length - 1 && finalLabel) labels.push({ text: finalLabel });
    else if (index === 0) labels.push({ text: label, simple: true });
    else if (grandparentKey) labels.push({ text: t(grandparentKey), simple: true });
    else {
      const of = (!previousSimple && names[index]) || labels[index - 1]?.text || names[index];
      labels.push({ text: label && of ? t("aiChat.stepOf", { relation: label, of }) : label });
    }
  });
  return labels.map((item) => item.text || "");
}

// Trả { label, reason, items: [{ key, id, name, relation, isViewer }] } hoặc null khi câu trả lời không có một đường duy nhất.
// reason: câu ngắn vì sao gọi như vậy, "" khi máy chủ không gửi. name rỗng (tin cũ thiếu tên): giao diện chỉ hiện quan hệ.
export function buildRelationPath(message, { currentMemberId = null, t }) {
  const meta = metaOf(message);
  const edges = Array.isArray(meta.relationshipPath) ? meta.relationshipPath : [];
  if (!edges.length) return null;

  const people = peopleOnPath(meta, edges.length + 1);
  const names = people.map((person) => person.name);
  const steps = meta.evidence?.steps || [];
  const me = toId(currentMemberId);
  const edgeLabels = edges.map((_, index) => toText(steps[index]?.edgeLabel || meta.pathVisualizer?.edges?.[index]?.label));
  const finalLabel = toText(meta.relationshipLabel || meta.relationshipKey);
  const relations = buildStepLabels({ edges, edgeLabels, names, finalLabel, t });

  const items = people.map(({ id }, index) => {
    // Không có người đầu đường trong dữ liệu thì câu hỏi tính từ chính người hỏi.
    const isViewer = id ? id === me || (index === 0 && !names[0]) : index === 0 && !names[0];
    return {
      key: `${index}-${id || "x"}`,
      id,
      name: isViewer ? t("aiChat.you") : names[index],
      relation: index ? relations[index - 1] : "",
      isViewer,
    };
  });
  if (items.some((item) => !item.name && !item.relation)) return null;
  return { label: finalLabel, reason: toText(meta.kinshipReason), items };
}

const MAX_MENTIONED = 12;

// Người được nhắc trong câu trả lời không có đường quan hệ (vd. "cha mẹ của bạn là: A, B"): chỉ hiện khi có từ 2 người.
export function getMentionedPeople(message) {
  const meta = metaOf(message);
  if (meta.needsClarification || meta.relationshipPath?.length || !Array.isArray(meta.people)) return [];
  const seen = new Set();
  const people = meta.people
    .map((person) => ({ id: toId(person), name: toText(person?.name) }))
    .filter(({ id, name }) => id && name && !seen.has(id) && seen.add(id));
  return people.length >= 2 && people.length <= MAX_MENTIONED ? people : [];
}
