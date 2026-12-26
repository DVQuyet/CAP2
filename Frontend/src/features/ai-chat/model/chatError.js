// Câu báo lỗi thân thiện khi hỏi trợ lý: mất mạng, hỏi quá nhanh (429), máy chủ lỗi. Không lộ chuỗi kỹ thuật.
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError.js";
import { isNetworkError } from "./chatUx.js";

export function describeChatError(error, { isOnline = true, t }) {
  if (isNetworkError(error, isOnline)) return { kind: "offline", text: t("aiChat.offlineErrorMessage") };
  return { kind: Number(error?.status) === 429 ? "limited" : "server", text: friendlyErrorMessage(error, t) };
}
