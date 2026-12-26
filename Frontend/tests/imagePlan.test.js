import assert from "node:assert/strict";
import test from "node:test";
import { encodeImage } from "../src/shared/utils/imageEncode.js";
import { encodeSteps, fitWithin, IMAGE_PURPOSES, needsEncoding, purposeOf, readImageHeader, renameFor } from "../src/shared/utils/imagePlan.js";
import { formatBytes, limitFor } from "../src/shared/utils/uploadLimits.js";

const bytes = (...parts) => Uint8Array.from(parts.flatMap((part) => (typeof part === "string" ? [...Buffer.from(part, "latin1")] : part)));
const jpeg = (...segments) => bytes([0xff, 0xd8], ...segments, [0xff, 0xda, 0, 4, 0, 0]);
const app0 = [0xff, 0xe0, 0, 4, 0, 0];
const exif = [0xff, 0xe1, 0, 8, ...Buffer.from("Exif\0\0")];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const chunk = (name) => [0, 0, 0, 0, ...Buffer.from(name), 0, 0, 0, 0];
const KB = 1024;
const MB = 1024 * KB;

test("kích thước đích: giữ tỉ lệ, không phóng to, không về 0", () => {
  assert.deepEqual(fitWithin(5472, 3648, 1920), { width: 1920, height: 1280 });
  assert.deepEqual(fitWithin(3000, 4000, 768), { width: 576, height: 768 });
  assert.deepEqual(fitWithin(300, 200, 1920), { width: 300, height: 200 });
  assert.deepEqual(fitWithin(300, 200, 1920, 0.5), { width: 150, height: 100 });
  assert.deepEqual(fitWithin(50000, 3, 768), { width: 768, height: 1 });
  assert.equal(purposeOf("pending_avatar"), "avatar");
  assert.equal(purposeOf("post_image"), "photo");
  assert.equal(purposeOf(undefined), "photo");
});

test("bước nén: kích thước và chất lượng chỉ giảm dần; ảnh trong suốt không bao giờ ra JPEG", () => {
  const steps = encodeSteps(false);
  steps.slice(1).forEach((step, i) => assert.ok(step.scale <= steps[i].scale && step.quality <= steps[i].quality));
  assert.ok(steps.every((step) => step.type === "image/jpeg"));
  assert.ok(encodeSteps(true).every((step) => step.type !== "image/jpeg"));
  assert.equal(encodeSteps(true)[0].type, "image/png");
});

test("đọc phần đầu tệp: định dạng, thông tin máy chụp, ảnh động", () => {
  assert.deepEqual(readImageHeader(jpeg(app0)), { type: "image/jpeg", metadata: false, animated: false });
  assert.equal(readImageHeader(jpeg(app0, exif)).metadata, true);
  assert.deepEqual(readImageHeader(bytes(PNG, chunk("IHDR"), chunk("IDAT"), chunk("IEND"))), { type: "image/png", metadata: false, animated: false });
  for (const name of ["tEXt", "iTXt", "zTXt", "eXIf"]) {
    assert.equal(readImageHeader(bytes(PNG, chunk("IHDR"), chunk("IDAT"), chunk(name), chunk("IEND"))).metadata, true, `${name} nằm sau IDAT`);
  }
  assert.equal(readImageHeader(bytes(PNG, chunk("IHDR"), chunk("IDAT"))).metadata, true, "chưa đọc tới IEND thì coi như có");
  assert.equal(readImageHeader(bytes([0xff, 0xd8], app0)).metadata, true, "chưa đọc tới phần điểm ảnh thì coi như có");
  assert.equal(readImageHeader(bytes(PNG, chunk("IHDR"), chunk("eXIf"), chunk("IDAT"))).metadata, true);
  assert.equal(readImageHeader(bytes(PNG, chunk("IHDR"), chunk("acTL"), chunk("IDAT"))).animated, true);
  assert.equal(readImageHeader(bytes("GIF89a")).animated, true);
  const webp = (flags) => readImageHeader(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8X", [10, 0, 0, 0, flags]));
  assert.deepEqual(webp(0x10), { type: "image/webp", metadata: false, animated: false });
  assert.equal(webp(0x08).metadata, true);
  assert.equal(webp(0x02).animated, true);
  for (const other of [bytes([0, 0, 0, 20], "ftypheic"), bytes("BM"), bytes("<html>"), new Uint8Array()]) assert.equal(readImageHeader(other).type, null);
});

test("chỉ nén khi cần", () => {
  const plain = { type: "image/jpeg", metadata: false };
  const photo = IMAGE_PURPOSES.photo;
  assert.equal(needsEncoding(plain, { width: 1200, height: 800, size: 300 * KB }, photo), false);
  assert.equal(needsEncoding(plain, { width: 4000, height: 3000, size: 300 * KB }, photo), true);
  assert.equal(needsEncoding(plain, { width: 1200, height: 800, size: 4 * MB }, photo), true);
  assert.equal(needsEncoding({ ...plain, metadata: true }, { width: 100, height: 80, size: KB }, photo), true);
  assert.equal(needsEncoding({ type: null }, { width: 100, height: 80, size: KB }, photo), true);
  assert.equal(renameFor("Giỗ cụ.2024.HEIC", "image/jpeg"), "Giỗ cụ.2024.jpg");
  assert.equal(renameFor("", "image/webp"), "anh.webp");
});

// Canvas giả: dung lượng tính theo số điểm ảnh và chất lượng.
function fakeEnv({ width, height, alpha = 255, webp = true, perPixel = 1 }) {
  const calls = [];
  return {
    calls,
    decode: async () => ({ width, height, close: () => calls.push("close") }),
    canvas: (w, h) => ({ w, h, getContext: () => ({ drawImage() {}, fillRect() {}, getImageData: () => ({ data: [0, 0, 0, alpha] }) }) }),
    toBlob: async ({ w, h }, type, quality = 3) => {
      const real = type === "image/webp" && !webp ? "image/png" : type;
      calls.push([real, w, quality]);
      return new Blob([new Uint8Array(Math.round(w * h * perPixel * quality))], { type: real });
    },
  };
}
const run = (head, size, env, preset = IMAGE_PURPOSES.photo) => {
  const file = new Blob([head, new Uint8Array(size)]);
  return encodeImage(file, preset, env).then((blob) => ({ file, blob }));
};

test("nén: dừng khi dưới mức đích, giảm tiếp khi chưa đủ, luôn giải phóng ảnh", async () => {
  const light = fakeEnv({ width: 4000, height: 3000, perPixel: 0.3 });
  assert.equal((await run(jpeg(exif), 9 * MB, light)).blob.type, "image/jpeg");
  assert.deepEqual(light.calls, [["image/jpeg", 1920, 0.85], "close"]);
  const heavy = fakeEnv({ width: 4000, height: 4000, perPixel: 1 });
  const { blob } = await run(jpeg(exif), 9 * MB, heavy);
  assert.ok(blob.size <= IMAGE_PURPOSES.photo.targetBytes);
  assert.equal(heavy.calls.at(-2)[1], 1536);
});

test("ảnh nhỏ, ảnh động giữ nguyên tệp; nén ra nặng hơn thì dùng bản gốc, trừ khi có thông tin máy chụp", async () => {
  const small = await run(jpeg(app0), 100 * KB, fakeEnv({ width: 800, height: 600 }));
  assert.equal(small.blob, small.file);
  const gif = await run(bytes("GIF89a"), 9 * MB, { decode: () => assert.fail("không giải mã ảnh động") });
  assert.equal(gif.blob, gif.file);
  const wide = await run(jpeg(app0), 50 * KB, fakeEnv({ width: 3000, height: 1000 }));
  assert.equal(wide.blob, wide.file);
  const located = await run(jpeg(exif), 50 * KB, fakeEnv({ width: 800, height: 600 }));
  assert.notEqual(located.blob, located.file);
});

test("PNG nhỏ: đọc hết tệp mới tin là không có thông tin kèm theo", async () => {
  const idat = [0, 6, 0, 0, ...Buffer.from("IDAT"), ...new Uint8Array(0x60000), 0, 0, 0, 0]; // 384 KB, dài hơn phần đầu tệp
  const small = (...tail) => run(bytes(PNG, chunk("IHDR"), idat, ...tail, chunk("IEND")), 0, fakeEnv({ width: 800, height: 600 }));
  const clean = await small();
  assert.equal(clean.blob, clean.file);
  const noted = await small(chunk("tEXt"));
  assert.notEqual(noted.blob, noted.file);
});

test("PNG trong suốt ra PNG hoặc WebP; trình duyệt không xuất được WebP thì thu nhỏ PNG", async () => {
  const png = bytes(PNG, chunk("IHDR"), chunk("IDAT"));
  const chrome = await run(png, 9 * MB, fakeEnv({ width: 3000, height: 3000, alpha: 0 }));
  assert.equal(chrome.blob.type, "image/webp");
  const env = fakeEnv({ width: 3000, height: 3000, alpha: 0, webp: false });
  const safari = await run(png, 9 * MB, env);
  assert.equal(safari.blob.type, "image/png");
  assert.ok(safari.blob.size <= IMAGE_PURPOSES.photo.targetBytes);
  const opaque = await run(png, 9 * MB, fakeEnv({ width: 3000, height: 3000 }));
  assert.equal(opaque.blob.type, "image/jpeg");
});

test("giới hạn lấy theo loại; chưa có số từ máy chủ thì không chặn; số hiện ra không tự mâu thuẫn", () => {
  const limits = { avatar: 5, image: 6, video: 7, audio: 8, file: 9, voice: 25 };
  assert.equal(limitFor(limits, "image/png", "pending_avatar"), 5);
  assert.equal(limitFor(limits, "image/png", "other"), 6);
  assert.equal(limitFor(limits, "video/mp4"), 7);
  assert.equal(limitFor(limits, "audio/webm", "voice"), 25);
  assert.equal(limitFor(limits, ""), 9);
  assert.equal(limitFor(null, "video/mp4"), Infinity);
  const limit = Math.ceil(5.9 * MB);
  assert.equal(formatBytes(limit, { limit: true }), "5,9 MB");
  assert.equal(formatBytes(limit + 1), "6 MB");
  assert.equal(formatBytes(limit + 1, { language: "en-US" }), "6 MB");
  assert.equal(formatBytes(200 * KB), "200 KB");
});
