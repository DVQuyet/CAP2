// Phần thuần nhỏ của xuất ảnh cây: khung bao, tên file, ngày theo giờ Việt Nam, mật độ điểm ảnh PNG.
const VIETNAM_OFFSET_MS = 7 * 3600 * 1000;

export function pathNumbers(pathText) {
  return String(pathText || "").match(/-?\d+(?:\.\d+)?/g)?.map(Number).filter(Number.isFinite) || [];
}

// Khung bao tất cả thẻ (boxes: {x,y,width,height}) và điểm của các đường nối, cộng lề.
export function computeContentBounds(boxes = [], pathTexts = [], padding = 0) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const cover = (x, y) => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  };
  boxes.forEach((box) => {
    if (![box?.x, box?.y, box?.width, box?.height].every(Number.isFinite)) return;
    cover(box.x, box.y);
    cover(box.x + box.width, box.y + box.height);
  });
  pathTexts.forEach((d) => {
    const numbers = pathNumbers(d);
    for (let index = 0; index + 1 < numbers.length; index += 2) cover(numbers[index], numbers[index + 1]);
  });
  if (minX === Infinity) return { x: 0, y: 0, width: 1200, height: 800 };
  const x = Math.floor(minX - padding);
  const y = Math.floor(minY - padding);
  return { x, y, width: Math.max(1, Math.ceil(maxX + padding) - x), height: Math.max(1, Math.ceil(maxY + padding) - y) };
}

export function exportSlug(value, fallback = "gia-pha") {
  const normalized = String(value || fallback)
    .trim()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return normalized || fallback;
}

// Ngày giờ Việt Nam (UTC+7, không đổi mùa) dù máy đặt múi giờ khác.
export function vietnamDateTime(date = new Date()) {
  const [day, time] = new Date(date.getTime() + VIETNAM_OFFSET_MS).toISOString().split("T");
  const [year, month, dayOfMonth] = day.split("-");
  return { compact: `${year}${month}${dayOfMonth}-${time.slice(0, 5).replace(":", "")}`, display: `${dayOfMonth}/${month}/${year}` };
}

// gia-pha-<dòng họ>[-<nhánh, khổ giấy>]-<ngày>-<giờ>.<đuôi>
export function exportFileName(familyName, extension = "png", { date = new Date(), parts = [] } = {}) {
  const extra = parts.filter(Boolean).map((part) => `-${exportSlug(part)}`).join("");
  return `gia-pha-${exportSlug(familyName)}${extra}-${vietnamDateTime(date).compact}.${String(extension || "png").replace(/^\./, "")}`;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  bytes.forEach((byte) => {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  });
  return (crc ^ 0xffffffff) >>> 0;
}

// Vị trí chèn khối pHYs: ngay sau khối IHDR (8 byte chữ ký + 25 byte IHDR).
export const PNG_DENSITY_OFFSET = 33;

// Khối pHYs của PNG: máy in và phần mềm ảnh biết khổ thật (A4, A3…) thay vì đoán 72/96 dpi.
export function pngDensityChunk(dpi) {
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  const perMetre = Math.round(dpi / 0.0254);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4);
  view.setUint32(8, perMetre);
  view.setUint32(12, perMetre);
  chunk[16] = 1;
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  return chunk;
}
