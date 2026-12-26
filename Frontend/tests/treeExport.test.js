import test from "node:test";
import assert from "node:assert/strict";
import {
  PNG_DENSITY_OFFSET,
  computeContentBounds,
  exportFileName,
  exportSlug,
  pngDensityChunk,
  vietnamDateTime,
} from "../src/features/tree/model/export/exportMath.js";
import { initialOf, wrapText } from "../src/features/tree/utils/tree-editor/treeExportTheme.js";
import { avatarPixelSize, avatarSvg, collectAvatarSources, loadExportAvatars } from "../src/features/tree/utils/tree-editor/treeExportAvatars.js";

test("content bounds cover cards and line points with padding", () => {
  const bounds = computeContentBounds(
    [{ x: 100, y: 50, width: 200, height: 80 }],
    ["M 0 10 L 500 10 L 500 400"],
    20,
  );
  assert.deepEqual(bounds, { x: -20, y: -10, width: 540, height: 430 });
});

test("empty content falls back to a default frame", () => {
  assert.deepEqual(computeContentBounds([], []), { x: 0, y: 0, width: 1200, height: 800 });
});

test("file name keeps clan, branch, paper and Vietnam time whatever the machine time zone", () => {
  assert.equal(exportSlug("Nguyễn Đình / Họ"), "nguyen-dinh-ho");
  // 17:30 UTC ngày 05/01 là 00:30 ngày 06/01 ở Việt Nam.
  const date = new Date("2026-01-05T17:30:00Z");
  assert.equal(exportFileName("Lê Văn", ".svg", { date }), "gia-pha-le-van-20260106-0030.svg");
  assert.equal(exportFileName("Lê Văn", "png", { date, parts: ["Lê Văn Đức", "", "a3"] }), "gia-pha-le-van-le-van-duc-a3-20260106-0030.png");
  assert.equal(vietnamDateTime(date).display, "06/01/2026");
});

test("png density chunk is a valid pHYs chunk", () => {
  const chunk = pngDensityChunk(384);
  const view = new DataView(chunk.buffer);
  assert.equal(view.getUint32(0), 9);
  assert.equal(String.fromCharCode(...chunk.subarray(4, 8)), "pHYs");
  assert.equal(view.getUint32(8), 15118);
  assert.equal(chunk[16], 1);
  // CRC tính sẵn bằng zlib.crc32 cho đúng nội dung này.
  assert.equal(view.getUint32(17), 3434520963);
  assert.equal(PNG_DENSITY_OFFSET, 33);
});

test("avatar sources: one per person, skips reference cards and people without photo", () => {
  const nodes = [
    { type: "single", person: { id: 1, avatar_url: "a" } },
    { type: "couple", husband: { id: 2, avatar_url: "b" }, wife: { id: 3 } },
    { type: "reference", person: { id: 4, avatar_url: "d" } },
    { type: "single", person: { id: 1, avatar_url: "a" } },
  ];
  assert.deepEqual(collectAvatarSources(nodes), [{ id: 1, url: "a" }, { id: 2, url: "b" }]);
});

test("a failed photo is counted and does not break the export", async () => {
  const load = async (url, size) => {
    if (url === "x?bad") throw new Error("403");
    return `data:${url}:${size}`;
  };
  const result = await loadExportAvatars([{ id: 1, url: "ok" }, { id: 2, url: "bad" }], { load, resolveUrl: (url) => `x?${url}` });
  assert.deepEqual([...result.avatars], [[1, "data:x?ok:192"]]);
  assert.equal(result.missing, 1);
});

test("slow photos stop at the total timeout and large trees use smaller photos", async () => {
  const load = (url, size, signal) => new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(new Error("abort"))));
  const sources = Array.from({ length: 20 }, (_, index) => ({ id: index + 1, url: "slow" }));
  const result = await loadExportAvatars(sources, { load, totalTimeout: 20 });
  assert.equal(result.avatars.size, 0);
  assert.equal(result.missing, 20);
  assert.equal(avatarPixelSize(10), 192);
  assert.equal(avatarPixelSize(301), 96);
});

test("deceased photo is grey, living photo is not", () => {
  const shared = { href: "data:x", cx: 50, cy: 40, radius: 23, clipId: "a1" };
  assert.match(avatarSvg({ ...shared, deceased: true }), /filter="url\(#gray\)"/);
  assert.doesNotMatch(avatarSvg({ ...shared, deceased: false }), /filter=/);
});

test("initial skips notes in brackets and keeps Vietnamese letters", () => {
  assert.equal(initialOf("Nguyễn Văn Long (Cả)"), "L");
  assert.equal(initialOf("Nguyễn Thị Hằng(Út)"), "H");
  assert.equal(initialOf("Trần Văn Ân".normalize("NFD")), "Â");
  assert.equal(initialOf("(Cụ tổ)"), "T");
  assert.equal(initialOf("Lê Văn Đức - 2"), "Đ");
  assert.equal(initialOf(""), "?");
});

test("a word longer than the card is split instead of overflowing", () => {
  const ctx = { measureText: (value) => ({ width: value.length * 10 }) };
  assert.deepEqual(wrapText(ctx, "abcdefghij xy", 40, 5), ["abcd", "efgh", "ij", "xy"]);
  const clipped = wrapText(ctx, "abcdefghij", 40, 2);
  assert.deepEqual(clipped, ["abcd", "efg…"]);
  assert.deepEqual(wrapText(ctx, "ab cd", 50, 2), ["ab cd"]);
});
