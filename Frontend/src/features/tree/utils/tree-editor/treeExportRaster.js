// Phần dùng trình duyệt của xuất ảnh: nhúng font vào SVG và rasterize SVG thành PNG nét.
import { CANVAS_LIMIT_STEPS, decideRasterScale, rasterTiles, startLimitStep } from "../../model/export/canvasLimits.js";
import { PNG_DENSITY_OFFSET, pngDensityChunk } from "../../model/export/exportMath.js";
import { BODY_FONT, TREE_THEME_PALETTES } from "./treeExportTheme.js";

const EMBED_FAMILIES = ["Manrope", "Noto Serif"];
const EMBED_SUBSETS = ["latin", "latin-ext", "vietnamese"];
const MAX_FONT_CSS_BYTES = 6 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 12000;

let fontCssPromise = null;

async function fetchWithTimeout(url, kind) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: "omit" });
    if (!response.ok) throw new Error(`font fetch ${response.status}`);
    return kind === "text" ? await response.text() : await response.arrayBuffer();
  } finally {
    window.clearTimeout(timer);
  }
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

async function buildFontCss() {
  const hrefs = Array.from(document.querySelectorAll('link[rel="stylesheet"][href*="fonts.googleapis.com/css"]'))
    .map((link) => link.href)
    .filter((href) => !/Material\+Symbols/i.test(href));
  const dataByUrl = new Map();
  let total = 0;
  let css = "";
  for (const href of hrefs) {
    let text;
    try {
      text = await fetchWithTimeout(href, "text");
    } catch {
      continue;
    }
    const blocks = text.matchAll(/(?:\/\*\s*([\w-]+)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g);
    for (const [, subset, body] of blocks) {
      const family = /font-family:\s*['"]?([^;'"]+)['"]?/.exec(body)?.[1]?.trim();
      const url = /url\((https:[^)]+)\)/.exec(body)?.[1];
      if (!family || !url || !EMBED_FAMILIES.includes(family)) continue;
      if (subset && !EMBED_SUBSETS.includes(subset)) continue;
      if (/font-style:\s*italic/.test(body)) continue;
      try {
        if (!dataByUrl.has(url)) {
          const buffer = await fetchWithTimeout(url, "buffer");
          total += buffer.byteLength;
          if (total > MAX_FONT_CSS_BYTES) return css;
          dataByUrl.set(url, `data:font/woff2;base64,${toBase64(buffer)}`);
        }
        css += `@font-face{${body.replace(/src:[^;]*;/, `src:url(${dataByUrl.get(url)}) format("woff2");`).replace(/\s+/g, " ")}}\n`;
      } catch {
        // Bỏ qua font lỗi: dùng font hệ thống thay thế.
      }
    }
  }
  return css;
}

// Nhúng font (Vietnamese/Latin) dưới dạng data URL để SVG hiển thị đúng dấu khi mở riêng hoặc rasterize.
export function loadEmbeddedFontCss() {
  if (!fontCssPromise) fontCssPromise = buildFontCss().catch(() => "");
  return fontCssPromise;
}

// Đợi font của trang tải xong để đo chữ chính xác, kể cả khi font chưa từng được dùng.
export async function waitForExportFonts() {
  if (!document.fonts) return;
  const titleFonts = Object.values(TREE_THEME_PALETTES).map((p) => p.titleFont);
  const specs = [BODY_FONT, ...titleFonts].flatMap((family) => [`500 16px ${family}`, `800 16px ${family}`]);
  try {
    await Promise.all(specs.map((spec) => document.fonts.load(spec, "Ạ ắ Đ ữ ề")));
    await document.fonts.ready;
  } catch {
    // Không chặn xuất ảnh nếu font lỗi.
  }
}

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

function encodeInWorker(canvas) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL("./pngEncoder.worker.js", import.meta.url), { type: "module" });
    const finish = (blob) => {
      worker.terminate();
      resolve(blob);
    };
    worker.onmessage = ({ data }) => finish(data);
    worker.onerror = () => finish(null);
    const bitmap = canvas.transferToImageBitmap();
    worker.postMessage(bitmap, [bitmap]);
  });
}

// Trả null khi không nén được (thường do thiếu bộ nhớ).
function encodePng(canvas) {
  if (canvas.transferToImageBitmap) return encodeInWorker(canvas).catch(() => null);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

async function drawSvg(svg, { canvas, ctx }, onTile) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = await loadImage(url);
    const tiles = rasterTiles(canvas.width, canvas.height);
    for (let index = 0; index < tiles.length; index += 1) {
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
export async function rasterizeToPng(makeSvg, page, scale, { onTile, dpiBase } = {}) {
  for (let step = deviceLimitStep(); step < CANVAS_LIMIT_STEPS.length; step += 1) {
    const info = decideRasterScale({ width: page.width, height: page.height, scale, limit: CANVAS_LIMIT_STEPS[step] });
    const target = usableCanvas(info);
    if (!target) continue;
    await drawSvg(makeSvg({ width: info.pixelWidth, height: info.pixelHeight }), target, onTile);
    const blob = await encodePng(target.canvas);
    // Trả bộ nhớ ngay, không chờ dọn rác (Safari giới hạn tổng bộ nhớ canvas).
    target.canvas.width = 0;
    if (blob) return { info, blob: dpiBase ? withDensity(blob, dpiBase * info.scale) : blob };
  }
  throw exportError("tooLarge");
}

const withDensity = (blob, dpi) => new Blob([blob.slice(0, PNG_DENSITY_OFFSET), pngDensityChunk(dpi), blob.slice(PNG_DENSITY_OFFSET)], { type: "image/png" });
