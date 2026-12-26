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

// Nhãn của lựa chọn khi gửi đi, dùng cho cả tin nhắn của người dùng và việc đánh dấu lựa chọn đã bấm.
export function getChoiceLabel(candidate, t) {
  return candidate?.label || candidate?.description || `${candidate?.name}${candidate?.generation ? t("aiChat.generationParen", { n: candidate.generation }) : ""}`;
}
