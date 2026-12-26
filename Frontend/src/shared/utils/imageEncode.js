// Thu nhỏ và nén ảnh. Dùng chung cho worker (OffscreenCanvas) và luồng chính (canvas thường); env lo phần khác nhau:
// env.decode(file) -> { image, width, height, close }, env.canvas(width, height), env.toBlob(canvas, type, quality).
import { encodeSteps, fitWithin, needsEncoding, readImageHeader } from "./imagePlan.js";

const HEADER_BYTES = 256 * 1024;

function draw(env, source, size, whiteBackground) {
  const canvas = env.canvas(size.width, size.height);
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  if (whiteBackground) {
    context.fillStyle = "white";
    context.fillRect(0, 0, size.width, size.height);
  }
  context.drawImage(source.image, 0, 0, size.width, size.height);
  return { canvas, context };
}

function hasTransparency(context, { width, height }) {
  const { data } = context.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
  return false;
}

async function smallestBlob(env, source, preset, transparent) {
  const { width, height } = source;
  let best = null;
  let drawn = null;
  let webp = true;
  for (const step of encodeSteps(transparent)) {
    if (step.type === "image/webp" && !webp) continue;
    if (drawn?.scale !== step.scale) {
      drawn = { scale: step.scale, ...draw(env, source, fitWithin(width, height, preset.maxSide, step.scale), !transparent) };
    }
    const blob = await env.toBlob(drawn.canvas, step.type, step.quality);
    if (!blob) continue;
    if (blob.type !== step.type) { webp = false; continue; } // trình duyệt không hỗ trợ thì canvas lặng lẽ trả PNG
    if (!best || blob.size < best.size) best = blob;
    if (best.size <= preset.targetBytes) break;
  }
  if (!best) throw new Error("IMAGE_ENCODE_FAILED");
  return best;
}

// Trả Blob mới, hoặc chính file khi không cần nén (ảnh nhỏ, ảnh động). Ảnh không đọc được thì ném lỗi.
export async function encodeImage(file, preset, env) {
  // Tệp đủ nhẹ để gửi nguyên bản thì đọc hết, vì thông tin kèm theo có thể nằm cuối tệp.
  const readable = file.size <= preset.targetBytes ? file : file.slice(0, HEADER_BYTES);
  const header = readImageHeader(new Uint8Array(await readable.arrayBuffer()));
  if (header.animated) return file;
  const source = await env.decode(file);
  try {
    if (!needsEncoding(header, { width: source.width, height: source.height, size: file.size }, preset)) return file;
    const size = fitWithin(source.width, source.height, preset.maxSide);
    const transparent = header.type !== "image/jpeg" && hasTransparency(draw(env, source, size, false).context, size);
    const blob = await smallestBlob(env, source, preset, transparent);
    const originalIsFine = header.type && !header.metadata && file.size <= preset.targetBytes;
    return originalIsFine && blob.size >= file.size ? file : blob;
  } finally {
    source.close?.();
  }
}

// imageOrientation "from-image": xoay theo EXIF. Trình duyệt cũ không nhận tùy chọn thì ném lỗi, nơi gọi dùng <img>.
export async function decodeBitmap(file) {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  return { image, width: image.width, height: image.height, close: () => image.close() };
}
