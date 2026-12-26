// Cầu nối để trang bất kỳ mở trợ lý nổi mà không import feature ai-chat:
// trang phát sự kiện trên window, AIChatGateway lắng nghe rồi mở cửa sổ và gửi câu hỏi kèm theo (nếu có).
export const ASSISTANT_OPEN_EVENT = "giapha:assistant-open";
export const MAX_ASSISTANT_QUESTION_LENGTH = 500;

const defaultTarget = () => (typeof window === "undefined" ? null : window);

export function normalizeAssistantQuestion(value) {
  if (typeof value !== "string") return "";
  return value.normalize("NFC").trim().slice(0, MAX_ASSISTANT_QUESTION_LENGTH);
}

// Trả về true khi đã phát được sự kiện (không có window, ví dụ lúc test, thì trả false).
export function requestAssistantOpen(question = "", target = defaultTarget()) {
  if (!target?.dispatchEvent || typeof CustomEvent !== "function") return false;
  target.dispatchEvent(new CustomEvent(ASSISTANT_OPEN_EVENT, { detail: { question: normalizeAssistantQuestion(question) } }));
  return true;
}

// Đăng ký nghe yêu cầu mở trợ lý; handler nhận câu hỏi đã chuẩn hóa ("" = chỉ mở). Trả về hàm hủy đăng ký.
export function subscribeAssistantOpen(handler, target = defaultTarget()) {
  if (!target?.addEventListener) return () => {};
  const listener = (event) => handler(normalizeAssistantQuestion(event?.detail?.question));
  target.addEventListener(ASSISTANT_OPEN_EVENT, listener);
  return () => target.removeEventListener(ASSISTANT_OPEN_EVENT, listener);
}
