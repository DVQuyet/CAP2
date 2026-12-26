// Giới hạn canvas khi rasterize ảnh xuất và cách chia ô vẽ. Hàm thuần: phần thử thật trên canvas nằm ở treeExportRaster.js.
// Trình duyệt không cho hỏi giới hạn; vượt giới hạn thì canvas vẽ ra ảnh trống mà không báo lỗi. Vì vậy có nhiều nấc:
// treeExportRaster vẽ thử một điểm ở góc xa nhất, đọc lại không được thì lùi một nấc.
export const CANVAS_LIMIT_STEPS = [
  { side: 65535, area: 160_000_000 }, // Chrome/Edge: cạnh 65535, diện tích 16384² (đo 26/12); chừa bớt vì mỗi điểm ảnh tốn 4 byte.
  { side: 32767, area: 120_000_000 }, // Firefox: cạnh 32767.
  { side: 16384, area: 64_000_000 }, // Điện thoại, máy ít bộ nhớ.
  { side: 8192, area: 16_000_000 }, // Safari iOS đời cũ: diện tích 4096².
];
export const EXPORT_SCALES = [1, 2, 3, 4];
export const DEFAULT_EXPORT_SCALE = 3;
const TILE_SIDE = 4096;

export function normalizeExportScale(value) {
  const n = Number(value);
  return EXPORT_SCALES.includes(n) ? n : DEFAULT_EXPORT_SCALE;
}

// Nấc bắt đầu: điện thoại hoặc máy báo ít bộ nhớ không thử canvas hàng trăm MB (dễ bị đóng tab).
export function startLimitStep({ mobile = false, deviceMemory } = {}) {
  const lowMemory = Number(deviceMemory) > 0 && Number(deviceMemory) <= 4;
  return mobile || lowMemory ? 2 : 0;
}

// Tỉ lệ thực tế để ảnh nằm trong một nấc giới hạn; thu nhỏ dần thay vì lỗi.
export function decideRasterScale({ width, height, scale = DEFAULT_EXPORT_SCALE, limit = CANVAS_LIMIT_STEPS[0] } = {}) {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const requested = normalizeExportScale(scale);
  const raw = Math.min(requested, limit.side / Math.max(w, h), Math.sqrt(limit.area / (w * h)));
  const effective = Math.floor(raw * 1000) / 1000 || raw;
  return {
    requested,
    scale: effective,
    limited: effective < requested,
    pixelWidth: Math.max(1, Math.floor(w * effective)),
    pixelHeight: Math.max(1, Math.floor(h * effective)),
  };
}

// Chia ảnh thành các ô để vẽ mỗi khung hình một ô, giao diện không đứng.
export function rasterTiles(pixelWidth, pixelHeight, side = TILE_SIDE) {
  const tiles = [];
  for (let y = 0; y < pixelHeight; y += side) {
    for (let x = 0; x < pixelWidth; x += side) {
      tiles.push({ x, y, width: Math.min(side, pixelWidth - x), height: Math.min(side, pixelHeight - y) });
    }
  }
  return tiles;
}
