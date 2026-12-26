// Câu hỏi gợi ý ở ô "Trợ lý AI" của trang chính. Dùng lại câu mẫu của trợ lý nổi (aiChat.*) để hai nơi không lệch nhau.
// Trợ lý chỉ hiểu chắc câu tiếng Việt: giao diện tiếng Anh hiện câu tiếng Anh (text) nhưng gửi đi câu tiếng Việt (ask).
export const ASSISTANT_PROMPT_KEYS = ["askMyParents", "askPeopleCount", "askUpcomingAnniversary"];

export function buildAssistantPrompts(t) {
  if (typeof t !== "function") return [];
  return ASSISTANT_PROMPT_KEYS.map((key) => ({
    id: key,
    text: t(`aiChat.${key}`),
    ask: t(`aiChat.${key}`, { lng: "vi" }),
  }));
}
