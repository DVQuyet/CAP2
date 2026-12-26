// Câu báo lỗi thân thiện khi hỏi trợ lý: mất mạng, hỏi quá nhanh (429), máy chủ lỗi. Không lộ chuỗi kỹ thuật.
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError.js";
import { isNetworkError } from "./chatUx.js";

// Hỏi quá nhanh: máy chủ cho biết còn phải chờ bao lâu (retryAfterSec) thì nói rõ giây hoặc phút; dưới 1 phút rưỡi nói theo giây.
function waitText(error, t) {
  const seconds = Math.ceil(Number(error?.data?.retryAfterSec) || 0);
  if (Number(error?.status) !== 429 || seconds <= 0) return "";
  return seconds <= 90 ? t("aiChat.limitedRetrySeconds", { seconds }) : t("aiChat.limitedRetryMinutes", { minutes: Math.ceil(seconds / 60) });
}

export function describeChatError(error, { isOnline = true, t }) {
  if (isNetworkError(error, isOnline)) return { kind: "offline", text: t("aiChat.offlineErrorMessage") };
  return { kind: Number(error?.status) === 429 ? "limited" : "server", text: waitText(error, t) || friendlyErrorMessage(error, t) };
}
