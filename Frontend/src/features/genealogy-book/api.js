// Tải Sổ gia phả dạng PDF từ máy chủ (chữ tiếng Việt đã nhúng font ở Backend).
// Quản lý/admin dùng /api/manager/tree/genealogy-book.pdf, thành viên dùng /api/member/genealogy-book.pdf: máy chủ tự lọc theo quyền xem.
import i18n from "../../i18n/i18n";
import { buildApiUrl } from "../../services/api";
import { buildBookPdfRequest, filenameFromDisposition } from "./bookPdfRequest";

// Trả { blob, filename }; lỗi ném Error có status để trang hiển thị thông báo thân thiện.
export async function downloadGenealogyBookPdf(role, options) {
  const token = localStorage.getItem("auth_token") || localStorage.getItem("token");
  const response = await fetch(buildApiUrl(buildBookPdfRequest(role, options)), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Object.assign(new Error(data.message || i18n.t("apiErrors.genealogyBookPdf")), { status: response.status });
  }
  return { blob: await response.blob(), filename: filenameFromDisposition(response.headers.get("Content-Disposition")) };
}
