// Ảnh đại diện trong ảnh xuất: gom ảnh cần nhúng, tải và thu nhỏ thành data URL, vẽ vào SVG.
// Ảnh nào không tải được thì thẻ dùng chữ cái đầu. Không import gì để test được bằng node.

export const MAX_EXPORT_AVATARS = 800;
const CONCURRENCY = 6;
const IMAGE_TIMEOUT_MS = 8000;
const TOTAL_TIMEOUT_MS = 30000;

// Mỗi người một ảnh, lấy từ đúng các thẻ sẽ vẽ. Thẻ tham chiếu không có ảnh nên bỏ qua.
export function collectAvatarSources(nodes = []) {
  const byId = new Map();
  nodes.forEach((node) => {
    if (!node || node.type === "reference") return;
    const people = node.type === "couple" ? [node.husband, node.wife] : [node.person];
    people.forEach((person) => {
      const id = Number(person?.id);
      if (person?.avatar_url && Number.isFinite(id)) byId.set(id, { id, url: person.avatar_url });
    });
  });
  return [...byId.values()];
}

// Ảnh tròn trên thẻ rộng 46px, xuất tối đa 4x. Cây rất đông ảnh thì thu nhỏ hơn để file không phình.
// zoom: thẻ được phóng to bao nhiêu lần trên giấy; cây ít người phóng to thì cần ảnh lớn hơn để không vỡ nét.
export function avatarPixelSize(count, zoom = 1) {
  if (count > 300) return 96;
  return count > 80 ? 192 : Math.round(Math.min(512, Math.max(192, 192 * zoom)));
}

async function fetchBlob(url, signal) {
  const get = async (cache) => {
    const response = await fetch(url, { signal, credentials: "omit", cache });
    if (!response.ok) throw new Error(`avatar ${response.status}`);
    return response.blob();
  };
  try {
    return await get("default");
  } catch (error) {
    if (signal.aborted) throw error;
    // Bản trong bộ nhớ đệm do thẻ <img> tải trước có thể thiếu header CORS: tải lại.
    return get("reload");
  }
}

// Cắt vuông ở giữa rồi thu nhỏ. Dùng <img> vì createImageBitmap không đọc được ảnh SVG.
async function shrinkToDataUrl(blob, size) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const side = Math.min(image.naturalWidth, image.naturalHeight) || size;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadAvatar(url, size, signal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, IMAGE_TIMEOUT_MS);
  signal.addEventListener("abort", abort);
  try {
    return await shrinkToDataUrl(await fetchBlob(url, controller.signal), size);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

// Trả { avatars: Map(id -> data URL), missing }. Không bao giờ ném lỗi: ảnh lỗi chỉ tính vào missing.
export async function loadExportAvatars(sources = [], { load = loadAvatar, resolveUrl = (url) => url, totalTimeout = TOTAL_TIMEOUT_MS, zoom = 1, signal } = {}) {
  const avatars = new Map();
  const queue = sources.slice(0, MAX_EXPORT_AVATARS);
  const size = avatarPixelSize(queue.length, zoom);
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort);
  const timer = setTimeout(abort, totalTimeout);
  let next = 0;
  const worker = async () => {
    while (next < queue.length && !controller.signal.aborted) {
      const { id, url } = queue[next];
      next += 1;
      try {
        avatars.set(id, await load(resolveUrl(url), size, controller.signal));
      } catch {
        // Giữ chữ cái đầu cho người này.
      }
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
  return { avatars, missing: sources.length - avatars.size };
}

export const AVATAR_GRAY_FILTER = '<filter id="gray"><feColorMatrix type="saturate" values="0"/></filter>';

// Ảnh cắt tròn tại (cx, cy). Người đã mất: ảnh xám nhẹ như trên màn hình.
export function avatarSvg({ href, cx, cy, radius, clipId, deceased }) {
  const side = radius * 2;
  const faded = deceased ? ' filter="url(#gray)" opacity="0.85"' : "";
  return `<clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="${radius}"/></clipPath>`
    + `<image xlink:href="${href}" x="${cx - radius}" y="${cy - radius}" width="${side}" height="${side}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"${faded}/>`;
}
