// Phần dùng trình duyệt của xuất ảnh: rasterize SVG thành ảnh nét (PNG, hoặc ảnh trang của PDF).
import { CANVAS_LIMIT_STEPS, decideRasterScale, rasterTiles, startLimitStep } from "../../model/export/canvasLimits.js";
import { PNG_DENSITY_OFFSET, pngDensityChunk } from "../../model/export/exportMath.js";
import { PNG_IMAGE, throwIfAborted } from "./treeExportEncoder.js";

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Safari có thể chưa giải mã xong ảnh nhúng trong SVG ở lần vẽ đầu: chờ decode nếu có.
    image.onload = () => (image.decode ? image.decode().then(() => resolve(image), () => resolve(image)) : resolve(image));
    image.onerror = () => reject(exportError("render"));
    image.src = url;
  });
}

// Lỗi có mã để hộp thoại chọn câu dễ hiểu (tree.export.errors.<mã>).
export function exportError(code) {
  return Object.assign(new Error(`tree export: ${code}`), { exportCode: code });
}

// Nhường một khung hình cho giao diện; tab ẩn không có khung hình nên có thêm hẹn giờ.
export function nextFrame() {
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, 80);
    requestAnimationFrame(() => {
      window.clearTimeout(timer);
      window.setTimeout(resolve, 0);
    });
  });
}

function deviceLimitStep() {
  const mobile = navigator.userAgentData?.mobile ?? (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
  return startLimitStep({ mobile, deviceMemory: navigator.deviceMemory });
}

// Tỉ lệ dự kiến trên máy này (cho phần xem trước); lúc xuất thật có thể còn lùi thêm nấc nếu canvas không dùng được.
export const expectedRaster = ({ width, height }, scale) => decideRasterScale({ width, height, scale, limit: CANVAS_LIMIT_STEPS[deviceLimitStep()] });

// Canvas quá giới hạn không ném lỗi mà chỉ vẽ ra ảnh trống: vẽ thử một điểm ở góc xa nhất rồi đọc lại.
function usableCanvas({ pixelWidth, pixelHeight }) {
  // OffscreenCanvas chuyển được sang worker để nén; trình duyệt chưa có thì dùng <canvas>.
  const canvas = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(1, 1) : document.createElement("canvas");
  try {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillRect(pixelWidth - 1, pixelHeight - 1, 1, 1);
    if (ctx.getImageData(pixelWidth - 1, pixelHeight - 1, 1, 1).data[3] === 255) {
      ctx.clearRect(pixelWidth - 1, pixelHeight - 1, 1, 1);
      return { canvas, ctx };
    }
  } catch {
    // Hết bộ nhớ hoặc vượt giới hạn: lùi nấc.
  }
  canvas.width = 0;
  return null;
}

async function drawSvg(svg, { canvas, ctx }, { onTile, signal }) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = await loadImage(url);
    const tiles = rasterTiles(canvas.width, canvas.height);
    for (let index = 0; index < tiles.length; index += 1) {
      throwIfAborted(signal);
      const { x, y, width, height } = tiles[index];
      ctx.drawImage(image, x, y, width, height, x, y, width, height);
      // Trình duyệt hoãn việc vẽ tới lúc đọc canvas; đọc một điểm để mỗi ô vẽ xong trong khung hình của nó, không dồn vào toBlob.
      ctx.getImageData(x, y, 1, 1);
      onTile?.((index + 1) / tiles.length);
      await nextFrame();
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

// makeSvg({ width, height }) trả SVG có cỡ hiển thị đúng bằng số điểm ảnh, nên mọi ô vẽ 1:1 và nét.
// kind: "png" hoặc kiểu ảnh của PDF. paper: tô nền trắng trước, vì ảnh trong PDF không có phần trong suốt.
export async function rasterizeSvg(makeSvg, page, scale, { encoder, kind = PNG_IMAGE, paper = false, onTile, dpiBase, signal }) {
  let step = deviceLimitStep();
  while (step < CANVAS_LIMIT_STEPS.length) {
    const info = decideRasterScale({ width: page.width, height: page.height, scale, limit: CANVAS_LIMIT_STEPS[step] });
    const target = usableCanvas(info);
    if (!target) {
      step += 1;
      continue;
    }
    try {
      if (paper) {
        target.ctx.fillStyle = "white";
        target.ctx.fillRect(0, 0, info.pixelWidth, info.pixelHeight);
      }
      await drawSvg(makeSvg({ width: info.pixelWidth, height: info.pixelHeight }), target, { onTile, signal });
      const encoded = await encoder.encode(target.canvas, kind);
      if (encoded.blob) return { info, kind: encoded.kind, blob: kind === PNG_IMAGE && dpiBase ? withDensity(encoded.blob, dpiBase * info.scale) : encoded.blob };
      // Worker hỏng thì vẽ lại đúng cỡ này (bộ nén đã chuyển sang nén trên trang nên chỉ lặp một lần); thiếu bộ nhớ thì lùi một nấc.
      if (!encoded.redraw) step += 1;
    } finally {
      // Trả bộ nhớ ngay, không chờ dọn rác (Safari giới hạn tổng bộ nhớ canvas).
      target.canvas.width = 0;
    }
  }
  throw exportError("tooLarge");
}

const withDensity = (blob, dpi) => new Blob([blob.slice(0, PNG_DENSITY_OFFSET), pngDensityChunk(dpi), blob.slice(PNG_DENSITY_OFFSET)], { type: "image/png" });
