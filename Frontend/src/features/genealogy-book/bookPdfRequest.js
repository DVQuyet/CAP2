// Phần thuần (không fetch) của việc tải PDF sổ gia phả, để kiểm thử.
// đường dẫn + tham số theo bộ lọc hiện tại của trang.
export function buildBookPdfRequest(role, { rootId = "", livingOnly = false, generationFrom = null, generationTo = null, lang = "vi" } = {}) {
  const params = new URLSearchParams();
  if (rootId) params.set("root_id", String(rootId));
  if (livingOnly) params.set("living_only", "1");
  if (generationFrom) params.set("generation_from", String(generationFrom));
  if (generationTo) params.set("generation_to", String(generationTo));
  params.set("lang", lang === "en" ? "en" : "vi");
  const path = role === "manager" ? "/api/manager/tree/genealogy-book.pdf" : "/api/member/genealogy-book.pdf";
  return `${path}?${params.toString()}`;
}

// Tên file từ Content-Disposition (filename*=UTF-8''...), mặc định so-gia-pha.pdf.
export function filenameFromDisposition(disposition, fallback = "so-gia-pha.pdf") {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition || "");
  if (!encoded) return fallback;
  try {
    return decodeURIComponent(encoded[1]) || fallback;
  } catch {
    return fallback;
  }
}
