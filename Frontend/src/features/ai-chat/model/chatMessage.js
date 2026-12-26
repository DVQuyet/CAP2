// Hàm thuần đọc tin nhắn trợ lý để vẽ giao diện chat (không gọi API, không dùng React).

// Nội dung chữ của một tin (tin mới: content; lịch sử cũ: message; phản hồi thô: answer).
export function getMessageText(message) {
  const value = message?.content ?? message?.message ?? message?.answer ?? "";
  return typeof value === "string" ? value : String(value);
}

function firstNonEmptyList(...lists) {
  return lists.find((list) => Array.isArray(list) && list.length) || [];
}

// Lựa chọn khi trợ lý hỏi lại (trùng tên, từ mơ hồ). Nhận cả dạng cũ `candidates`
// ({ id, name, generation, description }) và dạng chung của L10 `clarification.options` ({ id, label, hint }).
// showGeneration: chỉ dạng cũ không có mô tả mới hiện "Đời n" / "Chưa rõ đời" (như trước K6).
export function getClarificationOptions(message) {
  const raw = firstNonEmptyList(
    message?.candidates,
    message?.metadata?.candidates,
    message?.metadata?.clarification?.options,
  );
  return raw
    .filter((item) => item && item.id !== undefined && item.id !== null)
    .map((item) => {
      const label = String(item.label || item.description || item.name || "").trim();
      const hint = item.hint ? String(item.hint).trim() : "";
      const generation = Number(item.generation) > 0 ? Number(item.generation) : null;
      return {
        id: item.id,
        label,
        hint: hint || null,
        generation,
        showGeneration: !hint && !item.label && !item.description,
        raw: item,
      };
    })
    .filter((item) => item.label);
}

const MAX_CHOICES = 8;

// "Trần Văn là ai?" khớp nhiều người nhưng máy chủ trả danh sách thay vì hỏi lại: cho chọn một người để hỏi tiếp bằng tên đầy đủ.
// Chỉ khi các tên khác nhau, vì hỏi lại bằng tên trùng thì vẫn không rõ là ai.
export function getPersonChoices(message) {
  const meta = message?.metadata || message || {};
  if (meta.intent !== "person_info" || meta.subjectPerson || meta.resolvedData?.subtype !== "overview") return [];
  const generations = new Map((Array.isArray(meta.resolvedData.data) ? meta.resolvedData.data : []).map((row) => [Number(row?.id), Number(row?.generation) || null]));
  const people = (Array.isArray(meta.people) ? meta.people : []).filter((person) => person?.id && person?.name);
  const names = new Set(people.map((person) => String(person.name).trim().toLowerCase()));
  if (people.length < 2 || people.length > MAX_CHOICES || names.size !== people.length) return [];
  return people.map((person) => ({
    id: person.id,
    label: String(person.name).trim(),
    generation: generations.get(Number(person.id)) || null,
    showGeneration: Boolean(generations.get(Number(person.id))),
    hint: null,
    raw: { id: person.id, askName: String(person.name).trim() },
  }));
}

// Nhãn của lựa chọn khi gửi đi, dùng cho cả tin nhắn của người dùng và việc đánh dấu lựa chọn đã bấm.
export function getChoiceLabel(candidate, t) {
  return candidate?.label || candidate?.description || `${candidate?.name}${candidate?.generation ? t("aiChat.generationParen", { n: candidate.generation }) : ""}`;
}
